import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useAuth, useClerk, useSignIn, useSignUp } from '@clerk/react'
import { ArrowRight, CheckCircle2, Loader2 } from 'lucide-react'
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
  const title = mode === 'sign-in' ? 'Welcome back' : 'Create your workspace'
  const subtitle = phase === 'email'
    ? 'Use your email to continue to Comie.'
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

    await navigate({ to: '/app', replace: true })
  }

  function switchMode(nextMode: 'sign-in' | 'sign-up') {
    if (isSubmitting) return
    setMode(nextMode)
    setPhase('email')
    setCode('')
    setError(null)
  }

  return (
    <main className="dark relative min-h-svh overflow-hidden bg-[#111214] font-[Switzer,'Geist_Variable',ui-sans-serif,system-ui,sans-serif] text-foreground">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_18%_18%,rgba(122,92,255,0.22),transparent_28%),radial-gradient(circle_at_80%_78%,rgba(67,192,140,0.14),transparent_24%)]" />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
      <section className="relative mx-auto grid min-h-svh w-full max-w-6xl items-center px-5 py-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        <div className="hidden lg:grid lg:gap-8">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-muted-foreground">
            <span className="size-1.5 rounded-full bg-emerald-300" />
            Private beta access
          </div>
          <div className="grid gap-5">
            <h1 className="max-w-xl text-5xl font-semibold tracking-[-0.06em] text-white">
              Your data tools, one secure MCP endpoint.
            </h1>
            <p className="max-w-lg text-lg leading-8 text-zinc-400">
              Connect read-only database and product systems, issue scoped access, and keep every workspace behind verified email access.
            </p>
          </div>
          <div className="grid max-w-md gap-3 text-sm text-zinc-300">
            {['Email-code verification', 'Workspace-scoped access', 'No shared OAuth buttons'].map((item) => (
              <div key={item} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.035] px-4 py-3">
                <CheckCircle2 className="size-4 text-emerald-300" />
                {item}
              </div>
            ))}
          </div>
        </div>

        <div className="mx-auto w-full max-w-[460px] rounded-[2rem] border border-white/10 bg-[#18191d]/90 p-2 shadow-2xl shadow-black/40 backdrop-blur-xl">
          <form onSubmit={handleSubmit} className="grid gap-7 rounded-[1.6rem] border border-white/10 bg-[#1d1e23] p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div className="grid gap-3">
                <span className="flex size-11 items-center justify-center rounded-2xl bg-white text-2xl font-black leading-none tracking-[-0.12em] text-black shadow-lg shadow-white/10">
                  C
                </span>
                <div className="grid gap-2">
                  <h2 className="text-3xl font-semibold tracking-[-0.05em] text-white">{title}</h2>
                  <p className="text-sm leading-6 text-zinc-400">{subtitle}</p>
                </div>
              </div>
            </div>

            <div className="grid gap-4">
              {phase === 'email' ? (
                <label className="grid gap-2 text-sm font-medium text-zinc-200">
                  Email address
                  <Input
                    autoComplete="email"
                    className="h-12 rounded-2xl border-white/10 bg-black/20 px-4 text-base text-white placeholder:text-zinc-500"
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
                    className="h-12 rounded-2xl border-white/10 bg-black/20 px-4 text-center text-xl tracking-[0.4em] text-white placeholder:tracking-normal placeholder:text-zinc-500"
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
                <p className="rounded-2xl border border-red-400/20 bg-red-400/10 px-4 py-3 text-sm text-red-100">
                  {error}
                </p>
              ) : null}
            </div>

            <div className="grid gap-4">
              <Button
                className="h-12 rounded-2xl bg-white text-base font-semibold text-black hover:bg-zinc-200"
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
