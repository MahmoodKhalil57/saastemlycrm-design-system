import { html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { LightElement } from "../../base/light-element.ts";
import { m } from "../../../lib/i18n/index.ts";
import type { ConnectStep, Connector } from "../../../lib/base/connectors.ts";
import "../../primitives/actions/button.ts";
import "../../primitives/feedback/alert.ts";
import "../../primitives/feedback/loading.ts";
import "../../primitives/layout/flex.ts";
import "../../primitives/typography/text.ts";

export type ConnectionPhase = "checking" | "unavailable" | "off" | "waiting" | "on" | "error";

const reason = (e: unknown) => (e instanceof Error ? e.message : typeof e === "string" ? e : String(e));

@customElement("ui-connection")
export class UiConnection extends LightElement {
  @property() label = "";
  @property({ attribute: false }) connector?: Connector;

  @state() private phase: ConnectionPhase = "checking";
  @state() private account = "";
  @state() private step?: ConnectStep;
  @state() private problem = "";
  @state() private copied = false;

  connectedCallback() {
    super.connectedCallback();
    void this.refresh();
  }

  protected updated(changed: Map<string, unknown>) {
    if (changed.has("connector") && changed.get("connector") !== undefined) void this.refresh();
  }

  async refresh() {
    if (!this.connector) {
      this.phase = "unavailable";
      return;
    }
    this.phase = "checking";
    try {
      const s = await this.connector.status();
      this.account = s.account ?? "";
      this.phase = s.connected ? "on" : "off";
    } catch (e) {
      this.fail(e);
    }
  }

  private fail(e: unknown) {
    this.problem = reason(e);
    this.step = undefined;
    this.phase = "error";
  }

  private async connect() {
    if (!this.connector) return;
    this.problem = "";
    this.copied = false;
    this.step = undefined;
    this.phase = "waiting";
    try {
      const s = await this.connector.connect((step) => {
        this.step = step;
      });
      this.step = undefined;
      this.account = s.account ?? "";
      this.phase = s.connected ? "on" : "off";
      this.dispatchEvent(new CustomEvent("ui-change", { detail: { connected: s.connected }, bubbles: true }));
    } catch (e) {
      this.fail(e);
    }
  }

  private async disconnect() {
    if (!this.connector?.disconnect) return;
    try {
      await this.connector.disconnect();
      this.account = "";
      this.phase = "off";
      this.dispatchEvent(new CustomEvent("ui-change", { detail: { connected: false }, bubbles: true }));
    } catch (e) {
      this.fail(e);
    }
  }

  private async copy(code: string) {
    this.copied = await navigator.clipboard.writeText(code).then(
      () => true,
      () => false,
    );
  }

  private _open(step: ConnectStep, label: string) {
    return step.open
      ? html`<ui-button variant="tonal" @click=${() => step.open!()}>${label}</ui-button>`
      : html`<ui-button variant="tonal" .href=${step.url} target="_blank">${label}</ui-button>`;
  }

  private _waiting() {
    const step = this.step;
    const waiting = html`<ui-flex align="center" gap="2">
      <ui-loading size="sm"></ui-loading>
      <ui-text variant="body-sm" color="muted">${m.connection_waiting()}</ui-text>
    </ui-flex>`;
    if (!step) return waiting;
    if (step.kind === "code")
      return html`<ui-flex direction="col" gap="3">
        <ui-text variant="body-md">${m.connection_enter_code({ name: this.label })}</ui-text>
        <ui-text variant="headline-md" class="font-mono tracking-widest" aria-live="polite">${step.code}</ui-text>
        <ui-flex gap="2" wrap>
          ${this._open(step, m.connection_open({ name: this.label }))}
          <ui-button variant="text" @click=${() => void this.copy(step.code)}
            >${this.copied ? m.connection_code_copied() : m.connection_copy_code()}</ui-button
          >
        </ui-flex>
        ${waiting}
      </ui-flex>`;
    return html`<ui-flex direction="col" gap="3">
      <ui-text variant="body-md">${m.connection_finish_in_browser({ name: this.label })}</ui-text>
      <ui-flex gap="2" wrap>${this._open(step, m.connection_open_again())}</ui-flex>
      ${waiting}
    </ui-flex>`;
  }

  private _body() {
    switch (this.phase) {
      case "checking":
        return html`<ui-loading size="sm" .label=${m.connection_checking()}></ui-loading>`;
      case "unavailable":
        return html`<ui-text variant="body-sm" color="muted"
          >${m.connection_desktop_only({ name: this.label })}</ui-text
        >`;
      case "off":
        return html`<ui-flex direction="col" gap="2" align="start">
          <ui-text variant="body-sm" color="muted">${m.connection_not_connected()}</ui-text>
          <ui-button color="primary" @click=${() => void this.connect()}
            >${m.connection_connect({ name: this.label })}</ui-button
          >
        </ui-flex>`;
      case "waiting":
        return this._waiting();
      case "on":
        return html`<ui-flex direction="col" gap="2" align="start">
          <ui-text variant="body-md">${m.connection_connected_as({ account: this.account })}</ui-text>
          ${
            this.connector?.disconnect
              ? html`<ui-button variant="outlined" @click=${() => void this.disconnect()}
                  >${m.connection_disconnect()}</ui-button
                >`
              : nothing
          }
        </ui-flex>`;
      case "error":
        return html`<ui-flex direction="col" gap="2" align="start">
          <ui-alert tone="error" .description=${this.problem}></ui-alert>
          <ui-button @click=${() => void this.connect()}>${m.connection_try_again()}</ui-button>
        </ui-flex>`;
    }
  }

  render() {
    return this._body();
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ui-connection": UiConnection;
  }
}
