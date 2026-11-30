import { describe, expect, it, vi } from "vite-plus/test";
import type { DataPort } from "./context.ts";
import { MAX_ENTRY_BYTES, patchValue, ReadCache, readCacheOf, withOptimism, type KeyStore } from "./read-cache.ts";

class MemoryStore implements KeyStore {
  items = new Map<string, string>();
  quota = Infinity;
  getItem = (k: string) => this.items.get(k) ?? null;
  setItem = (k: string, v: string) => {
    const used = [...this.items].filter(([key]) => key !== k).reduce((n, [, x]) => n + x.length, 0);
    if (used + v.length > this.quota) throw new DOMException("full", "QuotaExceededError");
    this.items.set(k, v);
  };
  removeItem = (k: string) => void this.items.delete(k);
  key = (i: number) => [...this.items.keys()][i] ?? null;
  get length() {
    return this.items.size;
  }
}

const list = {
  docs: [
    { id: "a", name: "Anchor" },
    { id: "b", name: "Buoy" },
  ],
  totalDocs: 2,
};

describe("patchValue", () => {
  it("merges a change into the matching document of a list", () => {
    expect(patchValue({ kind: "find", slug: "parts" }, list, "parts", "b", { name: "Bell" })).toEqual({
      docs: [
        { id: "a", name: "Anchor" },
        { id: "b", name: "Bell" },
      ],
      totalDocs: 2,
    });
  });

  it("removes a deleted document and lowers the total", () => {
    expect(patchValue({ kind: "find", slug: "parts" }, list, "parts", "a", null)).toEqual({
      docs: [{ id: "b", name: "Buoy" }],
      totalDocs: 1,
    });
  });

  it("leaves other collections, missing ids and unknown shapes as they are", () => {
    expect(patchValue({ kind: "find", slug: "ships" }, list, "parts", "a", null)).toBe(list);
    expect(patchValue({ kind: "find", slug: "parts" }, list, "parts", "z", null)).toBe(list);
    expect(patchValue({ kind: "other" }, list, "parts", "a", null)).toBe(list);
  });

  it("patches a document, a global and each part of a combined source", () => {
    expect(patchValue({ kind: "doc", slug: "parts", id: "a" }, { id: "a", n: 1 }, "parts", "a", { n: 2 })).toEqual({
      id: "a",
      n: 2,
    });
    expect(patchValue({ kind: "global", slug: "site" }, { title: "Old" }, "site", null, { title: "New" })).toEqual({
      title: "New",
    });
    const meta = { kind: "all", parts: { list: { kind: "find", slug: "parts" }, n: { kind: "other" } } } as const;
    expect(patchValue(meta, { list, n: 5 }, "parts", "a", null)).toEqual({
      list: { docs: [{ id: "b", name: "Buoy" }], totalDocs: 1 },
      n: 5,
    });
  });
});

describe("ReadCache", () => {
  it("reads back what another instance stored", () => {
    const store = new MemoryStore();
    new ReadCache(store).set("k", list, { kind: "find", slug: "parts" });
    const again = new ReadCache(store);
    expect(again.has("k")).toBe(true);
    expect(again.get("k")).toEqual(list);
  });

  it("keeps an oversized value in memory only", () => {
    const store = new MemoryStore();
    const cache = new ReadCache(store);
    cache.set("big", "x".repeat(MAX_ENTRY_BYTES));
    expect(cache.get("big")).toHaveLength(MAX_ENTRY_BYTES);
    expect(store.length).toBe(0);
  });

  it("drops the oldest entries when storage is full", () => {
    const store = new MemoryStore();
    const cache = new ReadCache(store);
    const now = vi.spyOn(Date, "now");
    now.mockReturnValue(1);
    cache.set("old", "a".repeat(400));
    now.mockReturnValue(2);
    cache.set("mid", "b".repeat(400));
    store.quota = 1000;
    now.mockReturnValue(3);
    cache.set("new", "c".repeat(400));
    now.mockRestore();
    expect([...store.items.keys()].map((k) => k.split(":").at(-1))).toEqual(["mid", "new"]);
  });

  it("patches cached lists, tells listeners, and rolls back", () => {
    const cache = new ReadCache(new MemoryStore());
    cache.set("k", list, { kind: "find", slug: "parts" });
    const heard: (string | null)[] = [];
    const stop = cache.subscribe((slug) => heard.push(slug));
    const rollback = cache.patch("parts", "a", { name: "Anvil" });
    expect((cache.get("k") as typeof list).docs[0]!.name).toBe("Anvil");
    rollback();
    expect(cache.get("k")).toEqual(list);
    expect(heard).toEqual(["parts", "parts"]);
    stop();
    cache.changed(null);
    expect(heard).toHaveLength(2);
  });

  it("works without storage", () => {
    const cache = new ReadCache(null);
    cache.set("k", 1);
    expect(cache.get("k")).toBe(1);
    cache.clear();
    expect(cache.has("k")).toBe(false);
  });
});

describe("withOptimism", () => {
  const portOf = (update: DataPort["update"]) =>
    withOptimism({
      update,
      delete: vi.fn(async () => ({ message: "" })),
      logout: vi.fn(async () => ({ message: "" })),
    } as unknown as DataPort);

  it("shows an edit before the server answers and refreshes after", async () => {
    let answer!: () => void;
    const port = portOf((() => new Promise<void>((done) => (answer = done))) as unknown as DataPort["update"]);
    const cache = readCacheOf(port);
    cache.set("k", list, { kind: "find", slug: "parts" });
    const heard: (string | null)[] = [];
    cache.subscribe((slug) => heard.push(slug));
    const saving = port.update("parts", "b", { name: "Bell" });
    expect((cache.get("k") as typeof list).docs[1]!.name).toBe("Bell");
    answer();
    await saving;
    expect(heard).toEqual(["parts", "parts"]);
    cache.clear();
  });

  it("puts the old values back when the server refuses", async () => {
    const port = portOf((async () => {
      throw new Error("No");
    }) as unknown as DataPort["update"]);
    const cache = readCacheOf(port);
    cache.set("k", list, { kind: "find", slug: "parts" });
    await expect(port.update("parts", "a", { name: "Anvil" })).rejects.toThrow("No");
    expect(cache.get("k")).toEqual(list);
    await port.logout("users");
    expect(cache.has("k")).toBe(false);
  });
});
