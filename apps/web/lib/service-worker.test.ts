import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const origin = "https://portal.example";
const worker = readFileSync("public/sw.js", "utf8");

function setup() {
  type WorkerEvent = {
    request?: { method: string; mode: string; url: string };
    waitUntil?: (work: Promise<unknown>) => void;
    respondWith?: (response: Promise<Response>) => void;
  };
  const handlers = new Map<string, (event: WorkerEvent) => void>();
  const skipWaiting = vi.fn();
  const claim = vi.fn();
  const add = vi.fn();
  const offline = new Response("Offline");
  const match = vi.fn().mockResolvedValue(offline);
  const caches = {
    open: vi.fn().mockResolvedValue({ add, match }),
    keys: vi.fn().mockResolvedValue([
      "ug-utag-public-v2",
      "ug-utag-public-v3",
      "ug-utag-public-v4",
      "other-app",
    ]),
    delete: vi.fn(),
  };
  const fetch = vi.fn();

  runInNewContext(worker, {
    caches,
    fetch,
    URL,
    Response,
    Request,
    self: {
      addEventListener: (name: string, handler: (event: WorkerEvent) => void) =>
        handlers.set(name, handler),
      location: { origin },
      skipWaiting,
      clients: { claim },
    },
  });

  function runLifecycle(name: "install" | "activate") {
    const waitUntil = vi.fn();
    handlers.get(name)?.({ waitUntil });
    return waitUntil.mock.calls[0]?.[0];
  }

  function request(path: string, mode: string, method = "GET") {
    const respondWith = vi.fn();
    handlers.get("fetch")?.({
      request: { method, mode, url: new URL(path, origin).href },
      respondWith,
    });
    return respondWith.mock.calls[0]?.[0];
  }

  return { add, caches, claim, fetch, match, offline, request, runLifecycle, skipWaiting };
}

describe("public service worker", () => {
  it("installs a standalone fallback and removes only older portal caches", async () => {
    const { add, caches, claim, runLifecycle, skipWaiting } = setup();

    await runLifecycle("install");
    expect(add).toHaveBeenCalledTimes(1);
    expect(add.mock.calls[0][0].url).toBe(`${origin}/offline-fallback.html`);
    expect(skipWaiting).toHaveBeenCalledOnce();

    await runLifecycle("activate");
    expect(caches.delete.mock.calls).toEqual([
      ["ug-utag-public-v2"],
      ["ug-utag-public-v3"],
    ]);
    expect(claim).toHaveBeenCalledOnce();
  });

  it("only uses offline HTML when a public document navigation loses the network", async () => {
    const { fetch, match, offline, request } = setup();
    const html = new Response("Fresh Contact page");
    const unavailable = new Response(null, { status: 503 });
    fetch.mockResolvedValueOnce(html).mockResolvedValueOnce(unavailable);
    fetch.mockRejectedValueOnce(new TypeError("Network unavailable"));

    await expect(request("/contact", "navigate")).resolves.toBe(html);
    await expect(request("/contact", "navigate")).resolves.toBe(unavailable);
    expect(match).not.toHaveBeenCalled();
    await expect(request("/contact", "navigate")).resolves.toBe(offline);
    expect(match).toHaveBeenCalledExactlyOnceWith("/offline-fallback.html");
  });

  it("leaves route payloads, assets, private pages, and submissions to the browser", () => {
    const { fetch, match, request } = setup();

    expect(request("/contact?_rsc=prefetch", "cors")).toBeUndefined();
    expect(request("/_next/static/chunks/old.js", "no-cors")).toBeUndefined();
    expect(request("/dashboard", "navigate")).toBeUndefined();
    expect(request("/login", "navigate")).toBeUndefined();
    expect(request("/api/v1/public/contact", "navigate")).toBeUndefined();
    expect(request("/contact", "navigate", "POST")).toBeUndefined();
    expect(request("https://other.example/contact", "navigate")).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
    expect(match).not.toHaveBeenCalled();
  });
});
