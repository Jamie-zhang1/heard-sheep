import { NextRequest, NextResponse } from "next/server";

const cookieName = "__Secure-sheep-id";

export function middleware(request: NextRequest) {
  if (process.env.SHEEP_PRIVATE_RECORDS !== "1") return NextResponse.next();
  if (request.nextUrl.pathname.startsWith("/_next/") || /\.(png|ico|webp|svg|js|css|woff2)$/.test(request.nextUrl.pathname)) {
    return NextResponse.next();
  }
  const prior = request.cookies.get(cookieName)?.value;
  if (prior && /^[a-f0-9]{64}$/.test(prior)) return NextResponse.next();
  const id = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, "0")).join("");
  request.cookies.set(cookieName, id);
  const response = NextResponse.next({ request: { headers: request.headers } });
  response.cookies.set(cookieName, id, {
    path: request.nextUrl.basePath || "/sheep", httpOnly: true, sameSite: "lax", secure: true, maxAge: 31536000
  });
  return response;
}
