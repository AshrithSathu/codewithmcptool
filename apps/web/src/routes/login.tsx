import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useAuth, useClerk, useSignIn, useSignUp } from '@clerk/react'
import { ArrowRight, KeyRound, Loader2, Mail } from 'lucide-react'
import { type FormEvent, useEffect, useMemo, useState } from 'react'
import { Button } from '#components/ui/button'
import { Input } from '#components/ui/input'

export const Route = createFileRoute('/login')({
  component: LoginPage,
})

function LoginPage() {
  const { isLoaded, isSignedIn } = useAuth()
  const { setActive } = useClerk()
  const signIn = useSignIn()
  const signUp = useSignUp()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [phase, setPhase] = useState<'email' | 'code'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const authReady = isLoaded && Boolean(signIn.signIn && signUp.signUp)
  const eyebrow = mode === 'sign-in' ? 'Welcome back' : 'Get started'
  const title = mode === 'sign-in' ? 'Sign in to Comie' : 'Create your account'
  const subtitle = phase === 'email'
    ? 'Enter your email and we’ll send you a secure sign-in code.'
    : `Enter the verification code sent to ${email}.`
  const submitLabel = useMemo(() => {
    if (phase === 'email') return mode === 'sign-in' ? 'Send sign-in code' : 'Send sign-up code'
    return mode === 'sign-in' ? 'Sign in' : 'Create account'
  }, [mode, phase])

  useEffect(() => {
    if (!isLoaded) return

    if (isSignedIn) {
      void navigate({ to: '/app', replace: true })
    }
  }, [isLoaded, isSignedIn, navigate])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!authReady || isSubmitting) return

    setError(null)
    setIsSubmitting(true)

    try {
      if (phase === 'email') {
        await startEmailFlow()
      } else {
        await verifyCode()
      }
    } catch (error) {
      setError(getClerkErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  async function startEmailFlow() {
    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail) {
      setError('Enter your email address to continue.')
      return
    }

    if (mode === 'sign-in') {
      assertNoClerkError(await signIn.signIn.create({ identifier: normalizedEmail }))
      const emailCodeFactor = signIn.signIn.supportedFirstFactors.find(
        (factor) => factor.strategy === 'email_code',
      )

      if (!emailCodeFactor || emailCodeFactor.strategy !== 'email_code') {
        throw new Error('Email code sign-in is not enabled for this account.')
      }

      assertNoClerkError(await signIn.signIn.emailCode.sendCode({ emailAddressId: emailCodeFactor.emailAddressId }))
    } else {
      assertNoClerkError(await signUp.signUp.create({ emailAddress: normalizedEmail }))
      assertNoClerkError(await signUp.signUp.verifications.sendEmailCode())
    }

    setEmail(normalizedEmail)
    setPhase('code')
  }

  async function verifyCode() {
    const normalizedCode = code.trim()
    if (!normalizedCode) {
      setError('Enter the verification code from your email.')
      return
    }

    if (mode === 'sign-in') {
      assertNoClerkError(await signIn.signIn.emailCode.verifyCode({ code: normalizedCode }))

      if (signIn.signIn.status !== 'complete' || !signIn.signIn.createdSessionId) {
        throw new Error('This account needs an additional verification step that is not enabled here yet.')
      }

      await setActive({ session: signIn.signIn.createdSessionId })
    } else {
      assertNoClerkError(await signUp.signUp.verifications.verifyEmailCode({ code: normalizedCode }))

      if (signUp.signUp.status !== 'complete' || !signUp.signUp.createdSessionId) {
        throw new Error('Unable to complete sign-up with this code. Please try again.')
      }

      await setActive({ session: signUp.signUp.createdSessionId })
    }

    // Convex auth can occasionally lag behind Clerk's newly-created session during
    // same-page SPA navigation, leaving users on the /app "Checking session…" screen
    // until they manually reload. Do the reload intentionally after Clerk has made
    // the session active so Convex initializes from the persisted session cookie.
    window.location.replace('/app')
  }

  function switchMode(nextMode: 'sign-in' | 'sign-up') {
    if (isSubmitting) return
    setMode(nextMode)
    setPhase('email')
    setCode('')
    setError(null)
  }

  return (
    <main className="dark min-h-svh bg-black text-white">
      <section className="mx-auto flex min-h-svh w-full items-center justify-center px-5 py-12">
        <div className="w-full max-w-[420px]">
          <div className="mb-8 text-center">
            <div className="mx-auto mb-6 flex size-12 items-center justify-center rounded-2xl border border-white/10 bg-white text-black">
              {phase === 'email' ? <Mail className="size-5" /> : <KeyRound className="size-5" />}
            </div>
            <p className="mb-3 text-xs font-medium uppercase tracking-[0.22em] text-zinc-500">{eyebrow}</p>
            <h1 className="text-3xl font-semibold tracking-[-0.04em] text-white">{title}</h1>
            <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-zinc-400">{subtitle}</p>
          </div>

          <form onSubmit={handleSubmit} className="rounded-[1.75rem] border border-white/10 bg-zinc-950/80 p-6 shadow-2xl shadow-black/50 sm:p-7">
            <div className="grid gap-5">
              {phase === 'email' ? (
                <label className="grid gap-2 text-sm font-medium text-zinc-200">
                  Email address
                  <Input
                    autoComplete="email"
                    className="h-12 rounded-xl border-white/10 bg-black px-4 text-base text-white placeholder:text-zinc-600 focus-visible:ring-white/30"
                    disabled={!authReady || isSubmitting}
                    inputMode="email"
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@company.com"
                    type="email"
                    value={email}
                  />
                </label>
              ) : (
                <label className="grid gap-2 text-sm font-medium text-zinc-200">
                  Verification code
                  <Input
                    autoComplete="one-time-code"
                    className="h-12 rounded-xl border-white/10 bg-black px-4 text-center text-xl tracking-[0.4em] text-white placeholder:tracking-normal placeholder:text-zinc-600 focus-visible:ring-white/30"
                    disabled={!authReady || isSubmitting}
                    inputMode="numeric"
                    maxLength={8}
                    onChange={(event) => setCode(event.target.value)}
                    placeholder="000000"
                    value={code}
                  />
                </label>
              )}

              {error ? (
                <p className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm leading-6 text-red-100">
                  {error}
                </p>
              ) : null}

              <Button
                className="h-12 rounded-xl bg-white text-base font-semibold text-black hover:bg-zinc-200"
                disabled={!authReady || isSubmitting}
                type="submit"
              >
                {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : null}
                {submitLabel}
                {!isSubmitting ? <ArrowRight className="size-4" /> : null}
              </Button>

              {phase === 'code' ? (
                <button
                  className="text-sm text-zinc-400 transition hover:text-white"
                  disabled={isSubmitting}
                  onClick={() => {
                    setPhase('email')
                    setCode('')
                    setError(null)
                  }}
                  type="button"
                >
                  Use a different email
                </button>
              ) : (
                <p className="text-center text-sm text-zinc-400">
                  {mode === 'sign-in' ? 'No account yet?' : 'Already have an account?'}{' '}
                  <button
                    className="font-medium text-white underline-offset-4 hover:underline"
                    disabled={isSubmitting}
                    onClick={() => switchMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')}
                    type="button"
                  >
                    {mode === 'sign-in' ? 'Create one' : 'Sign in'}
                  </button>
                </p>
              )}
            </div>
          </form>
        </div>
      </section>
    </main>
  )
}

function getClerkErrorMessage(error: unknown) {
  if (typeof error === 'object' && error !== null && 'errors' in error) {
    const clerkError = error as { errors?: Array<{ longMessage?: string; long_message?: string; message?: string }> }
    const firstError = clerkError.errors?.[0]
    return firstError?.longMessage ?? firstError?.long_message ?? firstError?.message ?? 'Unable to continue. Please try again.'
  }

  return error instanceof Error ? error.message : 'Unable to continue. Please try again.'
}

function assertNoClerkError(result: { error: unknown }) {
  if (result.error) throw result.error
}
