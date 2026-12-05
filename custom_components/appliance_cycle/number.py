"""Average run length: set it yourself, and every finished run nudges it."""

from __future__ import annotations

from homeassistant.components.number import NumberDeviceClass, NumberEntity, NumberMode
from homeassistant.const import EntityCategory, UnitOfTime
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from . import ApplianceCycleConfigEntry
from .entity import ApplianceCycleEntity


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ApplianceCycleConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    async_add_entities([AverageDurationNumber(entry.runtime_data)])


class AverageDurationNumber(ApplianceCycleEntity, NumberEntity):
    _attr_device_class = NumberDeviceClass.DURATION
    _attr_native_unit_of_measurement = UnitOfTime.MINUTES
    _attr_native_min_value = 1
    _attr_native_max_value = 24 * 60
    _attr_native_step = 1
    _attr_mode = NumberMode.BOX
    _attr_entity_category = EntityCategory.CONFIG

    def __init__(self, timer) -> None:
        super().__init__(timer, "average_duration")

    @property
    def native_value(self) -> float:
        return round(self.detector.state.average.total_seconds() / 60)

    async def async_set_native_value(self, value: float) -> None:
        self.timer.async_set_average(value)
