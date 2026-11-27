import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { defineConfig, loadEnv, type Plugin, type PluginOption, type UserConfig } from "vite-plus";
import { recommended } from "../lint/index.js";
import { readBuildEnv, readPublicEnv } from "../src/lib/env.ts";
import { designSystem, i18n, localeText, STATIC_LOCALE } from "./index.ts";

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
  test?: UserConfig["test"];
}

interface Branding {
  name?: string;
  description?: string;
}

const PAGE = readFileSync(new URL("./page.html", import.meta.url), "utf8");
const IGNORED = ["src/i18n/paraglide/**", "project.inlang/cache/**", "mock/**", "dist/**"];

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const inner = (html: string, tag: string) =>
  new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`).exec(html)?.[1]?.trim() ?? "";

function brandingOf(root: string): Branding {
  const file = path.join(root, "src/seed/globals/branding.json");
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Branding) : {};
}

function page(branding: Branding): Plugin {
  return {
    name: "saastemly:page",
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        let out = PAGE.replace("<!-- project head -->", inner(html, "head")).replace(
          "<!-- project body -->",
          inner(html, "body"),
        );
        if (branding.name) out = out.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(branding.name)}</title>`);
        if (branding.description)
          out = out.replace(
            /(<meta\s+name="description"\s+content=")[^"]*(")/,
            `$1${escapeHtml(branding.description)}$2`,
          );
        return out;
      },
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
    `^${path
      .join(root, "src")
      .replaceAll("\\", "/")
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/.*\\.ts$`,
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
      base: !app && (command === "build" || isPreview) ? base : "/",
      define: locale ? { [STATIC_LOCALE]: JSON.stringify(locale) } : {},
      plugins: [
        ...designSystem(),
        i18n(root),
        localeText(locale, locales, ownSource),
        ...options.backend({ mode, banner }),
        page(branding),
      ],
      ...(options.test ? { test: options.test } : {}),
      build: {
        outDir: app ?? "mock",
        emptyOutDir: Boolean(app) || !build.I18N_APPEND,
        minify: "oxc",
        rollupOptions: { output: { postBanner: banner } },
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
        overrides: [{ files: ["app/**", "vite.config.ts"], rules: { "no-restricted-imports": "off" } }],
        options: { typeAware: true, typeCheck: true },
      },
    } as UserConfig;
  });
}
