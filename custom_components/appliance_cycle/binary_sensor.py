"""Running binary sensor: carries everything the dashboard card needs as attributes."""

from __future__ import annotations

from typing import Any

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import ApplianceCycleConfigEntry
from .entity import ApplianceCycleEntity


def _iso(timestamp):
    return timestamp.isoformat() if timestamp else None


def _minutes(duration):
    return round(duration.total_seconds() / 60, 1) if duration is not None else None


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ApplianceCycleConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    async_add_entities([RunningBinarySensor(entry.runtime_data)])


class RunningBinarySensor(ApplianceCycleEntity, BinarySensorEntity):
    _attr_device_class = BinarySensorDeviceClass.RUNNING

    def __init__(self, timer) -> None:
        super().__init__(timer, "running")

    @property
    def is_on(self) -> bool:
        return self.detector.state.running

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        detector = self.detector
        last = detector.last_run
        return {
            "started_at": _iso(detector.state.started_at),
            "estimated_end": _iso(detector.estimated_end()),
            "average_minutes": _minutes(detector.state.average),
            "last_run_minutes": _minutes(last.duration) if last else None,
            "last_run_ended_at": _iso(last.ended_at) if last else None,
            "runs_recorded": len(detector.state.history),
            "power_entity": self.timer.power_entity,
        }
