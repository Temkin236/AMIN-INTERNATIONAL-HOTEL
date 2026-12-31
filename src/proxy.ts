import { NextResponse, type NextRequest } from "next/server";
/** English lives at the bare address; /am and /om carry the other languages. */
export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl, first = pathname.split("/")[1];
  if (first === "en") { const u = req.nextUrl.clone(); u.pathname = pathname.slice(3) || "/"; return NextResponse.redirect(u, 308); }
  if (first === "am" || first === "om") return NextResponse.next();
  const u = req.nextUrl.clone(); u.pathname = `/en${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(u);
}
export const config = { matcher: ["/((?!admin|api|media|pay|print|_next|images|terrain|design/|brand|icon|apple-icon|manifest|robots.txt|sitemap.xml|favicon.ico|opengraph-image).*)"] };
