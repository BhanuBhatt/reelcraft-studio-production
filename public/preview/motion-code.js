// This function is also serialized into the standalone document. Only the
// iframe receives generated markup. It has no origin, auth, uploads or chat.
export function mountClip(canvas,scene,probe){
  const code=scene.fx?.clip
  if(!code?.html)return null
  const layer=document.createElement('iframe')
  layer.className='rc-custom'
  layer.title='Motion artwork'
  layer.setAttribute('sandbox','allow-scripts')
  layer.setAttribute('referrerpolicy','no-referrer')
  layer.setAttribute('aria-hidden','true')
  layer.tabIndex=-1
  layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;border:0;pointer-events:none;opacity:0;background:transparent'
  const esc=x=>JSON.stringify(x).replaceAll('<','\\u003c')
  const settings={D:scene.sec,accent:scene.color||'#ff632d',html:code.html,css:code.css}
  const fraction=Number.isFinite(code.hitFraction)?Math.max(0,Math.min(1,code.hitFraction)):.52
  function boot({D,accent,html,css},animate,sample){
    const style=document.createElement('style')
    style.textContent='*{box-sizing:border-box}html,body,#art{position:relative;margin:0;width:100%;height:100%;overflow:hidden;background:transparent}#art{container-type:size;color:'+accent+'}'+css
    document.head.append(style)
    const root=document.getElementById('art')
    root.innerHTML=html
    const tl=gsap.timeline({paused:true})
    try{
      animate(root,tl,gsap,D,accent)
      tl.pause(0)
      if(sample){
        parent.postMessage({audit:sample(root,tl,D)},'*')
        return
      }
    }catch{
      if(sample)parent.postMessage({audit:{error:true}},'*')
      return
    }
    addEventListener('message',e=>{
      if(e.source===parent&&Number.isFinite(e.data?.clock))tl.totalTime(Math.min(D,Math.max(0,e.data.clock)),false)
    })
    parent.postMessage('rc-motion-ready','*')
  }
  let t=0,ready=false,dead=false
  function seek(sec){
    t=sec
    if(ready&&!dead)layer.contentWindow?.postMessage({clock:t},'*')
  }
  function receive(e){
    if(dead||e.source!==layer.contentWindow)return
    if(probe){
      if(e.data?.audit)probe.finish(e.data.audit)
      return
    }
    if(e.data!=='rc-motion-ready')return
    ready=true;layer.style.opacity='1';seek(t)
    removeEventListener('message',receive)
  }
  addEventListener('message',receive)
  const script=String(code.js).replace(/<\/script/gi,'<\\/script')
  const runtime=globalThis.__rcGSAP||document.querySelector('script[data-reelcraft-gsap]')?.textContent
  function load(js){
    if(dead)return
    // Bind the hit time outside the function so older clips with a local
    // variable called hit remain valid in both the live and exported player.
    const run='((hit)=>function(root,tl,gsap,D,accent){\n'+script+'\n})('+esc(fraction*scene.sec)+')'
    const sample=probe?probe.sample.toString():'null'
    layer.srcdoc='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';script-src \'unsafe-inline\';style-src \'unsafe-inline\';img-src data:;base-uri \'none\';form-action \'none\'"><body><div id="art"></div><script>'+js+'<\/script><script>('+boot.toString()+')('+esc(settings)+','+run+','+sample+')<\/script>'
  }
  canvas.insertBefore(layer,canvas.querySelector('.rc-type'))
  if(runtime)load(runtime)
  else{
    globalThis.__rcRuntimeTask??=fetch('assets/gsap-3.12.5.min.js').then(r=>{if(!r.ok)throw Error();return r.text()})
    globalThis.__rcRuntimeTask.then(js=>{globalThis.__rcGSAP=js;load(js)}).catch(()=>{globalThis.__rcRuntimeTask=null;layer.remove();probe?.finish({unavailable:true})})
  }
  return {seek,dispose(){dead=true;removeEventListener('message',receive);layer.remove()}}
}

// Lightweight, deterministic animation for offline drafts. Each layer has
// its own timing. Corrections and scrubbing use the same absolute playhead.
export function accents(a,s,p){
  const f=s.fx
  if(!f.detail||f.clip||s.overlay||a.staged||f.chart!=='None')return
  const bar=a.accent
  bar.hidden=false
  const hold=Math.max(.001,Math.min(.32,.54/s.sec))
  const ease=x=>1-Math.pow(1-Math.min(1,Math.max(0,x)),4)
  const blend=ease((p-.06)/hold),reveal=ease((p-.14)/hold)
  const flip=f.detail==='index'
  const baseline=f.layout==='Cover'?72:f.layout==='Editorial'?66:23
  bar.style.cssText='position:absolute;pointer-events:none;top:'+baseline+'%;width:44%;left:28%;display:flex;align-items:center;gap:2cqw;opacity:'+blend+';color:var(--rc-pop);transform:rotate('+(flip?0:-4)+'deg)'
  const [line,dot,last]=bar.children
  line.style.cssText='height:.6cqw;flex:1;background:currentColor;border-radius:2cqw;transform-origin:right;transform:scaleX('+blend+')'
  dot.style.cssText='width:2cqw;height:2cqw;background:currentColor;border-radius:50%;transform:scale('+(reveal*(1+.23*Math.sin(p*8)))+')'
  last.style.cssText='height:.6cqw;flex:1;background:currentColor;border-radius:2cqw;transform-origin:left;transform:scaleX('+reveal+')'
}
