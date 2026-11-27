import { html } from "lit";
import "../../index.ts";
import "../../composed/actions/connection.ts";
import { connectorFor } from "../../../lib/base/connectors.ts";
import { defineBlock } from "../registry.ts";

defineBlock(
  "connection",
  (b) => html`<ui-connection .label=${b.label} .connector=${connectorFor(b.provider)}></ui-connection>`,
);
