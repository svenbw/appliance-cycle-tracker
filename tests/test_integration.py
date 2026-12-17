"""End-to-end tests with a real (test) Home Assistant instance.

Requires: pip install pytest-homeassistant-custom-component
"""

from datetime import timedelta

import pytest
import voluptuous as vol

from homeassistant.config_entries import ConfigEntryState
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.util import dt as dt_util

pytest.importorskip("pytest_homeassistant_custom_component")

from pytest_homeassistant_custom_component.common import (  # noqa: E402
    MockConfigEntry,
    async_capture_events,
    async_fire_time_changed,
    async_mock_service,
)

from custom_components.appliance_cycle.const import DOMAIN, EVENT_RUN_FINISHED  # noqa: E402

POWER = "sensor.washer_power"


@pytest.fixture(autouse=True)
def auto_enable(enable_custom_integrations):
    yield


async def _setup(hass: HomeAssistant, notifications: dict | None = None, **advanced):
    hass.states.async_set(POWER, "0.5", {"device_class": "power", "unit_of_measurement": "W"})
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    assert result["type"] is FlowResultType.FORM
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {
            "name": "Washer",
            "power_entity": POWER,
            "start_threshold": 10,
            "average": 60,
            "advanced": {"start_delay": 30, "stop_delay": 180, "min_run": 5, "learn_weight": 50, **advanced},
            **({"notifications": notifications} if notifications is not None else {}),
        },
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    return result["result"]


async def _advance(hass, freezer, delta):
    freezer.tick(delta)
    async_fire_time_changed(hass)
    await hass.async_block_till_done()


async def test_full_cycle(hass: HomeAssistant, freezer):
    events = async_capture_events(hass, EVENT_RUN_FINISHED)
    entry = await _setup(hass)
    assert entry.title == "Washer"
    assert hass.states.get("binary_sensor.washer_running").state == "off"
    assert hass.states.get("number.washer_average_run_length").state == "60"

    start = dt_util.utcnow()
    hass.states.async_set(POWER, "1800")
    await hass.async_block_till_done()
    assert hass.states.get("binary_sensor.washer_running").state == "off"  # start delay

    await _advance(hass, freezer, timedelta(seconds=31))
    running = hass.states.get("binary_sensor.washer_running")
    assert running.state == "on"
    assert dt_util.parse_datetime(running.attributes["started_at"]) == start
    assert dt_util.parse_datetime(hass.states.get("sensor.washer_estimated_end").state) == start.replace(microsecond=0) + timedelta(
        minutes=60
    )

    await _advance(hass, freezer, timedelta(minutes=45))
    assert float(hass.states.get("sensor.washer_time_remaining").state) == pytest.approx(15, abs=0.6)

    # Short pause between phases: keeps running.
    hass.states.async_set(POWER, "2")
    await hass.async_block_till_done()
    await _advance(hass, freezer, timedelta(minutes=1))
    hass.states.async_set(POWER, "500")
    await hass.async_block_till_done()
    await _advance(hass, freezer, timedelta(minutes=34))
    assert hass.states.get("binary_sensor.washer_running").state == "on"

    # Real end at ~80 min.
    hass.states.async_set(POWER, "1")
    await hass.async_block_till_done()
    await _advance(hass, freezer, timedelta(minutes=3, seconds=1))
    assert hass.states.get("binary_sensor.washer_running").state == "off"

    assert len(events) == 1
    duration = events[0].data["duration_minutes"]
    assert duration == pytest.approx(80.5, abs=0.2)
    # 50% learning: 60 + 0.5 * (80.5 - 60)
    assert float(hass.states.get("number.washer_average_run_length").state) == pytest.approx(70, abs=1)
    assert float(hass.states.get("sensor.washer_last_run_length").state) == pytest.approx(duration, abs=0.1)


async def test_manual_average_and_restart_mid_run(hass: HomeAssistant, freezer):
    entry = await _setup(hass)
    await hass.services.async_call(
        "number", "set_value", {"entity_id": "number.washer_average_run_length", "value": 120}, blocking=True
    )
    assert hass.states.get("binary_sensor.washer_running").attributes["average_minutes"] == 120

    hass.states.async_set(POWER, "1800")
    await hass.async_block_till_done()
    await _advance(hass, freezer, timedelta(minutes=1))
    started = hass.states.get("binary_sensor.washer_running").attributes["started_at"]

    # Reload (as on a restart): the run and the manual average survive.
    assert await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    running = hass.states.get("binary_sensor.washer_running")
    assert running.state == "on"
    assert running.attributes["started_at"] == started
    assert running.attributes["average_minutes"] == 120


async def test_watchdog_event(hass: HomeAssistant, freezer):
    events = async_capture_events(hass, "appliance_cycle_watchdog")
    await _setup(hass, max_run=30)
    hass.states.async_set(POWER, "1800")
    await hass.async_block_till_done()
    await _advance(hass, freezer, timedelta(minutes=1))
    assert hass.states.get("binary_sensor.washer_running").state == "on"
    await _advance(hass, freezer, timedelta(minutes=30))
    assert hass.states.get("binary_sensor.washer_running").state == "off"
    assert len(events) == 1
    assert hass.states.get("number.washer_average_run_length").state == "60"


async def test_card_is_served(hass: HomeAssistant, hass_client):
    await _setup(hass)
    client = await hass_client()
    response = await client.get("/appliance_cycle_static/appliance-cycle-card.js")
    assert response.status == 200
    assert "appliance-cycle-card" in await response.text()


async def test_stop_above_start_rejected(hass: HomeAssistant):
    hass.states.async_set(POWER, "0", {"device_class": "power"})
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {
            "name": "Washer",
            "power_entity": POWER,
            "start_threshold": 10,
            "average": 60,
            "advanced": {"stop_threshold": 20, "start_delay": 0, "stop_delay": 0, "min_run": 0, "learn_weight": 0},
        },
    )
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"advanced": "stop_above_start"}


async def test_options_flow(hass: HomeAssistant):
    entry = await _setup(hass)
    result = await hass.config_entries.options.async_init(entry.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"],
        {
            "power_entity": POWER,
            "start_threshold": 50,
            "advanced": {"start_delay": 10, "stop_delay": 60, "min_run": 1, "learn_weight": 0},
        },
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    assert entry.runtime_data.detector.config.start_threshold == 50
    assert entry.runtime_data.detector.config.learn_weight == 0


async def _run(hass, freezer, minutes):
    hass.states.async_set(POWER, "1800")
    await hass.async_block_till_done()
    await _advance(hass, freezer, timedelta(minutes=minutes))
    hass.states.async_set(POWER, "1")
    await hass.async_block_till_done()
    await _advance(hass, freezer, timedelta(minutes=3, seconds=1))


async def test_notification_when_done(hass: HomeAssistant, freezer):
    calls = async_mock_service(hass, "notify", "mobile_app_phone")
    await _setup(
        hass,
        notifications={
            "notify_services": ["notify.mobile_app_phone"],
            "notify_message": "{{ name }} took {{ duration_minutes | round | int }} min",
        },
    )
    await _run(hass, freezer, 40)
    assert len(calls) == 1
    assert calls[0].data == {"title": "Washer", "message": "Washer took 40 min"}


async def test_no_notification_without_services(hass: HomeAssistant, freezer):
    calls = async_mock_service(hass, "notify", "mobile_app_phone")
    await _setup(hass)
    await _run(hass, freezer, 40)
    assert calls == []


async def test_missing_notify_service_does_not_break(hass: HomeAssistant, freezer):
    events = async_capture_events(hass, EVENT_RUN_FINISHED)
    await _setup(hass, notifications={"notify_services": ["mobile_app_gone"], "notify_message": "done"})
    await _run(hass, freezer, 40)
    assert len(events) == 1


async def test_watchdog_notification(hass: HomeAssistant, freezer):
    calls = async_mock_service(hass, "notify", "mobile_app_phone")
    await _setup(hass, notifications={"notify_services": ["mobile_app_phone"], "notify_watchdog": True}, max_run=30)
    hass.states.async_set(POWER, "1800")
    await hass.async_block_till_done()
    await _advance(hass, freezer, timedelta(minutes=1))
    await _advance(hass, freezer, timedelta(minutes=30))
    assert len(calls) == 1
    assert "no end detected" in calls[0].data["message"]


async def test_watchdog_notification_off(hass: HomeAssistant, freezer):
    calls = async_mock_service(hass, "notify", "mobile_app_phone")
    await _setup(hass, notifications={"notify_services": ["mobile_app_phone"], "notify_watchdog": False}, max_run=30)
    hass.states.async_set(POWER, "1800")
    await hass.async_block_till_done()
    await _advance(hass, freezer, timedelta(minutes=1))
    await _advance(hass, freezer, timedelta(minutes=30))
    assert calls == []


async def test_empty_message_rejected(hass: HomeAssistant):
    hass.states.async_set(POWER, "0", {"device_class": "power"})
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    result = await hass.config_entries.flow.async_configure(
        result["flow_id"],
        {
            "name": "Washer",
            "power_entity": POWER,
            "start_threshold": 10,
            "average": 60,
            "advanced": {"start_delay": 0, "stop_delay": 0, "min_run": 0, "learn_weight": 0},
            "notifications": {"notify_services": ["mobile_app_phone"], "notify_message": " "},
        },
    )
    assert result["type"] is FlowResultType.FORM
    assert result["errors"] == {"notifications": "message_required"}


async def test_options_flow_sets_notifications(hass: HomeAssistant):
    entry = await _setup(hass)
    result = await hass.config_entries.options.async_init(entry.entry_id)
    result = await hass.config_entries.options.async_configure(
        result["flow_id"],
        {
            "power_entity": POWER,
            "start_threshold": 10,
            "advanced": {"start_delay": 30, "stop_delay": 180, "min_run": 5, "learn_weight": 50},
            "notifications": {"notify_services": ["mobile_app_phone"], "notify_message": "done"},
        },
    )
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    assert entry.runtime_data.config["notify_services"] == ["mobile_app_phone"]


def _notify_form(result) -> tuple[object, dict]:
    """The notifications section's key, and its fields by name -> (key, selector)."""
    key, form = next((k, v) for k, v in result["data_schema"].schema.items() if k == "notifications")
    return key, {str(k): (k, v) for k, v in form.schema.schema.items()}


async def test_options_flow_shows_saved_services(hass: HomeAssistant):
    entry = await _setup(hass, notifications={"notify_services": ["mobile_app_phone"], "notify_message": "done"})
    result = await hass.config_entries.options.async_init(entry.entry_id)
    key, fields = _notify_form(result)
    # A default on the section makes the frontend ignore the defaults of the fields in it.
    assert key.default is vol.UNDEFINED
    assert fields["notify_services"][0].default() == ["mobile_app_phone"]
    assert fields["notify_message"][0].default() == "done"


async def test_notify_options_use_device_names(hass: HomeAssistant):
    registry = dr.async_get(hass)
    for registered, renamed in (("Pixel 9", "Sven's phone"), ("Pixel 8a", None), ("Tab A", "Tablet"), ("Tab B", "Tablet")):
        app = MockConfigEntry(domain="mobile_app", data={"device_name": registered}, state=ConfigEntryState.LOADED)
        app.add_to_hass(hass)
        device = registry.async_get_or_create(
            config_entry_id=app.entry_id, identifiers={("mobile_app", registered)}, name=registered
        )
        registry.async_update_device(device.id, name_by_user=renamed)
    for service in ("mobile_app_pixel_9", "mobile_app_pixel_8a", "mobile_app_tab_a", "mobile_app_tab_b", "telegram"):
        async_mock_service(hass, "notify", service)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": "user"})
    _, fields = _notify_form(result)
    assert fields["notify_services"][1].config["options"] == [
        {"value": "mobile_app_pixel_8a", "label": "Pixel 8a"},
        {"value": "mobile_app_pixel_9", "label": "Sven's phone"},
        {"value": "mobile_app_tab_a", "label": "Tablet (mobile_app_tab_a)"},
        {"value": "mobile_app_tab_b", "label": "Tablet (mobile_app_tab_b)"},
        {"value": "telegram", "label": "telegram"},
    ]
    for app in hass.config_entries.async_entries("mobile_app"):  # never really set up, so don't unload them
        app.mock_state(hass, ConfigEntryState.NOT_LOADED)


async def test_connected_to_power_device(hass: HomeAssistant):
    """The appliance hangs under the device of its power sensor, and follows a change of sensor."""
    devices = dr.async_get(hass)
    plug_entry = MockConfigEntry(domain="plug")
    plug_entry.add_to_hass(hass)
    plugs = {}
    for name in ("washer", "other"):
        plugs[name] = devices.async_get_or_create(config_entry_id=plug_entry.entry_id, identifiers={("plug", name)})
        er.async_get(hass).async_get_or_create(
            "sensor", "plug", name, suggested_object_id=f"{name}_power", device_id=plugs[name].id, config_entry=plug_entry
        )
    if hasattr(devices, "async_get_or_create_child"):  # sub-devices: HA 2026.8 and later
        socket = devices.async_get_or_create_child(
            config_entry_id=plug_entry.entry_id, identifiers={("plug", "socket")}, parent_device_id=plugs["other"].id
        )
        er.async_get(hass).async_update_entity("sensor.other_power", device_id=socket.id)

    entry = await _setup(hass)

    def via_device_id():
        return dr.async_entries_for_config_entry(devices, entry.entry_id)[0].via_device_id

    assert via_device_id() == plugs["washer"].id

    for power_entity, expected in (("sensor.other_power", plugs["other"].id), ("sensor.template_power", None)):
        hass.config_entries.async_update_entry(entry, options={**entry.data, "power_entity": power_entity})
        await hass.async_block_till_done()
        assert via_device_id() == expected


async def test_translations_load(hass: HomeAssistant):
    """The card and the notifications read their texts from the integration's translations."""
    from homeassistant.helpers.translation import async_get_translations

    from custom_components.appliance_cycle.timer import async_get_messages

    await _setup(hass)
    card = await async_get_translations(hass, "en", "card", [DOMAIN])
    assert card[f"component.{DOMAIN}.card.running_for"] == "Running for {time}"
    assert card[f"component.{DOMAIN}.card.editor.show_bar"] == "Progress bar"
    messages = await async_get_messages(hass)
    assert "is done after" in messages["finished"]
    assert "no end detected" in messages["watchdog"]
