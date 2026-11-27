import preview from "#.storybook/preview";
import { html } from "lit";
import { expect, fn, spyOn, waitFor } from "storybook/test";
import "./connection.ts";
import type { ConnectStep, ConnectionStatus, Connector } from "../../../lib/base/connectors.ts";
import type { UiConnection } from "./connection.ts";

type ConnectionArgs = {
  label: string;
  connector?: Connector;
  onChange: (detail: { connected: boolean }) => void;
};

const never = <T>() => new Promise<T>(() => undefined);

const fake = ({
  status = () => Promise.resolve<ConnectionStatus>({ connected: false }),
  connect = () => never<ConnectionStatus>(),
  disconnect = () => Promise.resolve(),
}: Partial<Connector> = {}): Connector => ({ status: fn(status), connect: fn(connect), disconnect: fn(disconnect) });

const code = (open?: () => void): ConnectStep => ({
  kind: "code",
  code: "WDJB-MJHT",
  url: "https://github.com/login/device",
  ...(open ? { open } : {}),
});

const opened = fn();

const meta = preview.type<{ args: ConnectionArgs }>().meta({
  title: "Composed/Actions/Connection",
  component: "ui-connection",
  args: { label: "GitHub", onChange: fn() },
  render: (args) =>
    html`<ui-connection
      .label=${args.label}
      .connector=${args.connector}
      @ui-change=${(e: CustomEvent<{ connected: boolean }>) => args.onChange(e.detail)}
    ></ui-connection>`,
});

export const Unavailable = meta.story({
  name: "Unavailable outside the desktop app",
  play: async ({ canvas }) => {
    await expect(await canvas.findByText("Connecting GitHub works in the desktop app.")).toBeVisible();
  },
});

export const Checking = meta.story({
  args: { connector: fake({ status: () => never() }) },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector("ui-loading")).toBeTruthy());
  },
});

export const NotConnected = meta.story({
  name: "Not connected",
  args: { connector: fake() },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText("Not connected")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Connect GitHub" })).toBeEnabled();
  },
});

export const EnterCode = meta.story({
  name: "Waiting: enter a code",
  args: { connector: fake({ connect: (show) => (show(code(opened)), never()) }) },
  beforeEach: () => {
    spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Connect GitHub" }));
    await expect(await canvas.findByText("WDJB-MJHT")).toBeVisible();
    await expect(canvas.getByText("Waiting for you to approve")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Copy code" }));
    await expect(navigator.clipboard.writeText).toHaveBeenCalledWith("WDJB-MJHT");
    await expect(await canvas.findByRole("button", { name: "Code copied" })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Open GitHub" }));
    await expect(opened).toHaveBeenCalled();
  },
});

export const CopyRefused = meta.story({
  name: "Waiting: copying refused by the browser",
  args: { connector: fake({ connect: (show) => (show(code()), never()) }) },
  beforeEach: () => {
    spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("Denied"));
  },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Connect GitHub" }));
    await userEvent.click(await canvas.findByRole("button", { name: "Copy code" }));
    await expect(navigator.clipboard.writeText).toHaveBeenCalled();
    await expect(canvas.getByRole("button", { name: "Copy code" })).toBeVisible();
    const open = canvasElement.querySelector<HTMLElementTagNameMap["ui-button"]>("ui-button[target=_blank]")!;
    await expect(open.href).toBe("https://github.com/login/device");
  },
});

export const InBrowser = meta.story({
  name: "Waiting: finish in the browser",
  args: {
    label: "Cloudflare",
    connector: fake({
      connect: (show) => (show({ kind: "browser", url: "https://dash.cloudflare.com/oauth2/auth" }), never()),
    }),
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Connect Cloudflare" }));
    await expect(await canvas.findByText("Finish signing in to Cloudflare in your browser.")).toBeVisible();
    await expect(canvas.getByRole("link", { name: "Open the sign-in page again" })).toBeVisible();
  },
});

export const BeforeFirstStep = meta.story({
  name: "Waiting: before the first step",
  args: { connector: fake() },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Connect GitHub" }));
    await expect(await canvas.findByText("Waiting for you to approve")).toBeVisible();
  },
});

export const SignsIn = meta.story({
  name: "Signing in completes",
  args: {
    connector: fake({
      connect: (show) => (show(code()), Promise.resolve({ connected: true, account: "@layla" })),
    }),
  },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Connect GitHub" }));
    await expect(await canvas.findByText("Connected as @layla")).toBeVisible();
    await expect(args.onChange).toHaveBeenCalledWith({ connected: true });
  },
});

export const SignInEndsSignedOut = meta.story({
  name: "Signing in ends without a connection",
  args: { connector: fake({ connect: () => Promise.resolve({ connected: false }) }) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Connect GitHub" }));
    await expect(await canvas.findByText("Not connected")).toBeVisible();
  },
});

export const Connected = meta.story({
  args: { connector: fake({ status: () => Promise.resolve({ connected: true, account: "@layla" }) }) },
  play: async ({ canvas, userEvent, args }) => {
    await expect(await canvas.findByText("Connected as @layla")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Disconnect" }));
    await expect(await canvas.findByRole("button", { name: "Connect GitHub" })).toBeVisible();
    await expect(args.connector!.disconnect).toHaveBeenCalled();
    await expect(args.onChange).toHaveBeenCalledWith({ connected: false });
  },
});

export const ConnectedWithoutAccount = meta.story({
  name: "Connected without an account name",
  args: { connector: fake({ status: () => Promise.resolve({ connected: true }) }) },
  play: async ({ canvas }) => {
    await expect(await canvas.findByRole("button", { name: "Disconnect" })).toBeVisible();
  },
});

export const SignInAccountMissing = meta.story({
  name: "Signing in without an account name",
  args: { connector: fake({ connect: () => Promise.resolve({ connected: true }) }) },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Connect GitHub" }));
    await expect(await canvas.findByRole("button", { name: "Disconnect" })).toBeVisible();
  },
});

export const Failed = meta.story({
  name: "Sign-in failed",
  args: { connector: fake({ connect: () => Promise.reject(new Error("Sign-in was cancelled on GitHub.")) }) },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Connect GitHub" }));
    await expect(await canvas.findByText("Sign-in was cancelled on GitHub.")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Try again" }));
    await expect(args.connector!.connect).toHaveBeenCalledTimes(2);
  },
});

export const StatusFailed = meta.story({
  name: "Status check failed",
  args: { connector: fake({ status: () => Promise.reject("The credential store is locked.") }) },
  play: async ({ canvas }) => {
    await expect(await canvas.findByText("The credential store is locked.")).toBeVisible();
  },
});

export const DisconnectFailed = meta.story({
  name: "Disconnect failed",
  args: {
    connector: fake({
      status: () => Promise.resolve({ connected: true, account: "@layla" }),
      disconnect: () => Promise.reject(404),
    }),
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(await canvas.findByRole("button", { name: "Disconnect" }));
    await expect(await canvas.findByText("404")).toBeVisible();
  },
});

export const ConnectorSwapped = meta.story({
  name: "Connector swapped after the first check",
  args: { connector: fake() },
  play: async ({ canvas, canvasElement }) => {
    await expect(await canvas.findByText("Not connected")).toBeVisible();
    const el = canvasElement.querySelector<UiConnection>("ui-connection")!;
    el.connector = fake({ status: () => Promise.resolve({ connected: true, account: "@omar" }) });
    await expect(await canvas.findByText("Connected as @omar")).toBeVisible();
  },
});

export const NoConnectorActions = meta.story({
  name: "Actions without a connector do nothing",
  play: async ({ canvasElement }) => {
    const el = canvasElement.querySelector<UiConnection>("ui-connection")! as unknown as {
      connect(): Promise<void>;
      disconnect(): Promise<void>;
      textContent: string;
    };
    await el.connect();
    await el.disconnect();
    await expect(el.textContent).toContain("works in the desktop app");
  },
});

export const ManagedElsewhere = meta.story({
  name: "Connected through a login managed elsewhere",
  args: {
    connector: {
      status: fn(() => Promise.resolve({ connected: true, account: "@layla" })),
      connect: fn(() => never<ConnectionStatus>()),
    },
  },
  play: async ({ canvas, canvasElement }) => {
    await expect(await canvas.findByText("Connected as @layla")).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Disconnect" })).toBeNull();
    const el = canvasElement.querySelector<UiConnection>("ui-connection")! as unknown as {
      disconnect(): Promise<void>;
    };
    await el.disconnect();
    await expect(canvas.getByText("Connected as @layla")).toBeVisible();
  },
});
