import type { NextConfig } from "next";
const csp = [
  "default-src 'self'", "script-src 'self' 'unsafe-inline'" + (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""), "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:", "font-src 'self'", "connect-src 'self'", "media-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join("; ");
const config: NextConfig = {
  poweredByHeader: false,
  images: { formats: ["image/avif", "image/webp"], deviceSizes: [420, 640, 828, 1080, 1440, 1920], qualities: [60, 75], localPatterns: [{ pathname: "/images/**" }, { pathname: "/media/**" }, { pathname: "/terrain/**" }, { pathname: "/design/**" }] },
  headers: async () => [
    // A demonstration copy must not put sample prices into search results.
    ...(process.env.PAYMENTS_SANDBOX === "1" ? [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] }] : []),
    { source: "/:path*", headers: [
      { key: "Content-Security-Policy", value: csp }, { key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }, { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" } ] },
    // A booking link holds a secret, so it must never leak to another site through the Referer header.
    { source: "/:l(en|am|om)?/booking/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }, { key: "X-Robots-Tag", value: "noindex" }] },
    { source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
    { source: "/design/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
    { source: "/terrain/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
  ],
};
export default config;
