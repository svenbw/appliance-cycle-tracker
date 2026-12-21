"""Config + options flow: one entry per appliance."""

from __future__ import annotations

from collections import Counter
from typing import Any

import voluptuous as vol

from homeassistant.components.sensor import SensorDeviceClass
from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.const import CONF_NAME
from homeassistant.core import HomeAssistant, callback
from homeassistant.data_entry_flow import section
from homeassistant.helpers import device_registry as dr, selector
from homeassistant.util import slugify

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
    DEFAULT_NOTIFY_WATCHDOG,
    DEFAULT_RESUME_WINDOW,
    DEFAULT_START_DELAY,
    DEFAULT_START_THRESHOLD,
    DEFAULT_STOP_DELAY,
    DOMAIN,
)
from .timer import async_get_messages

ADVANCED = "advanced"
NOTIFICATIONS = "notifications"
SECTIONS = (ADVANCED, NOTIFICATIONS)
# notify services that are not a device to push to
_NOT_TARGETS = {"send_message", "notify", "persistent_notification"}


def _mobile_app_names(hass: HomeAssistant) -> dict[str, str]:
    """Notify service -> device name as shown in HA, for phones with the companion app."""
    registry = dr.async_get(hass)
    names: dict[str, str] = {}
    for entry in hass.config_entries.async_loaded_entries("mobile_app"):
        # The service is named after the name the app registered with, not after a later rename.
        if not (registered_name := entry.data.get("device_name")):
            continue
        devices = dr.async_entries_for_config_entry(registry, entry.entry_id)
        name = (devices[0].name_by_user or devices[0].name) if devices else None
        names[slugify(f"mobile_app_{registered_name}")] = name or registered_name
    return names


def _notify_options(hass: HomeAssistant, chosen: list[str]) -> list[selector.SelectOptionDict]:
    services = set(hass.services.async_services_for_domain("notify")) - _NOT_TARGETS | set(chosen)
    names = _mobile_app_names(hass)
    labels = {service: names.get(service, service) for service in services}
    count = Counter(labels.values())
    options = [
        selector.SelectOptionDict(value=service, label=label if count[label] == 1 else f"{label} ({service})")
        for service, label in labels.items()
    ]
    return sorted(options, key=lambda option: option["label"].casefold())


def _number_selector(minimum: float, maximum: float, step: float, unit: str | None = None) -> selector.NumberSelector:
    config = selector.NumberSelectorConfig(min=minimum, max=maximum, step=step, mode=selector.NumberSelectorMode.BOX)
    if unit:
        config["unit_of_measurement"] = unit
    return selector.NumberSelector(config)


def _schema(hass: HomeAssistant, config: dict[str, Any], with_name: bool, default_message: str) -> vol.Schema:
    fields: dict[Any, Any] = {}
    if with_name:
        fields[vol.Required(CONF_NAME, default=config.get(CONF_NAME, ""))] = selector.TextSelector()
    fields[vol.Required(CONF_POWER_ENTITY, default=config.get(CONF_POWER_ENTITY, vol.UNDEFINED))] = (
        selector.EntitySelector(
            selector.EntitySelectorConfig(
                domain="sensor",
                device_class=[SensorDeviceClass.POWER, SensorDeviceClass.CURRENT],
            )
        )
    )
    fields[
        vol.Required(CONF_START_THRESHOLD, default=config.get(CONF_START_THRESHOLD, DEFAULT_START_THRESHOLD))
    ] = _number_selector(0, 100000, 0.01)
    if with_name:  # afterwards the "Average duration" entity is the place to change it
        fields[vol.Required(CONF_AVERAGE, default=config.get(CONF_AVERAGE, DEFAULT_AVERAGE))] = _number_selector(
            1, 1440, 1, "min"
        )
    stop_threshold = config.get(CONF_STOP_THRESHOLD)
    fields[vol.Required(ADVANCED)] = section(
        vol.Schema(
            {
                vol.Optional(
                    CONF_STOP_THRESHOLD,
                    description={"suggested_value": stop_threshold} if stop_threshold not in (None, "") else {},
                ): _number_selector(0, 100000, 0.01),
                vol.Required(
                    CONF_START_DELAY, default=config.get(CONF_START_DELAY, DEFAULT_START_DELAY)
                ): _number_selector(0, 3600, 1, "s"),
                vol.Required(
                    CONF_STOP_DELAY, default=config.get(CONF_STOP_DELAY, DEFAULT_STOP_DELAY)
                ): _number_selector(0, 7200, 1, "s"),
                vol.Required(
                    CONF_DEAD_ZONE, default=config.get(CONF_DEAD_ZONE, DEFAULT_DEAD_ZONE)
                ): _number_selector(0, 240, 1, "min"),
                vol.Required(
                    CONF_STOP_COUNT, default=config.get(CONF_STOP_COUNT, DEFAULT_STOP_COUNT)
                ): _number_selector(1, 10, 1),
                vol.Required(
                    CONF_RESUME_WINDOW, default=config.get(CONF_RESUME_WINDOW, DEFAULT_RESUME_WINDOW)
                ): _number_selector(0, 240, 1, "min"),
                vol.Required(CONF_MAX_RUN, default=config.get(CONF_MAX_RUN, DEFAULT_MAX_RUN)): _number_selector(
                    0, 1440, 1, "min"
                ),
                vol.Required(CONF_MIN_RUN, default=config.get(CONF_MIN_RUN, DEFAULT_MIN_RUN)): _number_selector(
                    0, 600, 1, "min"
                ),
                vol.Required(
                    CONF_LEARN_WEIGHT, default=config.get(CONF_LEARN_WEIGHT, DEFAULT_LEARN_WEIGHT)
                ): selector.NumberSelector(
                    selector.NumberSelectorConfig(
                        min=0, max=100, step=5, unit_of_measurement="%",
                        mode=selector.NumberSelectorMode.SLIDER,
                    )
                ),
            }
        ),
        {"collapsed": True},
    )
    chosen = list(config.get(CONF_NOTIFY_SERVICES, []))
    # No default on the section itself: the frontend would use it instead of the fields' own defaults.
    fields[vol.Optional(NOTIFICATIONS)] = section(
        vol.Schema(
            {
                vol.Optional(CONF_NOTIFY_SERVICES, default=chosen): selector.SelectSelector(
                    selector.SelectSelectorConfig(
                        options=_notify_options(hass, chosen),
                        multiple=True,
                        custom_value=True,
                        mode=selector.SelectSelectorMode.DROPDOWN,
                    )
                ),
                vol.Optional(
                    CONF_NOTIFY_MESSAGE, default=config.get(CONF_NOTIFY_MESSAGE, default_message)
                ): selector.TextSelector(selector.TextSelectorConfig(multiline=True)),
                vol.Optional(
                    CONF_NOTIFY_WATCHDOG, default=config.get(CONF_NOTIFY_WATCHDOG, DEFAULT_NOTIFY_WATCHDOG)
                ): selector.BooleanSelector(),
            }
        ),
        {"collapsed": not chosen},
    )
    return vol.Schema(fields)


def _flatten(user_input: dict[str, Any]) -> dict[str, Any]:
    data = {key: value for key, value in user_input.items() if key not in SECTIONS}
    for name in SECTIONS:
        data.update(user_input.get(name, {}))
    data[CONF_NOTIFY_SERVICES] = [
        service.strip().removeprefix("notify.") for service in data.get(CONF_NOTIFY_SERVICES, []) if service.strip()
    ]
    if data.get(CONF_STOP_THRESHOLD) in ("", None):
        data.pop(CONF_STOP_THRESHOLD, None)
    return data


def _validate(data: dict[str, Any]) -> dict[str, str]:
    stop_threshold = data.get(CONF_STOP_THRESHOLD)
    if stop_threshold is not None and stop_threshold > data[CONF_START_THRESHOLD]:
        return {ADVANCED: "stop_above_start"}
    max_run = data.get(CONF_MAX_RUN) or 0
    if max_run and max_run <= (data.get(CONF_DEAD_ZONE) or 0):
        return {ADVANCED: "max_run_in_dead_zone"}
    if data[CONF_NOTIFY_SERVICES] and not (data.get(CONF_NOTIFY_MESSAGE) or "").strip():
        return {NOTIFICATIONS: "message_required"}
    return {}


class ApplianceCycleConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            data = _flatten(user_input)
            errors = _validate(data)
            if not errors:
                await self.async_set_unique_id(data[CONF_POWER_ENTITY])
                self._abort_if_unique_id_configured()
                name = data.pop(CONF_NAME)
                return self.async_create_entry(title=name, data=data)
        return self.async_show_form(
            step_id="user",
            data_schema=_schema(
                self.hass,
                _flatten(user_input) if user_input else {},
                True,
                (await async_get_messages(self.hass))["finished"],
            ),
            errors=errors,
        )

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return ApplianceCycleOptionsFlow()


class ApplianceCycleOptionsFlow(OptionsFlow):
    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        config = {**self.config_entry.data, **self.config_entry.options}
        if user_input is not None:
            data = {CONF_AVERAGE: config.get(CONF_AVERAGE, DEFAULT_AVERAGE), **_flatten(user_input)}
            errors = _validate(data)
            if not errors:
                return self.async_create_entry(data=data)
        return self.async_show_form(
            step_id="init",
            data_schema=_schema(self.hass, config, False, (await async_get_messages(self.hass))["finished"]),
            errors=errors,
        )
