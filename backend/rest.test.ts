// The REST API (backend/rest.ts) through the kit's restRoute, as /api/v1 serves it: the caller's own API tokens, the operations
// mirroring the MCP tools, and openapi.json as committed.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkOpsMirrorTools, openApiDocument, restRoute } from "next-app-kit/rest";
import { signedInCookie } from "next-app-kit/testing";
import { createApiToken, type RestCaller } from "next-app-kit/tokens";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { addVersion } from "./files";
import { mcpContext } from "./mcp";
import { OPEN_API, openApiFile, REST_OPS } from "./rest";
import { OWNER, testRuntime, type TestRuntime } from "./testing/runtime";

let rt: TestRuntime;
beforeEach(() => {
  rt = testRuntime();
});
afterEach(() => rt.store.close());

const BASE = "https://preview.example.com";

function request(method: string, path: string, opts: { body?: unknown; token?: string } = {}): Request {
  const headers: Record<string, string> = {};
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  return new Request(`${BASE}/api/v1${path}`, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) });
}

/** A request as /api/v1 answers it, the caller found from its token as in production. */
async function withToken(method: string, path: string, token?: string, body?: unknown): Promise<Response> {
  const req = request(method, path, { token, body });
  return restRoute(req, REST_OPS, rt, await rt.apiCaller(req), { base: BASE, log: () => {} });
}

/** A request from a given caller (who they are is restCaller's, tested in accounts.test.ts). */
const call = (method: string, path: string, body: unknown, caller: RestCaller) =>
  restRoute(request(method, path, { body }), REST_OPS, rt, caller, { base: BASE, log: () => {} });

async function json<T = Record<string, unknown>>(r: Response): Promise<T> {
  return (await r.json()) as T;
}

/** The owner's person id, as Better Auth knows them. */
async function owner(): Promise<string> {
  const auth = await rt.auth();
  return (await rt.person(new Headers({ cookie: await signedInCookie(auth, OWNER) })))!.id;
}

describe("API tokens", () => {
  it("makes, lists and revokes the caller's own API tokens (signed in through OAuth)", async () => {
    const me: RestCaller = { person: await owner(), actor: `${OWNER} via Claude`, scope: "read+write", kind: "oauth" };
    const made = await call("POST", "/tokens", { name: "workshop", scope: "read+write", expiresInDays: null }, me);
    expect(made.status).toBe(201);
    const t = await json<{ id: string; token: string; scope: string; expires_at: string | null }>(made);
    expect(t).toMatchObject({ scope: "read+write", expires_at: null });
    expect(t.token.startsWith("preview_")).toBe(true);
    const list = await json<{ tokens: { id: string }[] }>(await call("GET", "/tokens", undefined, me));
    expect(list.tokens.map((x) => x.id)).toEqual([t.id]);
    expect(JSON.stringify(list)).not.toContain(t.token);
    expect((await call("DELETE", `/tokens/${t.id}`, undefined, me)).status).toBe(204);
    expect((await call("DELETE", `/tokens/${t.id}`, undefined, me)).status).toBe(404);
  });

  it("tokenManagementRefusesApiTokens: an API token may list tokens but neither make nor revoke one (403 forbidden)", async () => {
    const person = await owner();
    const auth = await rt.auth();
    const kept = await createApiToken(auth, person, { name: "reader", scope: "read", expiresInDays: null });
    if ("error" in kept) throw new Error(kept.error);
    const writer = await createApiToken(auth, person, { name: "workshop", scope: "read+write", expiresInDays: null });
    if ("error" in writer) throw new Error(writer.error);
    const made = await withToken("POST", "/tokens", writer.token, { name: "more", scope: "read+write", expiresInDays: null });
    expect(made.status).toBe(403);
    expect(await json(made)).toMatchObject({ code: "forbidden" });
    const revoked = await withToken("DELETE", `/tokens/${kept.id}`, writer.token);
    expect(revoked.status).toBe(403);
    expect((await withToken("GET", "/tokens", writer.token)).status).toBe(200);
    expect((await withToken("GET", "/tokens")).status).toBe(401);
  });

  it("tokenManagementGoesByKind: the caller's kind decides, never what its actor says", async () => {
    const person = await owner();
    const body = { name: "x", scope: "read", expiresInDays: 30 };
    expect((await call("POST", "/tokens", body, { person, actor: `${OWNER} via Claude`, scope: "read+write", kind: "token" })).status).toBe(403);
    expect((await call("POST", "/tokens", body, { person, actor: OWNER, scope: "read+write", kind: "oauth" })).status).toBe(201);
  });
});

describe("the table", () => {
  it("openapiIsCurrent: the committed openapi.json is the table's document (npm run generate writes it)", () => {
    const committed = JSON.parse(readFileSync(join(import.meta.dirname, "..", "openapi.json"), "utf8")) as unknown;
    expect(committed).toEqual(openApiFile());
    expect(openApiFile()).toEqual(openApiDocument(REST_OPS, { ...OPEN_API, serverUrl: "https://preview.example.com/api/v1" }));
  });

  it("names the MCP tool each operation mirrors, or why none", () => {
    expect(REST_OPS.every((o) => (o.tool === undefined) !== (o.noTool === undefined))).toBe(true);
  });

  it("everyToolHasAnOperation: every MCP tool has the operation that mirrors it, and every operation's tool exists", async () => {
    // Uploads by URL are MCP's alone; add_version's REST is the multipart route outside the table (backend/mcp.test.ts checks those routes).
    const tools = (await mcpContext(rt)).tools.filter((t) => t.name !== "create_upload" && t.name !== "add_version");
    expect(() => checkOpsMirrorTools(REST_OPS, tools)).not.toThrow();
    expect(() => checkOpsMirrorTools(REST_OPS, [...tools, { name: "a_tool_without_an_operation" }])).toThrow();
  });
});

describe("customers and models", () => {
  it("a read token gets 403 on POST /customers, and may GET", async () => {
    const auth = await rt.auth();
    const reader = await createApiToken(auth, await owner(), { name: "reader", scope: "read", expiresInDays: null });
    if ("error" in reader) throw new Error(reader.error);
    expect((await withToken("POST", "/customers", reader.token, { name: "Ada" })).status).toBe(403);
    expect((await withToken("GET", "/customers", reader.token)).status).toBe(200);
  });

  it("answers plain data: no guidance, links and refusals by their reason", async () => {
    const me: RestCaller = { person: await owner(), actor: OWNER, scope: "read+write", kind: "oauth" };
    const made = await call("POST", "/customers", { name: "Ada", language: "en" }, me);
    expect(made.status).toBe(201);
    const c = await json<{ id: string; link_url: string; guidance?: unknown }>(made);
    expect(c.link_url).toMatch(/\/k\//);
    expect(c.guidance).toBeUndefined();
    expect((await call("POST", "/customers", { name: "" }, me)).status).toBe(400);
    expect((await call("GET", "/customers/nope", undefined, me)).status).toBe(404);
    expect((await call("PATCH", `/customers/${c.id}`, { note: "hi" }, me)).status).toBe(200);
    const mm = await call("POST", "/models", { customerId: c.id, title: "Bracket" }, me);
    expect(mm.status).toBe(201);
    const m = await json<{ id: string; link_url: string }>(mm);
    expect(m.link_url).toBe(`${c.link_url}/${m.id}`);
    expect((await call("POST", "/models", { customerId: "nope", title: "x" }, me)).status).toBe(404);
    expect((await json<{ models: unknown[] }>(await call("GET", `/models?customer=${c.id}`, undefined, me))).models).toHaveLength(1);
    expect((await json<{ versions: unknown[] }>(await call("GET", `/models/${m.id}/versions`, undefined, me))).versions).toEqual([]);
    expect((await call("GET", "/models/nope/versions", undefined, me)).status).toBe(404);
    const revoked = await call("DELETE", `/customers/${c.id}/link`, undefined, me);
    expect((await json<{ link_url: unknown }>(revoked)).link_url).toBeNull();
    const renewed = await call("POST", `/customers/${c.id}/link`, undefined, me);
    expect((await json<{ link_url: unknown }>(renewed)).link_url).toMatch(/\/k\//);
  });
});

describe("versions", () => {
  it("POST /versions/{id}/facts reads the 3MF again; a read token gets 403", async () => {
    const me: RestCaller = { person: await owner(), actor: OWNER, scope: "read+write", kind: "oauth" };
    const c = await json<{ id: string }>(await call("POST", "/customers", { name: "Ada" }, me));
    const m = await json<{ id: string }>(await call("POST", "/models", { customerId: c.id, title: "Spulenhalter" }, me));
    const fixture = (name: string) => ({ path: join(import.meta.dirname, "fixtures", name) });
    const v = await addVersion(rt, m.id, { threemf: fixture("plates.3mf"), preview: fixture("preview.png"), drawings: [] });
    if (!v.ok) throw new Error(v.message);
    const r = await call("POST", `/versions/${v.value.id}/facts`, undefined, me);
    expect(r.status).toBe(200);
    expect(await json(r)).toEqual({ parts: 3 });
    expect((await call("POST", "/versions/nope/facts", undefined, me)).status).toBe(404);
    const auth = await rt.auth();
    const reader = await createApiToken(auth, await owner(), { name: "reader", scope: "read", expiresInDays: null });
    if ("error" in reader) throw new Error(reader.error);
    expect((await withToken("POST", `/versions/${v.value.id}/facts`, reader.token)).status).toBe(403);
  });

  it("POST /versions/{id}/slice asks the slicer again; an instance without one answers 400", async () => {
    const me: RestCaller = { person: await owner(), actor: OWNER, scope: "read+write", kind: "oauth" };
    const c = await json<{ id: string }>(await call("POST", "/customers", { name: "Ada" }, me));
    const m = await json<{ id: string }>(await call("POST", "/models", { customerId: c.id, title: "Rampe" }, me));
    const fixture = (name: string) => ({ path: join(import.meta.dirname, "fixtures", name) });
    const v = await addVersion(rt, m.id, { threemf: fixture("ramp.3mf"), preview: fixture("preview.png"), drawings: [] });
    if (!v.ok) throw new Error(v.message);
    expect((await call("POST", `/versions/${v.value.id}/slice`, undefined, me)).status).toBe(400);
    const listed = await json<{ versions: { slicing: string | null; figures: unknown }[] }>(await call("GET", `/models/${m.id}/versions`, undefined, me));
    expect(listed.versions[0]).toMatchObject({ figures: null, slicing: null, slicing_error: null });
  });
});

describe("filaments", () => {
  it("POST, GET, PATCH and DELETE /filaments keep the operator's list", async () => {
    const me: RestCaller = { person: await owner(), actor: OWNER, scope: "read+write", kind: "oauth" };
    const made = await call("POST", "/filaments", { name: "Bambu Grün", material: "PLA", color: "#00AE42" }, me);
    expect(made.status).toBe(201);
    const g = await json<{ id: string; color: string; position: number }>(made);
    expect(g).toMatchObject({ color: "#00ae42", position: 1 });
    expect((await call("POST", "/filaments", { name: "Rot", material: "PLA", color: "red" }, me)).status).toBe(400);
    const patched = await call("PATCH", `/filaments/${g.id}`, { available: false }, me);
    expect(await json(patched)).toMatchObject({ available: false });
    const all = await json<{ filaments: unknown[] }>(await call("GET", "/filaments", undefined, me));
    expect(all.filaments).toHaveLength(1);
    const offered = await json<{ filaments: unknown[] }>(await call("GET", "/filaments?available=true", undefined, me));
    expect(offered.filaments).toHaveLength(0);
    expect((await call("DELETE", `/filaments/${g.id}`, undefined, me)).status).toBe(200);
    expect((await call("DELETE", `/filaments/${g.id}`, undefined, me)).status).toBe(404);
  });
});

describe("feedback", () => {
  it("GET /feedback answers it, filtered; POST /feedback/seen marks it", async () => {
    const me: RestCaller = { person: await owner(), actor: OWNER, scope: "read+write", kind: "oauth" };
    const { createCustomer } = await import("./customers");
    const { createModel } = await import("./models");
    const { sendFeedback } = await import("./feedback");
    const c = createCustomer(rt, { name: "Anna" });
    if (!c.ok) throw new Error(c.message);
    const m = createModel(rt, { customerId: c.value.id, title: "Spulenhalter" });
    if (!m.ok) throw new Error(m.message);
    const fixture = (name: string) => ({ path: join(import.meta.dirname, "fixtures", name) });
    await addVersion(rt, m.value.id, { threemf: fixture("ramp.3mf"), preview: fixture("preview.png"), drawings: [] });
    const f = await sendFeedback(rt, c.value.link!, { modelId: m.value.id, versionNumber: 1, comment: "Bitte in Grün.", wishes: [] });
    if (!f.ok) throw new Error(f.message);
    const list = await json<{ feedback: { id: string }[] }>(await call("GET", `/feedback?model=${m.value.id}&unseen=true`, undefined, me));
    expect(list.feedback.map((x) => x.id)).toEqual([f.value.id]);
    const seen = await call("POST", "/feedback/seen", { ids: [f.value.id] }, me);
    expect(await json(seen)).toEqual({ marked: 1 });
    expect((await json<{ feedback: unknown[] }>(await call("GET", "/feedback?unseen=true", undefined, me))).feedback).toEqual([]);
    expect((await call("POST", "/feedback/seen", { ids: ["nope"] }, me)).status).toBe(404);
  });
});
