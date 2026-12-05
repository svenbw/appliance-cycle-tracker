"""Timestamp, duration and progress sensors (for automations and other cards)."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.const import PERCENTAGE, UnitOfTime
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import ApplianceCycleConfigEntry
from .detector import RunDetector
from .entity import ApplianceCycleEntity


def _minutes(duration):
    return round(duration.total_seconds() / 60, 1) if duration is not None else None


@dataclass(frozen=True, kw_only=True)
class TimerSensorDescription(SensorEntityDescription):
    value: Callable[[RunDetector, datetime], object]


SENSORS = (
    TimerSensorDescription(
        key="started_at",
        device_class=SensorDeviceClass.TIMESTAMP,
        value=lambda detector, now: detector.state.started_at,
    ),
    TimerSensorDescription(
        key="estimated_end",
        device_class=SensorDeviceClass.TIMESTAMP,
        value=lambda detector, now: detector.estimated_end(),
    ),
    TimerSensorDescription(
        key="elapsed",
        device_class=SensorDeviceClass.DURATION,
        native_unit_of_measurement=UnitOfTime.MINUTES,
        suggested_display_precision=0,
        value=lambda detector, now: _minutes(detector.elapsed(now)),
    ),
    TimerSensorDescription(
        key="remaining",
        device_class=SensorDeviceClass.DURATION,
        native_unit_of_measurement=UnitOfTime.MINUTES,
        suggested_display_precision=0,
        value=lambda detector, now: _minutes(detector.remaining(now)),
    ),
    TimerSensorDescription(
        key="progress",
        native_unit_of_measurement=PERCENTAGE,
        suggested_display_precision=0,
        value=lambda detector, now: detector.progress(now),
    ),
    TimerSensorDescription(
        key="last_run",
        device_class=SensorDeviceClass.DURATION,
        native_unit_of_measurement=UnitOfTime.MINUTES,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=0,
        value=lambda detector, now: _minutes(detector.last_run.duration) if detector.last_run else None,
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ApplianceCycleConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    async_add_entities(TimerSensor(entry.runtime_data, description) for description in SENSORS)


class TimerSensor(ApplianceCycleEntity, SensorEntity):
    entity_description: TimerSensorDescription

    def __init__(self, timer, description: TimerSensorDescription) -> None:
        super().__init__(timer, description.key)
        self.entity_description = description

    @property
    def native_value(self):
        return self.entity_description.value(self.detector, self.timer.now)
