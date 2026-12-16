import { NextResponse, type NextRequest } from "next/server";

const COOKIE = "ecd_owner";

/**
 * Coarse gate for the owner area: presence of the session cookie.
 * The signature is verified server-side in `requireOwner()`.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === "/owner/login") {
    return NextResponse.next();
  }

  if (!request.cookies.get(COOKIE)?.value) {
    return NextResponse.redirect(new URL("/owner/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/owner/:path*"],
};
