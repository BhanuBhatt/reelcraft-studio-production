import {readData,source} from './media.js'
import {visual} from './project.js'

import {motionCSS,captionPages,layerRefs,compose,makeRenderer,runtimeCode} from './motion.js'
export const stageCSS=motionCSS

// Tiny storyboard previews avoid instantiating an animation surface for every scene.
export function poster(scene,esc){
  const f=scene.fx
  if(!f?.plate||f.plate==='Photo')return '<img alt="" src="'+esc(source(visual(scene))||'')+'">'
  const ground=/^#[0-9a-f]{6}$/i.test(f.ground)?f.ground:'#242425'
  const overlay=source(scene.overlay||layerRefs(scene)[0])
  const ink=/^#[0-9a-f]{6}$/i.test(f.ink)?f.ink:'#ffffff'
  const accent=/^#[0-9a-f]{6}$/i.test(scene.color)?scene.color:ink
  const icon=f.clip?'<circle cx="35" cy="40" r="24" fill="'+accent+'" fill-opacity=".2"/><path d="M29 28v24l18-12Z" fill="'+ink+'"/>':
    '<text x="35" y="46" font-family="sans-serif" font-weight="bold" font-size="15" text-anchor="middle" fill="'+ink+'">'+(f.background?'▧':f.chart==='Bars'?'▂▅▃▇':f.chart==='Line'?'↗':f.chart==='Counter'?'123':'Aa')+'</text>'
  const preview=overlay?esc(overlay):'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70 80">'+icon+'</svg>')
  return '<img alt="" style="object-fit:contain;object-position:center;background:'+ground+'" src="'+preview+'">'
}

// Reuse each immutable scene until the editor commits a patch or resolves a file.
export function player(root){
  const renderer=makeRenderer(root)
  const cache=new WeakMap()
  let redraw
  function get(s,p){
    if(!s)return
    const image=source(visual(s)),overlay=source(s.overlay)
    let frame=cache.get(s)
    if(!frame||frame.image!==image||frame.overlay!==overlay||frame.parts.some((url,i)=>!url&&source(layerRefs(s)[i]))){
      frame=compose(s,p,image,overlay,layerRefs(s).map(source))
      cache.set(s,frame)
    }
    return frame
  }
  const refresh=()=>{renderer.invalidate();redraw?.()}
  const observer=new ResizeObserver(refresh)
  observer.observe(root)
  document.fonts.ready.then(refresh)
  document.fonts.addEventListener('loadingdone',refresh)
  return {
    draw(project,i,time,previous){
      const s=get(project.scenes[i],project),prev=get(previous||project.scenes[i-1],project)
      redraw=()=>renderer.paint(s,time,project.brand,project.ratio,prev)
      redraw()
    },
    destroy(){renderer.destroy();observer.disconnect();document.fonts.removeEventListener('loadingdone',refresh);redraw=null}
  }
}
const fonts=[['DM Sans','DMSans_700Bold'],['Bebas Neue','BebasNeue_400Regular'],['Fraunces','Fraunces_400Regular_Italic']]
const fontPath=([,file])=>'assets/'+file+'.woff'
const enginePath='assets/gsap-3.12.5.min.js'
const photo=s=>!s.fx?.plate||s.fx.plate==='Photo'?visual(s):null
const imagesFor=p=>[...new Set(p.scenes.flatMap(s=>[photo(s),s.overlay,...layerRefs(s)]).filter(Boolean))]
const json=(value,n)=>JSON.stringify(value,null,n).replaceAll('<','\\u003c')

// One document builder for live source, editable copies and both download paths.
// Human-editable data comes first. All binary media and vendor code live at the end.
export function standaloneSource(p,files=new Map()){
  const refs=imagesFor(p)
  const resource=ref=>ref?files.get(ref)||ref:''
  const scenes=p.scenes.map(s=>{
    const {pages,...frame}=compose(s,p,refs.indexOf(photo(s)),refs.indexOf(s.overlay),layerRefs(s).map(r=>refs.indexOf(r)))
    return {...frame,groupCaptions:!!pages}
  })
  const data={scenes,brand:p.brand,ratio:p.ratio,volume:p.volume,sfx:p.sfx}
  const aspect=p.ratio.replace(':','/')
  const faces=fonts.map(([name,file])=>'@font-face{font-family:"'+name+'";src:url("'+resource(fontPath([name,file]))+'");'+(name==='Fraunces'?'font-style:italic':name==='DM Sans'?'font-weight:700':'')+'}').join('\n')
  const js=files.get(enginePath)
  return [
    '<!DOCTYPE html>','<html lang="en">','<head>',
    '<meta charset="UTF-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<title>ReelCraft Studio</title>',
    '<script>','// Scene timings in seconds','const reel = '+json(data,2),'</script>',
    '<style>','*{box-sizing:border-box}',
    'body{display:grid;place-items:center;margin:0;background:#111;height:100dvh}',
    '#stage{width:min(100vw,calc(100dvh * '+aspect+'));aspect-ratio:'+aspect+'}',
    '#canvas{width:100%;height:100%}',stageCSS,'</style>','</head>','<body>',
    '<div id="stage"><div id="canvas"></div></div>',
    '<script>',captionPages.toString(),runtimeCode(),playSFX.toString(),runStandalone.toString(),'</script>',
    '<!-- Fonts and playback engine -->','<style>',faces,'</style>',
    js?'<script data-reelcraft-gsap>'+js+'</script>':'<script src="'+enginePath+'"></script>',
    '<script>','reel.images = '+json(refs.map(resource)),'reel.voice = '+json(resource(p.voiceRef)),
    'runStandalone(reel)','</script>','</body>','</html>'
  ].join('\n')
}
export async function standalone(p){
  const files=new Map()
  const refs=new Set([...imagesFor(p),...fonts.map(fontPath),p.voiceRef,enginePath].filter(Boolean))
  await Promise.all([...refs].map(async ref=>{
    const url=source(ref)
    if(!url)throw Error('Reattach missing media before export.')
    const response=await fetch(url)
    if(!response.ok)throw Error('Unable to read media for export.')
    files.set(ref,ref===enginePath?await response.text():await readData(await response.blob()))
  }))
  return standaloneSource(p,files)
}
function runStandalone(project){
  const duration=project.scenes.reduce((sum,s)=>sum+s.sec,0)
  const canvas=document.querySelector('#canvas')
  const voice=project.voice?new Audio(project.voice):null
  if(voice)voice.volume=project.volume/100
  const clock={t:0}
  let previous=-1,lastTime=-1,ctx
  const renderer=makeRenderer(canvas)
  const frames=project.scenes.map(s=>({...s,
    pages:s.groupCaptions?captionPages(s.text,s.sec):null,
    image:project.images[s.image],overlay:project.images[s.overlay],
    parts:s.parts.map(i=>project.images[i])}))
  for(const src of project.images)new Image().src=src
  function paint(){
    const {index:i,local}=locate(frames,clock.t)
    if(ctx&&project.sfx&&cueCrossed(frames[i],i===previous?lastTime:-1,local))playSFX(ctx,frames[i].fx.cue,frames[i].fx.volume)
    previous=i;lastTime=local
    renderer.paint(frames[i],local,project.brand,project.ratio,frames[i-1])
  }
  const refresh=()=>{renderer.invalidate();paint()}
  new ResizeObserver(refresh).observe(canvas)
  document.fonts.ready.then(refresh)
  document.fonts.addEventListener('loadingdone',refresh)
  paint()
  const tl=window.STUDIO_TIMELINE=gsap.timeline({onComplete:()=>voice?.pause()})
  tl.to(clock,{t:duration,duration,ease:'none',onUpdate:paint})
  if(voice||project.sfx){
    if(window.self!==window.top)return
    const button=document.createElement('button')
    button.style='position:fixed;bottom:12px;padding:10px 18px;border-radius:24px;background:white;border:0;cursor:pointer;left:50%;transform:translateX(-50%)'
    button.textContent='Play with audio'
    button.onclick=()=>{button.remove();previous=-1;if(project.sfx&&window.AudioContext)ctx=new AudioContext();voice?.play().catch(()=>{});tl.restart()}
    document.body.append(button)
  }
}
export function playSFX(ctx,kind="Whoosh",volume=55){
  if(kind==='Off'||!ctx||!volume)return
  const start=ctx.currentTime
  const out=ctx.createGain()
  out.gain.value=volume/100
  out.connect(ctx.destination)
  const impact=kind==='Impact'
  const whoosh=kind==='Whoosh'
  const dur=impact?.27:whoosh?.24:kind==='Shutter'?.16:.065
  const buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*dur),ctx.sampleRate)
  const samples=buffer.getChannelData(0)
  let seed=72
  for(let i=0;i<samples.length;i++){
    const t=i/ctx.sampleRate,p=t/dur
    seed=1664525*seed+1013904223>>>0
    const noise=seed/2147483648-1
    const snap=kind==='Shutter'&&t>.076?t-.076:t
    samples[i]=impact?(.88*Math.sin(6.283*(51*t+1.96*(1-Math.exp(-47*t))))*Math.exp(-14*t)+.22*noise*Math.exp(-70*t)):
      whoosh?noise*.58*Math.sin(Math.PI*p)**2:(noise*.44+.38*Math.sin(6.283*snap*1490))*Math.exp(-snap*117)
  }
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
  source.buffer=buffer;filter.type=whoosh?'bandpass':'lowpass'
  filter.frequency.value=whoosh?390:impact?1400:5100
  if(whoosh)filter.frequency.exponentialRampToValueAtTime(3700,start+dur)
  source.connect(filter).connect(out)
  source.onended=()=>{source.disconnect();filter.disconnect();out.disconnect()}
  source.start(start)
}
