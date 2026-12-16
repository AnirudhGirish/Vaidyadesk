import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The setup screen serves the SQL migrations, so ship them with those routes.
  outputFileTracingIncludes: {
    "/setup": ["./supabase/migrations/*.sql"],
    "/api/setup/sql": ["./supabase/migrations/*.sql"],
    "/api/setup": ["./supabase/migrations/*.sql"],
    "/login": ["./supabase/migrations/*.sql"],
  },
  poweredByHeader: false,
  // Baseline security headers for every response. (No CSP: the UI uses inline
  // styles, and a loose CSP would add little.)
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default nextConfig;
