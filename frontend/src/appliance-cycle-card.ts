import { LitElement, css, html, nothing } from "lit";
import { property, state } from "lit/decorators.js";

interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, any>;
}
interface Hass {
  states: Record<string, HassEntity>;
  entities?: Record<string, { platform?: string }>;
  locale?: { language: string; time_format?: string };
  language: string;
}

interface CardConfig {
  type: string;
  entity: string;
  name?: string;
  icon?: string;
}

const DOMAIN = "appliance_cycle";

/** 42 min · 1 h 05 min */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds / 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return `${h} h ${String(m).padStart(2, "0")} min`;
}

/** 1:02:07 · 12:07 */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

class ApplianceCycleCard extends LitElement {
  @property({ attribute: false }) hass?: Hass;
  @state() private _config?: CardConfig;
  @state() private _now = Date.now();
  private _timer?: number;

  static getConfigForm() {
    return {
      schema: [
        {
          name: "entity",
          required: true,
          selector: { entity: { filter: { integration: DOMAIN, domain: "binary_sensor" } } },
        },
        {
          type: "grid",
          name: "",
          schema: [
            { name: "name", selector: { text: {} } },
            { name: "icon", selector: { icon: {} } },
          ],
        },
      ],
      computeLabel: (s: { name: string }) =>
        ({ entity: "Appliance (Running sensor)", name: "Name", icon: "Icon" })[s.name] ?? s.name,
    };
  }

  static getStubConfig(hass: Hass) {
    const entity = Object.keys(hass.states).find(
      (id) => id.startsWith("binary_sensor.") && hass.entities?.[id]?.platform === DOMAIN,
    );
    return { entity: entity ?? "" };
  }

  setConfig(config: CardConfig) {
    if (!config.entity) throw new Error("Choose the Running sensor of an appliance cycle tracker");
    this._config = config;
  }

  getCardSize() {
    return 2;
  }

  getGridOptions() {
    return { columns: 12, rows: 2, min_columns: 6, min_rows: 2 };
  }

  connectedCallback() {
    super.connectedCallback();
    this._timer = window.setInterval(() => {
      if (this._stateObj?.state === "on") this._now = Date.now();
    }, 1000);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.clearInterval(this._timer);
  }

  private get _stateObj(): HassEntity | undefined {
    return this._config && this.hass?.states[this._config.entity];
  }

  private _time(iso: string): string {
    const lang = this.hass?.locale?.language ?? this.hass?.language ?? "en";
    const hour12 =
      this.hass?.locale?.time_format === "12" ? true : this.hass?.locale?.time_format === "24" ? false : undefined;
    return new Date(iso).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit", hour12 });
  }

  private _moreInfo() {
    this.dispatchEvent(
      new CustomEvent("hass-more-info", {
        detail: { entityId: this._config!.entity },
        bubbles: true,
        composed: true,
      }),
    );
  }

  render() {
    if (!this._config || !this.hass) return nothing;
    const obj = this._stateObj;
    if (!obj) {
      return html`<ha-card><div class="warning">Entity not found: ${this._config.entity}</div></ha-card>`;
    }

    const a = obj.attributes;
    const name =
      this._config.name || (a.friendly_name as string | undefined)?.replace(/\s*Running$/i, "") || obj.entity_id;
    const running = obj.state === "on" && a.started_at;
    const avgSec = (a.average_minutes ?? 0) * 60;
    const icon = this._config.icon || (running ? "mdi:timer-sand" : "mdi:timer-sand-complete");

    if (!running) {
      const last = a.last_run_minutes != null ? formatDuration(a.last_run_minutes * 60) : null;
      return html`
        <ha-card @click=${this._moreInfo}>
          <div class="row">
            <div class="icon"><ha-icon .icon=${icon}></ha-icon></div>
            <div class="info">
              <div class="name">${name}</div>
              <div class="secondary">
                ${obj.state === "unavailable" ? "Unavailable" : "Off"}${last
                  ? html` · last run ${last}${a.last_run_ended_at ? html`, ended ${this._time(a.last_run_ended_at)}` : nothing}`
                  : nothing}
              </div>
            </div>
            <div class="big">
              <div class="value">${formatDuration(avgSec)}</div>
              <div class="label">usual run</div>
            </div>
          </div>
        </ha-card>
      `;
    }

    const elapsed = (this._now - Date.parse(a.started_at)) / 1000;
    const remaining = avgSec - elapsed;
    const over = remaining < 0;
    const pct = avgSec > 0 ? Math.min(100, (elapsed / avgSec) * 100) : 100;

    return html`
      <ha-card @click=${this._moreInfo} class="running ${over ? "over" : ""}">
        <div class="row">
          <div class="icon"><ha-icon .icon=${icon}></ha-icon></div>
          <div class="info">
            <div class="name">${name}</div>
            <div class="secondary">
              Running for <span class="clock">${formatClock(elapsed)}</span> · since ${this._time(a.started_at)}
            </div>
          </div>
          <div class="big">
            ${over
              ? html`<div class="value">+${formatDuration(-remaining)}</div>
                  <div class="label">longer than usual</div>`
              : html`<div class="value">${formatDuration(remaining)}</div>
                  <div class="label">left · ready ${this._time(a.estimated_end)}</div>`}
          </div>
        </div>
        <div
          class="bar"
          role="progressbar"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow=${Math.round(pct)}
        >
          <div class="fill" style="width:${pct}%"></div>
        </div>
      </ha-card>
    `;
  }

  static styles = css`
    ha-card {
      padding: var(--appliance-cycle-padding, 12px 16px);
      cursor: pointer;
      height: 100%;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 10px;
      --accent: var(
        --appliance-cycle-accent,
        var(--state-binary_sensor-running-on-color, var(--primary-color))
      );
      --idle: var(--appliance-cycle-idle-color, var(--state-inactive-color, var(--secondary-text-color)));
    }
    ha-card.over {
      --accent: var(--appliance-cycle-over-color, var(--warning-color, #ffa600));
    }
    .row {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .icon {
      flex: none;
      width: var(--appliance-cycle-icon-size, 40px);
      height: var(--appliance-cycle-icon-size, 40px);
      border-radius: var(--appliance-cycle-icon-radius, 50%);
      display: grid;
      place-items: center;
      color: var(--idle);
      background: color-mix(in srgb, var(--idle) 15%, transparent);
    }
    .running .icon {
      color: var(--accent);
      background: color-mix(in srgb, var(--accent) 18%, transparent);
    }
    .running .icon ha-icon {
      animation: flip 4s ease-in-out infinite;
    }
    .info {
      flex: 1;
      min-width: 0;
    }
    .name {
      font-weight: 500;
      font-size: 14px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .secondary {
      color: var(--secondary-text-color);
      font-size: 12px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .clock {
      font-variant-numeric: tabular-nums;
    }
    .big {
      flex: none;
      text-align: right;
    }
    .value {
      font-size: var(--appliance-cycle-value-size, 20px);
      font-weight: 500;
      font-variant-numeric: tabular-nums;
      line-height: 1.2;
    }
    .running .value {
      color: var(--accent);
    }
    .label {
      color: var(--secondary-text-color);
      font-size: 11px;
    }
    .bar {
      height: var(--appliance-cycle-bar-height, 6px);
      border-radius: var(--appliance-cycle-bar-radius, 3px);
      background: color-mix(in srgb, var(--accent) 15%, transparent);
      overflow: hidden;
    }
    .fill {
      height: 100%;
      border-radius: var(--appliance-cycle-bar-radius, 3px);
      background: var(--accent);
      transition: width 1s linear;
    }
    .warning {
      color: var(--error-color);
    }
    @keyframes flip {
      0%, 80% { transform: rotate(0deg); }
      100% { transform: rotate(180deg); }
    }
    @media (prefers-reduced-motion: reduce) {
      .running .icon ha-icon { animation: none; }
      .fill { transition: none; }
    }
  `;
}

if (!customElements.get("appliance-cycle-card")) {
  customElements.define("appliance-cycle-card", ApplianceCycleCard);
  (window as any).customCards = (window as any).customCards || [];
  (window as any).customCards.push({
    type: "appliance-cycle-card",
    name: "Appliance Cycle Tracker",
    description: "How long an appliance has been running and how long it still needs.",
    preview: true,
  });
}
