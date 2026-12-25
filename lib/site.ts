/**
 * Where the deployed site lives, for what must be an absolute URL: the link
 * preview's image, the sitemap, and the sitemap's address in robots.txt. Set
 * NEXT_PUBLIC_SITE_URL where the site is built; see .env.example.
 */
export const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
