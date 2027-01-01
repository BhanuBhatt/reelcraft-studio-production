import test from 'node:test'
import assert from 'node:assert/strict'
import {generateMotion,motionBatches} from '../public/preview/director-plan.js'
import {cleanResult} from '../public/preview/creative.js'
import {createDirector} from '../server/reelcraft-preview.mjs'

const project=()=>({scenes:Array.from({length:12},(_,i)=>({
  key:'scene'+i,sec:2,text:'Line '+i,concept:'Action '+i,fx:{action:'None'}
}))})
const all=p=>p.scenes.map((_,i)=>i)
const signal=()=>new AbortController().signal
const clip=id=>({id,html:'<i></i>',css:'i{background:red}',js:'tl.from(root,{opacity:0,duration:D})'})
const respond=batch=>({clips:batch.map(i=>clip(i+1))})
const noop=()=>{}

test('12 approved scenes pass through the Director gateway in order with cut context',async()=>{
  const p=project(),requests=[]
  const gateway=createDirector({AZURE_OPENAI_API_KEY:'fake',AZURE_CHAT_URL:'https://example.invalid'},async(_,opts)=>{
    const input=JSON.parse(JSON.parse(opts.body).messages[1].content)
    requests.push(input)
    const clips=input.shots.map(s=>clip(s.id))
    return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({clips})}}]})}
  })
  const result=await generateMotion(p,motionBatches(p,all(p)),signal(),noop,async(batch,instruction)=>{
    const input={mode:'animate',ratio:'9:16',instruction,shots:batch.map(i=>({...p.scenes[i],id:i+1}))}
    const {answer}=await gateway.run({action:'direct',input})
    return cleanResult(answer,input)
  })
  assert.equal(result.generated,12)
  assert.equal(requests.length,4)
  assert.match(requests[1].instruction,/Action 2/)
  assert.match(requests[1].instruction,/Action 6/)
  assert.deepEqual(motionBatches(result.next,all(p)),[])
  assert.deepEqual(p,project())
})

test('failure stops further calls and retry preserves completed clips, locks and timing',async()=>{
  const p=project()
  p.scenes[10].locked=true
  p.scenes[11].fx.action='Balance'
  let calls=0
  const r=await generateMotion(p,motionBatches(p,all(p)),signal(),noop,b=>{
    if(++calls===2)throw Error('Limit reached')
    return respond(b)
  })
  assert.equal(calls,2)
  assert.deepEqual(r.failed,[3,4,5])
  assert.deepEqual(r.pending,[6,7,8,9])
  const batches=motionBatches(r.next,all(p))
  assert.deepEqual(batches,[[3,4,5],[6,7,8],[9]])
  const retry=await generateMotion(r.next,batches,signal(),noop,respond)
  for(const i of [0,1,2,10,11])assert.equal(retry.next.scenes[i],r.next.scenes[i])
  assert.ok(retry.next.scenes.every(s=>s.sec===2))
  retry.next.scenes[4].concept='New ending'
  assert.deepEqual(motionBatches(retry.next,all(p)),[[4]])
})

test('invalid JS is rejected before playback and usage stays visible',async()=>{
  const data={clips:[{...clip(1),js:'tl.to(root, {'}]}
  const gateway=createDirector({AZURE_OPENAI_API_KEY:'fake',AZURE_CHAT_URL:'https://example.invalid'},async()=>({
    ok:true,json:async()=>({choices:[{message:{content:JSON.stringify(data)}}],usage:{completion_tokens:72}})
  }))
  const result=await gateway.run({action:'direct',input:{mode:'animate',ratio:'9:16',shots:[{id:1,text:'Hello',sec:2}]}})
  assert.equal(result.error,'invalid_response')
  assert.equal(result.meter.tokensOut,72)
})

test('every supplied part requires its own motion track',()=>{
  const input={mode:'animate',shots:[{id:1,parts:[{name:'Left'},{name:'Right'}]}]}
  const track={slot:0,keys:[[0,30,40,40,0,1],[1,50,38,55,-5,1]]}
  assert.throws(()=>cleanResult({clips:[{...clip(1),tracks:[track]}]},input))
  assert.equal(cleanResult({clips:[{id:1,tracks:[track,{...track,slot:1}]}]},input).clips[0].tracks.length,2)
})
