import type { MetadataRoute } from "next";
export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots { const base = process.env.APP_URL ?? "http://localhost:3000"; if (process.env.PAYMENTS_SANDBOX === "1") return { rules: { userAgent: "*", disallow: "/" } }; /* a demonstration copy: sample prices must not reach search results */ return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/pay", "/print", "/booking", "/account", "/am/booking", "/om/booking", "/am/account", "/om/account"] }, sitemap: base + "/sitemap.xml" }; }
