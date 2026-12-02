import { afterEach, describe, expect, it, vi } from "vitest";
import { censusLookup, censusSearch } from "../src/lib/api";

const respond = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

afterEach(() => vi.unstubAllGlobals());

describe("censusLookup", () => {
  it("returns the server, its history and the census date", async () => {
    const fetch = respond(200, {
      ok: true,
      server: { name: "a/b", host: "b.dev", status: "ok", grade: "A", score: 97 },
      history: [{ date: "2026-12-02", score: 97, grade: "A" }],
      generatedAt: "2026-12-02T04:40:26.086Z",
    });
    vi.stubGlobal("fetch", fetch);
    const found = await censusLookup("a/b");
    expect(found?.server.grade).toBe("A");
    expect(found?.history).toHaveLength(1);
    expect(String(fetch.mock.calls[0]![0])).toContain("census?name=a%2Fb");
  });

  it("returns null for a server that is not in the census", async () => {
    vi.stubGlobal("fetch", respond(404, { ok: false }));
    expect(await censusLookup("x/y")).toBeNull();
  });

  it("throws on other errors", async () => {
    vi.stubGlobal("fetch", respond(500, { ok: false }));
    await expect(censusLookup("x/y")).rejects.toThrow("API error 500");
  });
});

describe("censusSearch", () => {
  it("returns names and swallows failures", async () => {
    vi.stubGlobal("fetch", respond(200, { servers: [{ name: "a/b" }, { name: "c/d" }] }));
    expect(await censusSearch("b")).toEqual(["a/b", "c/d"]);
    vi.stubGlobal("fetch", respond(500, {}));
    expect(await censusSearch("b")).toEqual([]);
  });
});
