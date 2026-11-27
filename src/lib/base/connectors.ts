export type ConnectStep =
  | { kind: "code"; code: string; url: string; open?: () => void }
  | { kind: "browser"; url: string; open?: () => void };

export interface ConnectionStatus {
  connected: boolean;
  account?: string;
}

export interface Connector {
  status(): Promise<ConnectionStatus>;
  connect(show: (step: ConnectStep) => void): Promise<ConnectionStatus>;
  disconnect?(): Promise<void>;
}

let connectors: Readonly<Record<string, Connector>> = {};

export function setConnectors(next: Record<string, Connector> | undefined) {
  connectors = { ...next };
}

export const connectorFor = (provider: string): Connector | undefined => connectors[provider];
