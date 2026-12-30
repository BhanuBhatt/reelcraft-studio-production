import {readData,source} from './media.js'
import {visual,total} from './project.js'

// Reused unchanged in the editor and in standalone HTML downloads.
export function paintScene(canvas,scene,brand,ratio,elapsed,image,overlay){
  const unit=ratio==='9:16'?1:ratio==='1:1'?.76:.58
  if(!canvas.firstChild){
    canvas.dataset.key=scene.key
    canvas.innerHTML='<img alt="" class="back"><div class="shade"></div><img alt="" class="prop"><div class="video-title"><span></span> <strong></strong></div><div class="signature"></div>'
  }
  const [bg,prop]=canvas.querySelectorAll('img')
  const title=canvas.querySelector('.video-title')
  const progress=Math.min(1,Math.max(0,elapsed/scene.sec))
  if(image&&bg.getAttribute('src')!==image)bg.src=image
  if(!image)bg.removeAttribute('src')
  prop.hidden=!overlay
  if(overlay&&prop.getAttribute('src')!==overlay)prop.src=overlay
  const pan=(scene.motion==='Pan left'?1:scene.motion==='Pan right'?-1:0)
  const zoom=pan?1.22:scene.motion==='Push in'?1+.16*progress:scene.motion==='Pull back'?1.16-.16*progress:1
  bg.style.transform='scale('+zoom+') translateX('+(pan*(8-16*progress))+'%)'
  prop.style.transform='translate(-50%, -50%) scale('+((scene.scale||75)/100)*(1-0.24*Math.exp(-elapsed*6))+')'
  prop.style.top=(scene.y||43)+'%'
  const words=scene.text.trim().split(/\s+/)
  const chunk=words.length>14?Math.floor(Math.min(.9999,progress)*Math.ceil(words.length/10))*10:0
  const part=words.length>14?words.slice(chunk,chunk+10):words
  const n=Math.max(0,part.length-Math.max(1,Math.round(part.length*.36)))
  const font=scene.font||brand.font
  const fontSize=unit*Math.min(19,Math.max(7,85/Math.sqrt(Math.max(1,part.join(' ').length))))*(font==='Bebas Neue'?1:.71)
  title.hidden=scene.captions===false
  title.className='video-title '+(scene.captionStyle||'Highlight').toLowerCase()
  title.style.font=(font==='Fraunces'?'italic 400':font==='DM Sans'?'700':'400')+' '+fontSize+'cqw/1.06 "'+font+'",sans-serif'
  title.style.setProperty('--accent',scene.color||brand.color)
  title.style.transform='translateY('+Math.max(0,4-elapsed*12)+'cqw)'
  const first=part.slice(0,n).join(' '),last=part.slice(n).join(' ')
  if(title.firstChild.textContent!==first)title.firstChild.textContent=first
  if(title.lastChild.textContent!==last)title.lastChild.textContent=last
  const sig=canvas.querySelector('.signature')
  if(sig.textContent!==brand.name)sig.textContent=brand.name
}

export const stageCSS=`
#canvas{background:#191918;overflow:hidden;position:relative;container-type:inline-size}
#canvas .back,#canvas .shade{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#canvas .shade{background:linear-gradient(0deg,#0f0b08bc,transparent 69%)}
#canvas .prop{position:absolute;left:50%;width:100%;height:80%;object-fit:contain;filter:drop-shadow(0 3cqw 3cqw #0005)}
#canvas .video-title{position:absolute;bottom:15%;left:6%;width:88%;text-align:center;color:white;text-shadow:0 3px 15px #0005;overflow-wrap:anywhere;max-height:74%;overflow:hidden}
#canvas strong{font-weight:inherit}
#canvas .highlight strong{color:var(--accent)}
#canvas .boxed{background:#111d;padding:3%;border-radius:2cqw}
#canvas .signature{position:absolute;bottom:5%;width:100%;padding:0 6%;text-align:center;color:white;font:700 4cqw "DM Sans",sans-serif;text-overflow:ellipsis;overflow:hidden;white-space:nowrap}
`
export async function standalone(p){
  const urls=new Map()
  async function encode(ref){
    if(!ref)return ''
    if(!urls.has(ref))urls.set(ref,(async()=>{
      const url=source(ref)
      if(!url)throw Error('Reattach missing media before export.')
      const result=await fetch(url)
      if(!result.ok)throw Error('Unable to read media for export.')
      return readData(await result.blob())
    })())
    return urls.get(ref)
  }
  const refs=[...new Set(p.scenes.flatMap(s=>[visual(s),s.overlay]).filter(Boolean))]
  const images=await Promise.all(refs.map(encode))
  const scenes=p.scenes.map(s=>({
    text:s.text,sec:s.sec,motion:s.motion,font:s.font,color:s.color,scale:s.scale,y:s.y,
    captionStyle:s.captionStyle||p.captionStyle,captions:s.captions??p.captions,
    image:refs.indexOf(visual(s)),overlay:refs.indexOf(s.overlay)
  }))
  const fonts=await Promise.all([['DM Sans','DMSans_700Bold'],['Bebas Neue','BebasNeue_400Regular'],['Fraunces','Fraunces_400Regular_Italic']].map(async ([name,file])=>'@font-face{font-family:"'+name+'";src:url('+await encode('assets/'+file+'.woff')+');'+(name==='Fraunces'?'font-style:italic':'')+'}'))
  const data=JSON.stringify({scenes,images,brand:p.brand,ratio:p.ratio,voice:await encode(p.voiceRef),volume:p.volume,sfx:p.sfx}).replaceAll('<','\\u003c')
  const aspect=p.ratio.replace(':','/')
  const engine=await fetch('assets/gsap-3.12.5.min.js')
  if(!engine.ok)throw Error('Could not embed the animation engine. Try again.')
  const js=await engine.text()
  return '<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ReelCraft Studio</title><style>*{box-sizing:border-box}body{display:grid;place-items:center;margin:0;background:#111;height:100dvh}#stage{width:min(100vw,calc(100dvh * '+aspect+'));aspect-ratio:'+aspect+'}#canvas{width:100%;height:100%}'+fonts.join('')+stageCSS+'</style></head><body><div id="stage"><div id="canvas"></div></div><script>'+js+'</script><script>'+paintScene.toString()+'\n'+playSFX.toString()+'\n('+runStandalone.toString()+')('+data+','+total(p)+')</script></body></html>'
}
function runStandalone(project,duration){
  const canvas=document.querySelector('#canvas')
  const voice=project.voice?new Audio(project.voice):null
  if(voice)voice.volume=project.volume/100
  const clock={t:0}
  let previous=-1,ctx
  function paint(){
    let local=clock.t,i=0
    while(i<project.scenes.length-1&&local>=project.scenes[i].sec){local-=project.scenes[i].sec;i++}
    const s=project.scenes[i]
    if(ctx&&project.sfx&&i!==previous&&previous>=0)playSFX(ctx)
    previous=i
    paintScene(canvas,s,project.brand,project.ratio,local,project.images[s.image],project.images[s.overlay])
  }
  paint()
  const tl=window.STUDIO_TIMELINE=gsap.timeline({onComplete:()=>voice?.pause()})
  tl.to(clock,{t:duration,duration,ease:'none',onUpdate:paint})
  if(voice||project.sfx){
    if(window.self!==window.top)return
    const button=document.createElement('button')
    button.style='position:fixed;bottom:12px;padding:10px 18px;border-radius:24px;background:white;border:0;cursor:pointer;left:50%;transform:translateX(-50%)'
    button.textContent='Play with audio'
    button.onclick=()=>{button.remove();previous=-1;if(project.sfx)ctx=new AudioContext();voice?.play();tl.restart()}
    document.body.append(button)
  }
}
export function playSFX(ctx){
  const buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.19),ctx.sampleRate)
  const samples=buffer.getChannelData(0)
  for(let i=0;i<samples.length;i++)samples[i]=(Math.random()-.5)*Math.sin(Math.PI*i/samples.length)*.24
  const noise=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
  noise.buffer=buffer;filter.type='bandpass';filter.frequency.value=420
  filter.frequency.exponentialRampToValueAtTime(3200,ctx.currentTime+.18)
  noise.connect(filter).connect(ctx.destination);noise.start()
}
