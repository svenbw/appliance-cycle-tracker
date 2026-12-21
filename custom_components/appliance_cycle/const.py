"""Constants for Appliance Cycle Tracker."""

DOMAIN = "appliance_cycle"

CONF_POWER_ENTITY = "power_entity"
CONF_START_THRESHOLD = "start_threshold"
CONF_STOP_THRESHOLD = "stop_threshold"
CONF_START_DELAY = "start_delay"  # seconds
CONF_STOP_DELAY = "stop_delay"  # seconds
CONF_MIN_RUN = "min_run"  # minutes
CONF_AVERAGE = "average"  # minutes, starting value for the average
CONF_LEARN_WEIGHT = "learn_weight"  # percent
CONF_DEAD_ZONE = "dead_zone"  # minutes
CONF_STOP_COUNT = "stop_count"
CONF_MAX_RUN = "max_run"  # minutes, 0 = off
CONF_RESUME_WINDOW = "resume_window"  # minutes, 0 = off
CONF_NOTIFY_SERVICES = "notify_services"  # notify.<service> names, without the domain
CONF_NOTIFY_MESSAGE = "notify_message"  # template
CONF_NOTIFY_WATCHDOG = "notify_watchdog"

DEFAULT_START_THRESHOLD = 10.0
DEFAULT_START_DELAY = 30
DEFAULT_STOP_DELAY = 180  # washing machines idle between phases
DEFAULT_MIN_RUN = 5
DEFAULT_AVERAGE = 90
DEFAULT_LEARN_WEIGHT = 30
DEFAULT_DEAD_ZONE = 0
DEFAULT_STOP_COUNT = 1
DEFAULT_MAX_RUN = 0
DEFAULT_RESUME_WINDOW = 0
DEFAULT_NOTIFY_MESSAGE = "{{ name }} is done after {{ duration_minutes | round | int }} minutes."
DEFAULT_NOTIFY_WATCHDOG = True

WATCHDOG_MESSAGE = "{{ name }}: no end detected after {{ duration_minutes | round | int }} minutes, stopped timing."

STORAGE_VERSION = 1
STATIC_URL = "/appliance_cycle_static"
CARD_FILE = "appliance-cycle-card.js"

EVENT_RUN_FINISHED = f"{DOMAIN}_run_finished"
EVENT_WATCHDOG = f"{DOMAIN}_watchdog"
