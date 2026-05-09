import { usePostHog } from '@posthog/react'
import type { CaptureResult, PostHogConfig, Properties } from 'posthog-js'

const posthogToken = import.meta.env.VITE_PUBLIC_POSTHOG_TOKEN
const posthogHost = import.meta.env.VITE_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com'
const redacted = '[redacted]'

const sensitiveKeyPattern = /token|secret|password|authorization|api[_-]?key|private[_-]?key|credential|bearer|headers?|dsn|mcp/i
const sensitiveValuePattern = /bearer\s+|mcp_(?:live|test)_|railway_|ya29\.|sntrys_|ph(?:c|x|p)_|postgres(?:ql)?:\/\/|mysql:\/\/|mongodb(?:\+srv)?:\/\/|redis(?:s)?:\/\//i
const sensitiveQueryParams = [
  'access_token',
  'api_key',
  'apikey',
  'authorization',
  'code',
  'id_token',
  'key',
  'password',
  'refresh_token',
  'secret',
  'state',
  'token',
]

export const posthogOptions = {
  api_host: posthogHost,
  defaults: '2026-01-30',
  capture_pageview: false,
  capture_pageleave: false,
  autocapture: false,
  rageclick: false,
  disable_session_recording: true,
  mask_all_element_attributes: true,
  mask_all_text: true,
  mask_personal_data_properties: true,
  custom_personal_data_properties: sensitiveQueryParams,
  person_profiles: 'identified_only',
  before_send: sanitizeCaptureResult,
} satisfies Partial<PostHogConfig>

export function isPostHogEnabled() {
  return Boolean(posthogToken)
}

export function getPostHogToken() {
  return posthogToken ?? ''
}

export function getAnalyticsPageUrl(pathname: string) {
  const safePathname = pathname.startsWith('/') ? pathname : `/${pathname}`
  return `${window.location.origin}${safePathname}`
}

export function useAnalyticsCapture() {
  const posthog = usePostHog()

  return (event: string, properties: Properties = {}) => {
    if (!isPostHogEnabled()) return
    posthog.capture(event, sanitizeAnalyticsProperties(properties))
  }
}

export function sanitizeAnalyticsProperties(properties: Properties) {
  return sanitizeProperties(properties)
}

function sanitizeCaptureResult(captureResult: CaptureResult | null) {
  if (!captureResult) return null

  return {
    ...captureResult,
    properties: sanitizeProperties(captureResult.properties),
    $set: captureResult.$set ? sanitizeProperties(captureResult.$set) : captureResult.$set,
    $set_once: captureResult.$set_once ? sanitizeProperties(captureResult.$set_once) : captureResult.$set_once,
  }
}

function sanitizeProperties(properties: Properties) {
  const sanitized: Properties = {}

  for (const [key, value] of Object.entries(properties)) {
    if (value === undefined) continue
    sanitized[key] = sensitiveKeyPattern.test(key) ? redacted : sanitizeValue(value)
  }

  return sanitized
}

function sanitizeValue(value: unknown): unknown {
  if (value === null || value === undefined) return value
  if (typeof value === 'string') return sanitizeString(value)
  if (typeof value !== 'object') return value
  if (value instanceof Date) return value
  if (Array.isArray(value)) return value.map((item) => sanitizeValue(item))

  return sanitizeProperties(value as Properties)
}

function sanitizeString(value: string) {
  if (sensitiveValuePattern.test(value)) return redacted
  if (!looksLikeUrl(value)) return value

  try {
    const url = new URL(value)
    for (const param of sensitiveQueryParams) {
      if (url.searchParams.has(param)) url.searchParams.set(param, redacted)
    }
    url.hash = ''
    return url.toString()
  } catch {
    return value
  }
}

function looksLikeUrl(value: string) {
  return value.startsWith('http://') || value.startsWith('https://')
}
