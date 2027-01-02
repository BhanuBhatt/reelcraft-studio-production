const DEFAULT_ALLOWED_ORIGINS = [
  'https://reelcraftstudio.web.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'http://localhost:5000',
  'http://127.0.0.1:5000'
]

export function parseAllowedOrigins(raw) {
  const list = raw
    ? raw.split(',').map(v => v.trim()).filter(Boolean)
    : DEFAULT_ALLOWED_ORIGINS
  const allowed = new Set()
  for (const item of list) {
    let parsed
    try { parsed = new URL(item) } catch { continue }
    const isHttps = parsed.protocol === 'https:'
    const isLocalHttp = parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname)
    if ((isHttps || isLocalHttp) && item === parsed.origin) allowed.add(parsed.origin)
  }
  return allowed
}

export function resolveCors(originHeader, allowedOrigins) {
  if (!originHeader) return { allowed: true, headers: { Vary: 'Origin' } }
  if (!allowedOrigins.has(originHeader)) return { allowed: false, headers: { Vary: 'Origin' } }
  return {
    allowed: true,
    headers: {
      'Access-Control-Allow-Origin': originHeader,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Max-Age': '600',
      Vary: 'Origin'
    }
  }
}
