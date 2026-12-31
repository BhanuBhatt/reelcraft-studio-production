import {readReel} from './export-helper.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile} from 'node:fs/promises'
import {newProject,upgrade,total,commit,travel,validatePatch,targetIndex,parseLocal,sceneContext,cut,distribute,fromSRT} from '../public/preview/project.js'
import {library} from '../public/preview/library.js'
import {removeWhite} from '../public/preview/media.js'
import {standalone} from '../public/preview/render.js'
import {createDirector,makeServer} from '../server/reelcraft-preview.mjs'

const reel=()=>upgrade(newProject(library.at(-1),{},{font:'Bebas Neue',name:'',color:'#ff5326'}))
const env={AZURE_OPENAI_API_KEY:'test-only',AZURE_CHAT_URL:'https://example.invalid/chat',AZURE_IMAGE_URL:'https://example.invalid/images'}
test('image-only edit preserves choreography, duration, other scenes and every original',()=>{
  const p=reel(),[one,two,three]=p.scenes
  commit(p,'swap',[{key:one.key,set:{asset:'assets/plain-goat.webp'}}])
  assert.deepEqual(p.scenes[0],{...one,asset:'assets/plain-goat.webp'})
  assert.equal(p.scenes[1],two)
  assert.equal(p.scenes[2],three)
  assert.equal(p.history[0].steps.length,1)
  assert.equal(total(p),12)
  travel(p)
  assert.deepEqual(p.scenes,[one,two,three])
  travel(p,true)
  assert.equal(p.scenes[0].asset,'assets/plain-goat.webp')
})
test('locks prevent single and multi-scene writes atomically',()=>{
  const p=reel(),[a,b]=p.scenes
  commit(p,'lock',[{key:b.key,set:{locked:true}}])
  assert.throws(()=>commit(p,'sync',[{key:a.key,set:{sec:6}},{key:b.key,set:{sec:2}}]))
  assert.equal(total(p),12)
  assert.throws(()=>validatePatch(p,b.key,{text:'other'}))
  assert.throws(()=>commit(p,'remove',[{key:b.key,remove:true}]))
})
test('undo/redo after a move, typing, delete, serialization and branching',()=>{
  let p=reel()
  const [one,two,three]=p.scenes
  commit(p,'move',[{key:three.key,to:0}])
  for(const text of ['h','hi'])commit(p,'edit',[{key:one.key,set:{text}}],{merge:one.key})
  commit(p,'delete',[{key:two.key,remove:true}])
  p=JSON.parse(JSON.stringify(p))
  assert.equal(p.history.length,3)
  for(let i=0;i<3;i++)travel(p)
  assert.deepEqual(p.scenes,[one,two,three])
  travel(p,true);travel(p,true)
  assert.equal(p.scenes[1].text,'hi')
  commit(p,'add',[{add:{...two,key:'extra'},to:1}])
  assert.equal(p.future.length,0)
})
test('Hinglish targeting, including new words in quotes',()=>{
  const p=reel()
  assert.equal(targetIndex(p,2,'bakre ki mala hata do'),0)
  assert.equal(targetIndex(p,0,'scene 2 zoom in aur text yellow kar do'),1)
  assert.equal(targetIndex(p,1,'text “first scene”'),1)
  assert.deepEqual(parseLocal('scene 2 zoom in aur text yellow kar do',p.scenes[1]),{motion:'Push in',color:'#ffd43d'})
  assert.deepEqual(parseLocal('caption off',p.scenes[2]),{captions:false})
})
test('a long script splits without clipping, duration adds up and SRT preserves gaps',()=>{
  const input='Ye reel hai. '.repeat(100)
  const lines=cut(input)
  assert.equal(lines.length,100)
  assert.equal(Math.round(10*distribute(155.4,lines).reduce((a,b)=>a+b)),1554)
  assert.deepEqual(fromSRT('1\r\n00:00:00,000 --> 00:00:03,221\r\nHook\r\n\r\n2\r\n00:00:04,000 --> 00:00:06,000\r\nHello'),{times:[3.221,.779,2],lines:['Hook','','Hello']})
  assert.equal(fromSRT('1\n00:00:04,000 --> 00:00:01,000\nBackwards'),null)
})
test('unknown keys and invalid types, durations and motion fail closed',()=>{
  const p=reel()
  for(const fields of [{},{sec:0},{sec:'2'},{url:'some'},{color:['#aa00ff']},{motion:'spin'},{key:'x'},{locked:false},{asset:'file'},{text:2},{captions:'no'}])assert.throws(()=>validatePatch(p,p.scenes[0].key,fields))
})
test('cutout preserves a white center fully surrounded by black pixels',()=>{
  const px=Uint8ClampedArray.from(Array.from('1111110001101011000111111',n=>[+n*255,+n*255,+n*255,255]).flat())
  removeWhite(px,5,5,50,true)
  assert.equal(px[3],0);assert.equal(px[12*4+3],255)
  removeWhite(px,5,5,50,false)
  assert.equal(px[12*4+3],0)
})
test('local gateway sends exactly one scene, never code, chat, other captions, or raw files',async()=>{
  const p=reel()
  p.code='CUSTOM_HTML';p.messages=[{text:'PRIVATE'}]
  const context=sceneContext(p,p.scenes[0])
  assert.doesNotMatch(JSON.stringify(context),/CUSTOM_HTML|PRIVATE|TV tak/)
  const api=createDirector({...env,TEXT_REQUEST_LIMIT:'1'},async(url,req)=>{
    assert.equal(url,env.AZURE_CHAT_URL)
    assert.doesNotMatch(req.body,/CUSTOM_HTML|PRIVATE|TV tak|otherData/)
    assert.match(req.body,/bakra khayenge/)
    return Response.json({choices:[{message:{content:'{"motion":"Still"}'}}]})
  })
  const job={action:'update_scene',instruction:'keep still',context:{...context,otherData:'PRIVATE'}}
  assert.deepEqual(await api.run(job),{fields:{motion:'Still'}})
  await assert.rejects(()=>api.run(job),{code:429})
})
test('no defaults enable AI and Pro can only request one new image per call',async()=>{
  const job={action:'generate_image',prompt:'One goat',ratio:'9:16'}
  await assert.rejects(()=>createDirector(env).run(job),{code:403})
  assert.equal(createDirector().capabilities().text,false)
  const api=createDirector({...env,ENABLE_PRO_IMAGES:'1',IMAGE_REQUEST_LIMIT:'1'},async(url,req)=>{
    assert.deepEqual(JSON.parse(req.body),{prompt:'One goat',size:'1024x1536',n:1,output_format:'png'})
    return Response.json({data:[{b64_json:'iVBORw0KGgo='}]})
  })
  assert.equal((await api.run(job)).image,'iVBORw0KGgo=')
  await assert.rejects(()=>api.run(job),{code:429})
})
test('plan endpoint discards unexpected fields and validates model output',async()=>{
  const mock=content=>createDirector(env,async()=>Response.json({choices:[{message:{content:JSON.stringify(content)}}]}))
  const data={action:'plan_story',topic:'Reel',ratio:'9:16',style:'cinematic',length:15}
  await assert.rejects(()=>mock({scenes:[]}).run(data))
  const scenes=[{text:'Hook',prompt:'Image'},{text:'Outro',prompt:'Mood'}]
  assert.deepEqual(await mock({scenes,html:'bad'}).run(data),{scenes})
})
test('loopback server serves preview, rejects cross-origin POST, hides server code',async t=>{
  const server=makeServer({})
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const url='http://127.0.0.1:'+server.address().port
  assert.match(await(await fetch(url+'/preview/')).text(),/ReelCraft Studio/)
  assert.equal((await fetch(url+'/server/reelcraft-preview.mjs')).status,404)
  assert.equal((await fetch(url+'/preview/api/director',{method:'POST',headers:{Origin:'https://example.invalid'}})).status,403)
})
test('standalone HTML has local engine, escaped copy, captions, motion, embedded imagery',async t=>{
  const p=reel()
  p.scenes[0].text='</script><script>alert("broken")</script>'
  const dir=new URL('../public/preview/',import.meta.url)
  t.mock.method(globalThis,'fetch',async ref=>new Response(await readFile(new URL(ref,dir))))
  const orig=globalThis.FileReader
  globalThis.FileReader=class {async readAsDataURL(blob){this.result='data:;base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64');this.onload()}}
  t.after(()=>{if(orig)globalThis.FileReader=orig;else delete globalThis.FileReader})
  const output=await standalone(p)
  assert.ok(output.startsWith('<!DOCTYPE html>'))
  assert.match(output,/STUDIO_TIMELINE/)
  assert.match(output,/"captionStyle": "Highlight"/)
  assert.doesNotMatch(output,/<script>alert\(/)
  assert.match(output,/reel.images = \["data:;base64,/)
  assert.equal(output.match(/<\/script>/g).length,4)
})

test('one file renders across all scenes and embeds a repeated visual once',async t=>{
  const p=reel()
  p.scenes.push({...p.scenes[0],key:'repeated'})
  const dir=new URL('../public/preview/',import.meta.url)
  t.mock.method(globalThis,'fetch',async ref=>new Response(await readFile(new URL(ref,dir))))
  const orig=globalThis.FileReader
  globalThis.FileReader=class {async readAsDataURL(blob){this.result='data:;base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64');this.onload()}}
  t.after(()=>{if(orig)globalThis.FileReader=orig;else delete globalThis.FileReader})
  const output=await standalone(p)
  const data=readReel(output)
  assert.equal(data.images.length,3)
  assert.equal(data.scenes.length,4)
  assert.equal(data.scenes[0].image,data.scenes[3].image)
  assert.equal(data.scenes[2].image,2)
})
test('linked source follows the selected project, scene history and undo without stored HTML',async()=>{
  const {standaloneSource}=await import('../public/preview/render.js')
  const a=reel(),b=reel(),before=standaloneSource(a)
  const edited='Only this project </script> ✓'
  commit(a,'Caption',[{key:a.scenes[0].key,set:{text:edited}}])
  const next=standaloneSource(a),data=readReel(next)
  assert.equal(data.scenes[0].text,edited)
  assert.ok(!next.includes(edited))
  assert.equal(standaloneSource(b),before)
  assert.equal(a.code,'')
  assert.ok(next.indexOf('Only this project')<next.indexOf('function makeRenderer'))
  assert.match(next,/STUDIO_TIMELINE/)
  travel(a);assert.equal(standaloneSource(a),before)
})
test('sandbox uses one animation clock for explicitly controlled HTML projects',async()=>{
  const {buildDocument,projectName}=await import('../public/preview/code-player.js')
  const source='<!DOCTYPE html><html><head><title>Test draft</title></head><body><script data-reelcraft-gsap>/* bundled */</script></body></html>'
  const doc=await buildDocument(source,new Map())
  assert.equal(projectName(source),'Test draft')
  assert.match(doc,/if \(controlled\) timeline.totalTime\(t,false\)/)
  assert.equal(doc.split('/* bundled */').length,2)
  assert.match(doc,/default-src 'none'/)
})
