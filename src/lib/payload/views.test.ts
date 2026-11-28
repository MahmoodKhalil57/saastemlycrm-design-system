import { describe, expect, it } from "vite-plus/test";
import { dashboardOf, viewsOf } from "../contracts/config.ts";
import { ViewApi, type ViewEndpoint } from "./views.ts";

const backend = (log: string[]) => async (request: Request) => {
  const url = new URL(request.url);
  log.push(`${request.method} ${url.pathname}${url.search} ${request.headers.get("authorization") ?? ""}`);
  if (url.pathname === "/api/users/me") return Response.json({ user: { id: "u1", role: "sales" } });
  if (url.pathname === "/api/cases") return Response.json({ docs: [{ id: "c1" }], totalDocs: 1 });
  if (url.pathname === "/api/cases/missing")
    return Response.json({ errors: [{ message: "Not Found" }] }, { status: 404 });
  return Response.json({ passed: url.pathname });
};

const views: ViewEndpoint[] = [
  {
    path: "/home/:id",
    method: "get",
    handler: async (req) => {
      const found = await req.payload.find({ collection: "cases", where: { stage: { equals: "New" } }, limit: 5 });
      return Response.json({ id: req.routeParams?.id, user: req.user?.id, locale: req.locale, total: found.totalDocs });
    },
  },
  {
    path: "/broken",
    method: "get",
    handler: async (req) => Response.json(await req.payload.findByID({ collection: "cases", id: "missing" })),
  },
];

describe("ViewApi", () => {
  it("answers a view with the signed-in user, reading through the backend's API", async () => {
    const log: string[] = [];
    const api = new ViewApi(views, backend(log));
    const r = await api.handle(new Request("http://x/api/home/42?locale=ar", { headers: { authorization: "JWT t" } }));
    expect(await r.json()).toEqual({ id: "42", user: "u1", locale: "ar", total: 1 });
    expect(log).toEqual(["GET /api/users/me JWT t", "GET /api/cases?where%5Bstage%5D%5Bequals%5D=New&limit=5 JWT t"]);
  });

  it("passes everything else to the backend", async () => {
    const log: string[] = [];
    const api = new ViewApi(views, backend(log));
    expect(await (await api.handle(new Request("http://x/api/cases/7"))).json()).toEqual({ passed: "/api/cases/7" });
    expect(await (await api.handle(new Request("http://x/api/home/1", { method: "POST" }))).json()).toEqual({
      passed: "/api/home/1",
    });
    expect(await (await api.handle(new Request("http://x/other"))).json()).toEqual({ passed: "/other" });
  });

  it("turns a failed read into the backend's status", async () => {
    const r = await new ViewApi(views, backend([])).handle(new Request("http://x/api/broken"));
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ errors: [{ message: "Not Found" }] });
  });
});

describe("dashboardOf and viewsOf", () => {
  const condition = () => true;
  const hook = () => undefined;
  const backendConfig = {
    collections: [
      {
        slug: "cases",
        hooks: { beforeChange: ["#backend.cases.hook"] },
        fields: [{ name: "x", type: "text", admin: { condition: "#frontend.cases.show" } }],
      },
    ],
    endpoints: [{ path: "/write", method: "post", handler: "#backend.write" }],
  } as never;
  const frontendConfig = {
    admin: { meta: { titleSuffix: "· Test" } },
    endpoints: [{ path: "/home", method: "get", handler: "#frontend.home.view" }],
  } as never;
  const code = { "frontend.cases.show": condition, "frontend.home.view": hook };

  it("resolves only field conditions for the browser and leaves backend names alone", () => {
    const d = dashboardOf(backendConfig, frontendConfig, code);
    const c = d.collections[0] as unknown as { hooks: unknown; fields: { admin: { condition: unknown } }[] };
    expect(c.fields[0]!.admin.condition).toBe(condition);
    expect(c.hooks).toEqual({ beforeChange: ["#backend.cases.hook"] });
    expect(d.admin?.meta?.titleSuffix).toBe("· Test");
    expect(d.endpoints?.map((e) => e.path)).toEqual(["/write", "/home"]);
  });

  it("resolves view handlers from frontend code", () => {
    expect(viewsOf(frontendConfig, code)[0]!.handler).toBe(hook);
  });
});
