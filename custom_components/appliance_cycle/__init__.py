"""Appliance Cycle Tracker: how long has an appliance been running, and how long is left."""

from __future__ import annotations

from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.storage import Store
from homeassistant.helpers.typing import ConfigType

from .const import CARD_FILE, DOMAIN, STATIC_URL, STORAGE_VERSION
from .timer import ApplianceCycle

PLATFORMS = [Platform.BINARY_SENSOR, Platform.NUMBER, Platform.SENSOR]
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)
WWW_DIR = Path(__file__).parent / "www"

type ApplianceCycleConfigEntry = ConfigEntry[ApplianceCycle]


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Serve the dashboard card and load it on every dashboard (no manual resource needed)."""
    await hass.http.async_register_static_paths(
        [StaticPathConfig(STATIC_URL, str(WWW_DIR), cache_headers=False)]
    )
    card_modified_time = await hass.async_add_executor_job(_card_modified_time)
    add_extra_js_url(hass, f"{STATIC_URL}/{CARD_FILE}?v={card_modified_time}")
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ApplianceCycleConfigEntry) -> bool:
    timer = ApplianceCycle(hass, entry)
    await timer.async_start()
    entry.runtime_data = timer
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    entry.async_on_unload(entry.add_update_listener(_async_update_listener))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ApplianceCycleConfigEntry) -> bool:
    unloaded = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unloaded:
        await entry.runtime_data.async_stop()
    return unloaded


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await Store(hass, STORAGE_VERSION, f"{DOMAIN}.{entry.entry_id}").async_remove()


async def _async_update_listener(hass: HomeAssistant, entry: ApplianceCycleConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)


def _card_modified_time() -> int:
    try:
        return int((WWW_DIR / CARD_FILE).stat().st_mtime)
    except OSError:
        return 0
