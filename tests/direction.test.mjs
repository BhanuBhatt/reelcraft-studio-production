import {readReel} from './export-helper.mjs'
import {balancePose,seatCount,seatPlan,layerRefs} from '../public/preview/stage-actions.js'
import {compose,runtimeCode} from '../public/preview/motion.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile} from 'node:fs/promises'
import {compile,splitScript,demoScript,dataPoint,findPauses,schedule,validateBrief,mediaRefs,reviewIssues,variants,localDirection,syncCounter} from '../public/preview/direction.js'
import {captionPages,cueOffset} from '../public/preview/motion.js'
import {total,fromSRT,commit,travel,visual} from '../public/preview/project.js'
import {standalone} from '../public/preview/render.js'
import {createDirector} from '../server/reelcraft-preview.mjs'

const opts={name:'Draft',style:'Cinematic',ratio:'9:16',brand:{font:'Bebas Neue',color:'#f65322',name:''}}
const demo=()=>compile(splitScript(demoScript),opts)
const base=new URL('../public/preview/',import.meta.url)
const card={id:0,look:'Photo',motion:'Dolly',type:'Word rise',cut:'Whip',cue:'Click',prompt:'Mountain in daylight',reason:'Establish location.'}

test('first cut uses the actual script, wallet, punchline and seat count',async()=>{
  const p=demo()
  assert.equal(p.direction.engine,'Local rules')
  assert.equal(p.scenes.length,7)
  assert.equal(p.scenes.map(s=>s.text).join(' '),demoScript.replaceAll('\n',' '))
  assert.equal(visual(p.scenes[0]),'assets/goat.webp')
  assert.equal(visual(p.scenes[1]),'assets/d-wallet.webp')
  assert.equal(p.scenes[2].direction.intent,'Punchline')
  assert.equal(p.scenes[2].fx.chart,undefined)
  assert.equal(visual(p.scenes[3]),'assets/d-vote.webp')
  assert.equal(p.scenes.at(-1).fx.values,'0, 80')
  assert.equal(p.scenes.at(-1).fx.unit,'')
  for(const s of p.scenes)for(const url of mediaRefs(s))assert.equal((await readFile(new URL(url,base))).toString('ascii',8,12),'WEBP')
})
test('three different goat photos preserve speech, timing and all other scenes',()=>{
  const p=demo(),[s,...others]=p.scenes
  for(const v of variants(s)){
    const first={...s,...v.fields}
    assert.equal(new Set(variants(first).map(x=>visual({...first,...x.fields}))).size,3)
    assert.equal(first.text,s.text)
    assert.equal(first.sec,s.sec)
  }
  commit(p,'Look',[{key:s.key,set:variants(s)[1].fields}])
  assert.equal(p.history.at(-1).steps.length,1)
  assert.equal(p.scenes[1],others[0])
  assert.equal(visual(p.scenes[0]),'assets/goat-1.webp')
  travel(p)
  assert.deepEqual(p.scenes,[s,...others])
  s.locked=true
  assert.throws(()=>commit(p,'Look',[{key:s.key,set:variants(s)[2].fields}]),/Unlock/)
})
test('local motion commands do not rewrite captions or change unrelated effects',()=>{
  const s=demo().scenes[2]
  assert.equal(localDirection(s,'Scene 3 SFX off').fx.cue,'Off')
  assert.equal(localDirection(s,'Scene 3 slow reveal').motion,'Rack focus')
  assert.deepEqual(localDirection(s,'Scene 3 paper tear').fx,{...s.fx,cut:'Paper tear'})
  assert.equal(localDirection(s,'Set title to "Impact"'),undefined)
})
test('script split and caption pages keep every word, units and decimal points',()=>{
  const text='Dr. Rao saved ₹1,200.50. Why?\nये कैसे हुआ।'
  assert.deepEqual(splitScript(text),['Dr. Rao saved ₹1,200.50.','Why?','ये कैसे हुआ।'])
  for(const s of demo().scenes){
    const pages=captionPages(s.text,s.sec)
    assert.equal(pages.map(x=>x.text).join(' '),s.text)
    assert.equal(pages[0].start,0)
    assert.equal(pages.at(-1).end,1)
    if(s.text.includes('10 hazar'))assert.ok(pages.some(x=>x.text.includes('10 hazar')))
    assert.ok(pages.every((v,i)=>!i||v.start===pages[i-1].end))
  }
})
test('plain transcript snaps a boundary to an internal silence and preserves duration',()=>{
  const pcm=new Float32Array(2000).fill(.4)
  pcm.fill(0,960,1260)
  const pauses=findPauses(pcm,1000)
  assert.deepEqual(pauses,[1.11])
  const actual=schedule(['Line one','Line two'],{voice:true,pauses,length:2})
  assert.equal(actual.snaps,1)
  assert.deepEqual(actual.times,[1.11,.89])
  assert.deepEqual(findPauses(new Float32Array(4000),1000),[])
  assert.throws(()=>schedule(['a','b'],{length:.05}))
  const long=compile(Array(100).fill('A line of dialogue'),{...opts,length:57.405})
  assert.equal(+total(long).toFixed(3),57.405)
  assert.ok(reviewIssues(long).length)
})
test('SRT gaps stay silent and exact even with audio and a target duration',()=>{
  const input=fromSRT('1\n00:00:00,270 --> 00:00:01,175\nA goat.\n\n2\n00:00:01,450 --> 00:00:02,300\nNext.')
  const p=compile(input.lines,{...opts,times:input.times,length:3,voice:true,pauses:[1.08]})
  assert.deepEqual(p.scenes.map(s=>s.sec),[.27,.905,.275,.85])
  assert.equal(p.scenes[1].direction.intent,'Hook')
  assert.equal(p.scenes[2].fx.cue,'Off')
  assert.equal(p.scenes[0].captions,false)
  assert.equal(p.direction.snaps,0)
  assert.match(reviewIssues(p).at(-1).message,/continues/)
})
test('finance, history, science and product cuts use different art or typography',()=>{
  const script=['The ocean is moving.','A samurai in Japan.','Headphones have changed.','₹10,000','But why?','The old library opens.']
  const p=compile(script,opts)
  assert.equal(p.scenes[0].art,'ocean')
  assert.equal(p.scenes[1].art,'warrior')
  assert.equal(p.scenes[2].overlay,'assets/m-phones.webp')
  assert.ok(cueOffset(p.scenes[2])>0)
  assert.equal(p.scenes[3].fx.unit,'₹')
  assert.equal(p.scenes[3].fx.values,'0, 10000')
  assert.deepEqual(mediaRefs(p.scenes.at(-1)),[])
  assert.match(p.scenes.at(-1).prompt,/old library/)
  assert.equal(compile(['Moon over the horizon.'],opts).scenes[0].art,'orbit')
})
test('counters avoid ambiguous values and resync to caption edits',()=>{
  for(const text of ['2027 election','2029','26th','10 or 25','90+','A320','3.14159','₹2 lakh','₹1,00,000 to ₹2,00,000','No value.'])assert.equal(dataPoint(text),undefined,text)
  assert.deepEqual(dataPoint('८० सीटें'),{values:'0, 80',unit:''})
  assert.deepEqual(dataPoint('12.5% increase'),{values:'0, 12.5',unit:'%'})
  const s=demo().scenes.at(-1)
  assert.equal(syncCounter(s,{text:'100 seats'}).fx.values,'0, 100')
  assert.equal(syncCounter(s,{text:'Several seats'}).fx.chart,'None')
})
test('a model can only choose registered tools. Speech, identity, timing and code are ignored',()=>{
  const lines=['A mountain pass.']
  const shots=validateBrief({shots:[{...card,text:'discard',html:'ignore',sec:30}]},lines)
  assert.deepEqual(shots,[card])
  const p=compile(lines,{...opts,length:5},shots)
  assert.equal(p.scenes[0].text,lines[0])
  assert.equal(p.scenes[0].sec,5)
  assert.equal(p.scenes[0].motion,'Dolly')
  assert.equal(p.scenes[0].fx.cut,'Cut')
  for(const bad of [{id:1},{motion:'unknown'},{cue:'boom'},{reason:'<html>'},{prompt:'https://example.invalid/path'}]){
    assert.throws(()=>validateBrief({shots:[{...card,...bad}]},lines))
  }
  assert.throws(()=>validateBrief({shots:[]},lines))
})
test('mock gateway uses one budgeted request and only forwards lines, style, and ratio',async()=>{
  const env={AZURE_OPENAI_API_KEY:'test-only',AZURE_CHAT_URL:'https://example.invalid/chat',TEXT_REQUEST_LIMIT:'1'}
  const messages=[]
  const director=createDirector(env,async(_,request)=>{
    messages.push(JSON.parse(request.body))
    return Response.json({choices:[{message:{content:JSON.stringify({shots:[card]})}}]})
  })
  const payload={action:'direct_shots',ratio:opts.ratio,style:opts.style,lines:['Mountain'],voice:'raw',project:'private'}
  await assert.rejects(director.run({...payload,lines:Array(17).fill('Long')}))
  assert.deepEqual(await director.run(payload),{shots:[card]})
  assert.deepEqual(JSON.parse(messages[0].messages[1].content),{style:opts.style,ratio:opts.ratio,lines:[{id:0,text:'Mountain'}]})
  await assert.rejects(director.run(payload),{code:429})
  assert.equal(messages.length,1)
})
test('export embeds four photos and four reusable cutouts and regroups edited captions locally',async t=>{
  const urls=[]
  t.mock.method(globalThis,'fetch',async ref=>{
    urls.push(ref)
    return new Response(await readFile(new URL(ref,base)))
  })
  const old=globalThis.FileReader
  globalThis.FileReader=class {async readAsDataURL(blob){this.result='data:;base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64');this.onload()}}
  t.after(()=>{if(old)globalThis.FileReader=old;else delete globalThis.FileReader})
  const html=await standalone(demo())
  assert.equal(urls.filter(u=>u.endsWith('.webp')).length,8)
  const reel=readReel(html)
  assert.equal(reel.images.length,8)
  assert.equal(reel.scenes[1].parts[1],reel.scenes[3].parts[0])
  assert.deepEqual(reel.scenes.map(s=>s.fx.action),['Petals','Balance','Salute','Throne','None','None','Seats'])
  assert.equal(reel.scenes[6].fx.values,'0, 80')
  assert.ok(reel.scenes.every(s=>s.groupCaptions))
  assert.ok(html.indexOf('Kamal yojna')<html.indexOf('data:;base64,'))
  for(const match of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))assert.doesNotThrow(()=>Function(match[1]))
  assert.match(html,/window.STUDIO_TIMELINE/)
  assert.match(html,/captionPages\(s.text,s.sec\)/)
  assert.doesNotMatch(html,/api\/director/)
})
test('balance swings both ways at contact and seeks deterministically in the player',()=>{
  const api=Function(runtimeCode()+'\nreturn {seatPlan,balancePose}')()
  const early=balancePose(.34),late=balancePose(.73)
  assert.ok(early.angle<-10&&late.angle>10)
  assert.equal(early.left.alpha,1)
  assert.equal(early.right.alpha,0)
  assert.equal(late.right.alpha,1)
  for(const p of [.46,1,.13,0,.72,.34])assert.deepEqual(api.balancePose(p),balancePose(p))
  for(let i=1;i<=200;i++){
    const seats=api.seatPlan(i)
    assert.equal(seats.length,i)
    assert.ok(seats.every(o=>o.x>0&&o.x<100&&o.y>0&&o.y<100&&o.size>0))
  }
})
test('left and right replacements are independent and reversible',()=>{
  const p=demo(),s=p.scenes[1],refs=layerRefs(s)
  commit(p,'Left pan',[{key:s.key,set:{part0:'mine.webp'}}])
  assert.deepEqual(layerRefs(p.scenes[1]),['mine.webp',refs[1]])
  assert.equal(p.scenes[1].sec,s.sec)
  assert.equal(p.scenes[1].fx,s.fx)
  travel(p);assert.deepEqual(layerRefs(p.scenes[1]),refs)
})
test('new scripts and scene edits never inherit an example number',()=>{
  const p=compile(['Who will win this election?', 'This assembly has 37 seats.'],opts)
  assert.equal(p.scenes[0].fx.action,'Throne')
  const s=p.scenes[1]
  assert.equal(seatCount(s.fx),37)
  const edit=text=>compose({...s,...syncCounter(s,{text})},p).fx
  assert.equal(seatCount(edit('12 seats')),12)
  assert.equal(edit('No seats').action,'None')
  assert.equal(edit('10% growth').action,'None')
  assert.equal(edit('543 seats').chart,'Counter')
  assert.equal(edit('543 seats').action,'None')
  const clean=compile(['My empty wallet had ₹500.'],opts)
  assert.equal(clean.scenes[0].fx.action,'None')
})
