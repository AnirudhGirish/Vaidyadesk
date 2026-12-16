import { headers } from "next/headers";

/**
 * Base URL server components use to call this app's own API.
 *
 * Never trusts the incoming Host header in production: the forwarded session
 * cookie would go wherever that header pointed. Order of preference:
 *   1. NEXT_PUBLIC_APP_URL (set this in production)
 *   2. Vercel's production domain
 *   3. In development, the request's own host
 *   4. http://localhost:$PORT
 */
export async function appOrigin(): Promise<string> {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "");
  if (configured) return configured;

  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;

  if (process.env.NODE_ENV !== "production") {
    const h = await headers();
    const host = h.get("host");
    if (host && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return `http://${host}`;
  }
  return `http://localhost:${process.env.PORT ?? 3000}`;
}
