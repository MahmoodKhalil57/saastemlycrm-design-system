import { html } from "lit";
import "../../index.ts";
import { defineBlock } from "../registry.ts";

defineBlock(
  "machine",
  (b) =>
    html`<ui-state-diagram
      .states=${b.states}
      .transitions=${b.transitions}
      current=${b.current ?? ""}
      label=${b.label}
    ></ui-state-diagram>`,
);
