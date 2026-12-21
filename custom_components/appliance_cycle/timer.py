"""Glue between Home Assistant and the pure RunDetector."""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime, timedelta
import logging

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import CALLBACK_TYPE, Event, EventStateChangedData, HomeAssistant, callback
from homeassistant.helpers.event import (
    async_track_point_in_utc_time,
    async_track_state_change_event,
    async_track_time_interval,
)
from homeassistant.exceptions import HomeAssistantError, TemplateError
from homeassistant.helpers.storage import Store
from homeassistant.helpers.template import Template
from homeassistant.helpers.translation import async_get_translations
from homeassistant.util import dt as dt_util

from .const import (
    CONF_AVERAGE,
    CONF_DEAD_ZONE,
    CONF_MAX_RUN,
    CONF_STOP_COUNT,
    CONF_LEARN_WEIGHT,
    CONF_MIN_RUN,
    CONF_NOTIFY_MESSAGE,
    CONF_NOTIFY_SERVICES,
    CONF_NOTIFY_WATCHDOG,
    CONF_POWER_ENTITY,
    CONF_RESUME_WINDOW,
    CONF_START_DELAY,
    CONF_START_THRESHOLD,
    CONF_STOP_DELAY,
    CONF_STOP_THRESHOLD,
    DEFAULT_AVERAGE,
    DEFAULT_DEAD_ZONE,
    DEFAULT_MAX_RUN,
    DEFAULT_STOP_COUNT,
    DEFAULT_LEARN_WEIGHT,
    DEFAULT_MIN_RUN,
    DEFAULT_NOTIFY_MESSAGE,
    DEFAULT_NOTIFY_WATCHDOG,
    DEFAULT_RESUME_WINDOW,
    DEFAULT_START_DELAY,
    DEFAULT_START_THRESHOLD,
    DEFAULT_STOP_DELAY,
    DOMAIN,
    EVENT_RUN_FINISHED,
    EVENT_WATCHDOG,
    STORAGE_VERSION,
    WATCHDOG_MESSAGE,
)
from .detector import (
    FINISHED,
    WATCHDOG,
    DetectorConfig,
    Run,
    RunDetector,
    state_from_dict,
    state_to_dict,
)

_LOGGER = logging.getLogger(__name__)

# While running, refresh the "remaining"/"progress" sensors this often.
TICK = timedelta(seconds=30)


def detector_config(config: dict) -> DetectorConfig:
    start_threshold = float(config.get(CONF_START_THRESHOLD, DEFAULT_START_THRESHOLD))
    stop_threshold = config.get(CONF_STOP_THRESHOLD)
    return DetectorConfig(
        start_threshold=start_threshold,
        stop_threshold=float(stop_threshold) if stop_threshold not in (None, "") else start_threshold,
        start_delay=timedelta(seconds=config.get(CONF_START_DELAY, DEFAULT_START_DELAY)),
        stop_delay=timedelta(seconds=config.get(CONF_STOP_DELAY, DEFAULT_STOP_DELAY)),
        min_run=timedelta(minutes=config.get(CONF_MIN_RUN, DEFAULT_MIN_RUN)),
        learn_weight=float(config.get(CONF_LEARN_WEIGHT, DEFAULT_LEARN_WEIGHT)) / 100,
        dead_zone=timedelta(minutes=config.get(CONF_DEAD_ZONE, DEFAULT_DEAD_ZONE)),
        stop_count=int(config.get(CONF_STOP_COUNT, DEFAULT_STOP_COUNT)),
        max_run=timedelta(minutes=max_run) if (max_run := config.get(CONF_MAX_RUN, DEFAULT_MAX_RUN)) else None,
        resume_window=timedelta(minutes=config.get(CONF_RESUME_WINDOW, DEFAULT_RESUME_WINDOW)),
    )


async def async_get_messages(hass: HomeAssistant) -> dict[str, str]:
    """Notification templates in HA's language ("finished", "watchdog")."""
    translations = await async_get_translations(hass, hass.config.language, "notification", [DOMAIN])
    prefix = f"component.{DOMAIN}.notification."
    fallbacks = {"finished": DEFAULT_NOTIFY_MESSAGE, "watchdog": WATCHDOG_MESSAGE}
    return {key: translations.get(prefix + key) or fallback for key, fallback in fallbacks.items()}


class ApplianceCycle:
    """One monitored appliance."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self.config = dict(entry.options or entry.data)  # options hold the full set once saved
        self.power_entity: str = self.config[CONF_POWER_ENTITY]
        self._store: Store[dict] = Store(hass, STORAGE_VERSION, f"{DOMAIN}.{entry.entry_id}")
        self.detector: RunDetector | None = None
        self._listeners: list[Callable[[], None]] = []
        self._unsubscribers: list[CALLBACK_TYPE] = []
        self._deadline_unsubscribe: CALLBACK_TYPE | None = None
        self._tick_unsubscribe: CALLBACK_TYPE | None = None
        self._messages = {"finished": DEFAULT_NOTIFY_MESSAGE, "watchdog": WATCHDOG_MESSAGE}

    # -- lifecycle -------------------------------------------------------------

    async def async_start(self) -> None:
        default_average = timedelta(minutes=self.config.get(CONF_AVERAGE, DEFAULT_AVERAGE))
        state = state_from_dict(await self._store.async_load(), default_average)
        self.detector = RunDetector(detector_config(self.config), state)
        self._messages = await async_get_messages(self.hass)

        self._unsubscribers.append(
            async_track_state_change_event(self.hass, [self.power_entity], self._on_power_change)
        )
        # Re-evaluate with the reading as it is now (it may have changed while HA was down).
        self._feed(self.hass.states.get(self.power_entity))

    async def async_stop(self) -> None:
        for unsubscribe in self._unsubscribers:
            unsubscribe()
        self._unsubscribers.clear()
        self._cancel_deadline()
        self._set_ticking(False)
        if self.detector:
            await self._store.async_save(state_to_dict(self.detector.state))

    # -- entity plumbing ---------------------------------------------------------

    @callback
    def async_add_listener(self, update: Callable[[], None]) -> Callable[[], None]:
        self._listeners.append(update)
        return lambda: self._listeners.remove(update)

    @callback
    def _notify(self) -> None:
        for update in list(self._listeners):
            update()

    @property
    def now(self) -> datetime:
        return dt_util.utcnow()

    @callback
    def async_set_average(self, minutes: float) -> None:
        """Manual override from the number entity."""
        assert self.detector
        self.detector.set_average(timedelta(minutes=minutes))
        self._save()
        self._notify()

    # -- events ----------------------------------------------------------------

    @callback
    def _on_power_change(self, event: Event[EventStateChangedData]) -> None:
        self._feed(event.data["new_state"])

    @callback
    def _feed(self, state) -> None:
        assert self.detector
        value: float | None = None
        if state is not None and state.state not in (STATE_UNAVAILABLE, STATE_UNKNOWN):
            try:
                value = float(state.state)
            except ValueError:
                value = None
        before = self._snapshot()
        ended = self.detector.update(value, self.now)
        self._after_change(before, ended)

    @callback
    def _on_deadline(self, now: datetime) -> None:
        self._deadline_unsubscribe = None
        assert self.detector
        before = self._snapshot()
        ended = self.detector.check(now)
        self._after_change(before, ended)

    def _snapshot(self) -> tuple:
        assert self.detector
        state = self.detector.state
        return (state.running, state.low_periods, state.low_counted, state.rearm)

    @callback
    def _after_change(self, before: tuple, ended: Run | None) -> None:
        assert self.detector
        was_running = before[0]
        running = self.detector.state.running
        self._schedule_deadline()
        if running != was_running:
            self._set_ticking(running)
            self._save()
            if running:
                _LOGGER.debug("%s started at %s", self.entry.title, self.detector.state.started_at)
            elif ended:
                _LOGGER.debug("%s ended (%s) after %s", self.entry.title, ended.outcome, ended.duration)
                if ended.outcome in (FINISHED, WATCHDOG):
                    data = {
                        "entry_id": self.entry.entry_id,
                        "name": self.entry.title,
                        "started_at": ended.started_at.isoformat(),
                        "ended_at": ended.ended_at.isoformat(),
                        "duration_minutes": round(ended.duration.total_seconds() / 60, 1),
                        "average_minutes": round(self.detector.state.average.total_seconds() / 60, 1),
                    }
                    self.hass.bus.async_fire(
                        EVENT_RUN_FINISHED if ended.outcome == FINISHED else EVENT_WATCHDOG, data
                    )
                    self._send_notification(ended.outcome, data)
            self._notify()
        elif self._snapshot() != before:
            self._save()  # a low period was counted

    # -- notifications -----------------------------------------------------------

    @callback
    def _send_notification(self, outcome: str, data: dict) -> None:
        services: list[str] = self.config.get(CONF_NOTIFY_SERVICES) or []
        if not services:
            return
        if outcome == FINISHED:
            source = self.config.get(CONF_NOTIFY_MESSAGE) or self._messages["finished"]
        elif self.config.get(CONF_NOTIFY_WATCHDOG, DEFAULT_NOTIFY_WATCHDOG):
            source = self._messages["watchdog"]
        else:
            return
        try:
            message = str(Template(source, self.hass).async_render(data, parse_result=False))
        except TemplateError as error:
            _LOGGER.warning("%s: bad notification message template: %s", self.entry.title, error)
            message = source
        for service in services:
            self.entry.async_create_background_task(
                self.hass,
                self._async_notify(service, {"title": self.entry.title, "message": message}),
                f"{DOMAIN} notify {service}",
            )

    async def _async_notify(self, service: str, payload: dict) -> None:
        try:
            await self.hass.services.async_call("notify", service, payload, blocking=True)
        except (HomeAssistantError, ValueError) as error:
            _LOGGER.warning("%s: could not send notification via notify.%s: %s", self.entry.title, service, error)

    # -- timers ----------------------------------------------------------------

    @callback
    def _schedule_deadline(self) -> None:
        assert self.detector
        self._cancel_deadline()
        deadline = self.detector.next_deadline()
        if deadline is not None:
            self._deadline_unsubscribe = async_track_point_in_utc_time(
                self.hass, self._on_deadline, deadline
            )

    @callback
    def _cancel_deadline(self) -> None:
        if self._deadline_unsubscribe:
            self._deadline_unsubscribe()
            self._deadline_unsubscribe = None

    @callback
    def _set_ticking(self, enabled: bool) -> None:
        if enabled and self._tick_unsubscribe is None:
            self._tick_unsubscribe = async_track_time_interval(self.hass, self._on_tick, TICK)
        elif not enabled and self._tick_unsubscribe is not None:
            self._tick_unsubscribe()
            self._tick_unsubscribe = None

    @callback
    def _on_tick(self, _now: datetime) -> None:
        self._notify()

    @callback
    def _save(self) -> None:
        assert self.detector
        self._store.async_delay_save(lambda: state_to_dict(self.detector.state), 1)
