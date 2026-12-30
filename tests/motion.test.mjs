import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {baseFX,cameras,lettering,cuts,objects,graphics,sounds,layouts,plates,sceneWindow,locate,transition,camera,cueCrossed,cueOffset,compose,routePath,runtimeCode} from '../public/preview/motion.js'
import {example,recipes,applyLook} from '../public/preview/motion-presets.js'
import {commit,travel,upgrade,total,visual} from '../public/preview/project.js'
import {standalone} from '../public/preview/render.js'
const reel=()=>upgrade({ratio:'9:16',brand:{font:'DM Sans',color:'#ff5420',name:''},captions:true,sfx:true,scenes:recipes.map((r,i)=>example(i))})
const assets=new URL('../public/preview/',import.meta.url)
test('all studies have real assets and supported controls',async()=>{
  const p=reel()
  assert.equal(p.scenes.length,12)
  assert.equal(new Set(p.scenes.map(s=>s.key)).size,12)
  assert.equal(total(p).toFixed(2),'34.15')
  for(const s of p.scenes){
    const f=s.fx
    for(const [list,key] of [[cameras,s.motion],[lettering,f.type],[cuts,f.cut],[objects,f.object],
        [graphics,f.chart],[sounds,f.cue],[layouts,f.layout],[plates,f.plate]])assert.ok(list.includes(key),key)
    for(const ref of [visual(s),s.overlay].filter(Boolean)){
      const bytes=await readFile(new URL(ref,assets))
      assert.equal(bytes.toString('ascii',8,12),'WEBP')
    }
    assert.notEqual(f,baseFX)
  }
})
test('applying motion touches one scene only and preserves copy, image, position and duration',()=>{
  const p=reel(),[first,second]=p.scenes
  const s={...first,asset:'media:my-project:mine',text:'मेरी कहानी'}
  p.scenes[0]=s
  for(let i=0;i<recipes.length;i++){
    const next=applyLook(i,s)
    for(const key of ['key','asset','text','font','overlay','scale','y','sec','color'])assert.equal(s[key],next[key])
    assert.equal(next.fx.label,s.fx.label)
    assert.equal(next.fx.note,s.fx.note)
    if(next.fx.chart!=='None')assert.equal(next.fx.values,'')
  }
  const set=applyLook(1,s)
  commit(p,'change motion',[{key:s.key,set}])
  assert.equal(p.scenes[1],second)
  assert.equal(p.history[0].steps.length,1)
  travel(p);assert.equal(p.scenes[0],s)
  travel(p,true);assert.deepEqual(p.scenes[0],set)
  commit(p,'lock',[{key:s.key,set:{locked:true}}])
  assert.throws(()=>commit(p,'change motion',[{key:s.key,set}]),/Unlock/)
})
test('data is read from creator copy, without substituting demo statistics',()=>{
  const scene={text:'₹10,000 today',sec:3}
  const counter=applyLook(8,scene)
  assert.equal(counter.fx.values,'10000')
  assert.equal(counter.fx.unit,'₹')
  assert.equal(applyLook(4,{...scene,text:'No statistics'}).fx.values,'')
  assert.deepEqual(scene,{text:'₹10,000 today',sec:3})
})
test('timeline is frame-independent, includes exact cuts, and clamps either end',()=>{
  const p=reel(),scenes=p.scenes
  assert.deepEqual(locate(scenes,-3),{index:0,local:0})
  assert.deepEqual(locate(scenes,2.7),{index:1,local:0})
  assert.deepEqual(locate(scenes,100),{index:11,local:scenes.at(-1).sec})
  for(const s of [...scenes,{...scenes[1],sec:.1}]){
    assert.deepEqual(sceneWindow(s,0),{progress:0,entry:0,cut:0,words:0})
    assert.deepEqual(sceneWindow(s,s.sec),{progress:1,entry:1,cut:1,words:1})
    assert.equal(sceneWindow(s,s.sec*.4).cut,1)
  }
  for(const name of cuts){
    assert.deepEqual(transition(name,1),transition('Cut',0))
    if(name!=='Cut')assert.notDeepEqual(transition(name,.37),transition('Cut',0))
  }
  for(const name of cameras){
    const mid=camera(name,.37,1)
    camera(name,.9,1)
    assert.deepEqual(camera(name,.37,1),mid)
    assert.ok(Object.values(mid).every(Number.isFinite))
  }
})
test('landing follows speed and short scene duration, manual cues fire once per crossing',()=>{
  const s=example(2)
  for(const speed of [50,100,200])for(const sec of [.15,1,3,60]){
    const shot={...s,sec,fx:{...s.fx,speed}}
    const hit=cueOffset(shot)
    assert.ok(Math.abs(sceneWindow(shot,hit).entry-.6)<1e-9)
    assert.equal(cueCrossed(shot,hit-.01,hit),true)
    assert.equal(cueCrossed(shot,hit,hit+.01),false)
    assert.equal(cueCrossed(shot,hit+.01,0),false)
  }
  const x={sec:4,fx:{cue:'Click',cueAt:25}}
  assert.equal(cueOffset(x),1)
  assert.equal(cueCrossed(x,.98,1.02),true)
  x.fx.cue='Off'
  assert.equal(cueCrossed(x,.98,1.02),false)
})
test('inline player exports the same timing, camera and cue functions as the editor',()=>{
  const api=Function(runtimeCode()+'\nreturn {locate,camera,sceneWindow,cueOffset,transition}')()
  const p=reel()
  for(const [i,s] of p.scenes.entries()){
    const q=sceneWindow(s,.11)
    assert.deepEqual(api.sceneWindow(s,.11),q)
    assert.equal(api.cueOffset(s),cueOffset(s))
    assert.deepEqual(api.camera(s.motion,.23,.8),camera(s.motion,.23,.8))
    assert.deepEqual(api.transition(s.fx.cut,q.cut),transition(s.fx.cut,q.cut))
    assert.deepEqual(api.locate(p.scenes,i+.37),locate(p.scenes,i+.37))
  }
  const raw={text:'classic',sec:3,motion:'Still'}
  assert.equal(compose(raw,p,'test.webp').fx.legacy,true)
  assert.ok(!raw.fx)
})
test('standalone showreel embeds every required image once and escapes labels',async t=>{
  const p=reel(),raw='</script><img src="bad">'
  p.scenes[0].fx.label=raw
  t.mock.method(globalThis,'fetch',async ref=>new Response(await readFile(new URL(ref,assets))))
  const old=globalThis.FileReader
  globalThis.FileReader=class {async readAsDataURL(blob){this.result='data:;base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64');this.onload()}}
  t.after(()=>{if(old)globalThis.FileReader=old;else delete globalThis.FileReader})
  const html=await standalone(p)
  assert.ok(!html.includes(raw))
  assert.equal((html.match(/<\/script>/g)||[]).length,2)
  const data=JSON.parse(html.slice(html.lastIndexOf(')({"scenes":')+2,html.lastIndexOf(','+total(p)+')</script>')))
  assert.equal(data.images.length,7)
  assert.equal(data.scenes.length,12)
  assert.equal(data.scenes[0].fx.label,raw)
  assert.equal(data.scenes[2].fx.cueAt,'contact')
  assert.equal(data.scenes[6].overlay,data.scenes[9].overlay)
  assert.equal(data.scenes[1].image,data.scenes[9].image)
  assert.match(html,/window\.STUDIO_TIMELINE=gsap\.timeline/)
})
test('route anchors stay in image coordinates for vertical, square and wide layouts',()=>{
  const fx={startX:12,startY:31,endX:72,endY:54}
  for(const h of [500*16/9,500,500*9/16]){
    const path=routePath(fx,h)
    assert.equal(path.x,60)
    assert.equal(path.tx,360)
    assert.equal(path.y,31*h/100)
    assert.equal(path.ty,54*h/100)
    assert.ok(!/NaN|Infinity/.test(path.d))
    assert.equal(routePath(fx,h).d,path.d)
  }
})
