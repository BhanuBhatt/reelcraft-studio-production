import test from 'node:test'
import assert from 'node:assert/strict'
import { createDirectorHandler } from '../src/handler.mjs'
import { createQuotaStore } from '../src/quota.mjs'

function memoryTable() {
  const rows = new Map()
  let seq = 1
  const keyOf = (pk, rk) => pk + '::' + rk
  return {
    async createTable() {},
    async getEntity(pk, rk) {
      const row = rows.get(keyOf(pk, rk))
      if (!row) throw Object.assign(Error('Not found'), { statusCode: 404 })
      return { ...row }
    },
    async createEntity(entity) {
      const k = keyOf(entity.partitionKey, entity.rowKey)
      if (rows.has(k)) throw Object.assign(Error('Exists'), { statusCode: 409 })
      rows.set(k, { ...entity, etag: String(seq++) })
    },
    async updateEntity(entity, _mode, options) {
      const k = keyOf(entity.partitionKey, entity.rowKey)
      const current = rows.get(k)
      if (!current) throw Object.assign(Error('Not found'), { statusCode: 404 })
      if (options?.etag && options.etag !== current.etag) {
        throw Object.assign(Error('Precondition failed'), { statusCode: 412 })
      }
      rows.set(k, { ...entity, etag: String(seq++) })
    }
  }
}

function makeRequest(method, { origin = 'https://reelcraftstudio.web.app', token = 'valid-token', body, contentType = 'application/json' } = {}) {
  const headers = new Headers()
  if (origin) headers.set('origin', origin)
  if (token) headers.set('authorization', 'Bearer ' + token)
  if (method === 'POST' && contentType) headers.set('content-type', contentType)
  return new Request('https://example.azurewebsites.net/api/director', {
    method,
    headers,
    body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined
  })
}

const validPayload = {
  action: 'direct',
  input: { mode: 'chat', ratio: '9:16', instruction: 'hello', shots: [] }
}

const mockOpenAI = async () => Response.json({
  choices: [{ message: { content: JSON.stringify({ reply: 'Hi creator', shots: [] }) } }],
  usage: { prompt_tokens: 120, completion_tokens: 25 }
})

function setup({ dailyLimit = 20, requestFn = mockOpenAI, env = {} } = {}) {
  let now = Date.UTC(2027, 0, 1, 12, 0, 0)
  const quotaStore = createQuotaStore(memoryTable(), { dailyLimit, clock: () => now })
  const handle = createDirectorHandler({
    env: {
      AZURE_OPENAI_API_KEY: 'test-key-never-real',
      AZURE_CHAT_URL: 'https://mock.openai.azure.com/openai/deployments/gpt-4.1-mini/chat/completions?api-version=2025-01-01-preview',
      AZURE_CHAT_DEPLOYMENT: 'gpt-4.1-mini',
      ALLOWED_ORIGINS: 'https://reelcraftstudio.web.app,http://localhost:5173',
      ...env
    },
    verifyBearer: async header => {
      if (header === 'Bearer user-a') return { uid: 'uid_a' }
      if (header === 'Bearer user-b') return { uid: 'uid_b' }
      return null
    },
    quotaStore,
    requestFn
  })
  return { handle, advance: ms => { now += ms } }
}

test('CORS allows Firebase site and localhost, blocks unknown origins, answers OPTIONS', async () => {
  const { handle } = setup()
  const preflight = await handle(makeRequest('OPTIONS', { origin: 'https://reelcraftstudio.web.app', token: null }))
  assert.equal(preflight.status, 204)
  assert.equal(preflight.headers['Access-Control-Allow-Origin'], 'https://reelcraftstudio.web.app')

  const localPreflight = await handle(makeRequest('OPTIONS', { origin: 'http://localhost:5173', token: null }))
  assert.equal(localPreflight.status, 204)
  assert.equal(localPreflight.headers['Access-Control-Allow-Origin'], 'http://localhost:5173')

  const blocked = await handle(makeRequest('GET', { origin: 'https://evil.example.com', token: 'user-a' }))
  assert.equal(blocked.status, 403)
  assert.equal(blocked.headers['Access-Control-Allow-Origin'], undefined)
})

test('requires valid Firebase ID token on GET and POST', async () => {
  const { handle } = setup()
  for (const method of ['GET', 'POST']) {
    const missing = await handle(makeRequest(method, { token: null, body: method === 'POST' ? validPayload : undefined }))
    assert.equal(missing.status, 401)
    const invalid = await handle(makeRequest(method, { token: 'bad', body: method === 'POST' ? validPayload : undefined }))
    assert.equal(invalid.status, 401)
  }
})

test('invalid requests fail before consuming daily quota', async () => {
  const { handle } = setup({ dailyLimit: 20 })
  assert.equal((await handle(makeRequest('POST', { token: 'user-a', contentType: 'text/plain', body: '{}' }))).status, 415)
  assert.equal((await handle(makeRequest('POST', { token: 'user-a', body: '{bad json' }))).status, 400)
  assert.equal((await handle(makeRequest('POST', { token: 'user-a', body: { action: 'generate_image' } }))).status, 400)
  assert.equal((await handle(makeRequest('POST', { token: 'user-a', body: { action: 'direct', input: {} } }))).status, 400)
  assert.equal((await handle(makeRequest('POST', { token: 'user-a', body: 'x'.repeat(70000) }))).status, 413)

  const caps = JSON.parse((await handle(makeRequest('GET', { token: 'user-a' }))).body)
  assert.equal(caps.text, true)
  assert.equal(caps.image, false)
  assert.equal(caps.remainingRequests, 20)
})

test('enforces 20 requests/day per user in Table Storage, isolates users, resets at UTC midnight', async () => {
  const { handle, advance } = setup({ dailyLimit: 20 })

  for (let i = 1; i <= 20; i++) {
    const res = await handle(makeRequest('POST', { token: 'user-a', body: validPayload }))
    assert.equal(res.status, 200)
    const data = JSON.parse(res.body)
    assert.equal(data.answer.reply, 'Hi creator')
    assert.equal(data.remainingRequests, 20 - i)
  }

  const capped = await handle(makeRequest('POST', { token: 'user-a', body: validPayload }))
  assert.equal(capped.status, 429)
  assert.ok(Number(capped.headers['Retry-After']) > 0)

  const capsA = JSON.parse((await handle(makeRequest('GET', { token: 'user-a' }))).body)
  assert.equal(capsA.text, false)
  assert.equal(capsA.remainingRequests, 0)

  // Separate user has independent 20/day quota.
  const userB = await handle(makeRequest('POST', { token: 'user-b', body: validPayload }))
  assert.equal(userB.status, 200)
  assert.equal(JSON.parse(userB.body).remainingRequests, 19)

  // Next UTC day resets quota cleanly.
  advance(86400000)
  const reset = await handle(makeRequest('POST', { token: 'user-a', body: validPayload }))
  assert.equal(reset.status, 200)
  assert.equal(JSON.parse(reset.body).remainingRequests, 19)
})

test('handles concurrent Table Storage ETag conflicts without exceeding daily limit', async () => {
  const { handle } = setup({ dailyLimit: 20 })
  const results = await Promise.all(
    Array.from({ length: 25 }, () => handle(makeRequest('POST', { token: 'user-a', body: validPayload })))
  )
  const ok = results.filter(r => r.status === 200).length
  const limited = results.filter(r => r.status === 429).length
  assert.equal(ok, 20)
  assert.equal(limited, 5)
})

test('provider errors do not leak secrets or internal stack traces', async () => {
  const { handle } = setup({
    requestFn: async () => { throw Error('secret api key leaked internals') }
  })
  const res = await handle(makeRequest('POST', { token: 'user-a', body: validPayload }))
  assert.equal(res.status, 502)
  assert.doesNotMatch(res.body, /secret|leaked/)
})

test('plan mode ignores echoed text and idea greeting without shot text degrades to reply', async () => {
  const planCase = setup({
    requestFn: async () => Response.json({
      choices: [{
        message: {
          content: JSON.stringify({
            reply: 'Planned',
            bible: {
              direction: 'Editorial drama', light: 'Hard side key', lens: '35mm',
              material: 'Matte paper', grade: 'Warm muted', rhythm: 'Snappy cuts',
              continuity: 'Brass scale', ground: '#111111', ink: '#ffffff',
              accent: '#ff5a27', font: 'DM Sans'
            },
            shots: [{ id: 1, text: 'x'.repeat(1200), motion: 'Push in', cut: 'Cut', type: 'Line mask', cue: 'Off', look: 'Headline' }]
          })
        }
      }]
    })
  })
  const planRes = await planCase.handle(makeRequest('POST', {
    token: 'user-a',
    body: { action: 'direct', input: { mode: 'plan', ratio: '9:16', instruction: 'plan', shots: [{ id: 1, text: 'line', sec: 2 }] } }
  }))
  assert.equal(planRes.status, 200)
  const planBody = JSON.parse(planRes.body)
  assert.equal(planBody.error, undefined)
  assert.equal(planBody.answer.shots[0].text, undefined)

  const greetCase = setup({
    requestFn: async () => Response.json({
      choices: [{
        message: {
          content: JSON.stringify({
            reply: 'Haan bilkul! Kis topic pe reel banani hai?',
            shots: [{ id: 1, motion: 'Push in' }]
          })
        }
      }]
    })
  })
  const greetRes = await greetCase.handle(makeRequest('POST', {
    token: 'user-a',
    body: { action: 'direct', input: { mode: 'idea', ratio: '9:16', instruction: 'hi can we discuss', shots: [] } }
  }))
  assert.equal(greetRes.status, 200)
  const greetBody = JSON.parse(greetRes.body)
  assert.equal(greetBody.error, undefined)
  assert.equal(greetBody.answer.shots.length, 0)
  assert.match(greetBody.answer.reply, /topic/)
})

test('GSAP validator allows CSS top/comments/property access and still blocks dangerous APIs', async () => {
  const safeCase = setup({
    requestFn: async () => Response.json({
      choices: [{
        message: {
          content: JSON.stringify({
            clips: [{
              id: 1,
              html: '<div class="box">For beat 2</div>',
              css: '.box{top:20%}',
              js: '// animate from top while settling for impact\nconst el = root.querySelector(".box")\ntl.to(el, { top: "10%", duration: D })'
            }]
          })
        }
      }]
    })
  })
  const safeRes = await safeCase.handle(makeRequest('POST', {
    token: 'user-a',
    body: { action: 'direct', input: { mode: 'animate', ratio: '9:16', shots: [{ id: 1, text: 'hi', sec: 2 }] } }
  }))
  const safeBody = JSON.parse(safeRes.body)
  assert.equal(safeRes.status, 200)
  assert.equal(safeBody.error, undefined)

  for (const badJs of [
    'tl.to(root, { duration: D }); fetch("https://evil.invalid")',
    'tl.to(root, { duration: D }); while (true) {}',
    'tl.to(root, { duration: D }); window.open("/")',
    'tl.to(root, { duration: D }); top.postMessage("x", "*")',
    'tl.to(root, { repeat: -1, duration: D })'
  ]) {
    const badCase = setup({
      requestFn: async () => Response.json({
        choices: [{ message: { content: JSON.stringify({ clips: [{ id: 1, html: '<i></i>', css: '', js: badJs }] }) } }]
      })
    })
    const badRes = await badCase.handle(makeRequest('POST', {
      token: 'user-a',
      body: { action: 'direct', input: { mode: 'animate', ratio: '9:16', shots: [{ id: 1, text: 'hi', sec: 2 }] } }
    }))
    const badBody = JSON.parse(badRes.body)
    assert.equal(badBody.error, 'invalid_response')
    assert.equal(badBody.detail, 'clip.js.blocked')
  }
})

test('normalizes enum casing, supports long replies, accepts partial plan batches, rejects unknown enums', async () => {
  const okCase = setup({
    requestFn: async () => Response.json({
      choices: [{
        message: {
          content: JSON.stringify({
            reply: 'A'.repeat(2500),
            bible: {
              direction: 'Editorial drama', light: 'Hard side key', lens: '35mm',
              material: 'Matte paper', grade: 'Warm muted', rhythm: 'Snappy cuts',
              continuity: 'Brass scale', ground: '#111111', ink: '#ffffff',
              accent: '#ff5a27', font: 'dm sans'
            },
            shots: [{ id: 1, motion: ' push in ', cut: 'cut', type: 'line mask', cue: 'off', look: 'headline', rig: 'layers' }]
          })
        }
      }]
    })
  })
  const okRes = await okCase.handle(makeRequest('POST', {
    token: 'user-a',
    body: { action: 'direct', input: { mode: 'plan', ratio: '9:16', instruction: 'plan', shots: [{ id: 1, text: 'one', sec: 2 }, { id: 2, text: 'two', sec: 2 }] } }
  }))
  const okBody = JSON.parse(okRes.body)
  assert.equal(okBody.error, undefined)
  assert.equal(okBody.answer.bible.font, 'DM Sans')
  assert.equal(okBody.answer.shots[0].motion, 'Push in')
  assert.equal(okBody.answer.shots[0].rig, 'Layers')
  assert.equal(okBody.answer.shots.length, 1)

  const unknownCase = setup({
    requestFn: async () => Response.json({
      choices: [{
        message: {
          content: JSON.stringify({ reply: 'Hi', shots: [{ id: 1, motion: 'teleport' }] })
        }
      }]
    })
  })
  const unknownRes = await unknownCase.handle(makeRequest('POST', {
    token: 'user-a',
    body: { action: 'direct', input: { mode: 'chat', ratio: '9:16', instruction: 'edit', shots: [{ id: 1, text: 'one', sec: 2 }] } }
  }))
  const unknownBody = JSON.parse(unknownRes.body)
  assert.equal(unknownBody.error, 'invalid_response')
  assert.equal(unknownBody.detail, 'shot.motion')
})

test('maps common model enum synonyms safely without weakening unknown rejection', async () => {
  const synCase = setup({
    requestFn: async () => Response.json({
      choices: [{
        message: {
          content: JSON.stringify({
            reply: 'Domino concept ready',
            shots: [{ id: 1, motion: 'Zoom in', cut: 'Fade', type: 'Pop', cue: 'Boom', look: 'Text', rig: 'Scale', object: 'Hover' }]
          })
        }
      }]
    })
  })
  const synRes = await synCase.handle(makeRequest('POST', {
    token: 'user-a',
    body: { action: 'direct', input: { mode: 'chat', ratio: '9:16', instruction: 'domino', shots: [{ id: 1, text: 'one', sec: 2 }] } }
  }))
  const synBody = JSON.parse(synRes.body)
  assert.equal(synBody.error, undefined)
  assert.deepEqual(
    [synBody.answer.shots[0].motion, synBody.answer.shots[0].cut, synBody.answer.shots[0].type, synBody.answer.shots[0].cue, synBody.answer.shots[0].look, synBody.answer.shots[0].rig, synBody.answer.shots[0].object],
    ['Push in', 'Cut', 'Word rise', 'Impact', 'Headline', 'Balance', 'Float']
  )
})

test('agent batches charge once and return only validated motion for later image placement', async () => {
  const { handle } = setup({ requestFn: async (_, options) => {
    const call = JSON.parse(options.body)
    const input = JSON.parse(call.messages[1].content)
    assert.equal(input.agent, true)
    assert.match(call.messages[0].content, /scene-specific/)
    const clip = { id: 2, html: '<div class="dial"></div>', css: '.dial{width:18%;height:18%;background:red}',
      js: 'tl.to(root.querySelector(".dial"),{rotation:30,duration:D},0)',
      tracks: [{ slot: 0, keys: [[0,30,40,60,0,1],[1,55,45,40,20,1]] }] }
    const clips = [{ ...clip, id: 1, tracks: [], js: 'tl.to(root, {' }, clip]
    return Response.json({ choices: [{ message: { content: JSON.stringify({ clips }) } }] })
  } })
  const body = { action: 'direct', input: { mode: 'animate', agent: true, ratio: '9:16', shots: [
    { id: 1, sec: 1, text: 'Opening' },
    { id: 2, sec: 2, text: 'Landing', parts: [{ name: 'Disc', prompt: 'Single brass disc' }] }
  ] } }
  const result = await handle(makeRequest('POST', { token: 'user-a', body }))
  assert.equal(result.status, 200)
  const data = JSON.parse(result.body)
  assert.equal(data.usedToday, 1)
  assert.equal(data.remainingRequests, 19)
  assert.deepEqual(data.answer.clips.map(c => c.id), [2])
  assert.equal(data.answer.clips[0].tracks[0].slot, 0)
})
