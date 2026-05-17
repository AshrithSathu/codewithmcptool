import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useAuth, useClerk, useSignIn, useSignUp } from '@clerk/react'
import { ArrowRight, KeyRound, Loader2, Mail, ShieldCheck } from 'lucide-react'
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
  const eyebrow = mode === 'sign-in' ? 'Secure workspace access' : 'New operator clearance'
  const title = mode === 'sign-in' ? 'Return to mission control' : 'Claim your command room'
  const subtitle = phase === 'email'
    ? 'A passwordless access code keeps your Comie workspace sealed without slowing you down.'
    : `We dispatched a one-time code to ${email}. Enter it to unlock the console.`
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
    <main className="dark relative min-h-svh overflow-hidden bg-[#070704] text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_12%,rgba(246,196,83,0.24),transparent_28%),radial-gradient(circle_at_88%_8%,rgba(129,183,151,0.18),transparent_30%),linear-gradient(135deg,rgba(255,255,255,0.08)_0_1px,transparent_1px_72px)]" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.08] [background-image:repeating-linear-gradient(0deg,#fff_0_1px,transparent_1px_4px)]" />
      <div className="pointer-events-none absolute -left-24 top-16 h-72 w-72 rounded-full border border-[#f6c453]/30" />
      <div className="pointer-events-none absolute bottom-8 right-4 hidden h-80 w-80 rotate-12 border border-white/10 md:block" />

      <section className="relative mx-auto grid min-h-svh w-full max-w-6xl items-center gap-10 px-5 py-10 lg:grid-cols-[1.05fr_0.95fr] lg:px-8">
        <aside className="hidden lg:grid">
          <div className="relative max-w-xl">
            <p className="mb-5 w-fit border border-[#f6c453]/40 bg-[#f6c453]/10 px-3 py-1 text-[0.68rem] font-black uppercase tracking-[0.34em] text-[#f6c453]">
              Comie / encrypted entry
            </p>
            <h1 className="font-serif text-7xl font-black leading-[0.86] tracking-[-0.08em] text-[#f8f3df]">
              Quiet tools for loud operators.
            </h1>
            <div className="mt-8 grid max-w-md gap-3 text-sm leading-6 text-[#c9c0a3]">
              <p>One email code. Zero password theater. Your team lands straight inside the room where integrations, agents, and decisions move.</p>
              <div className="mt-3 grid grid-cols-3 gap-2 text-[#f8f3df]">
                {['MCP-ready', 'Tenant sealed', 'Audit bright'].map((item) => (
                  <span key={item} className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-center text-xs font-semibold">
                    {item}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </aside>

        <div className="mx-auto w-full max-w-[500px]">
          <form onSubmit={handleSubmit} className="relative overflow-hidden rounded-[2.2rem] border border-[#f6c453]/25 bg-[#11100b]/88 p-6 shadow-[0_30px_100px_rgba(0,0,0,0.65)] backdrop-blur-2xl sm:p-8">
            <div className="absolute right-0 top-0 h-32 w-32 rounded-bl-full bg-[#f6c453]/15 blur-2xl" />
            <div className="relative grid gap-7">
              <div className="flex items-start justify-between gap-4">
                <div className="grid gap-4">
                  <span className="flex size-14 items-center justify-center rounded-[1.25rem] border border-[#f6c453]/35 bg-[#f6c453] text-[#121006] shadow-[0_0_40px_rgba(246,196,83,0.22)]">
                    {phase === 'email' ? <Mail className="size-6" /> : <KeyRound className="size-6" />}
                  </span>
                  <div className="grid gap-2">
                    <p className="text-[0.68rem] font-black uppercase tracking-[0.32em] text-[#81b797]">{eyebrow}</p>
                    <h2 className="font-serif text-4xl font-black leading-none tracking-[-0.06em] text-[#fff8df] sm:text-5xl">{title}</h2>
                    <p className="max-w-sm text-sm leading-6 text-[#bdb394]">{subtitle}</p>
                  </div>
                </div>
                <ShieldCheck className="mt-2 size-6 text-[#81b797]" />
              </div>

              <div className="grid gap-4">
                {phase === 'email' ? (
                  <label className="grid gap-2 text-xs font-black uppercase tracking-[0.2em] text-[#f8f3df]">
                    Email address
                    <Input
                      autoComplete="email"
                      className="h-14 rounded-2xl border-[#f6c453]/20 bg-black/35 px-4 text-base text-[#fff8df] shadow-inner shadow-black/30 placeholder:text-[#766f5d] focus-visible:ring-[#f6c453]/50"
                      disabled={!authReady || isSubmitting}
                      inputMode="email"
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="you@company.com"
                      type="email"
                      value={email}
                    />
                  </label>
                ) : (
                  <label className="grid gap-2 text-xs font-black uppercase tracking-[0.2em] text-[#f8f3df]">
                    Verification code
                    <Input
                      autoComplete="one-time-code"
                      className="h-14 rounded-2xl border-[#f6c453]/20 bg-black/35 px-4 text-center text-2xl font-black tracking-[0.45em] text-[#fff8df] shadow-inner shadow-black/30 placeholder:tracking-normal placeholder:text-[#766f5d] focus-visible:ring-[#f6c453]/50"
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
                  <p className="rounded-2xl border border-red-300/25 bg-red-950/40 px-4 py-3 text-sm leading-6 text-red-100">
                    {error}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-4">
                <Button
                  className="group h-14 rounded-2xl bg-[#f6c453] text-base font-black text-[#121006] shadow-[0_18px_50px_rgba(246,196,83,0.18)] hover:bg-[#ffe08a]"
                  disabled={!authReady || isSubmitting}
                  type="submit"
                >
                  {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : null}
                  {submitLabel}
                  {!isSubmitting ? <ArrowRight className="size-4 transition group-hover:translate-x-1" /> : null}
                </Button>

                {phase === 'code' ? (
                  <button
                    className="text-sm font-semibold text-[#bdb394] transition hover:text-[#fff8df]"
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
                  <p className="text-center text-sm text-[#bdb394]">
                    {mode === 'sign-in' ? 'No account yet?' : 'Already have an account?'}{' '}
                    <button
                      className="font-black text-[#f6c453] underline-offset-4 hover:underline"
                      disabled={isSubmitting}
                      onClick={() => switchMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')}
                      type="button"
                    >
                      {mode === 'sign-in' ? 'Create one' : 'Sign in'}
                    </button>
                  </p>
                )}
              </div>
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
