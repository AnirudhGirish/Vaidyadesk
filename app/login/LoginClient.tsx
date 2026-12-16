'use client'
import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { AlertCircle, Clock, ArrowLeft, Mail, Lock, MailCheck } from 'lucide-react'
import { BrandMark } from '@/components/common/BrandMark'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { createBrowserSupabase } from '@/lib/supabase/browser'

export interface LoginBranding {
  clinicName: string
  tagline: string | null
  logoUrl: string | null
  productName: string
  showHomeLink: boolean
  googleEnabled: boolean
}

const ERROR_MESSAGES: Record<string, { icon: typeof AlertCircle; msg: string; type: 'error' | 'warning' }> = {
  auth_failed: { icon: AlertCircle, msg: 'Sign-in did not complete. Please try again.', type: 'error' },
  link_expired: { icon: AlertCircle, msg: 'That link has expired or was already used. Request a new one.', type: 'error' },
  profile_failed: { icon: AlertCircle, msg: 'Your account was found but could not be loaded. Try again in a minute.', type: 'error' },
  pending: { icon: Clock, msg: 'Your account is waiting for approval. Ask the clinic owner to approve you in Settings → Staff, then sign in again.', type: 'warning' },
}

export default function LoginClient(props: LoginBranding) {
  return (
    <Suspense fallback={<div className="min-h-screen animate-pulse" style={{ background: 'var(--color-warm-50)' }} />}>
      <LoginContent {...props} />
    </Suspense>
  )
}

function LoginContent({ clinicName, tagline, logoUrl, productName, showHomeLink, googleEnabled }: LoginBranding) {
  const searchParams = useSearchParams()
  const errorCode = searchParams.get('error')
  const [mode, setMode] = useState<'signin' | 'reset'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState<'password' | 'google' | 'reset' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  const urlError = errorCode ? ERROR_MESSAGES[errorCode] : null

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null); setInfo(null)
    if (!email.trim() || !password) { setError('Enter your email and password'); return }
    setLoading('password')
    try {
      const { error } = await createBrowserSupabase().auth.signInWithPassword({ email: email.trim(), password })
      if (error) {
        setError(/invalid login|invalid credentials/i.test(error.message)
          ? 'Wrong email or password.'
          : /not confirmed/i.test(error.message)
            ? 'This email address has not been confirmed yet. Ask the clinic owner to set a password for you.'
            : error.message)
        return
      }
      // /auth/redirect checks approval and opens the right dashboard.
      window.location.href = '/auth/redirect'
    } catch {
      setError('Could not reach the server. Check your connection and try again.')
    } finally {
      setLoading(null)
    }
  }

  const sendReset = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null); setInfo(null)
    if (!email.trim()) { setError('Enter your email address'); return }
    setLoading('reset')
    try {
      const { error } = await createBrowserSupabase().auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent('/account?reset=1')}`,
      })
      if (error) { setError(error.message); return }
      setInfo('If an account exists for this email, a reset link is on its way. If nothing arrives, ask the clinic owner to set a new password for you in Settings → Staff.')
    } catch {
      setError('Could not reach the server. Try again.')
    } finally {
      setLoading(null)
    }
  }

  const signInWithGoogle = async () => {
    setError(null); setInfo(null)
    setLoading('google')
    try {
      const { error } = await createBrowserSupabase().auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/auth/callback`, queryParams: { prompt: 'select_account' } },
      })
      if (error) { setError(error.message); setLoading(null) }
    } catch {
      setError('An unexpected error occurred. Please try again.')
      setLoading(null)
    }
  }

  return (
    <div
      className="min-h-screen flex"
      style={{ background: 'var(--color-warm-50)' }}
    >
      {/* Left decorative panel — hidden on mobile */}
      <div
        className="hidden lg:flex flex-col justify-between w-[420px] shrink-0 p-10 relative overflow-hidden"
        style={{ background: 'var(--color-forest-700)' }}
      >
        {/* Decorative circles */}
        <div
          className="absolute -top-24 -left-24 w-72 h-72 rounded-full opacity-10"
          style={{ background: 'var(--color-gold-400)' }}
        />
        <div
          className="absolute -bottom-32 -right-32 w-80 h-80 rounded-full opacity-10"
          style={{ background: 'var(--color-gold-500)' }}
        />
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 rounded-full opacity-5"
          style={{ background: 'var(--color-gold-400)', border: '2px solid var(--color-gold-400)' }}
        />

        {/* Logo */}
        <div className="relative z-10">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center mb-6"
            style={{ background: 'rgba(184,146,42,0.25)' }}
          >
            <BrandMark logoUrl={logoUrl} size={logoUrl ? 40 : 24} />
          </div>
          <h1
            className="text-4xl font-semibold text-white leading-tight mb-2"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {clinicName}
          </h1>
          <p className="text-sm" style={{ color: 'rgba(255,255,255,0.55)', fontFamily: 'var(--font-sans)' }}>
            {tagline || 'Clinic Management'}
          </p>
        </div>

        {/* Feature bullets */}
        <div className="relative z-10 space-y-4">
          {[
            { text: 'Complete patient records & clinical history' },
            { text: 'Real-time queue & appointment management' },
            { text: 'GST-ready billing & payment tracking' },
            { text: 'Treatment plans with session tracking' },
          ].map((f, i) => (
            <div key={i} className="flex items-center gap-3">
              <div
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ background: 'var(--color-gold-400)' }}
              />
              <p className="text-sm" style={{ color: 'rgba(255,255,255,0.65)', fontFamily: 'var(--font-sans)' }}>
                {f.text}
              </p>
            </div>
          ))}
        </div>

        {/* Footer */}
        <p className="relative z-10 text-xs" style={{ color: 'rgba(255,255,255,0.3)', fontFamily: 'var(--font-sans)' }}>
          Powered by {productName}
        </p>
      </div>

      {/* Right form panel */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 lg:p-16">
        {/* Mobile logo */}
        <div className="flex items-center gap-3 mb-8 lg:hidden">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'var(--color-forest-700)' }}>
            <BrandMark logoUrl={logoUrl} size={20} />
          </div>
          <p style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', fontWeight: 600, color: 'var(--color-forest-700)' }}>{clinicName}</p>
        </div>

        <div className="w-full max-w-sm">
          {showHomeLink && (
            <Link href="/" className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg mb-8 text-sm font-medium"
              style={{ color: 'var(--color-forest-700)', background: 'var(--color-forest-50)', textDecoration: 'none' }}>
              <ArrowLeft className="w-4 h-4" /> Back to home
            </Link>
          )}

          <div className="mb-8">
            <h2 className="text-3xl font-semibold mb-2" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-forest-700)' }}>
              {mode === 'signin' ? 'Sign in' : 'Reset password'}
            </h2>
            <p className="text-sm" style={{ color: 'rgba(44,44,44,0.55)' }}>
              {mode === 'signin' ? `Welcome to ${clinicName}. Your role is set by the clinic owner.` : 'We will email you a link to choose a new password.'}
            </p>
          </div>

          {(error || (urlError && !info)) && (
            <div role="alert" className="flex items-start gap-3 p-4 rounded-xl mb-5"
              style={{ background: !error && urlError?.type === 'warning' ? '#FFFBEB' : '#FEF2F2', border: `1px solid ${!error && urlError?.type === 'warning' ? '#FCD34D' : '#FCA5A5'}` }}>
              {!error && urlError ? <urlError.icon className="w-5 h-5 shrink-0 mt-0.5" style={{ color: urlError.type === 'warning' ? '#D97706' : '#EF4444' }} /> : <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />}
              <p className="text-sm" style={{ color: !error && urlError?.type === 'warning' ? '#92400E' : '#B91C1C' }}>{error ?? urlError?.msg}</p>
            </div>
          )}
          {info && (
            <div role="status" className="flex items-start gap-3 p-4 rounded-xl mb-5" style={{ background: 'var(--color-forest-50)', border: '1px solid var(--color-forest-200)' }}>
              <MailCheck className="w-5 h-5 shrink-0 mt-0.5" style={{ color: 'var(--color-forest-700)' }} />
              <p className="text-sm" style={{ color: 'var(--color-forest-700)' }}>{info}</p>
            </div>
          )}

          {mode === 'signin' ? (
            <form onSubmit={signIn} className="space-y-4" noValidate>
              <Input label="Email" type="email" autoComplete="email" autoFocus value={email} onChange={e => setEmail(e.target.value)}
                icon={<Mail className="w-4 h-4" />} placeholder="you@clinic.com" />
              <div>
                <Input label="Password" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)}
                  icon={<Lock className="w-4 h-4" />} />
                <button type="button" onClick={() => { setMode('reset'); setError(null); setInfo(null) }}
                  className="text-xs font-medium mt-2" style={{ color: 'var(--color-forest-700)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                  Forgot password?
                </button>
              </div>
              <Button type="submit" variant="primary" className="w-full justify-center" loading={loading === 'password'} disabled={!!loading}>
                Sign in
              </Button>
            </form>
          ) : (
            <form onSubmit={sendReset} className="space-y-4" noValidate>
              <Input label="Email" type="email" autoComplete="email" autoFocus value={email} onChange={e => setEmail(e.target.value)}
                icon={<Mail className="w-4 h-4" />} placeholder="you@clinic.com" />
              <Button type="submit" variant="primary" className="w-full justify-center" loading={loading === 'reset'} disabled={!!loading}>
                Send reset link
              </Button>
              <button type="button" onClick={() => { setMode('signin'); setError(null); setInfo(null) }}
                className="w-full text-sm font-medium" style={{ color: 'var(--color-forest-700)', background: 'none', border: 'none', cursor: 'pointer' }}>
                Back to sign in
              </button>
            </form>
          )}

          {googleEnabled && mode === 'signin' && (
            <>
              <div className="flex items-center gap-3 my-6" aria-hidden>
                <div className="flex-1 h-px" style={{ background: 'var(--color-warm-200)' }} />
                <span className="text-xs" style={{ color: 'rgba(44,44,44,0.4)' }}>or</span>
                <div className="flex-1 h-px" style={{ background: 'var(--color-warm-200)' }} />
              </div>
              <button type="button" onClick={signInWithGoogle} disabled={!!loading}
                className="w-full flex items-center justify-center gap-3 rounded-xl py-2.5 text-sm font-medium transition-colors"
                style={{ background: 'white', border: '1px solid var(--color-warm-300)', color: 'var(--color-charcoal)', cursor: loading ? 'not-allowed' : 'pointer', opacity: loading && loading !== 'google' ? 0.6 : 1 }}>
                {loading === 'google'
                  ? <span className="w-4 h-4 rounded-full border-2 animate-spin" style={{ borderColor: 'var(--color-forest-700)', borderTopColor: 'transparent' }} />
                  : <GoogleIcon />}
                Continue with Google
              </button>
            </>
          )}

          <p className="text-center text-xs mt-8" style={{ color: 'rgba(44,44,44,0.4)' }}>
            Access is limited to clinic staff. New accounts are added by the clinic owner.
          </p>
        </div>
      </div>
    </div>
  )
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
    </svg>
  )
}
