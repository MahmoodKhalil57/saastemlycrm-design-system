import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { paraglideVitePlugin, type CompilerOptions } from "@inlang/paraglide-js";
import MagicString from "magic-string";
import { parseSync } from "vite/rolldown/utils";

export const LANGUAGE_KEY = "ui-language";

export const I18N_OPTIONS = {
  strategy: ["localStorage", "preferredLanguage", "baseLocale"],
  localStorageKey: LANGUAGE_KEY,
  outputStructure: "locale-modules",
  emitGitIgnore: false,
  emitPrettierIgnore: false,
  emitReadme: false,
  emitTsDeclarations: true,
  isDevelopment: "import.meta.env?.DEV === true",
  isServer: "import.meta.env?.SSR ?? typeof window === 'undefined'",
  experimentalStaticLocale: "/** @type {any} */ (globalThis).__PARAGLIDE_STATIC_LOCALE__",
} satisfies Partial<CompilerOptions>;

export const CACHE = "node_modules/.cache/saastemly";
export const GENERATED = `${CACHE}/paraglide`;
const posix = (p: string) => p.split(path.sep).join("/");

function catalogs(root: string): string[] {
  const messages = path.join(root, "messages");
  if (!existsSync(messages)) return [];
  const found: string[] = [];
  const walk = (dir: string) => {
    if (existsSync(path.join(dir, "en.json"))) found.push(dir);
    for (const e of readdirSync(dir, { withFileTypes: true }))
      if (e.isDirectory() && !(dir === messages && e.name === "config")) walk(path.join(dir, e.name));
  };
  walk(messages);
  return found.sort();
}

export function inlangProject(root: string): string {
  const own = path.join(root, "project.inlang");
  if (existsSync(own)) return own;
  const home = path.join(root, CACHE);
  const project = path.join(home, "project.inlang");
  mkdirSync(project, { recursive: true });
  const settings = {
    $schema: "https://inlang.com/schema/project-settings",
    baseLocale: "en",
    locales: ["en", "ar"],
    modules: [posix(path.relative(home, path.join(root, "node_modules/@inlang/plugin-icu1/dist/index.js")))],
    "plugin.inlang.icu-messageformat-1": {
      pathPattern: catalogs(root).map((dir) => `${posix(path.relative(home, dir))}/{locale}.json`),
    },
  };
  writeFileSync(path.join(project, "settings.json"), JSON.stringify(settings, null, 2) + "\n");
  return project;
}

export function i18nCompileOptions(root: string, outdir = GENERATED): CompilerOptions {
  return {
    ...I18N_OPTIONS,
    project: inlangProject(root),
    outdir: path.join(root, outdir),
  } as CompilerOptions;
}

export function i18n(root: string, outdir?: string) {
  const generated = path.normalize(i18nCompileOptions(root, outdir).outdir) + path.sep;
  return [
    paraglideVitePlugin(i18nCompileOptions(root, outdir) as never),
    {
      name: "saastemly:i18n-unmapped",
      apply: "serve" as const,
      transform(code: string, id: string) {
        if (!path.normalize(id.split("?")[0]).startsWith(generated)) return null;
        return { code, map: { mappings: "" } };
      },
    },
  ];
}

export const STATIC_LOCALE = "globalThis.__PARAGLIDE_STATIC_LOCALE__";

const VIRTUAL = "virtual:locale-text";

export function localeText(locale: string | undefined, locales: readonly string[], include: RegExp) {
  return {
    name: "saastemly:locale-text",
    enforce: "pre" as const,
    resolveId: (id: string) => (id === VIRTUAL ? `\0${VIRTUAL}` : undefined),
    load: (id: string) =>
      id === `\0${VIRTUAL}`
        ? `export const __lt = (s) => ({ ${locales.map((l) => `${JSON.stringify(l)}: s`).join(", ")} });`
        : undefined,
    transform(code: string, id: string) {
      if (!locale || !include.test(id.split("?")[0]!) || !/\ben\s*:/.test(code)) return undefined;
      const { program } = parseSync(id, code);
      const out = new MagicString(code);
      let n = 0;
      const want = new Set(locales);
      const visit = (node: unknown): void => {
        if (Array.isArray(node)) return node.forEach(visit);
        if (!node || typeof node !== "object") return;
        const x = node as { type?: string; properties?: Node[]; start: number; end: number };
        if (x.type === "ObjectExpression" && x.properties?.length === want.size) {
          const texts = new Map<string, Node>();
          for (const p of x.properties) {
            const key =
              p.key?.type === "Identifier" ? (p.key.name ?? "") : p.key?.type === "Literal" ? String(p.key.value) : "";
            const v = p.value;
            const text = v && ((v.type === "Literal" && typeof v.value === "string") || v.type === "TemplateLiteral");
            if (p.type === "Property" && !p.computed && !p.method && want.has(key) && text) texts.set(key, v!);
          }
          const mine = texts.size === want.size ? texts.get(locale) : undefined;
          if (mine) {
            out.overwrite(x.start, x.end, `__lt(${code.slice(mine.start, mine.end)})`);
            n++;
            return;
          }
        }
        for (const v of Object.values(node)) if (v && typeof v === "object") visit(v);
      };
      visit(program);
      if (!n) return undefined;
      out.prepend(`import { __lt } from "${VIRTUAL}";\n`);
      return { code: out.toString(), map: out.generateMap({ hires: true }) };
    },
  };
}

type Node = {
  type: string;
  start: number;
  end: number;
  key?: { type: string; name?: string; value?: unknown };
  value?: Node & { value?: unknown };
  computed?: boolean;
  method?: boolean;
};
