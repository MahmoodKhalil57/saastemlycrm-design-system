import type { Access, PayloadRequest } from "payload";

export type Words = string | { en: string; ar: string };

export const words = (text: { en: string; ar: string }): string => text as unknown as string;

export const asText = (text: Words): string => (typeof text === "string" ? text : words(text));

export const inLanguage = (req: { locale?: unknown } | undefined, text: { en: string; ar: string }): string =>
  req?.locale === "ar" ? text.ar : text.en;

export const loggedIn: Access = ({ req }) => Boolean(req.user);

export const anyone: Access = () => true;

export const scalar = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

export const idOf = (v: unknown): string | undefined =>
  (v && typeof v === "object" ? scalar((v as { id?: unknown }).id) : scalar(v)) || undefined;

export const ruleError = (message: string) => Object.assign(new Error(message), { status: 400, name: "APIError" });

export const reply = (body: unknown, status = 200) => Response.json(body, { status });

export const refuse = (message: string, status = 403) => reply({ errors: [{ message }] }, status);

export async function findAll(
  req: { payload: Pick<PayloadRequest["payload"], "find"> },
  collection: string,
  where?: Record<string, unknown>,
) {
  const found = await req.payload.find({
    collection,
    pagination: false,
    depth: 0,
    ...(where ? { where } : {}),
  } as never);
  return found.docs as unknown as Record<string, unknown>[];
}

export type Host = (command: string, args?: Record<string, unknown>) => Promise<unknown>;

export const hostOf = (req: PayloadRequest): Host | undefined => req.context?.host as Host | undefined;

interface FileStore {
  getFile(collection: string, filename: string): Promise<{ blob: Blob } | undefined>;
}

export async function uploadedBase64(req: PayloadRequest, collection: string, filename: string) {
  const store = (req.payload as unknown as { store?: FileStore }).store;
  const file = await store?.getFile(collection, filename);
  if (!file) return undefined;
  const bytes = new Uint8Array(await file.blob.arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

const LOCALIZED = "\u0001";

export interface Parser<T> {
  safeParse(input: unknown): { success: true; data: T } | { success: false; error: { issues: { message: string }[] } };
  parse(input: unknown): T;
}

export const say = (text: { en: string; ar: string }) => ({ error: () => LOCALIZED + JSON.stringify(text) });

export function messageOf(message: string, req?: { locale?: unknown }): string {
  if (!message.startsWith(LOCALIZED)) return message;
  try {
    return inLanguage(req, JSON.parse(message.slice(1)) as { en: string; ar: string });
  } catch {
    return message.slice(1);
  }
}

export const field =
  <T>(schema: Parser<T>) =>
  (value: unknown, options: { req?: { locale?: unknown } } = {}): true | string => {
    if (value == null || value === "") return true;
    const result = schema.safeParse(value);
    return result.success ? true : messageOf(result.error.issues[0]?.message ?? "This value isn't valid.", options.req);
  };

export const transform =
  <T>(schema: Parser<T>) =>
  ({ value }: { value?: unknown }) => {
    if (value == null || value === "") return value;
    const result = schema.safeParse(value);
    return result.success ? result.data : value;
  };
