import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The setup screen serves the SQL migrations, so ship them with those routes.
  outputFileTracingIncludes: {
    "/setup": ["./supabase/migrations/*.sql"],
    "/api/setup/sql": ["./supabase/migrations/*.sql"],
    "/api/setup": ["./supabase/migrations/*.sql"],
    "/login": ["./supabase/migrations/*.sql"],
  },
};

export default nextConfig;
