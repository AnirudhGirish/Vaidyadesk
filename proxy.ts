import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Simple in-memory rate limiter for auth routes.
 * Tracks request counts per IP with 1-minute sliding window.
 */
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute
const RATE_LIMIT_MAX = 10; // max attempts per window

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true; // allowed
  }

  entry.count += 1;
  return entry.count <= RATE_LIMIT_MAX;
}

// Periodic cleanup to prevent memory leaks (runs every 5 minutes)
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateLimitMap) {
    if (now > entry.resetAt) {
      rateLimitMap.delete(key);
    }
  }
}, 5 * 60_000);

/**
 * Next.js Middleware or proxy
 *
 * Protects routes and handles session management.
 * - Rate-limits auth routes (S9)
 * - Uses getUser() for server-side session verification (S10)
 * - Redirects unauthenticated users to login
 * - Returns 401 for unauthorized API requests
 */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;

  // S9 — Rate limit auth POST requests (login attempts)
  if (path.startsWith("/api/auth") && request.method === "POST") {
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      request.headers.get("x-real-ip") ??
      "unknown";

    if (!checkRateLimit(ip)) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: "TOO_MANY_REQUESTS",
            message: "Too many attempts, please wait",
          },
        },
        { status: 429 },
      );
    }
  }

  // A fresh clone without Supabase settings: guide the operator to /setup
  // instead of failing on every page.
  const isSetupPath = path === "/setup" || path.startsWith("/api/setup");
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    if (isSetupPath || path === "/api/health") return NextResponse.next();
    if (path.startsWith("/api/")) {
      return NextResponse.json(
        { success: false, error: { code: "NOT_CONFIGURED", message: "Supabase is not configured. Open /setup." } },
        { status: 503 },
      );
    }
    return NextResponse.redirect(new URL("/setup", request.url));
  }

  let response = NextResponse.next({ request: { headers: request.headers } });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name) {
          return request.cookies.get(name)?.value;
        },
        set(name, value, options) {
          request.cookies.set({ name, value, ...options });
          response = NextResponse.next({
            request: { headers: request.headers },
          });
          response.cookies.set({ name, value, ...options });
        },
        remove(name, options) {
          request.cookies.set({ name, value: "", ...options });
          response = NextResponse.next({
            request: { headers: request.headers },
          });
          response.cookies.set({ name, value: "", ...options });
        },
      },
    },
  );

  // S10 — Use getUser() for secure server-side verification
  // getSession() only reads the JWT without contacting auth server
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const isAuthenticated = !!user;

  // Define public paths that don't require authentication
  const isPublicPath =
    path === "/login" ||
    isSetupPath ||
    path === "/auth/callback" ||
    path === "/auth/redirect" ||
    path.startsWith("/api/auth") ||
    path === "/api/branding" ||
    path === "/api/health" ||
    path === "/" ||
    path.startsWith("/_next") ||
    path.includes("favicon") ||
    path.startsWith("/auth/") ||
    path === "/privacy" ||
    path === "/terms";

  const isApiPath = path.startsWith("/api/");

  // Redirect to login if not authenticated and not a public path
  if (!isAuthenticated && !isPublicPath) {
    if (isApiPath) {
      return NextResponse.json(
        {
          success: false,
          error: { code: "UNAUTHORIZED", message: "Authentication required" },
        },
        { status: 401 },
      );
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // Redirect authenticated users away from login page
  if (isAuthenticated && path === "/login") {
    return NextResponse.redirect(new URL("/auth/redirect", request.url));
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
