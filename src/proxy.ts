import { NextResponse, type NextRequest } from "next/server";

const COOKIE = "ecd_admin";

/**
 * Coarse gate only: it checks that a session cookie exists.
 * Signature verification happens in `requireAdmin()` on the server, so the
 * proxy can never disagree with the layout and cause a redirect loop.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/admin/login") {
    return NextResponse.next();
  }

  if (!request.cookies.get(COOKIE)?.value) {
    const url = new URL("/admin/login", request.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
