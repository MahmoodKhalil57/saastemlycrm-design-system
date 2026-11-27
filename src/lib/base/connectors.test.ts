import { describe, expect, it } from "vite-plus/test";
import { connectorFor, setConnectors, type Connector } from "./connectors.ts";

const github: Connector = {
  status: () => Promise.resolve({ connected: false }),
  connect: () => Promise.resolve({ connected: true }),
  disconnect: () => Promise.resolve(),
};

describe("connectors", () => {
  it("finds a registered connector by provider", () => {
    setConnectors({ github });
    expect(connectorFor("github")).toBe(github);
    expect(connectorFor("cloudflare")).toBeUndefined();
  });

  it("forgets every connector when none are given", () => {
    setConnectors({ github });
    setConnectors(undefined);
    expect(connectorFor("github")).toBeUndefined();
  });
});
