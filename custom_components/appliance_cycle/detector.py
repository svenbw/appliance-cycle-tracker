"""Run detection and run-length learning (stdlib only, unit tested).

The detector is fed power/current readings and the current time. It never
schedules anything itself: after every call, ``next_deadline`` tells the caller
when ``check`` must be called again (to confirm a pending start or stop).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timedelta

HISTORY_SIZE = 10


@dataclass
class DetectorConfig:
    start_threshold: float
    stop_threshold: float
    start_delay: timedelta
    stop_delay: timedelta
    min_run: timedelta
    learn_weight: float  # 0..1: how much a new run moves the average
    dead_zone: timedelta = timedelta(0)  # after the start, low readings don't count
    stop_count: int = 1  # low periods (each >= stop_delay) needed before the run ends
    max_run: timedelta | None = None  # watchdog: give up on a run this long
    resume_window: timedelta = timedelta(0)  # A start this soon after a run ended continues that run


FINISHED = "finished"  # recorded, average learned
TOO_SHORT = "too_short"  # ended normally but shorter than min_run: ignored
WATCHDOG = "watchdog"  # ran longer than max_run: ended, ignored


@dataclass
class Run:
    started_at: datetime
    ended_at: datetime
    outcome: str = FINISHED

    @property
    def duration(self) -> timedelta:
        return self.ended_at - self.started_at


@dataclass
class DetectorState:
    """Everything that has to survive a restart."""

    average: timedelta
    running: bool = False
    started_at: datetime | None = None
    history: list[Run] = field(default_factory=list)  # newest first
    low_periods: int = 0  # low periods counted in the current run
    low_counted: bool = False  # the current low period was already counted
    rearm: bool = False  # after the watchdog: wait for low use before a new start
    ended: Run | None = None  # the run that ended last, as long as it can still be resumed
    ended_average: timedelta | None = None  # the average before that run was learned


class RunDetector:
    def __init__(self, config: DetectorConfig, state: DetectorState) -> None:
        self.config = config
        self.state = state
        # Moment the reading crossed the threshold; confirmed after the delay.
        self._pending_start: datetime | None = None
        self._pending_stop: datetime | None = None

    # -- input ---------------------------------------------------------------

    def update(self, value: float | None, now: datetime) -> Run | None:
        """Feed a reading. ``None`` (unavailable) changes nothing.

        Returns the run when this reading ends one (see ``Run.outcome``).
        """
        if value is None:
            return None
        config = self.config
        state = self.state
        if state.running:
            if value <= config.stop_threshold:
                if self._pending_stop is None and not state.low_counted:
                    # Inside the dead zone the low period only starts counting at its end.
                    self._pending_stop = max(now, self._dead_zone_end())
            else:
                self._pending_stop = None
                state.low_counted = False
        elif state.rearm:
            if value <= config.stop_threshold:
                state.rearm = False
        else:
            if value >= config.start_threshold:
                if self._pending_start is None:
                    self._pending_start = now
            else:
                self._pending_start = None
        return self.check(now)

    def check(self, now: datetime) -> Run | None:
        """Act on a pending start/stop or the watchdog whose time has come."""
        config = self.config
        state = self.state
        if not state.running:
            if self._pending_start is not None and now - self._pending_start >= config.start_delay:
                state.running = True
                state.started_at = self._pending_start
                state.low_periods = 0
                state.low_counted = False
                self._pending_start = None
                self._resume()
            return None

        watchdog = self._watchdog_at()
        if watchdog is not None and now >= watchdog:
            return self._end(now, WATCHDOG)

        if self._pending_stop is not None and now - self._pending_stop >= config.stop_delay:
            state.low_periods += 1
            if state.low_periods >= max(1, config.stop_count):
                return self._end(self._pending_stop, FINISHED)
            # Not yet: wait for the power to come back up and drop again.
            state.low_counted = True
            self._pending_stop = None
        return None

    def next_deadline(self) -> datetime | None:
        if not self.state.running:
            if self._pending_start is not None:
                return self._pending_start + self.config.start_delay
            return None
        deadlines = [deadline for deadline in (self._watchdog_at(),) if deadline is not None]
        if self._pending_stop is not None:
            deadlines.append(self._pending_stop + self.config.stop_delay)
        return min(deadlines) if deadlines else None

    def set_average(self, average: timedelta) -> None:
        self.state.average = average
        self.state.ended_average = None  # a resume must not undo a manual change

    # -- derived values --------------------------------------------------------

    def elapsed(self, now: datetime) -> timedelta | None:
        if not self.state.running or self.state.started_at is None:
            return None
        return max(timedelta(0), now - self.state.started_at)

    def estimated_end(self) -> datetime | None:
        if not self.state.running or self.state.started_at is None:
            return None
        return self.state.started_at + self.state.average

    def remaining(self, now: datetime) -> timedelta | None:
        end = self.estimated_end()
        if end is None:
            return None
        return max(timedelta(0), end - now)

    def progress(self, now: datetime) -> float | None:
        """0..100, capped at 100 when the run takes longer than usual."""
        elapsed = self.elapsed(now)
        if elapsed is None:
            return None
        average_seconds = self.state.average.total_seconds()
        if average_seconds <= 0:
            return 100.0
        return min(100.0, round(elapsed.total_seconds() / average_seconds * 100, 1))

    @property
    def last_run(self) -> Run | None:
        return self.state.history[0] if self.state.history else None

    # -- internals -------------------------------------------------------------

    def _dead_zone_end(self) -> datetime:
        assert self.state.started_at is not None
        return self.state.started_at + self.config.dead_zone

    def _watchdog_at(self) -> datetime | None:
        if not self.config.max_run or self.state.started_at is None:
            return None
        return self.state.started_at + self.config.max_run

    def _resume(self) -> None:
        """The run that just started continues the previous one if it follows soon enough."""
        state = self.state
        previous, previous_average = state.ended, state.ended_average
        state.ended = state.ended_average = None
        assert state.started_at is not None
        if previous is None or not self.config.resume_window:
            return
        if state.started_at - previous.ended_at > self.config.resume_window:
            return
        state.started_at = previous.started_at
        # The stop that ended the previous run turned out to be a pause: one more low period ends it.
        state.low_periods = max(0, self.config.stop_count - 1)
        # Forget that the previous run was recorded and learned from.
        if state.history and state.history[0] == previous:
            del state.history[0]
        if previous_average is not None:
            state.average = previous_average

    def _end(self, ended_at: datetime, outcome: str) -> Run:
        state = self.state
        run = Run(state.started_at or ended_at, ended_at, outcome)
        state.running = False
        state.started_at = None
        state.low_periods = 0
        state.low_counted = False
        state.ended = state.ended_average = None
        self._pending_stop = None

        if outcome == WATCHDOG:
            state.rearm = True
        if outcome == FINISHED and run.duration < self.config.min_run:
            run.outcome = TOO_SHORT  # a blip (kettle, pump spin, ...): not a real cycle
        if run.outcome != FINISHED:
            return run
        if self.config.resume_window:
            state.ended = run
            state.ended_average = state.average

        state.history.insert(0, run)
        del state.history[HISTORY_SIZE:]
        weight = self.config.learn_weight
        if weight > 0:
            average_seconds = state.average.total_seconds()
            new_average = average_seconds + weight * (run.duration.total_seconds() - average_seconds)
            state.average = timedelta(seconds=round(new_average))
        return run


# -- (de)serialisation for homeassistant.helpers.storage -----------------------


def state_to_dict(state: DetectorState) -> dict:
    return {
        "average": state.average.total_seconds(),
        "running": state.running,
        "started_at": state.started_at.isoformat() if state.started_at else None,
        "low_periods": state.low_periods,
        "low_counted": state.low_counted,
        "rearm": state.rearm,
        "ended": (
            {
                "started_at": state.ended.started_at.isoformat(),
                "ended_at": state.ended.ended_at.isoformat(),
                "outcome": state.ended.outcome,
            }
            if state.ended
            else None
        ),
        "ended_average": state.ended_average.total_seconds() if state.ended_average is not None else None,
        "history": [
            {"started_at": run.started_at.isoformat(), "ended_at": run.ended_at.isoformat()}
            for run in state.history
        ],
    }


def state_from_dict(data: dict | None, default_average: timedelta) -> DetectorState:
    if not data:
        return DetectorState(average=default_average)
    started_at = data.get("started_at")
    ended = data.get("ended")
    ended_average = data.get("ended_average")
    return DetectorState(
        average=timedelta(seconds=data.get("average") or default_average.total_seconds()),
        running=bool(data.get("running")) and started_at is not None,
        started_at=datetime.fromisoformat(started_at) if started_at else None,
        low_periods=int(data.get("low_periods", 0)),
        low_counted=bool(data.get("low_counted", False)),
        rearm=bool(data.get("rearm", False)),
        ended=(
            Run(
                datetime.fromisoformat(ended["started_at"]),
                datetime.fromisoformat(ended["ended_at"]),
                ended.get("outcome", FINISHED),
            )
            if ended
            else None
        ),
        ended_average=timedelta(seconds=ended_average) if ended_average is not None else None,
        history=[
            Run(datetime.fromisoformat(run["started_at"]), datetime.fromisoformat(run["ended_at"]))
            for run in data.get("history", [])
        ],
    )
