import type { MetadataRoute } from "next";

const BASE = process.env.NEXT_PUBLIC_APP_URL || "https://management.sophiagrouph.com";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/dashboard", "/empresa", "/admin", "/api/", "/u/", "/pago/", "/reset-password"] },
    sitemap: `${BASE}/sitemap.xml`,
  };
}
