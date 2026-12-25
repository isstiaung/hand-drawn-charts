import { describe, expect, it } from "vitest";
import robots from "./robots";
import sitemap from "./sitemap";

describe("what search engines are told", () => {
  it("lists the one page, as an absolute address", () => {
    const pages = sitemap();
    expect(pages).toHaveLength(1);
    expect(new URL(pages[0].url).pathname).toBe("/");
  });

  it("lets every crawler in and points at the sitemap", () => {
    const told = robots();
    expect(told.rules).toEqual({ userAgent: "*", allow: "/" });
    expect(new URL(String(told.sitemap)).pathname).toBe("/sitemap.xml");
  });
});
