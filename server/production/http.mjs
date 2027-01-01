import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {cleanTurn} from '../../public/preview/creative.js'
import {openStore} from './store.mjs'
import {localDirector} from './local-director.mjs'

const editor = new URL('../../public/preview/', import.meta.url)
const types = new Map(Object.entries({
  '.js':'text/javascript; charset=utf-8', '.css':'text/css', '.woff':'font/woff',
  '.webp':'image/webp', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg'
}))
const loginAssets = new Set(['login.js','login.css','assets/mark.svg','assets/DMSans_400Regular.woff','assets/DMSans_700Bold.woff'])

class Problem extends Error {
  constructor(status, message, retry) {
    super(message)
    this.status = status
    this.retry = retry
  }
}

async function readJSON(req, max) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
    throw new Problem(415, 'Expected JSON')
  if (Number(req.headers['content-length']) > max) throw new Problem(413, 'Request too large')
  let size = 0
  const parts = []
  for await (const part of req) {
    size += part.length
    if (size > max) throw new Problem(413, 'Request too large')
    parts.push(part)
  }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')) }
  catch { throw new Problem(400, 'Invalid JSON') }
}

// Use the direct peer, never a forwarded IP supplied by the browser.
function windowLimiter(limit, maximum = Infinity) {
  const peers = new Map()
  let start = 0, total = 0
  return (peer, now) => {
    if (now - start >= 60000) { start = now; total = 0; peers.clear() }
    const n = peers.get(peer) || 0
    if (total >= maximum || n >= limit) throw new Problem(429, 'Too many requests', Math.ceil((start + 60000 - now) / 1000))
    peers.set(peer, n + 1)
    total++
  }
}

export function productionServer(config, {clock = Date.now, request = fetch} = {}) {
  const run = localDirector(config.localModel, request)
  const store = openStore(config.database)
  const inFlight = new Set()
  const checkLogin = windowLimiter(20, 300)
  const checkApi = windowLimiter(config.apiMinute)
  const host = new URL(config.origin).host
  const cookie = config.secure ? '__Host-rc_session' : 'rc_local_session'
  const session = (value, seconds) => cookie + '=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
    seconds + (config.secure ? '; Secure' : '')
  const server = createServer({requestTimeout: 30000, headersTimeout: 10000}, async (req, res) => {
    const send = (status, body, mime = 'application/json') => {
      if (res.destroyed) return
      res.writeHead(status, {'Content-Type': mime})
      res.end(mime === 'application/json' ? JSON.stringify(body) : body)
    }
    const method = expected => {
      if (req.method !== expected) throw new Problem(405, 'Method not allowed')
    }
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    const policy = "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'self'; "
    res.setHeader('Content-Security-Policy', policy)
    try {
      const path = req.url.split('?')[0]
      if (path === '/healthz' && req.method === 'GET') return send(200, {ok:true})
      if (req.headers.host !== host) throw new Problem(403, 'Invalid host')
      if (req.method !== 'GET' && req.headers.origin !== config.origin)
        throw new Problem(403, 'Invalid origin')
      const name = path.slice(1)
      const token = req.headers.cookie?.split(/;\s*/).find(p => p.startsWith(cookie + '='))?.slice(cookie.length+1)
      if (path === '/api/login') {
        method('POST')
        checkLogin(req.socket.remoteAddress, clock())
        const body = await readJSON(req, 1024)
        const key = store.login(body?.key, config.ttl, clock())
        if (!key) throw new Problem(401, 'Invalid sign-in key')
        if (token) store.logout(token)
        res.setHeader('Set-Cookie', session(key, config.ttl))
        return send(200, {ok:true})
      }
      if (loginAssets.has(name)) {
        method('GET')
        const base = name.startsWith('assets/') ? editor : import.meta.url
        return send(200, await readFile(new URL(name, base)), types.get(extname(name)))
      }
      const user = store.current(token, clock())
      if (['/','/index.html','/preview','/preview/','/preview/index.html'].includes(path)) {
        method('GET')
        if (path !== '/') return res.writeHead(302, {Location:'/'}).end()
        const html = 'text/html; charset=utf-8'
        if (!user) return send(200, await readFile(new URL('login.html', import.meta.url)), html)
        // Existing opaque-origin srcdoc players require inline styles and scripts.
        res.setHeader('Content-Security-Policy', policy +
          "script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
          "media-src 'self' data: blob:; connect-src 'self' blob: data:; font-src 'self' data:; frame-src 'self' blob:")
        const page = await readFile(new URL('index.html', editor), 'utf8')
        return send(200, page.replace('<html lang="en">', '<html lang="en" data-account="' + user.id +
          '" data-member="' + user.name + '">'), html)
      }
      if (!user) throw new Problem(401, 'Sign in required')
      if ((path.startsWith('/api/') || path.startsWith('/preview/api/')) && path !== '/api/logout')
        checkApi(user.id, clock())
      if (path === '/api/me') {
        method('GET')
        return send(200, user)
      }
      if (path === '/api/usage') {
        method('GET')
        return send(200, {...store.usage(user.id, clock()), dailyLimit:config.day, minuteLimit:config.minute})
      }
      if (path === '/api/logout') {
        method('POST')
        store.logout(token)
        res.setHeader('Set-Cookie', session('', 0))
        return send(200, {ok:true})
      }
      if (path === '/api/director' || path === '/preview/api/director') {
        if (req.method === 'GET') return send(200, {text:!!run, image:false, remainingImages:0})
        method('POST')
        if (req.headers['x-reelcraft-user'] !== user.id) throw new Problem(403, 'Reopen the workspace')
        const body = await readJSON(req, 65536)
        if (body?.action !== 'direct') throw new Problem(400, 'Unsupported action')
        let input
        try { input = cleanTurn(body.input) }
        catch { throw new Problem(400, 'Invalid Director request') }
        if (!run) throw new Problem(503, 'Local model is offline')
        if (store.current(token, clock())?.id !== user.id) throw new Problem(401, 'Sign in required')
        if (inFlight.has(user.id)) throw new Problem(429, 'Generation already in progress', 2)
        if (inFlight.size >= config.parallel) throw new Problem(503, 'Director busy', 5)
        const ticket = store.reserve(user.id, input.mode, config, clock())
        if (ticket.retry) throw new Problem(429, 'User request limit reached', ticket.retry)
        inFlight.add(user.id)
        const controller = new AbortController()
        res.on('close', () => controller.abort())
        let result
        try {
          result = await run(input, AbortSignal.any([controller.signal, AbortSignal.timeout(120000)]))
        } catch {
          throw new Problem(502, 'Generation failed')
        } finally {
          inFlight.delete(user.id)
          store.finish(ticket.id, result?.answer ? 'ok' : 'failed', result?.meter)
        }
        return send(200, result)
      }
      method('GET')
      const type = types.get(extname(name))
      if (!type || !/^(?:assets\/)?[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(name))
        throw new Problem(404, 'Not found')
      return send(200, await readFile(new URL(name, editor)), type)
    } catch (error) {
      if (res.destroyed) return
      if (error instanceof Problem) {
        if (error.retry) res.setHeader('Retry-After', String(error.retry))
        return send(error.status, {error:error.message})
      }
      if (error.code === 'ENOENT') return send(404, {error:'Not found'})
      console.error('Request failed', error.code || error.name)
      return send(500, {error:'Request failed'})
    }
  })
  return {server, store}
}
