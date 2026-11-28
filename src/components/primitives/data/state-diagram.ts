import { html, nothing, svg } from "lit";
import { customElement, property } from "lit/decorators.js";
import { isRtl } from "../../../lib/base/reading.ts";
import {
  isTree,
  layoutDiagram,
  layoutTree,
  type DiagramState,
  type DiagramTransition,
} from "../../../lib/base/state-diagram.ts";
import { m } from "../../../lib/i18n/index.ts";
import { rcva } from "../../../lib/base/variants.ts";
import { LightElement } from "../../base/light-element.ts";
import { inset, scrollX, stack, text } from "../../../styles/algebra.ts";

export type { DiagramState, DiagramTransition };

export const stateDiagram = rcva(`${stack} w-full gap-2`);
export const stateDiagramScroll = rcva(scrollX);
export const stateDiagramSvg = rcva("block max-w-none");
export const stateDiagramEdge = rcva("fill-none stroke-current text-outline [stroke-width:1.5]", {
  variants: { back: { true: "[stroke-dasharray:4_4]", false: "" } },
});
export const stateDiagramArrow = rcva("fill-current stroke-none text-outline");
export const stateDiagramLabel = rcva("fill-on-surface-variant stroke-surface-container-lowest text-label-sm");
export const stateDiagramGuard = rcva("italic");
export const stateDiagramNode = rcva(
  `${text.label} ${inset["2"]} grid h-full place-items-center rounded-field border text-center text-label-md`,
  {
    variants: {
      current: {
        true: "border-primary bg-primary-container text-on-primary-container",
        false: "border-outline-variant bg-surface-container text-on-surface",
      },
      final: { true: "outline-2 outline-offset-2 outline-outline-variant outline-double", false: "" },
      reachable: { true: "", false: "border-dashed text-on-surface-variant" },
    },
  },
);
export const stateDiagramJunction = rcva("fill-current text-outline");
export const stateDiagramName = rcva("", {
  variants: {
    current: { true: "text-on-primary-container", false: "text-on-surface" },
    lines: { "2": "line-clamp-2", "3": "line-clamp-3" },
  },
});
export const stateDiagramList = rcva("sr-only");

let next = 0;

@customElement("ui-state-diagram")
export class UiStateDiagram extends LightElement {
  @property({ attribute: false }) states: DiagramState[] = [];
  @property({ attribute: false }) transitions: DiagramTransition[] = [];
  @property() current = "";
  @property() label = "";
  @property() direction: "right" | "down" = "right";
  #marker = `ui-state-diagram-arrow-${next++}`;

  #name(id: string) {
    return this.states.find((s) => s.id === id)?.label ?? id;
  }

  #move(t: DiagramTransition) {
    const move = m.state_diagram_move({ from: this.#name(t.from), to: this.#name(t.to), event: t.label });
    return t.guard ? m.state_diagram_guarded({ move, guard: t.guard }) : move;
  }

  render() {
    const rtl = isRtl(this);
    const down = this.direction === "down" && isTree(this.states, this.transitions);
    const layout = down
      ? layoutTree(this.states, this.transitions, { rtl })
      : layoutDiagram(this.states, this.transitions, { rtl });
    const NODE = layout.node;
    const start = this.states.find((s) => s.initial)?.id ?? this.states[0]?.id;
    const first = layout.states.find((s) => s.id === start);
    const lead = 12;
    return html`<figure class=${stateDiagram()} aria-label=${this.label || nothing}>
      <div class=${stateDiagramScroll()}>
        <svg
          class=${stateDiagramSvg()}
          width=${layout.width}
          height=${layout.height}
          viewBox="0 0 ${layout.width} ${layout.height}"
          aria-hidden="true"
        >
          <defs>
            <marker
              id=${this.#marker}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path class=${stateDiagramArrow()} d="M 0 0 L 10 5 L 0 10 z"></path>
            </marker>
          </defs>
          ${
            first && down
              ? svg`<path class=${stateDiagramEdge({ back: false })} marker-end="url(#${this.#marker})" d="M ${
                  first.x + NODE.width / 2
                } ${Math.max(0, first.y - lead)} L ${first.x + NODE.width / 2} ${first.y}"></path>`
              : first
                ? svg`<path class=${stateDiagramEdge({ back: false })} marker-end="url(#${this.#marker})" d="M ${
                    rtl ? first.x + NODE.width + lead : first.x - lead
                  } ${first.y + NODE.height / 2} L ${rtl ? first.x + NODE.width : first.x} ${first.y + NODE.height / 2}"></path>`
                : nothing
          }
          ${layout.transitions.map(
            (t) =>
              svg`<path class=${stateDiagramEdge({ back: t.back })} marker-end="url(#${this.#marker})" d=${t.path}></path>`,
          )}
          ${layout.states.map((s) => {
            const state = this.states.find((x) => x.id === s.id)!;
            if (state.label === "") {
              const mid = s.y + NODE.height / 2;
              const centre = s.x + NODE.width / 2;
              const through = down
                ? `M ${centre} ${s.y} L ${centre} ${s.y + NODE.height}`
                : `M ${s.x} ${mid} L ${s.x + NODE.width} ${mid}`;
              return svg`<g class=${stateDiagramJunction()} data-state=${s.id}>
                <path class=${stateDiagramEdge({ back: false })} d=${through}></path>
                <circle cx=${centre} cy=${mid} r="4"></circle>
              </g>`;
            }
            return svg`<foreignObject x=${s.x} y=${s.y} width=${NODE.width} height=${NODE.height}>
              <div
                xmlns="http://www.w3.org/1999/xhtml"
                class=${stateDiagramNode({ current: s.id === this.current, final: !!state.final, reachable: s.reachable })}
                data-state=${s.id}
              ><span class=${stateDiagramName({ current: s.id === this.current, lines: down ? "3" : "2" })} title=${state.label ?? s.id}>${state.label ?? s.id}</span></div>
            </foreignObject>`;
          })}
          ${layout.transitions.map(
            (
              t,
            ) => svg`<text class=${stateDiagramLabel()} x=${t.labelX} y=${t.labelY} text-anchor="middle" dominant-baseline="middle" paint-order="stroke" stroke-width="4" stroke-linejoin="round">
              <tspan x=${t.labelX} dy=${t.guard ? "-0.6em" : "0"}>${t.label}</tspan>
              ${t.guard ? svg`<tspan class=${stateDiagramGuard()} x=${t.labelX} dy="1.2em">${m.state_diagram_when({ guard: t.guard })}</tspan>` : nothing}
            </text>`,
          )}
        </svg>
      </div>
      <ul class=${stateDiagramList()}>
        ${this.current ? html`<li>${m.state_diagram_current({ state: this.#name(this.current) })}</li>` : nothing}
        ${this.transitions.map((t) => html`<li>${this.#move(t)}</li>`)}
      </ul>
    </figure>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "ui-state-diagram": UiStateDiagram;
  }
}
