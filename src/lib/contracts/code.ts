type Fn = (...args: never) => unknown;

type UnionToIntersection<U> = (U extends unknown ? (u: U) => void : never) extends (i: infer I) => void ? I : never;

export type Modules = Record<string, object>;

export type Registry<M extends Modules> = UnionToIntersection<
  {
    [P in keyof M & string]: {
      [E in keyof M[P] & string as M[P][E] extends Fn ? `${P}.${E}` : never]: M[P][E];
    };
  }[keyof M & string]
>;

export type CodeName<R, F = Fn> = { [K in keyof R & string]: R[K] extends F ? K : never }[keyof R & string];

export type Ref<R, F = Fn> = `#${CodeName<R, F>}`;

export type Coded<T, R> = T extends Fn
  ? Ref<R, T>
  : T extends readonly (infer E)[]
    ? Coded<E, R>[]
    : T extends object
      ? { [K in keyof T]: Coded<T[K], R> }
      : T;

type Step<T, K> = T extends unknown
  ? K extends object
    ? T extends K
      ? T
      : never
    : K extends number
      ? T extends readonly (infer E)[]
        ? E
        : never
      : K extends keyof T
        ? NonNullable<T[K]>
        : never
  : never;

export type At<T, P extends readonly unknown[]> = P extends readonly [infer K, ...infer Rest]
  ? At<Step<NonNullable<T>, K>, Rest>
  : UnionToIntersection<Extract<T, Fn>>;

export function registry<M extends Modules>(modules: M): Registry<M> {
  const out: Record<string, unknown> = {};
  for (const [prefix, mod] of Object.entries(modules))
    for (const [name, value] of Object.entries(mod)) if (typeof value === "function") out[`${prefix}.${name}`] = value;
  return out as Registry<M>;
}

const REF = /^#[A-Za-z_$][\w$-]*(\.[A-Za-z_$][\w$-]*)+$/;

export function resolveCode<T>(value: unknown, code: object): T {
  const table = code as Record<string, unknown>;
  const seen = new Map<object, unknown>();
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") {
      if (!REF.test(v)) return v;
      const fn = table[v.slice(1)];
      if (typeof fn !== "function") throw new Error(`No code is registered as "${v.slice(1)}" (referenced as "${v}").`);
      return fn;
    }
    if (Array.isArray(v)) {
      if (seen.has(v)) return seen.get(v);
      const out: unknown[] = [];
      seen.set(v, out);
      for (const x of v) out.push(walk(x));
      return out;
    }
    if (v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
      if (seen.has(v)) return seen.get(v);
      const out: Record<string, unknown> = {};
      seen.set(v, out);
      for (const [k, x] of Object.entries(v)) out[k] = walk(x);
      return out;
    }
    return v;
  };
  return walk(value) as T;
}
