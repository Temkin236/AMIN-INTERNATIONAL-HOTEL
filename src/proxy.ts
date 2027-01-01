import { NextResponse, type NextRequest } from "next/server";
const SEEN = "x-aih-rewritten";
/** English lives at the bare address; /am and /om carry the other languages. */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl, first = pathname.split("/")[1];
  if (first === "en" && req.headers.has(SEEN)) return NextResponse.next(); // our own rewrite passing through a second time, as some hosts do
  if (first === "en") { const u = req.nextUrl.clone(); u.pathname = pathname.slice(3) || "/"; return NextResponse.redirect(u, 308); }
  if (first === "am" || first === "om") return NextResponse.next();
  const u = req.nextUrl.clone(); u.pathname = `/en${pathname === "/" ? "" : pathname}`;
  const headers = new Headers(req.headers); headers.set(SEEN, "1");
  return NextResponse.rewrite(u, { request: { headers } });
}
export const config = { matcher: ["/((?!admin|api|media|pay|print|_next|images|terrain|design/|brand|icon|apple-icon|manifest|robots.txt|sitemap.xml|favicon.ico|opengraph-image).*)"] };
