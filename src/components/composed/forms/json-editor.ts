import { html, nothing, type TemplateResult } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { m } from "../../../lib/i18n/index.ts";
import { rcva } from "../../../lib/base/variants.ts";
import { LightElement } from "../../base/light-element.ts";
import { stack } from "../../../styles/algebra.ts";
import "../../primitives/forms/text-input.ts";
import "../../primitives/forms/switch.ts";
import "../../primitives/forms/textarea.ts";
import "../../primitives/actions/button.ts";
import "../../primitives/actions/icon-button.ts";
import "../../primitives/data/tag.ts";

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

export const jsonEditor = rcva(`${stack} w-full min-w-0 gap-3`);
export const jsonEditorGroup = rcva(`${stack} min-w-0 gap-3`, {
  variants: { nested: { true: "border-s-2 border-outline-variant ps-2 sm:ps-3", false: "" } },
});
export const jsonEditorRow = rcva(`${stack} min-w-0 gap-1`);
export const jsonEditorKey = rcva("min-w-0 text-label-lg text-on-surface [overflow-wrap:anywhere]");
export const jsonEditorItem = rcva("flex items-start gap-2 [&>:first-child]:min-w-0 [&>:first-child]:grow");
export const jsonEditorChip = rcva(
  "flex min-w-0 flex-wrap items-center gap-2 [&>span]:min-w-0 [&>span]:[overflow-wrap:anywhere]",
);
export const jsonEditorBar = rcva("flex flex-wrap items-center justify-between gap-2");

const isObj = (v: unknown): v is Record<string, Json> => !!v && typeof v === "object" && !Array.isArray(v);
const only = (v: Record<string, Json>, ...keys: string[]) => Object.keys(v).every((k) => keys.includes(k));
const CODE = /^#[\w$-]+(\.[\w$-]+)+$/;

export const humanize = (key: string): string => {
  const words = key
    .replace(/^\$/, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  return words ? words[0]!.toUpperCase() + words.slice(1) : key;
};

export const codeName = (ref: string): string => {
  const parts = ref.replace(/^#/, "").split(".");
  return humanize(parts.at(-1) ?? ref);
};

export const blank = (like: Json | undefined): Json =>
  typeof like === "number"
    ? 0
    : typeof like === "boolean"
      ? false
      : Array.isArray(like)
        ? []
        : isObj(like) && !Object.keys(like).some((k) => k.startsWith("$"))
          ? Object.fromEntries(Object.entries(like).map(([k, v]) => [k, blank(v)]))
          : "";

@customElement("ui-json-editor")
export class UiJsonEditor extends LightElement {
  @property({ attribute: false }) value: Json = null;
  @property({ attribute: false }) words: Record<string, string> = {};
  @property() label = "";
  @property({ type: Boolean }) readonly = false;
  @state() private _raw = false;
  @state() private _draft?: string;
  @state() private _bad = false;

  #emit(next: Json) {
    this.value = next;
    this.dispatchEvent(new CustomEvent("ui-change", { detail: { value: next }, bubbles: true, composed: true }));
  }

  #at(root: Json, path: (string | number)[], next: Json | undefined): Json {
    if (!path.length) return next as Json;
    const [head, ...rest] = path;
    if (Array.isArray(root)) {
      const copy = [...root];
      if (next === undefined && rest.length === 0) copy.splice(head as number, 1);
      else copy[head as number] = this.#at(copy[head as number] ?? null, rest, next);
      return copy;
    }
    const copy = { ...(isObj(root) ? root : {}) };
    copy[head as string] = this.#at(copy[head as string] ?? null, rest, next);
    return copy;
  }

  #set(path: (string | number)[], next: Json | undefined) {
    this.#emit(this.#at(this.value, path, next));
  }

  #chip(tone: "primary" | "info" | "neutral" | "success", title: string, detail: string) {
    return html`<span class=${jsonEditorChip()}>
      <ui-tag .tone=${tone} variant="soft" size="sm">${title}</ui-tag>
      ${detail ? html`<span class="text-body-md text-on-surface">${detail}</span>` : nothing}
    </span>`;
  }

  #node(v: Json, path: (string | number)[], given: string): TemplateResult {
    const label = given || this.label;
    const nested = path.length > 0 && path.length < 4;
    if (typeof v === "string") {
      if (CODE.test(v)) return this.#chip("info", m.json_editor_code(), codeName(v));
      return html`<ui-text-input
        width="full"
        aria-label=${label}
        .value=${v}
        .readonly=${this.readonly}
        @input=${(e: Event) => this.#set(path, (e.target as HTMLInputElement).value)}
      ></ui-text-input>`;
    }
    if (typeof v === "number")
      return html`<ui-text-input
        type="number"
        width="full"
        aria-label=${label}
        .value=${String(v)}
        .readonly=${this.readonly}
        @input=${(e: Event) => this.#set(path, Number((e.target as HTMLInputElement).value))}
      ></ui-text-input>`;
    if (typeof v === "boolean")
      return html`<ui-switch
        aria-label=${label}
        .checked=${v}
        .disabled=${this.readonly}
        @change=${(e: Event) => this.#set(path, (e.target as HTMLInputElement).checked)}
      ></ui-switch>`;
    if (v === null) return html`<span class="text-body-md text-on-surface-variant">${m.json_editor_empty()}</span>`;
    if (Array.isArray(v)) return this.#list(v, path, label);
    if (typeof v.$t === "string" && only(v, "$t", "params"))
      return this.#chip("primary", m.json_editor_text(), this.words[v.$t] ?? humanize(v.$t));
    if (typeof v.$m === "string" && only(v, "$m", "params"))
      return this.#chip("primary", m.json_editor_text(), this.words[v.$m] ?? humanize(v.$m));
    if (typeof v.$ref === "string" && only(v, "$ref")) {
      const [file = "", at = ""] = v.$ref.split("#");
      const name = at.split("/").filter(Boolean).at(-1) ?? file;
      return this.#chip("neutral", m.json_editor_shared(), humanize(name));
    }
    if (typeof v.$fn === "string" && only(v, "$fn")) return this.#chip("info", m.json_editor_code(), codeName(v.$fn));
    if (typeof v.$use === "string" && only(v, "$use", "with")) {
      const args = Array.isArray(v.with) ? v.with : [];
      return html`<div class=${jsonEditorGroup({ nested })}>
        ${this.#chip("success", m.json_editor_built_by(), codeName(v.$use))}
        ${args.map((a, i) => this.#field(a, [...path, "with", i], args.length > 1 ? m.json_editor_part({ n: i + 1 }) : ""))}
      </div>`;
    }
    return html`<div class=${jsonEditorGroup({ nested })}>
      ${Object.entries(v).map(([k, x]) => this.#field(x, [...path, k], humanize(k)))}
    </div>`;
  }

  #field(v: Json, path: (string | number)[], label: string) {
    return html`<div class=${jsonEditorRow()}>
      ${label ? html`<span class=${jsonEditorKey()}>${label}</span>` : nothing} ${this.#node(v, path, label)}
    </div>`;
  }

  #list(v: Json[], path: (string | number)[], label: string) {
    const nested = path.length > 0 && path.length < 4;
    return html`<div class=${jsonEditorGroup({ nested })}>
      ${v.map(
        (x, i) =>
          html`<div class=${jsonEditorItem()}>
            ${this.#node(x, [...path, i], `${label} ${i + 1}`)}
            ${
              this.readonly
                ? nothing
                : html`<ui-icon-button
                    icon="trash"
                    variant="text"
                    label=${m.json_editor_remove({ what: `${label} ${i + 1}` })}
                    @click=${() => this.#set([...path, i], undefined)}
                  ></ui-icon-button>`
            }
          </div>`,
      )}
      ${
        this.readonly
          ? nothing
          : html`<div>
              <ui-button variant="text" size="xs" @click=${() => this.#set([...path, v.length], blank(v.at(-1)))}
                >${m.json_editor_add()}</ui-button
              >
            </div>`
      }
    </div>`;
  }

  render() {
    const raw = this._draft ?? JSON.stringify(this.value, null, 2);
    return html`<div class=${jsonEditor()} aria-label=${this.label || nothing}>
      <div class=${jsonEditorBar()}>
        <span></span>
        <ui-switch
          size="sm"
          .checked=${this._raw}
          .label=${m.json_editor_raw()}
          @change=${(e: Event) => {
            this._raw = (e.target as HTMLInputElement).checked;
            this._draft = undefined;
            this._bad = false;
          }}
        ></ui-switch>
      </div>
      ${
        this._raw
          ? html`<ui-textarea
                mono
                width="full"
                aria-label=${this.label}
                .rows=${12}
                .color=${this._bad ? "error" : undefined}
                .value=${raw}
                .readonly=${this.readonly}
                @input=${(e: Event) => {
                  const text = (e.target as HTMLTextAreaElement).value;
                  this._draft = text;
                  try {
                    const parsed = JSON.parse(text) as Json;
                    this._bad = false;
                    this.#emit(parsed);
                  } catch {
                    this._bad = true;
                  }
                }}
              ></ui-textarea>
              ${this._bad ? html`<span class="text-body-md text-error">${m.json_editor_invalid()}</span>` : nothing}`
          : this.#node(this.value, [], this.label)
      }
    </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ui-json-editor": UiJsonEditor;
  }
}
