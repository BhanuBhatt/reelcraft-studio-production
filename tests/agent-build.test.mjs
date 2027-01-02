import test from 'node:test'
import assert from 'node:assert/strict'
import {buildCommand,estimateBuild,imageTasks,runAgent} from '../public/preview/agent-build.js'
import {scriptPlan} from '../public/preview/planning.js'
import {cleanResult,cleanTurn,rulesFor} from '../public/preview/creative.js'
import {serializeChatDraft} from '../public/preview/director-chat.js'

const opts={style:'Auto style',ratio:'9:16',brand:{name:'',font:'DM Sans',color:'#ff4400'}}
const bible={direction:'studio',light:'morning',lens:'35mm',material:'brass',grade:'warm',rhythm:'quick',
  continuity:'one coin',ground:'#111111',ink:'#eeeeee',accent:'#ff5500',font:'DM Sans'}
const story='One coin falls.\nThe next one rolls.\nIt nudges the third.\nThe row tips over.'
const noop=()=>{}
const tracks=[{slot:0,keys:[[0,20,20,30,0,1],[1,60,50,30,20,1]]}]
const artwork=id=>({id,html:'<div class="disc"></div>',css:'.disc{width:10%;height:10%;background:red}',
  js:'tl.to(root.querySelector(".disc"),{x:'+id*30+',duration:D},0)',tracks:id===1?tracks:[]})
function setup(text=story){
  const calls=[],saved=[],steps=[],control=new AbortController()
  const input={
    opts,plan:scriptPlan(text,opts),signal:control.signal,charge:noop,progress:s=>steps.push(s),
    messages:[{user:true,text},{user:true,text:'bna de'}],savePlan:p=>{input.plan=p},
    saveProgress:p=>saved.push(structuredClone(p)),layout:async p=>p,verify:async()=>({samples:7}),
    planTurn:async req=>{
      assert.equal(req.mode,'plan')
      calls.push('plan')
      const shots=req.shots.map(({id})=>({id,concept:'Frame '+id,background:id===1,
        ...(id===1?{prompt:'Empty table',parts:[{name:'Coin',stock:'Cash',prompt:'Single coin in profile'}]}:{})}))
      return cleanResult({reply:'Plan is ready',bible,shots},cleanTurn(req))
    },
    send:async(p,batch)=>{
      const ids=batch.map(i=>i+1)
      calls.push(ids)
      const req=cleanTurn({agent:true,mode:'animate',ratio:p.ratio,shots:batch.map(i=>{
        const {text,sec,fx}=p.scenes[i]
        return {text,sec,parts:fx.parts,id:i+1}
      })})
      return cleanResult({clips:ids.map(artwork)},req)
    }
  }
  return {input,calls,saved,steps,control}
}

test('build intent is explicit in Hinglish, Hindi or English, never a question or a negated edit',()=>{
  for(const s of ['bna de','Haan, ab bana de!','video bana do','अब वीडियो बना दो','Build this reel','animate it'])assert.ok(buildCommand(s),s)
  for(const s of ['hloo','abhi mat bana de','bana de?','Can you create it?','bna de nahi bola','make the first shot blue'])assert.equal(buildCommand(s),false,s)
})

test('one approval plans and renders each spoken beat, even when images are missing',async()=>{
  const {input,calls,steps}=setup()
  assert.deepEqual(estimateBuild(input.plan),{planning:1,motion:2,total:3})
  const {project:p,failed}=await runAgent(input)
  assert.deepEqual(failed,[])
  assert.deepEqual([...new Set(steps)],[0,1,2,3])
  assert.deepEqual(calls,['plan',[1,2,3],[4]])
  assert.deepEqual(p.scenes.map(s=>s.text),input.plan.lines)
  assert.ok(p.scenes.every(s=>s.fx.clip?.js&&s.art===''&&!s.overlay&&!s.asset))
  assert.equal(p.scenes[0].fx.action,'Layers')
  assert.equal(p.scenes[0].part0,undefined)
  assert.deepEqual(p.scenes[0].fx.clip.tracks,tracks)
  const tasks=imageTasks(p)
  assert.deepEqual(tasks.map(t=>t.slot),['asset','part0'])
  assert.match(tasks[0].prompt,/Empty table/)
  assert.match(tasks[1].prompt,/Single coin in profile/)
  assert.match(tasks[1].prompt,/white|#FFFFFF/)
  p.scenes[0].part0='media:uploaded'
  p.scenes.reverse()
  const edited=imageTasks(p)[1]
  assert.equal(edited.id,tasks[1].id)
  assert.equal(edited.done,true)
  assert.equal(edited.index,3)
  assert.equal(estimateBuild(input.plan,p).total,0)
  assert.equal(p.studio.phase,'ready')
})

test('a saved checkpoint resumes after reload without regenerating checked batches',async()=>{
  const {input,saved,calls,control}=setup()
  const send=input.send
  input.send=(p,batch)=>{
    if(batch.includes(3))control.abort()
    return send(p,batch)
  }
  await assert.rejects(runAgent(input),{name:'AbortError'})
  assert.equal(saved.length,2)
  const draft=serializeChatDraft({...input,id:'draft',checkpoint:saved.at(-1)})
  const {plan,checkpoint}=JSON.parse(JSON.stringify(draft))
  assert.deepEqual(estimateBuild(plan,checkpoint),{planning:0,motion:1,total:1})
  calls.length=0
  const result=await runAgent({...input,send,plan,checkpoint,remaining:1,signal:new AbortController().signal})
  assert.deepEqual(calls,[[4]])
  assert.deepEqual(result.failed,[])
  assert.equal(result.project.scenes[1].key,checkpoint.scenes[1].key)
  assert.deepEqual(result.project.scenes[1].fx.clip,checkpoint.scenes[1].fx.clip)
})

test('only a failed scene gets the single optional correction, with the playback diagnosis',async()=>{
  const {input,calls}=setup()
  let fault=true
  const send=input.send
  input.send=(p,indices,brief)=>{
    if(indices.length===1&&indices[0]===1)assert.match(brief,/Repair only these IDs.*No movement/)
    return send(p,indices)
  }
  input.verify=async(_,s)=>{
    if(s.concept==='Frame 2'&&fault){fault=false;return {static:true}}
    return {}
  }
  const result=await runAgent({...input,repair:true,remaining:4})
  assert.deepEqual(calls,['plan',[1,2,3],[2],[4]])
  assert.deepEqual(result.failed,[])
})

test('partial builds retain verified clips, retry references and respect the daily budget',async()=>{
  for(const [repair,remaining] of [[false,10],[true,2],[true,3]]){
    const {input,calls}=setup('One coin falls.\nThe next one rolls.')
    input.verify=async(_,s)=>s.concept==='Frame 1'?{error:'Playback failed'}:{}
    const result=await runAgent({...input,remaining,repair})
    assert.deepEqual(calls,repair&&remaining>2?['plan',[1,2],[1]]:['plan',[1,2]])
    assert.deepEqual(result.failed,[0])
    assert.equal(result.project.scenes[0].fx.clip,undefined)
    assert.ok(result.project.scenes[1].fx.clip)
    assert.equal(result.project.messages.at(-1).value,result.project.scenes[0].key)
  }
})

test('quota is checked before planning and transport errors never retry automatically',async()=>{
  const {input,calls}=setup()
  await assert.rejects(runAgent({...input,remaining:2}),/needs 3 AI requests/)
  assert.deepEqual(calls,[])
  const send=async()=>{calls.push('provider');throw Error('Daily limit reached')}
  const result=await runAgent({...input,send,repair:true})
  assert.deepEqual(calls,['plan','provider'])
  assert.deepEqual(result.failed,[0,1,2,3])
  assert.match(result.project.messages.at(-1).text,/Daily limit/)
})

test('the Director can ask for clarification without opening a draft or charging for motion',async()=>{
  const {input,calls}=setup()
  const reply=await runAgent({...input,planTurn:async()=>({reply:'Which opening?',shots:[]})})
  assert.deepEqual(reply,{question:'Which opening?'})
  assert.deepEqual(calls,[])
})

test('agent motion requires artwork even when valid layer tracks exist, with legacy behavior preserved',()=>{
  const req=cleanTurn({mode:'animate',agent:true,ratio:'9:16',shots:[{text:'Coin',sec:2,id:1,parts:[{name:'Coin',prompt:'A brass coin'}]}]})
  const bare={clips:[{id:1,tracks}]}
  assert.match(rulesFor(req),/scene-specific/)
  assert.throws(()=>cleanResult(bare,req))
  assert.deepEqual(cleanResult(bare,{...req,agent:false}),bare)
  assert.throws(()=>cleanResult({clips:[{...artwork(1),html:'<div onclick="x()">oops</div>'}]},req))
  assert.throws(()=>cleanResult({clips:[{...artwork(1),tracks:[]}]},req))
})

test('invalid JS is discarded at the API, and the browser can recover a safe sibling without new IDs',async()=>{
  const {createCreativeAPI}=await import('../server/director-api.mjs')
  const input=cleanTurn({agent:true,mode:'animate',ratio:'9:16',shots:[2,3,4].map(id=>({id,text:'Line '+id,sec:2}))})
  const clips=[artwork(2),{...artwork(3),js:'tl.to(root,{x:7, duration:D}'},{...artwork(4),html:'<script>oops()</script>'}]
  const gateway=createCreativeAPI({AZURE_OPENAI_API_KEY:'fake',AZURE_CHAT_URL:'https://example.invalid'},async()=>({
    ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({clips})}}]})
  }))
  const {answer}=await gateway.run({action:'direct',input})
  assert.deepEqual(answer,{clips:[artwork(2)]})
  assert.deepEqual(cleanResult(answer,input),answer)
  assert.throws(()=>cleanResult({clips:[artwork(2),artwork(2)]},input))
  assert.throws(()=>cleanResult({clips:[artwork(2),artwork(5)]},input))
  assert.throws(()=>cleanResult(answer,{...input,agent:false}))
})

test('incomplete validated output is repaired by original scene ID only',async()=>{
  const {input,calls}=setup()
  const send=input.send
  input.send=async(p,batch)=>{
    const {clips}=await send(p,batch)
    return {clips:batch.length===3?clips.filter(c=>c.id!==2):clips}
  }
  const result=await runAgent({...input,repair:true})
  assert.deepEqual(calls,['plan',[1,2,3],[2],[4]])
  assert.deepEqual(result.failed,[])
})

test('SRT silence is not billed and short spoken shots keep their duration',async()=>{
  const {input,calls}=setup('1\n00:00:00,000 --> 00:00:00,500\nWait.\n\n2\n00:00:02,000 --> 00:00:03,500\nThere it is.')
  const {project}=await runAgent(input)
  assert.deepEqual(calls,['plan',[1,3]])
  assert.deepEqual(project.scenes.map(s=>s.sec),[.5,1.5,1.5])
  assert.equal(project.scenes[1].fx.clip,undefined)
})
