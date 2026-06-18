import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifyToken, getAuthConfig } from "./lib/auth";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const config = getAuthConfig();

  // 1. Definisikan jalur yang dikecualikan (Public Assets / Auth Routes)
  const isStaticAsset =
    pathname.startsWith("/_next") ||
    pathname.startsWith("/static") ||
    pathname.includes(".") || // e.g. favicon.ico, images, dsb.
    pathname === "/favicon.ico";

  const isAuthApi = pathname.startsWith("/api/auth");
  const isLoginPage = pathname === "/login";

  // Jika berupa asset statis atau API Auth, biarkan lewat langsung
  if (isStaticAsset || isAuthApi) {
    return NextResponse.next();
  }

  // 2. Ambil token sesi dari cookie
  const sessionCookie = request.cookies.get("session")?.value;
  let sessionPayload = null;

  if (sessionCookie) {
    sessionPayload = await verifyToken(sessionCookie, config.secret);
  }

  const isAuthenticated = !!sessionPayload;

  // 3. Logika Proteksi API Routes (/api/*)
  if (pathname.startsWith("/api")) {
    // Berikan akses jika terautentikasi lewat cookie sesi
    if (isAuthenticated) {
      return NextResponse.next();
    }

    // Atau berikan akses jika menyertakan CRON_SECRET via header x-api-key atau Authorization
    const apiKeyHeader = request.headers.get("x-api-key");
    const authHeader = request.headers.get("authorization");
    const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.substring(7) : null;

    if (
      (apiKeyHeader && apiKeyHeader === config.cronSecret) ||
      (bearerToken && bearerToken === config.cronSecret)
    ) {
      return NextResponse.next();
    }

    // Jika tidak keduanya, tolak dengan 401 Unauthorized
    return NextResponse.json(
      { success: false, error: "Unauthorized. Sesi berakhir atau API Key tidak valid." },
      { status: 401 }
    );
  }

  // 4. Siapkan requestHeaders untuk dioper ke layout.tsx
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pathname);

  // 5. Logika Proteksi Halaman UI
  if (isLoginPage) {
    // Jika user sudah login dan mencoba membuka halaman /login, redirect ke dashboard (/)
    if (isAuthenticated) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    // Jika belum login, tampilkan halaman /login (dengan header x-pathname)
    return NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
  }

  // Jika user belum login dan mencoba membuka halaman terproteksi, redirect ke /login
  if (!isAuthenticated) {
    const loginUrl = new URL("/login", request.url);
    // Simpan parameter 'from' untuk redirect kembali setelah berhasil login
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Jika sukses terautentikasi, kembalikan response dengan header x-pathname
  return NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
}

// Konfigurasi path matcher untuk middleware ini
export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - api/auth (auth API endpoints)
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     */
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
