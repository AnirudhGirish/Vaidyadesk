"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2 } from "lucide-react";

interface SessionData {
  userId: string;
  role: string;
}

export default function AuthRedirectPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchSessionAndRedirect() {
      try {
        const response = await fetch("/api/auth/session");

        if (!response.ok) {
          // A signed-in but unapproved (or removed) account: end the session
          // first, otherwise /login would bounce straight back here.
          const body = await response.json().catch(() => null);
          await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
          const pending = response.status === 403 || body?.error?.details?.reason === "PENDING_APPROVAL";
          window.location.href = pending ? "/login?error=pending" : "/login";
          return;
        }

        const json = await response.json();

        if (!json.success || !json.data) {
          router.push("/login?error=profile_failed");
          return;
        }

        const data: SessionData = json.data;

        // Redirect based on role
        if (data.role === "doctor") {
          router.push("/doctor/dashboard");
        } else if (data.role === "frontdesk") {
          router.push("/frontdesk/dashboard");
        } else {
          setError("no_access");
        }
      } catch {
        router.push("/login");
      }
    }

    fetchSessionAndRedirect();
  }, [router]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ background: 'var(--color-warm-50)' }}>
        <div className="text-center max-w-sm">
          <div
            className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-5"
            style={{ background: '#FFF8E1', border: '1px solid #F0D68A' }}
          >
            <AlertTriangle className="w-7 h-7" style={{ color: 'var(--color-gold-500)' }} />
          </div>
          <h2
            className="text-2xl font-semibold mb-2"
            style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}
          >
            Access Error
          </h2>
          <p
            className="text-sm mb-6"
            style={{ color: 'rgba(44,44,44,0.55)', fontFamily: 'var(--font-sans)' }}
          >
            {error === 'no_access'
              ? 'Your account does not have access to this system. Contact the clinic administrator.'
              : 'Authentication failed. Please try signing in again.'}
          </p>
          <a
            href="/login"
            className="btn-primary inline-flex items-center gap-2"
            style={{ textDecoration: 'none' }}
          >
            Back to Login
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--color-warm-50)' }}>
      <div className="flex items-center gap-3" style={{ color: 'rgba(44,44,44,0.5)', fontFamily: 'var(--font-sans)' }}>
        <Loader2 className="w-5 h-5 animate-spin" style={{ color: 'var(--color-forest-600)' }} />
        <p className="text-sm">Redirecting…</p>
      </div>
    </div>
  );
}
