import { NextRequest, NextResponse } from "next/server";

const PRIVATE_PATHS = ["/profil", "/vendeur", "/publier", "/admin"];

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const protectedPath = PRIVATE_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
  if (!protectedPath || request.cookies.has("actuhome_session")) {
    return NextResponse.next();
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("redirectTo", `${pathname}${search}`);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/profil/:path*", "/vendeur/:path*", "/publier/:path*", "/admin/:path*"],
};
