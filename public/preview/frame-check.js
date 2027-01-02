import {makeRenderer,compose,layerRefs} from './motion.js'
import {source} from './media.js'
import {visual} from './project.js'
import {mediaRefs,reviewIssues} from './direction.js'

const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
function contained(a,b){
  return a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1
}
function intersects(a,b){
  return a.left<b.right-1&&a.right>b.left+1&&a.bottom>b.top+1&&a.top<b.bottom-1
}
// Inspect actual layout with the production renderer. No screenshots, user uploads or HTML leave the device.
export async function checkFrames(p,signal,progress=()=>{},changed=null,artwork=new Map()){
  const root=document.createElement('div')
  root.setAttribute('aria-hidden','true')
  const [x,y]=p.ratio.split(':').map(Number)
  root.style.cssText='position:fixed;pointer-events:none;left:-2600px;top:0;visibility:hidden;width:540px;height:'+540*y/x+'px'
  document.body.append(root)
  const renderer=makeRenderer(root),loaded=new Map(),notes=[]
  const missing=new Set()
  function preload(src){
    if(!loaded.has(src)){
      const im=new Image()
      im.src=src
      loaded.set(src,im.decode().catch(()=>missing.add(src)))
    }
    return loaded.get(src)
  }
  let checks=0,fixed=0
  const editorial=reviewIssues(p).filter(n=>!n.message.startsWith('Type only'))
  const stats=[]
  const scenes=[]
  try{
    await Promise.allSettled(['400 42px "Bebas Neue"','700 36px "DM Sans"','italic 400 36px Fraunces'].map(f=>document.fonts.load(f)))
    for(let i=0;i<p.scenes.length;i++){
      const last=p.direction.stats?.[i]
      const previous=last?.key===p.scenes[i].key?last:{checks:0,fixed:0,notes:[]}
      if(changed&&!changed.has(i)){
        checks+=previous.checks;fixed+=previous.fixed;stats.push(previous)
        notes.push(...previous.notes);scenes.push(p.scenes[i]);continue
      }
      const initial={checks,fixed,notes:notes.length}
      if(i%4===0){progress(i,p.scenes.length);await frame()}
      signal.throwIfAborted()
      let s=p.scenes[i]
      const audit=artwork.get(i)
      if(audit?.error)notes.push({i,message:audit.error+(p.studio?.agent?'':' Previous visuals kept.')})
      for(const message of audit?.notes||[])notes.push({i,message})
      notes.push(...editorial.filter(n=>n.i===i))
      if(s.concept&&s.concept===p.scenes[i-1]?.concept)notes.push({i,message:'Repeated motion concept. Check continuity with the previous shot.'})
      const refs=mediaRefs(s)
      await Promise.all(refs.map(preload))
      signal.throwIfAborted()
      const photo=s.fx.plate==='Photo',image=source(visual(s)),obj=source(s.overlay)
      if((photo&&(!image||missing.has(image)))||(s.overlay&&(!obj||missing.has(obj)))){
        s={...s,fx:{...s.fx,plate:'Ink',ground:'#1e1d1b',ink:'#fffaf0',layout:'Cover'},color:'#ffb763',overlay:null,
          direction:{...s.direction,matched:false,look:'Headline'}}
        notes.push({i,message:'Media unavailable. Switched to a text layout.'})
        fixed++
      }
      if(layerRefs(s).some(ref=>!(p.studio?.agent&&!ref)&&(!source(ref)||missing.has(source(ref))))){
        if(!s.fx.parts){s={...s,fx:{...s.fx,action:'None'}};fixed++}
        notes.push({i,message:'A layer needs an image. Attach its cutout in Assets.'})
      }
      const sample=()=>{
        const scene=compose(s,p,image,source(s.overlay),layerRefs(s).map(source))
        const issues=new Set()
        const n=Math.min(16,Math.max(3,scene.pages?.length||Math.ceil(s.text.length/42)))
        for(let j=0;j<n;j++){
          const page=scene.pages?.[Math.min(scene.pages.length-1,Math.floor((j+.5)*scene.pages.length/n))]
          const fraction=page&&scene.pages.length>=3?page.start+.84*(page.end-page.start):(j+.8)/n
          const t=s.sec*fraction
          // Inspect the host layout. Sandboxed code is outside the DOM probe.
          if(scene.fx.clip)scene.fx.clip={tracks:scene.fx.clip.tracks}
          renderer.paint(scene,t,p.brand,p.ratio)
          checks++
          const stage=root.getBoundingClientRect()
          const box=root.querySelector('.rc-current')
          const title=box.querySelector('.rc-type'),r=title.getBoundingClientRect()
          const obj=box.querySelector('.rc-object'),graphic=box.querySelector('.rc-graphic')
          if(!title.hidden){
            if(!contained(r,stage)||title.scrollWidth>title.clientWidth+2)issues.add('Text near the edge')
            if(!graphic.hidden&&intersects(r,graphic.getBoundingClientRect()))issues.add('Title overlaps data')
            if(!obj.hidden&&s.fx.layout==='Poster'&&j>0&&r.bottom>stage.top+stage.height*.365)issues.add('Title close to object')
          }
          const num=graphic.querySelector('.rc-number')
          if(num&&!contained(num.getBoundingClientRect(),stage))issues.add('Number near the edge')
        }
        return issues
      }
      let issues=sample()
      if(issues.size){
        const before=s
        s={...s,fx:{...s.fx,fit:.8}}
        if(s.overlay){s.scale=Math.min(58,s.scale||65);s.y=61}
        const after=sample()
        if(after.size<issues.size){fixed++;issues=after}
        else s=before
      }
      for(const issue of issues)notes.push({i,message:issue+'. Check this scene in Motion Lab.'})
      stats.push({key:s.key,artSamples:audit?.samples||0,checks:checks-initial.checks,fixed:fixed-initial.fixed,notes:notes.slice(initial.notes)})
      scenes.push(s)
    }
    progress(p.scenes.length,p.scenes.length)
    const artSamples=stats.reduce((sum,s)=>sum+(s.artSamples||0),0)
    return {...p,scenes,direction:{...p.direction,checks,fixed,notes,stats,artSamples}}
  }finally{renderer.destroy();root.remove()}
}
