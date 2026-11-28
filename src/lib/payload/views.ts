import type { Payload, PayloadRequest } from "payload";
import { parse, stringify } from "qs-esm";
import { matchPath } from "../widgets/places.ts";

export type ReadPayload = Pick<Payload, "find" | "findByID" | "findGlobal" | "count">;

export type ViewRequest = Omit<PayloadRequest, "payload"> & { payload: ReadPayload };

export interface ViewEndpoint {
  path: string;
  method: "get";
  handler: (req: ViewRequest) => Promise<Response> | Response;
}

export type Forward = (request: Request) => Promise<Response>;

const PASSED = ["cookie", "authorization", "accept-language"];

const READ_OPTIONS = ["where", "limit", "page", "depth", "sort", "locale", "pagination", "select", "fallbackLocale"];

const queryOf = (options: Record<string, unknown>) =>
  Object.fromEntries(
    READ_OPTIONS.filter((k) => options[k] !== undefined).map((k) => [
      k === "fallbackLocale" ? "fallback-locale" : k,
      options[k],
    ]),
  );

class ReadError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = status === 404 ? "NotFound" : "APIError";
    this.status = status;
  }
}

export class ViewApi {
  readonly #views: ViewEndpoint[];
  readonly #next: Forward;
  readonly #route: string;
  readonly #users: string;

  constructor(views: ViewEndpoint[], next: Forward, { apiRoute = "/api", users = "users" } = {}) {
    this.#views = views;
    this.#next = next;
    this.#route = apiRoute;
    this.#users = users;
  }

  async handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const inside = url.pathname === this.#route || url.pathname.startsWith(`${this.#route}/`);
    if (!inside || request.method !== "GET") return this.#next(request);
    const sub = url.pathname.slice(this.#route.length) || "/";
    for (const view of this.#views) {
      const params = view.method === "get" ? matchPath(view.path, sub) : null;
      if (params) return this.#run(view, params, request, url);
    }
    return this.#next(request);
  }

  async #run(view: ViewEndpoint, routeParams: Record<string, string>, request: Request, url: URL): Promise<Response> {
    const headers = new Headers();
    for (const name of PASSED) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const read = async (path: string, options: Record<string, unknown> = {}) => {
      const search = stringify(queryOf(options), { addQueryPrefix: true });
      const response = await this.#next(new Request(`${url.origin}${this.#route}${path}${search}`, { headers }));
      const body = (await response.json().catch(() => null)) as { errors?: { message?: string }[] } | null;
      if (!response.ok) throw new ReadError(body?.errors?.[0]?.message ?? `Reading ${path} failed.`, response.status);
      return body;
    };
    const me = (await read(`/${this.#users}/me`).catch(() => null)) as { user?: unknown } | null;
    const query = parse(url.search, { ignoreQueryPrefix: true, depth: 10 }) as Record<string, unknown>;
    const payload: ReadPayload = {
      find: ((o: { collection: string } & Record<string, unknown>) => read(`/${o.collection}`, o)) as never,
      findByID: ((o: { collection: string; id: string | number } & Record<string, unknown>) =>
        read(`/${o.collection}/${encodeURIComponent(String(o.id))}`, o)) as never,
      findGlobal: ((o: { slug: string } & Record<string, unknown>) => read(`/globals/${o.slug}`, o)) as never,
      count: ((o: { collection: string } & Record<string, unknown>) => read(`/${o.collection}/count`, o)) as never,
    };
    const req = {
      payload,
      user: me?.user ?? null,
      locale: typeof query.locale === "string" ? query.locale : undefined,
      query,
      routeParams,
      searchParams: url.searchParams,
      headers: request.headers,
      context: {},
      json: () => request.clone().json(),
    } as unknown as ViewRequest;
    try {
      return await view.handler(req);
    } catch (e) {
      const status = e instanceof ReadError ? e.status : 500;
      return Response.json({ errors: [{ message: e instanceof Error ? e.message : String(e) }] }, { status });
    }
  }
}
