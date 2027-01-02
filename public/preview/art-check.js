import {mountClip} from './motion-code.js'

// Serialized into the existing sandbox for a build only. No iframe DOM,
// markup, errors or user media are returned to the host, just flags.
function sample(root,tl,D){
  const nodes=[...root.querySelectorAll('*')].slice(0,180)
  const {width,height}=root.getBoundingClientRect()
  function pose(t){
    tl.totalTime(t*D,false)
    const marks=[]
    for(const el of nodes){
      if(el.closest('defs,mask,clipPath,style'))continue
      const r=el.getBoundingClientRect()
      if(r.right<=0||r.bottom<=0||r.left>=width||r.top>=height||r.width+r.height<1)continue
      const css=getComputedStyle(el)
      if(css.visibility==='hidden'||css.display==='none')continue
      let alpha=1
      for(let n=el;n&&alpha>.02;n=n.parentElement)alpha*=Number(getComputedStyle(n).opacity)
      if(alpha<=.02)continue
      marks.push([r.x,r.y,r.width,r.height,alpha].map(n=>n.toFixed(2)).join(',')+
        [css.transform,css.clipPath,css.backgroundColor,css.fill,css.strokeDashoffset,el.getAttribute('d'),el.childElementCount?'':el.textContent].join('|'))
    }
    return marks.join(';')
  }
  const poses=[0,.16,.38,.56,.74,.93,1].map(pose)
  return {empty:!poses.some(Boolean),static:new Set(poses).size===1,
    drift:pose(.38)!==poses[2],late:tl.totalDuration()>D+.06,
    slowStart:!poses[0]&&!poses[1],noEnd:!poses[5]&&!poses[6]}
}

export async function auditArtwork(ratio,scene,signal){
  const host=document.createElement('div')
  host.setAttribute('aria-hidden','true')
  host.style.cssText='position:fixed;left:-2600px;top:0;width:540px;opacity:0;pointer-events:none'
  host.style.aspectRatio=ratio.replace(':','/')
  document.body.append(host)
  try{return await runProbe(host,scene,signal)}
  finally{host.remove()}
}
async function runProbe(host,scene,signal){
  signal.throwIfAborted()
  const tracks=scene.fx.clip?.tracks||[]
  const moving=tracks.some(t=>t.keys.some(k=>k.slice(1).some((v,j)=>v!==t.keys[0][j+1])))
  const notes=[]
  if(tracks.some(t=>t.keys.every(k=>k[5]<=.02)))return {error:'A layer stays invisible.',notes}
  if(!scene.fx.clip?.html)return {notes,error:moving?null:'No movement in the layer tracks.'}
  const result=await new Promise((resolve,reject)=>{
    let player,timer
    const finish=flags=>{
      signal.removeEventListener('abort',abort)
      clearTimeout(timer)
      player?.dispose()
      resolve(flags)
    }
    const abort=()=>{reject(signal.reason);finish({})}
    signal.addEventListener('abort',abort,{once:true})
    timer=setTimeout(()=>finish({unavailable:true}),3500)
    player=mountClip(host,scene,{sample,finish})
  })
  signal.throwIfAborted()
  if(result.unavailable)return {unavailable:true,notes:['Could not verify the animation runtime. Review playback.']}
  if(result.error)return {error:'The animation threw a playback error.',notes}
  if(!moving&&result.empty)return {error:'Artwork was offscreen or hidden at every sample.',notes}
  if(!moving&&result.static)notes.push('No visible layout change detected. Review the motion.')
  if(result.drift)notes.push('Reverse seek differs from forward playback.')
  if(result.late)notes.push('Motion continues beyond the cut.')
  if(!moving&&result.slowStart)notes.push('Artwork enters late. Check the opening.')
  if(!moving&&result.noEnd)notes.push('Artwork disappears before the cut.')
  return {notes,samples:7,static:!moving&&result.static}
}

// Apply the same acceptance criteria on the initial build and editor retries.
export function agentVerifier(p,verify=auditArtwork){
  const signature=c=>c?.html?JSON.stringify([c.html,c.css,c.js,c.tracks||[]]):null
  const checkedCodes=new Set(p.scenes.map(s=>signature(s.fx.clip)).filter(Boolean))
  return async(ratio,scene,signal)=>{
    const clip=scene.fx.clip
    let audit
    if(!clip?.html||!clip.css||!clip.js)audit={error:'Missing custom artwork. Include SVG or HTML, CSS and GSAP.'}
    else if(checkedCodes.has(signature(clip)))audit={error:'Repeated artwork. Compose a distinct shot for this beat.'}
    else audit=await verify(ratio,scene,signal)
    if(audit.static)audit={error:'No movement detected. Animate visible shapes with tl.to or tl.fromTo.'}
    if(audit.unavailable)audit={error:'Could not verify playback. Retry when the player loads.',unavailable:true}
    if(!audit.error)checkedCodes.add(signature(clip))
    return audit
  }
}
