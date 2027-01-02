import { createCreativeAPI } from '../lib/server/director-api.mjs'
import { cleanTurn } from '../lib/public/preview/creative.js'
import { parseAllowedOrigins, resolveCors } from './cors.mjs'

const MAX_BODY_BYTES = 65536

function jsonResponse(status, body, extraHeaders = {}) {
  return {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      ...extraHeaders
    },
    body: JSON.stringify(body)
  }
}

async function readJsonBody(request) {
  const contentType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  if (contentType !== 'application/json') return { error: jsonResponse(415, { error: 'Expected JSON' }) }

  const contentLength = Number(request.headers.get('content-length'))
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return { error: jsonResponse(413, { error: 'Request too large' }) }
  }

  const raw = await request.text()
  if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) {
    return { error: jsonResponse(413, { error: 'Request too large' }) }
  }

  try {
    return { value: JSON.parse(raw) }
  } catch {
    return { error: jsonResponse(400, { error: 'Invalid JSON' }) }
  }
}

export function createDirectorHandler({ env = process.env, verifyBearer, quotaStore, requestFn = fetch }) {
  const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS)
  // Keep images disabled unless explicitly enabled, and replace in-memory TEXT_REQUEST_LIMIT with Table Storage.
  const api = createCreativeAPI(
    { ...env, ENABLE_PRO_IMAGES: '0' },
    requestFn,
    { useMemoryLimit: false }
  )

  return async function handle(request) {
    const cors = resolveCors(request.headers.get('origin'), allowedOrigins)
    if (!cors.allowed) {
      return jsonResponse(403, { error: 'Origin not allowed' }, cors.headers)
    }

    const method = request.method.toUpperCase()
    if (method === 'OPTIONS') {
      return { status: 204, headers: cors.headers }
    }

    if (method !== 'GET' && method !== 'POST') {
      return jsonResponse(405, { error: 'Method not allowed' }, cors.headers)
    }

    const user = await verifyBearer(request.headers.get('authorization'))
    if (!user) {
      return jsonResponse(401, { error: 'Sign in required' }, cors.headers)
    }

    try {
      if (method === 'GET') {
        const caps = api.capabilities()
        const usage = await quotaStore.getUsage(user.uid)
        return jsonResponse(200, {
          text: caps.text && usage.remaining > 0,
          image: false,
          remainingImages: 0,
          remainingRequests: usage.remaining,
          usedToday: usage.used,
          dailyLimit: usage.limit
        }, cors.headers)
      }

      const parsed = await readJsonBody(request)
      if (parsed.error) {
        return { ...parsed.error, headers: { ...parsed.error.headers, ...cors.headers } }
      }

      const payload = parsed.value
      if (payload?.action !== 'direct') {
        return jsonResponse(400, { error: 'Unsupported action' }, cors.headers)
      }

      try {
        cleanTurn(payload.input)
      } catch {
        return jsonResponse(400, { error: 'Invalid Director request' }, cors.headers)
      }

      if (!api.capabilities().text) {
        return jsonResponse(503, { error: 'Director is not configured' }, cors.headers)
      }

      const reservation = await quotaStore.consume(user.uid)
      if (!reservation.allowed) {
        return jsonResponse(
          429,
          {
            error: 'Daily limit reached (20 requests per day). Try again after midnight UTC.',
            remainingRequests: 0,
            dailyLimit: reservation.limit
          },
          { ...cors.headers, 'Retry-After': String(reservation.retryAfter) }
        )
      }

      try {
        const result = await api.run(payload)
        return jsonResponse(200, {
          ...result,
          remainingRequests: reservation.remaining,
          usedToday: reservation.used,
          dailyLimit: reservation.limit
        }, cors.headers)
      } catch (err) {
        const status = err?.code === 429 ? 429 : err?.code === 400 ? 400 : err?.code === 403 ? 403 : 502
        const message = status === 429 ? 'AI provider rate limit reached. Please retry shortly.' : 'Director request failed'
        return jsonResponse(status, { error: message, remainingRequests: reservation.remaining }, cors.headers)
      }
    } catch {
      return jsonResponse(500, { error: 'Request failed' }, cors.headers)
    }
  }
}
