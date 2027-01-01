import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {request as httpRequest} from 'node:http'
import {mkdtempSync, readdirSync, readFileSync, unlinkSync, rmdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {configuration} from '../server/production/config.mjs'
import {productionServer} from '../server/production/http.mjs'

const draft = {action:'direct', input:{mode:'chat', ratio:'9:16', instruction:'private content', shots:[]}}
const sample = async () => Response.json({
  message:{content:JSON.stringify({reply:'Ready',shots:[]})}, prompt_eval_count:32, eval_count:9
})

function temporaryDB(t, stops) {
  const dir = mkdtempSync(join(tmpdir(), 'reelcraft-test-'))
  t.after(async () => {
    for (const stop of stops) await stop()
    for (const name of readdirSync(dir)) unlinkSync(join(dir, name))
    rmdirSync(dir)
  })
  return join(dir, 'test.sqlite')
}
async function setup(t, options={}, request=sample, stops=null) {
  let now = Date.UTC(2027, 0, 1, 10)
  const config = {...configuration({}),database:':memory:', localModel:'test', ...options}
  const {server, store} = productionServer(config, {request, clock:()=>now})
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  // Simulate a reverse proxy preserving the external Host and Origin.
  const stop = async () => {
    if (!server.listening) return
    const closed = once(server,'close')
    server.close()
    await closed
    store.close()
  }
  if(stops) stops.push(stop)
  else t.after(stop)
  async function call(path, user, body, headers={}) {
    const req = httpRequest(origin + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {origin:config.origin, host:new URL(config.origin).host, 'content-type':'application/json',
        ...(user ? {cookie:user.cookie, 'x-reelcraft-user':user.id} : {}), ...headers},
    })
    req.end(JSON.stringify(body))
    const [res]=await once(req,'response')
    const chunks=[]
    for await(const chunk of res)chunks.push(chunk)
    return new Response(Buffer.concat(chunks),{status:res.statusCode,headers:res.headers})
  }
  async function login(key) {
    const response = await call('/api/login',null,{key})
    assert.equal(response.status,200)
    const full = response.headers.get('set-cookie')
    assert.match(full,/HttpOnly; SameSite=Strict/)
    const cookie = full.split(';')[0]
    const me = await (await call('/api/me',{cookie,id:''})).json()
    return {...me,cookie}
  }
  return {call,store,stop,login,advance:ms=>{now+=ms}}
}

test('configuration validates ports, origin and limits',()=>{
  assert.equal(configuration({PORT:'9001'}).port,9001)
  assert.equal(configuration({PUBLIC_ORIGIN:'https://studio.example.org'}).secure,true)
  for(const bad of [{PORT:'-1'},{PORT:'65536'},{REQUESTS_PER_MINUTE:'0'},{PUBLIC_ORIGIN:'http://studio.example.org'}])
    assert.throws(()=>configuration(bad))
})

test('the editor and APIs require a session, logout and key rotation invalidate it',async t=>{
  const {call,store,login,advance}=await setup(t,{localModel:'',ttl:60})
  const key=store.manage('create','alice')
  assert.match(await (await call('/')).text(),/Sign in/)
  assert.equal((await call('/healthz')).status,200)
  for(const route of ['/api/director','/api/usage','/api/me','/app.js','/preview/api/director'])
    assert.equal((await call(route)).status,401)
  assert.equal((await call('/api/login',null,{key:'invalid'})).status,401)
  const user=await login(key)
  assert.equal(user.name,'alice')
  const page=await (await call('/',user)).text()
  assert.ok(page.includes(user.id))
  assert.ok(!page.includes(key))
  assert.equal((await call('/app.js',user)).status,200)
  assert.equal((await call('/assets/gsap-3.12.5.min.js',user)).status,200)
  assert.equal((await call('/.env',user)).status,404)
  assert.equal((await call('/api/director',user,draft)).status,503)
  assert.equal((await call('/api/logout',user,{})).status,200)
  assert.equal((await call('/api/me',user)).status,401)
  const expired=await login(key)
  advance(61000)
  assert.equal((await call('/api/me',expired)).status,401)
  const old=await login(key)
  const rotated=store.manage('rotate','alice')
  assert.equal((await call('/api/me',old)).status,401)
  assert.equal((await call('/api/login',null,{key})).status,401)
  const renewed=await login(rotated)
  store.manage('disable','alice')
  assert.equal((await call('/api/me',renewed)).status,401)
})

test('HTTPS session cookie, API throttling per user, and logout despite limits',async t=>{
  const {call,store,login,advance}=await setup(t,{...configuration({PUBLIC_ORIGIN:'https://studio.example.org'}),database:':memory:',apiMinute:2})
  const key=store.manage('create','director')
  const session=await call('/api/login',null,{key})
  assert.match(session.headers.get('set-cookie'),/^__Host-rc_session=.*; Secure$/)
  const director=await login(key)
  assert.equal((await call('/api/usage',director)).status,200)
  assert.equal((await call('/api/usage',director)).status,429)
  const artist=await login(store.manage('create','artist'))
  assert.equal((await call('/api/usage',artist)).status,200)
  assert.equal((await call('/api/logout',director,{})).status,200)
  advance(60001)
  assert.equal((await call('/api/usage',artist)).status,200)
})

test('login throttling expires, no client-provided IP is trusted',async t=>{
  const {call,advance}=await setup(t)
  for(let n=0;n<21;n++){
    const result=await call('/api/login',null,{key:'invalid'},{'x-forwarded-for':'192.0.2.'+n})
    assert.equal(result.status,n===20?429:401)
  }
  advance(60001)
  assert.equal((await call('/api/login',null,{key:'invalid'})).status,401)
})

test('invalid requests never reach inference or consume model quota',async t=>{
  const {call,store,login}=await setup(t)
  const user=await login(store.manage('create','editor'))
  assert.equal((await call('/api/director',user,draft,{origin:'https://other.invalid'})).status,403)
  assert.equal((await call('/api/director',user,draft,{'x-reelcraft-user':'other'})).status,403)
  assert.equal((await call('/api/director',user,draft,{'content-type':'text/plain'})).status,415)
  assert.equal((await call('/api/director',user,{input:'x'.repeat(65536)})).status,413)
  assert.equal((await call('/api/director',user,{action:'direct'})).status,400)
  assert.equal((await (await call('/api/usage',user)).json()).requests,0)
})

test('limits and token totals follow account across sessions and process restarts',async t=>{
  const stops=[]
  const database=temporaryDB(t,stops)
  const config={database,minute:1,day:2}
  const first=await setup(t,config,sample,stops)
  const key=first.store.manage('create','one')
  const user=await first.login(key)
  const other=await first.login(first.store.manage('create','two'))
  assert.equal((await first.call('/api/director',user,draft)).status,200)
  const limited=await first.call('/api/director',await first.login(key),draft)
  assert.equal(limited.status,429)
  assert.equal(limited.headers.get('retry-after'),'60')
  assert.equal((await first.call('/api/director',other,draft)).status,200)
  await first.stop()
  const data=readFileSync(database)
  for(const secret of [key,user.cookie.split('=')[1],draft.input.instruction])
    assert.equal(data.includes(secret),false)
  const next=await setup(t,config,sample,stops)
  assert.equal((await next.call('/api/director',user,draft)).status,429)
  next.advance(60001)
  assert.equal((await next.call('/api/director',user,draft)).status,200)
  next.advance(60001)
  assert.equal((await next.call('/api/director',user,draft)).status,429)
  const usage=await (await next.call('/api/usage',user)).json()
  assert.deepEqual([usage.requests,usage.today,usage.succeeded,usage.tokensIn,usage.tokensOut],[2,2,2,64,18])
  assert.equal((await (await next.call('/api/usage',other)).json()).requests,1)
})

test('overlapping calls are blocked, failed inference is recorded without leaking details',async t=>{
  const started=Promise.withResolvers(), finish=Promise.withResolvers()
  const {call,store,login}=await setup(t,{},async()=>{
    started.resolve()
    await finish.promise
    throw Error('internal error text')
  })
  const user=await login(store.manage('create','artist'))
  const result=call('/api/director',user,draft)
  await started.promise
  try { assert.equal((await call('/api/director',user,draft)).status,429) }
  finally { finish.resolve() }
  const failure=await result
  assert.equal(failure.status,502)
  assert.doesNotMatch(await failure.text(),/internal error text/)
  const usage=await (await call('/api/usage',user)).json()
  assert.deepEqual([usage.requests,usage.failed,usage.unmetered],[1,1,1])
})
