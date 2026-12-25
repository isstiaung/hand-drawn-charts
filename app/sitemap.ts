import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

// Required to emit the sitemap as a file under `output: "export"`
export const dynamic = "force-static";

// The whole site is one page: a shared chart lives after the "#" of its
// link, which search engines leave out
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: new URL("/", siteUrl).toString() }];
}
