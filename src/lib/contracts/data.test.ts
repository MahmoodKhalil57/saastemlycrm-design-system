import { describe, expect, it } from "vite-plus/test";
import { CALLS, TEXT, configLoader, configPath, helper } from "./data.ts";

const t = (key: string, params?: Record<string, unknown>) => ({ en: `${key}${params ? JSON.stringify(params) : ""}` });
const pair = helper((a: number, b: number) => ({ sum: a + b }));
const twice = (n: number) => n * 2;
const code = {
  [TEXT]: t,
  "lib.pair": pair,
  "lib.twice": twice,
  "lib.apply": helper((fn: (n: number) => number) => ({ out: fn(4) })),
};
const messages = { hello: () => "Hello", count: (p: { n: number }) => `${p.n} items` };

describe("helper", () => {
  it("returns what the function returns and records the call", () => {
    const out = pair(1, 2);
    expect(out).toEqual({ sum: 3 });
    expect(CALLS.get(out)).toEqual({ fn: pair, args: [1, 2] });
  });
});

describe("configLoader", () => {
  const files = {
    "../a.json": {
      $schema: "x",
      text: { $t: "greeting", params: { name: "Sara" } },
      said: { $m: "hello" },
      counted: { $m: "count", params: { n: 3 } },
      used: { $use: "#lib.pair", with: [2, 5] },
      handed: { $use: "#lib.apply", with: [{ $fn: "#lib.twice" }] },
      named: "#lib.twice",
      list: [1, { $ref: "b.json#/shared/inner" }],
      own: { $ref: "#/used" },
    },
    "./b.json": { shared: { inner: { deep: true } } },
  };
  const load = configLoader(files, code, messages);
  const a = load("a.json");

  it("normalises file paths", () => {
    expect(configPath("../../x/y.json")).toBe("x/y.json");
    expect(configPath("/x\\y.json")).toBe("x/y.json");
  });

  it("resolves text, messages, helper calls, functions and references", () => {
    expect(a).toEqual({
      text: { en: 'greeting{"name":"Sara"}' },
      said: "Hello",
      counted: "3 items",
      used: { sum: 7 },
      handed: { out: 8 },
      named: "#lib.twice",
      list: [1, { deep: true }],
      own: { sum: 7 },
    });
  });

  it("keeps one object per reference, like a module export", () => {
    expect(a.own).toBe(a.used);
    expect((a.list as unknown[])[1]).toBe((load("b.json").shared as { inner: object }).inner);
  });

  it("names the place of every broken reference", () => {
    const broken = (value: unknown) => () => configLoader({ "c.json": { value } }, code, messages)("c.json");
    expect(broken({ $use: "#lib.none" })).toThrow('#/value uses "#lib.none", which is not registered code.');
    expect(broken({ $fn: "#lib.none" })).toThrow('c.json#/value names "#lib.none", which is not registered code.');
    expect(broken({ $m: "none" })).toThrow('c.json#/value uses message "none", which does not exist.');
    expect(broken({ $ref: "d.json#/x" })).toThrow('c.json#/value points at missing file "d.json".');
    expect(broken({ $ref: "#/nothing" })).toThrow('Config file "c.json" has no value "nothing".');
    expect(() => configLoader({}, code)("z.json")).toThrow('No config file "z.json"');
  });
});
