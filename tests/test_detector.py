"""Unit tests for the pure run detector (no Home Assistant needed)."""

from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).parents[1] / "custom_components" / "appliance_cycle"))

import detector  # noqa: E402

BASE_TIME = datetime(2026, 12, 5, 10, 0, tzinfo=timezone.utc)


def at(minutes: float) -> datetime:
    return BASE_TIME + timedelta(minutes=minutes)


def make(average=60, weight=0.5, **overrides):
    config = dict(
        start_threshold=10.0,
        stop_threshold=5.0,
        start_delay=timedelta(seconds=30),
        stop_delay=timedelta(minutes=3),
        min_run=timedelta(minutes=5),
        learn_weight=weight,
    )
    config.update(overrides)
    return detector.RunDetector(
        detector.DetectorConfig(**config), detector.DetectorState(average=timedelta(minutes=average))
    )


def run_cycle(run_detector, start, end):
    """Power on at `start`, off at `end` (minutes), then let the delays pass."""
    run_detector.update(2000, at(start))
    run_detector.check(at(start + 1))
    run_detector.update(1, at(end))
    return run_detector.check(at(end + 3))


def test_start_needs_delay_but_counts_from_first_moment():
    run_detector = make()
    run_detector.update(2000, at(0))
    assert not run_detector.state.running
    assert run_detector.next_deadline() == at(0.5)
    run_detector.check(at(0.5))
    assert run_detector.state.running
    assert run_detector.state.started_at == at(0)


def test_spike_shorter_than_start_delay_is_ignored():
    run_detector = make()
    run_detector.update(2000, at(0))
    run_detector.update(1, at(0.2))
    assert run_detector.next_deadline() is None
    run_detector.check(at(1))
    assert not run_detector.state.running


def test_pause_shorter_than_stop_delay_keeps_running():
    run_detector = make()
    run_detector.update(2000, at(0))
    run_detector.check(at(1))
    run_detector.update(1, at(20))  # washing machine soaking
    run_detector.update(2000, at(22))
    run_detector.check(at(30))
    assert run_detector.state.running


def test_hysteresis_between_thresholds():
    run_detector = make()
    run_detector.update(2000, at(0))
    run_detector.check(at(1))
    run_detector.update(7, at(10))  # below start, above stop: still running
    run_detector.check(at(20))
    assert run_detector.state.running


def test_finish_records_run_until_first_low_reading_and_learns():
    run_detector = make(average=60, weight=0.5)
    run = run_cycle(run_detector, 0, 80)
    assert run is not None
    assert run.duration == timedelta(minutes=80)
    assert not run_detector.state.running
    assert run_detector.state.average == timedelta(minutes=70)  # 60 + 0.5 * (80 - 60)
    assert run_detector.last_run is run


def test_no_learning_with_zero_weight():
    run_detector = make(average=60, weight=0)
    run_cycle(run_detector, 0, 80)
    assert run_detector.state.average == timedelta(minutes=60)
    assert len(run_detector.state.history) == 1


def test_short_run_not_recorded():
    run_detector = make(average=60)
    assert run_cycle(run_detector, 0, 3).outcome == detector.TOO_SHORT
    assert run_detector.state.history == []
    assert run_detector.state.average == timedelta(minutes=60)


def test_estimate_remaining_and_overrun():
    run_detector = make(average=60)
    run_detector.update(2000, at(0))
    run_detector.check(at(1))
    assert run_detector.estimated_end() == at(60)
    assert run_detector.remaining(at(45)) == timedelta(minutes=15)
    assert run_detector.progress(at(45)) == 75.0
    assert run_detector.remaining(at(70)) == timedelta(0)
    assert run_detector.progress(at(70)) == 100.0


def test_manual_average_is_used_and_then_learned_from():
    run_detector = make(average=60, weight=0.5)
    run_detector.set_average(timedelta(minutes=100))
    run_cycle(run_detector, 0, 120)
    assert run_detector.state.average == timedelta(minutes=110)


def test_unavailable_reading_changes_nothing():
    run_detector = make()
    run_detector.update(2000, at(0))
    run_detector.check(at(1))
    run_detector.update(None, at(5))
    run_detector.check(at(30))
    assert run_detector.state.running


def test_state_roundtrip():
    run_detector = make()
    run_cycle(run_detector, 0, 80)
    run_detector.update(2000, at(100))
    run_detector.check(at(101))
    restored = detector.state_from_dict(detector.state_to_dict(run_detector.state), timedelta(minutes=1))
    assert restored == run_detector.state


def test_history_is_capped():
    run_detector = make()
    for index in range(15):
        run_cycle(run_detector, index * 100, index * 100 + 60)
    assert len(run_detector.state.history) == detector.HISTORY_SIZE


def test_dead_zone_ignores_early_drop():
    run_detector = make(dead_zone=timedelta(minutes=10))
    run_detector.update(2000, at(0))
    run_detector.check(at(1))
    run_detector.update(1, at(2))  # filling with water
    run_detector.check(at(6))  # stop delay passed, but inside the dead zone
    assert run_detector.state.running
    run_detector.update(2000, at(8))
    run_detector.check(at(30))
    assert run_detector.state.running


def test_low_reading_in_dead_zone_counts_from_its_end():
    run_detector = make(dead_zone=timedelta(minutes=10))
    run_detector.update(2000, at(0))
    run_detector.check(at(1))
    run_detector.update(1, at(2))  # and it never comes back
    assert run_detector.next_deadline() == at(13)  # dead zone end + 3 min stop delay
    run = run_detector.check(at(13))
    assert run is not None and run.ended_at == at(10)


def test_stop_count_needs_several_low_periods():
    run_detector = make(stop_count=2)
    run_detector.update(2000, at(0))
    run_detector.check(at(1))
    run_detector.update(1, at(60))  # first long pause (e.g. dishwasher drying)
    assert run_detector.check(at(64)) is None
    assert run_detector.state.running and run_detector.state.low_periods == 1
    run_detector.check(at(70))  # still low: the same pause is not counted twice
    assert run_detector.state.low_periods == 1
    run_detector.update(500, at(80))
    run_detector.update(1, at(90))
    run = run_detector.check(at(93))
    assert run is not None and run.outcome == detector.FINISHED
    assert run.ended_at == at(90)


def test_watchdog_ends_without_learning():
    run_detector = make(average=60, max_run=timedelta(minutes=120))
    run_detector.update(5000, at(0))
    run_detector.check(at(1))
    assert run_detector.next_deadline() == at(120)
    run = run_detector.check(at(120))
    assert run.outcome == detector.WATCHDOG
    assert not run_detector.state.running
    assert run_detector.state.history == []
    assert run_detector.state.average == timedelta(minutes=60)


def test_too_short_outcome():
    run_detector = make()
    run = run_cycle(run_detector, 0, 3)
    assert run.outcome == detector.TOO_SHORT


def test_after_watchdog_needs_low_use_before_new_start():
    run_detector = make(max_run=timedelta(minutes=120))
    run_detector.update(5000, at(0))
    run_detector.check(at(1))
    run_detector.check(at(120))
    run_detector.update(4900, at(121))  # stuck high: no new run
    run_detector.check(at(130))
    assert not run_detector.state.running
    run_detector.update(1, at(131))
    run_detector.update(2000, at(140))
    run_detector.check(at(141))
    assert run_detector.state.running


def test_restart_within_resume_window_continues_the_run():
    run_detector = make(average=60, weight=0.5, resume_window=timedelta(minutes=15))
    first = run_cycle(run_detector, 0, 40)
    assert first.outcome == detector.FINISHED
    assert run_detector.state.average == timedelta(minutes=50)
    run_detector.update(2000, at(48))  # door closed, program resumes
    run_detector.check(at(49))
    assert run_detector.state.running
    assert run_detector.state.started_at == at(0)
    assert run_detector.state.history == []
    assert run_detector.state.average == timedelta(minutes=60)  # the pause is not learned
    run_detector.update(1, at(80))
    run = run_detector.check(at(83))
    assert run.duration == timedelta(minutes=80)
    assert run_detector.state.average == timedelta(minutes=70)
    assert len(run_detector.state.history) == 1


def test_restart_after_resume_window_is_a_new_run():
    run_detector = make(resume_window=timedelta(minutes=15))
    run_cycle(run_detector, 0, 40)
    run_detector.update(2000, at(56))
    run_detector.check(at(57))
    assert run_detector.state.started_at == at(56)
    assert len(run_detector.state.history) == 1


def test_no_resume_when_window_is_off():
    run_detector = make()
    run_cycle(run_detector, 0, 40)
    run_detector.update(2000, at(45))
    run_detector.check(at(46))
    assert run_detector.state.started_at == at(45)


def test_resume_keeps_manual_average():
    run_detector = make(average=60, weight=0.5, resume_window=timedelta(minutes=15))
    run_cycle(run_detector, 0, 40)
    run_detector.set_average(timedelta(minutes=90))
    run_detector.update(2000, at(48))
    run_detector.check(at(49))
    assert run_detector.state.started_at == at(0)
    assert run_detector.state.average == timedelta(minutes=90)


def test_resume_with_stop_count_needs_one_more_low_period():
    run_detector = make(stop_count=2, resume_window=timedelta(minutes=15))
    run_detector.update(2000, at(0))
    run_detector.check(at(1))
    run_detector.update(1, at(20))
    run_detector.check(at(24))
    run_detector.update(2000, at(30))
    run_detector.update(1, at(40))
    assert run_detector.check(at(43)).outcome == detector.FINISHED
    run_detector.update(2000, at(45))  # reopened after the "end": resumes
    run_detector.check(at(46))
    run_detector.update(1, at(70))
    run = run_detector.check(at(73))
    assert run is not None and run.duration == timedelta(minutes=70)


def test_short_blip_is_not_resumed():
    run_detector = make(resume_window=timedelta(minutes=15))
    run_cycle(run_detector, 0, 3)  # too short
    run_detector.update(2000, at(10))
    run_detector.check(at(11))
    assert run_detector.state.started_at == at(10)


def test_resumable_run_survives_restart():
    run_detector = make(average=60, weight=0.5, resume_window=timedelta(minutes=15))
    run_cycle(run_detector, 0, 40)
    restored = detector.state_from_dict(detector.state_to_dict(run_detector.state), timedelta(minutes=1))
    assert restored == run_detector.state
    restarted = detector.RunDetector(run_detector.config, restored)
    restarted.update(2000, at(48))
    restarted.check(at(49))
    assert restarted.state.started_at == at(0)
    assert restarted.state.average == timedelta(minutes=60)
