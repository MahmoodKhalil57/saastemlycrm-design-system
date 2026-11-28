import preview from "#.storybook/preview";
import { html } from "lit";
import { expect, fn } from "storybook/test";
import "./json-editor.ts";

type Change = CustomEvent<{ value: unknown }>;

const meta = preview
  .type<{
    args: {
      label: string;
      value: unknown;
      words: Record<string, string>;
      readonly: boolean;
      onChange: (value: unknown) => void;
    };
  }>()
  .meta({
    component: "ui-json-editor",
    args: {
      label: "Settings",
      value: { title: "Harbour cafe", seats: 24, open: true, tags: ["coffee", "breakfast"] },
      words: {} as Record<string, string>,
      readonly: false,
      onChange: fn(),
    },
    render: (args) =>
      html`<ui-json-editor
        .label=${args.label}
        .value=${args.value as never}
        .words=${args.words}
        .readonly=${args.readonly}
        @ui-change=${(e: Change) => args.onChange(e.detail.value)}
      ></ui-json-editor>`,
  });

export const PlainSettings = meta.story({
  name: "Plain settings",
  play: async ({ canvas, userEvent, args }) => {
    await expect(canvas.getByText("Title")).toBeVisible();
    await expect(canvas.getByText("Seats")).toBeVisible();
    const title = canvas.getByRole("textbox", { name: "Title" });
    await userEvent.clear(title);
    await userEvent.type(title, "Pier cafe");
    await expect(args.onChange).toHaveBeenLastCalledWith({
      title: "Pier cafe",
      seats: 24,
      open: true,
      tags: ["coffee", "breakfast"],
    });
  },
});

export const ListRows = meta.story({
  name: "List rows",
  args: { value: ["coffee", "breakfast"], label: "Tags" },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Add another" }));
    await expect(args.onChange).toHaveBeenLastCalledWith(["coffee", "breakfast", ""]);
    await userEvent.click(canvas.getByRole("button", { name: "Remove Tags 1" }));
    await expect(args.onChange).toHaveBeenLastCalledWith(["breakfast", ""]);
  },
});

export const ConfigValue = meta.story({
  name: "Config value",
  args: {
    label: "Navigation",
    words: { config_nav_projects: "Projects" },
    value: {
      label: { $t: "config_nav_projects" },
      icon: "globe",
      who: "#lib.collections.loggedIn",
      collections: { $ref: "payloadcms-config-backend/config.json#/collections" },
      header: { $use: "#lib.ds.header", with: [{ rows: 2 }] },
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Projects")).toBeVisible();
    await expect(canvas.getByText("Logged in")).toBeVisible();
    await expect(canvas.getByText("Collections", { selector: "span:not(.text-label-lg)" })).toBeVisible();
    await expect(canvas.getByText("Built by")).toBeVisible();
    await expect(canvas.getByRole("spinbutton", { name: "Rows" })).toHaveValue(2);
  },
});

export const RawJson = meta.story({
  name: "Edit as JSON",
  args: { value: { seats: 24 } },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("switch", { name: "Edit as JSON" }));
    const box = canvas.getByRole("textbox", { name: "Settings" });
    await userEvent.clear(box);
    await userEvent.type(box, "{{");
    await expect(canvas.getByText("That isn't valid JSON yet.")).toBeVisible();
    await userEvent.clear(box);
    await userEvent.type(box, '{{"seats": 30}');
    await expect(args.onChange).toHaveBeenLastCalledWith({ seats: 30 });
  },
});

export const ReadOnly = meta.story({
  name: "Read-only",
  args: { readonly: true, value: ["coffee"] },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("button", { name: "Add another" })).toBeNull();
    await expect(canvas.getByRole("textbox")).toHaveAttribute("readonly");
  },
});
