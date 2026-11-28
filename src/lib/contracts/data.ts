type Fn = (...args: never[]) => unknown;

export interface Call {
  fn: Fn;
  args: unknown[];
}

export const CALLS = new WeakMap<object, Call>();

export function helper<F extends Fn>(fn: F): F {
  const traced = (...args: unknown[]): unknown => {
    const out = (fn as unknown as (...a: unknown[]) => unknown)(...args);
    if (out && (typeof out === "object" || typeof out === "function")) CALLS.set(out, { fn: traced as Fn, args });
    return out;
  };
  return traced as unknown as F;
}

export const TEXT = "lib.i18n.t";

export type ConfigFiles = Record<string, unknown>;

export type ConfigLoad = ((file: string) => Record<string, unknown>) & { value(file: string, name: string): unknown };

export const configPath = (p: string): string => p.replace(/\\/g, "/").replace(/^(\.{1,2}\/)+|^\//, "");

const isPlain = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype;

const only = (v: Record<string, unknown>, ...keys: string[]) =>
  Object.keys(v).every((k) => keys.includes(k)) && keys.slice(0, 1).every((k) => k in v);

export function pointer(root: unknown, at: string, where: string): unknown {
  let v = root;
  for (const part of at.split("/").filter(Boolean)) {
    const key = decodeURIComponent(part).replace(/~1/g, "/").replace(/~0/g, "~");
    if (!v || typeof v !== "object" || !(key in v))
      throw new Error(`${where} points at "${at}", which does not exist.`);
    v = (v as Record<string, unknown>)[key];
  }
  return v;
}

export function configLoader(files: ConfigFiles, code: object, messages: object = {}): ConfigLoad {
  const table = code as Record<string, unknown>;
  const raw = new Map(Object.entries(files).map(([k, v]) => [configPath(k), v]));
  const done = new Map<string, Record<string, unknown>>();
  const call = (name: string, args: unknown[], where: string) => {
    const fn = table[name];
    if (typeof fn !== "function") throw new Error(`${where} uses "#${name}", which is not registered code.`);
    return (fn as (...a: unknown[]) => unknown)(...args);
  };
  const value = (file: string, name: string): unknown => {
    const exports = done.get(file) ?? {};
    done.set(file, exports);
    if (name in exports) return exports[name];
    const source = raw.get(file);
    if (!isPlain(source)) throw new Error(`Config file "${file}" must hold an object of named values.`);
    if (!(name in source) || name.startsWith("$")) throw new Error(`Config file "${file}" has no value "${name}".`);
    const walk = (v: unknown, where: string): unknown => {
      if (Array.isArray(v)) return v.map((x, i) => walk(x, `${where}/${i}`));
      if (!isPlain(v)) return v;
      if (typeof v.$m === "string" && only(v, "$m", "params")) {
        const say = (messages as Record<string, unknown>)[v.$m];
        if (typeof say !== "function") throw new Error(`${file}${where} uses message "${v.$m}", which does not exist.`);
        return (say as (p?: unknown) => string)(v.params === undefined ? undefined : walk(v.params, `${where}/params`));
      }
      if (typeof v.$t === "string" && only(v, "$t", "params"))
        return call(TEXT, v.params === undefined ? [v.$t] : [v.$t, walk(v.params, `${where}/params`)], where);
      if (typeof v.$use === "string" && only(v, "$use", "with")) {
        const args = Array.isArray(v.with) ? v.with : [];
        return call(
          v.$use.replace(/^#/, ""),
          args.map((x, i) => walk(x, `${where}/with/${i}`)),
          where,
        );
      }
      if (typeof v.$fn === "string" && only(v, "$fn")) {
        const fn = table[v.$fn.replace(/^#/, "")];
        if (typeof fn !== "function")
          throw new Error(`${file}${where} names "${v.$fn}", which is not registered code.`);
        return fn;
      }
      if (typeof v.$ref === "string" && only(v, "$ref")) {
        const [target = "", at = ""] = v.$ref.split("#");
        const [head = "", ...rest] = at.split("/").filter(Boolean);
        const from = target ? configPath(target) : file;
        if (!raw.has(from)) throw new Error(`${file}${where} points at missing file "${from}".`);
        return pointer(value(from, decodeURIComponent(head)), rest.join("/"), `${file}${where}`);
      }
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, `${where}/${k}`)]));
    };
    exports[name] = walk(source[name], `#/${name}`);
    return exports[name];
  };
  const load = (file: string): Record<string, unknown> => {
    const key = configPath(file);
    const source = raw.get(key);
    if (!isPlain(source)) throw new Error(`No config file "${key}" holding an object of named values.`);
    for (const name of Object.keys(source)) if (!name.startsWith("$")) value(key, name);
    return done.get(key) ?? {};
  };
  return Object.assign(load, { value: (file: string, name: string) => value(configPath(file), name) });
}
