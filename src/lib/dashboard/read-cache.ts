import type { DataPort } from "./context.ts";

export type ReadMeta =
  | { kind: "find"; slug: string }
  | { kind: "doc"; slug: string; id: string }
  | { kind: "global"; slug: string }
  | { kind: "all"; parts: Record<string, ReadMeta> }
  | { kind: "other" };

export type Change = Record<string, unknown> | null;

interface Entry {
  meta: ReadMeta;
  value: unknown;
  at: number;
}

export interface KeyStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

const PREFIX = "saastemly:read:v1:";
export const MAX_ENTRY_BYTES = 256 * 1024;
export const MAX_ENTRIES = 400;

type Doc = Record<string, unknown> & { id?: unknown };
const isDocs = (v: unknown): v is { docs: Doc[]; totalDocs?: number } =>
  !!v && typeof v === "object" && Array.isArray((v as { docs?: unknown }).docs);

export function patchValue(meta: ReadMeta, value: unknown, slug: string, id: string | null, change: Change): unknown {
  if (meta.kind === "all") {
    if (!value || typeof value !== "object") return value;
    const out = { ...(value as Record<string, unknown>) };
    for (const [k, part] of Object.entries(meta.parts)) out[k] = patchValue(part, out[k], slug, id, change);
    return out;
  }
  if (meta.kind === "global")
    return meta.slug === slug && id === null && change && value && typeof value === "object"
      ? { ...(value as Record<string, unknown>), ...change }
      : value;
  if (meta.kind === "other" || meta.slug !== slug || id === null) return value;
  if (meta.kind === "doc")
    return meta.id === id && change && value && typeof value === "object"
      ? { ...(value as Record<string, unknown>), ...change }
      : value;
  if (meta.kind === "find" && isDocs(value)) {
    const at = value.docs.findIndex((d) => String(d.id) === id);
    if (at < 0) return value;
    const docs = change
      ? value.docs.map((d, i) => (i === at ? { ...d, ...change } : d))
      : value.docs.filter((_, i) => i !== at);
    return {
      ...value,
      docs,
      ...(change || typeof value.totalDocs !== "number" ? {} : { totalDocs: value.totalDocs - 1 }),
    };
  }
  return value;
}

const touches = (meta: ReadMeta, slug: string): boolean =>
  meta.kind === "all" ? Object.values(meta.parts).some((p) => touches(p, slug)) : "slug" in meta && meta.slug === slug;

export class ReadCache {
  #memory = new Map<string, Entry>();
  #listeners = new Set<(slug: string | null) => void>();
  readonly #store: KeyStore | null;

  constructor(store: KeyStore | null = defaultStore()) {
    this.#store = store;
  }

  get(key: string): unknown {
    return this.#entry(key)?.value;
  }

  has(key: string): boolean {
    return this.#entry(key) !== undefined;
  }

  set(key: string, value: unknown, meta: ReadMeta = { kind: "other" }): void {
    const entry = { meta, value, at: Date.now() };
    this.#memory.set(key, entry);
    this.#persist(key, entry);
  }

  patch(slug: string, id: string | null, change: Change): () => void {
    const before: [string, Entry][] = [];
    for (const key of this.#keys()) {
      const entry = this.#entry(key);
      if (!entry || !touches(entry.meta, slug)) continue;
      const value = patchValue(entry.meta, entry.value, slug, id, change);
      if (value === entry.value) continue;
      before.push([key, entry]);
      this.#memory.set(key, { ...entry, value });
    }
    if (before.length) this.#emit(slug);
    return () => {
      for (const [key, entry] of before) this.#memory.set(key, entry);
      if (before.length) this.#emit(slug);
    };
  }

  changed(slug: string | null): void {
    this.#emit(slug);
  }

  clear(): void {
    this.#memory.clear();
    for (const key of this.#storedKeys()) this.#store?.removeItem(PREFIX + key);
    this.#emit(null);
  }

  subscribe(listener: (slug: string | null) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #emit(slug: string | null) {
    for (const l of this.#listeners) l(slug);
  }

  #entry(key: string): Entry | undefined {
    const hit = this.#memory.get(key);
    if (hit) return hit;
    try {
      const text = this.#store?.getItem(PREFIX + key);
      if (!text) return undefined;
      const entry = JSON.parse(text) as Entry;
      this.#memory.set(key, entry);
      return entry;
    } catch {
      return undefined;
    }
  }

  #keys(): string[] {
    return [...new Set([...this.#memory.keys(), ...this.#storedKeys()])];
  }

  #storedKeys(): string[] {
    const store = this.#store;
    if (!store) return [];
    const keys: string[] = [];
    try {
      for (let i = 0; i < store.length; i++) {
        const k = store.key(i);
        if (k?.startsWith(PREFIX)) keys.push(k.slice(PREFIX.length));
      }
    } catch {
      return [];
    }
    return keys;
  }

  #persist(key: string, entry: Entry) {
    const store = this.#store;
    if (!store) return;
    let text: string;
    try {
      text = JSON.stringify(entry);
    } catch {
      return;
    }
    if (text.length > MAX_ENTRY_BYTES) {
      store.removeItem(PREFIX + key);
      return;
    }
    const oldest = () =>
      this.#storedKeys()
        .filter((k) => k !== key)
        .map((k) => [k, this.#entry(k)?.at ?? 0] as const)
        .sort((a, b) => a[1] - b[1]);
    const stored = this.#storedKeys();
    if (stored.length >= MAX_ENTRIES && !stored.includes(key))
      for (const [k] of oldest().slice(0, stored.length - MAX_ENTRIES + 1)) store.removeItem(PREFIX + k);
    for (const [k] of [["", 0] as const, ...oldest()]) {
      if (k) store.removeItem(PREFIX + k);
      try {
        store.setItem(PREFIX + key, text);
        return;
      } catch {
        continue;
      }
    }
  }
}

function defaultStore(): KeyStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

const caches = new WeakMap<object, ReadCache>();

export function readCacheOf(data: DataPort): ReadCache {
  let cache = caches.get(data);
  if (!cache) caches.set(data, (cache = new ReadCache()));
  return cache;
}

export function withOptimism(port: DataPort): DataPort {
  const out: DataPort = { ...port };
  const cache = () => readCacheOf(out);
  const settle = async <T>(slug: string | null, rollback: () => void, run: () => Promise<T>): Promise<T> => {
    try {
      const result = await run();
      cache().changed(slug);
      return result;
    } catch (e) {
      rollback();
      throw e;
    }
  };
  out.update = ((collection, id, data, file) =>
    settle(collection, cache().patch(collection, String(id), data), () =>
      port.update(collection, id, data, file),
    )) as DataPort["update"];
  out.delete = ((collection, id) =>
    settle(collection, cache().patch(collection, String(id), null), () =>
      port.delete(collection, id),
    )) as DataPort["delete"];
  out.updateGlobal = ((slug, data) =>
    settle(slug, cache().patch(slug, null, data), () => port.updateGlobal(slug, data))) as DataPort["updateGlobal"];
  out.create = ((collection, data, file) =>
    settle(
      collection,
      () => undefined,
      () => port.create(collection, data, file),
    )) as DataPort["create"];
  out.deleteMany = ((collection, where) =>
    settle(
      collection,
      () => undefined,
      () => port.deleteMany(collection, where),
    )) as DataPort["deleteMany"];
  out.logout = (async (collection) => {
    const result = await port.logout(collection);
    cache().clear();
    return result;
  }) as DataPort["logout"];
  return out;
}
