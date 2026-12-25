import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cacheName,
  freshOrKept,
  isOurCache,
  keepsHere,
  precachePaths,
  routeFor,
} from "./plan";

const BUILD = [
  "404.html",
  "_next/static/chunks/main-0a1b2c.js",
  "_next/static/css/5d6e7f.css",
  "apple-touch-icon.png",
  "favicon.ico",
  "fonts/LICENSE",
  "fonts/OFL-shantell-sans.txt",
  "fonts/shantell-sans.woff2",
  "fonts/xkcd-script.woff2",
  "icon.svg",
  "index.html",
  "index.txt",
  "manifest.webmanifest",
  "og.png",
  "robots.txt",
  "sitemap.xml",
  "sw.js",
];

describe("what is kept on the device", () => {
  it("keeps what the editor loads, with the page at its own address", () => {
    expect(precachePaths(BUILD)).toEqual([
      "/",
      "/_next/static/chunks/main-0a1b2c.js",
      "/_next/static/css/5d6e7f.css",
      "/apple-touch-icon.png",
      "/favicon.ico",
      "/fonts/shantell-sans.woff2",
      "/fonts/xkcd-script.woff2",
      "/icon.svg",
      "/manifest.webmanifest",
    ]);
  });

  it("names a cache after its build, and knows its own", () => {
    expect(cacheName("abc")).not.toBe(cacheName("abd"));
    expect(isOurCache(cacheName("abc"))).toBe(true);
    expect(isOurCache("someone-elses")).toBe(false);
  });
});

describe("where the worker starts", () => {
  it("starts on the site itself", () => {
    expect(keepsHere("hdc.example.com", "")).toBe(true);
  });

  it("starts on a developer's machine only when asked", () => {
    for (const host of ["localhost", "127.0.0.1", "[::1]", "app.localhost"]) {
      expect(keepsHere(host, "")).toBe(false);
      expect(keepsHere(host, "?offline")).toBe(true);
      expect(keepsHere(host, "?x=1&offline=1")).toBe(true);
    }
  });
});

describe("how a request is answered", () => {
  const kept = new Set(precachePaths(BUILD));

  it("asks the network for the page first", () => {
    expect(routeFor("/", true, kept)).toBe("network-first");
  });

  it("leaves any other page to the network", () => {
    expect(routeFor("/nowhere", true, kept)).toBe("network");
    expect(routeFor("/sitemap.xml", true, kept)).toBe("network");
  });

  it("uses a kept hashed file without asking", () => {
    expect(routeFor("/_next/static/chunks/main-0a1b2c.js", false, kept)).toBe(
      "kept-first"
    );
  });

  it("leaves a newer release's hashed file to the network", () => {
    expect(routeFor("/_next/static/chunks/main-ffffff.js", false, kept)).toBe(
      "network"
    );
  });

  it("asks the network first for a file with a plain name", () => {
    expect(routeFor("/fonts/shantell-sans.woff2", false, kept)).toBe(
      "network-first"
    );
    expect(routeFor("/manifest.webmanifest", false, kept)).toBe(
      "network-first"
    );
  });

  it("leaves what isn't kept alone", () => {
    expect(routeFor("/og.png", false, kept)).toBe("network");
    expect(routeFor("/sw.js", false, kept)).toBe("network");
  });
});

describe("the network's answer, or the kept copy", () => {
  const kept = new Response("kept");

  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses a good answer from the network", async () => {
    const fresh = new Response("fresh");
    expect(await freshOrKept(Promise.resolve(fresh), kept, 4000)).toBe(fresh);
  });

  it("uses the kept copy when the network fails", async () => {
    const failed = Promise.reject(new TypeError("Failed to fetch"));
    expect(await freshOrKept(failed, kept, 4000)).toBe(kept);
  });

  it("uses the kept copy when the server answers with an error", async () => {
    const down = new Response("down", { status: 503 });
    expect(await freshOrKept(Promise.resolve(down), kept, 4000)).toBe(kept);
  });

  it("uses the kept copy when the network is too slow", async () => {
    const slow = new Promise<Response>((resolve) => {
      setTimeout(() => resolve(new Response("late")), 10_000);
    });
    const answer = freshOrKept(slow, kept, 4000);
    await vi.advanceTimersByTimeAsync(4000);
    expect(await answer).toBe(kept);
  });

  it("waits for a network that answers just in time", async () => {
    const fresh = new Response("fresh");
    const justInTime = new Promise<Response>((resolve) => {
      setTimeout(() => resolve(fresh), 3999);
    });
    const answer = freshOrKept(justInTime, kept, 4000);
    await vi.advanceTimersByTimeAsync(3999);
    expect(await answer).toBe(fresh);
  });

  it("passes a redirect on", async () => {
    const redirect = { ok: false, type: "opaqueredirect" } as Response;
    expect(await freshOrKept(Promise.resolve(redirect), kept, 4000)).toBe(
      redirect
    );
  });
});
