import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

// Required to emit robots.txt as a file under `output: "export"`
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: new URL("/sitemap.xml", siteUrl).toString(),
  };
}
