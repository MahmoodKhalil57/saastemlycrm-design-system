import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig, loadEnv, type Plugin, type PluginOption, type UserConfig } from "vite-plus";
import { recommended } from "../lint/index.js";
import { readBuildEnv, readPublicEnv } from "../src/lib/env.ts";
import { designSystem, i18n, localeText, STATIC_LOCALE } from "./index.ts";
import { GENERATED } from "./i18n.ts";

export interface ProjectContext {
  mode: string;
  banner: string;
}

export interface ProjectOptions {
  root: string;
  base: string;
  locales?: readonly string[];
  properNouns?: string[];
  apps?: Record<string, string>;
  ignore?: string[];
  backend(context: ProjectContext): PluginOption[];
  clients: string[] | ((context: { mode: string }) => string[]);
  test?: UserConfig["test"];
}

interface Branding {
  name?: string;
  description?: string;
}

const PAGE = readFileSync(new URL("./page.html", import.meta.url), "utf8");
const IGNORED = ["mock/**", "dist/**"];

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const ENTRY = "/@saastemly/main.ts";
const RESOLVED = "\0saastemly-main";
const posix = (p: string) => p.split(path.sep).join("/");

function entry(root: string, clients: string[]) {
  const at = (rel: string) => JSON.stringify(posix(path.join(root, rel)));
  return [
    'import "saastemlycrm-design-system/styles.css";',
    'import { startDashboard } from "saastemlycrm-design-system/app";',
    'import { dashboardOf } from "saastemlycrm-design-system/contracts";',
    `import backend from ${at("payloadcms-config-backend/config.ts")};`,
    `import frontend from ${at("payloadcms-config-frontend/config.ts")};`,
    `import { code } from ${at("lib/code-frontend.ts")};`,
    "const config = dashboardOf(backend, frontend, code);",
    `import * as seed from ${at("lib/seed.ts")};`,
    ...clients.map((c, i) => `import { client as c${i} } from ${JSON.stringify(c)};`),
    "let part = {};",
    `for (const client of [${clients.map((_, i) => `c${i}`).join(", ")}]) part = { ...part, ...client(part) };`,
    "void startDashboard({ config, seedUsers: seed.seedUsers, autoSignIn: seed.localUser, connectors: part.connectors, ready: part.ready });",
    "",
  ].join("\n");
}

function brandingOf(root: string): Branding {
  const file = path.join(root, "base-seed/globals/branding.json");
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Branding) : {};
}

function page(root: string, branding: Branding, clients: string[]): Plugin {
  const index = path.join(root, "index.html");
  const html = () => {
    let out = PAGE.replace("<!-- project head -->", `<script type="module" src="${ENTRY}"></script>`).replace(
      "<!-- project body -->",
      "",
    );
    if (branding.name) out = out.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(branding.name)}</title>`);
    if (branding.description)
      out = out.replace(/(<meta\s+name="description"\s+content=")[^"]*(")/, `$1${escapeHtml(branding.description)}$2`);
    return out;
  };
  const isIndex = (id: string) => path.normalize(id.split("?")[0]!) === path.normalize(index);
  return {
    name: "saastemly:page",
    enforce: "pre",
    resolveId(id) {
      if (id === ENTRY || id.endsWith(ENTRY)) return RESOLVED;
      if (isIndex(id)) return index;
      return null;
    },
    load(id) {
      if (id === RESOLVED) return entry(root, clients);
      if (isIndex(id)) return html();
      return null;
    },
    configureServer(server) {
      return () =>
        server.middlewares.use((req, res, next) => {
          const url = req.url ?? "/";
          const pathname = url.split("?")[0]!;
          const page = pathname === "/index.html" || !/\.\w+$/.test(pathname);
          const navigation =
            pathname === "/index.html" ||
            req.headers["sec-fetch-dest"] === "document" ||
            Boolean(req.headers.accept?.includes("text/html"));
          if (req.method !== "GET" || !page || pathname.startsWith("/@") || pathname.startsWith("/api") || !navigation)
            return next();
          server.transformIndexHtml(url, html()).then(
            (out) => {
              res.setHeader("Content-Type", "text/html");
              res.end(out);
            },
            (e: unknown) => next(e),
          );
        });
    },
  };
}

export function defineProject(options: ProjectOptions) {
  const { root, base, locales = ["en", "ar"], properNouns = [], apps = {}, ignore = [] } = options;
  const branding = brandingOf(root);
  const owner = branding.name ?? "This application";
  const banner =
    `/*! ${owner} — © ${new Date().getFullYear()}. All rights reserved. Proprietary.\n` +
    ` * This is a minified build delivered only to run the application in your browser.\n` +
    ` * Copying, redistribution, or reverse engineering of this bundle is not permitted. */`;
  const ownSource = new RegExp(
    `^${posix(root).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/(payloadcms-config-backend|payloadcms-config-frontend|custom-ts-backend|custom-ts-frontend|lib|state-machines|validators|transformers)/.*\\.ts$`,
  );
  const ignored = [...IGNORED, ...Object.values(apps).map((d) => `${d}/**`), ...ignore];

  return defineConfig(({ command, isPreview, mode }) => {
    const raw = loadEnv(mode, root, "");
    readPublicEnv(raw);
    const build = readBuildEnv(raw);
    const app = apps[mode];
    const locale = app ? undefined : build.I18N_LOCALE;
    return {
      root,
      envPrefix: "PUBLIC_",
      resolve: { alias: [{ find: /^#i18n\//, replacement: `${posix(path.join(root, GENERATED))}/` }] },
      base: !app && (command === "build" || isPreview) ? base : "/",
      define: locale ? { [STATIC_LOCALE]: JSON.stringify(locale) } : {},
      plugins: [
        ...designSystem(),
        i18n(root),
        localeText(locale, locales, ownSource),
        ...options.backend({ mode, banner }),
        page(root, branding, typeof options.clients === "function" ? options.clients({ mode }) : options.clients),
      ],
      ...(options.test ? { test: options.test } : {}),
      build: {
        rollupOptions: { input: path.join(root, "index.html"), output: { postBanner: banner } },
        outDir: app ?? "mock",
        emptyOutDir: Boolean(app) || !build.I18N_APPEND,
        minify: "oxc",
      },
      fmt: {
        ignorePatterns: ["bun.lock", ...ignored],
        printWidth: 120,
        sortPackageJson: true,
      },
      lint: {
        ignorePatterns: ignored,
        jsPlugins: [
          { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
          { name: "saastemly", specifier: "saastemlycrm-design-system/lint" },
        ],
        rules: {
          "vite-plus/prefer-vite-plus-imports": "error",
          ...recommended,
          "saastemly/sentence-case-titles": ["warn", { properNouns }],
        },
        overrides: [
          {
            files: [
              "payloadcms-config-backend/**",
              "payloadcms-config-frontend/**",
              "custom-ts-backend/**",
              "custom-ts-frontend/**",
              "lib/**",
              "state-machines/**",
              "test-features/**",
            ],
            rules: {
              "no-restricted-imports": [
                "error",
                {
                  ...(recommended["no-restricted-imports"] as [string, { paths: unknown[]; patterns?: unknown[] }])[1],
                  paths: [
                    ...(recommended["no-restricted-imports"] as [string, { paths: unknown[] }])[1].paths,
                    {
                      name: "zod",
                      message: "zod lives in validators/ and transformers/; import their schemas instead.",
                    },
                  ],
                },
              ],
            },
          },
          {
            files: ["validators/**", "transformers/**"],
            rules: { "no-restricted-imports": recommended["no-restricted-imports"] },
          },
          { files: ["app/**", "vite.config.ts"], rules: { "no-restricted-imports": "off" } },
        ],
        options: { typeAware: true, typeCheck: true },
      },
    } as UserConfig;
  });
}
