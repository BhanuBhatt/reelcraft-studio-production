import {resolve} from 'node:path'

export function configuration(env) {
  function integer(name, fallback, max) {
    const raw = env[name] ?? String(fallback)
    if (!/^[1-9]\d*$/.test(raw) || Number(raw) > max)
      throw Error(`${name} must be an integer from 1 to ${max}`)
    return Number(raw)
  }
  const port = integer('PORT', 8080, 65535)
  const origin = env.PUBLIC_ORIGIN || 'http://127.0.0.1:' + port
  const url = new URL(origin)
  const secure = url.protocol === 'https:'
  if (origin !== url.origin || (!secure && !(url.protocol === 'http:' &&
      ['localhost','127.0.0.1','[::1]'].includes(url.hostname))))
    throw Error('Set PUBLIC_ORIGIN to the exact HTTPS origin, without a trailing slash. HTTP is loopback only.')

  return {
    port, host: env.HOST || '127.0.0.1', origin, secure,
    database: resolve(env.DATA_DIR || '.reelcraft', 'studio.sqlite'),
    ttl: integer('SESSION_HOURS', 12, 168) * 3600,
    apiMinute: integer('API_REQUESTS_PER_MINUTE', 120, 10000),
    minute: integer('REQUESTS_PER_MINUTE', 10, 1000),
    day: integer('REQUESTS_PER_DAY', 100, 100000),
    parallel: integer('MAX_IN_FLIGHT', 4, 64),
    localModel: env.LOCAL_MODEL?.trim() || ''
  }
}
