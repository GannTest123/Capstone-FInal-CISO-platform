import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only: no session cookie → login. Real authorisation runs on
// the server in every page, action and route handler (src/server/guard.ts).
export function proxy(req: NextRequest) {
  const has = req.cookies.has("ciso_session");
  if (!has) {
    if (req.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
    const url = new URL("/login", req.url);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!login|api/health|_next/static|_next/image|favicon.ico).*)"],
};
