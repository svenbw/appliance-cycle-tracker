"""Base entity: one device per appliance, updates pushed by ApplianceCycle."""

from __future__ import annotations

from homeassistant.helpers.device_registry import DeviceInfo
from homeassistant.helpers.entity import Entity

from .const import DOMAIN
from .timer import ApplianceCycle


class ApplianceCycleEntity(Entity):
    _attr_has_entity_name = True
    _attr_should_poll = False

    def __init__(self, timer: ApplianceCycle, key: str) -> None:
        self.timer = timer
        self._attr_translation_key = key
        self._attr_unique_id = f"{timer.entry.entry_id}_{key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, timer.entry.entry_id)},
            name=timer.entry.title,
        )

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(self.timer.async_add_listener(self.async_write_ha_state))

    @property
    def detector(self):
        assert self.timer.detector
        return self.timer.detector
