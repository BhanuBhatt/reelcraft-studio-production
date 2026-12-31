// Pasted HTML stays in an opaque-origin, scripts-only iframe. Never evaluate it
// in the editor document or give the iframe access to project or account data.
let gsapSource
async function runtime() {
  if (!gsapSource) {
    const response = await fetch(new URL('./assets/gsap-3.12.5.min.js', import.meta.url))
    if (!response.ok) throw Error('The local GSAP library could not load. Try running again.')
    gsapSource = await response.text()
  }
  return gsapSource
}

export function unwrap(source) {
  const text = source.trim()
  const fenced = text.match(/^\s*\x60{3}(?:html?)?\s*\n([\s\S]*?)\n\s*\x60{3}/im)
  const raw = (fenced?.[1] ?? text).trim()
  const doc = raw.match(/(?:<!doctype\s+html[^>]*>|<html\b[^>]*>)[\s\S]*?<\/html\s*>/i)
  return doc?.[0] ?? raw
}

export function projectName(source) {
  const title = unwrap(source).match(/<title\b[^>]*>([^<]+)<\/title\s*>/i)
  return title?.[1].trim().slice(0,90) || 'Code project'
}

// This function is serialized into the preview and runs only in the child.
function playerBridge(files, extraLines) {
  const post = (type, payload = {}) => parent.postMessage({rcPlayer: 1, type, ...payload}, '*')
  let failed = false
  function fail(error) {
    if (failed) return
    failed = true
    post('error', {message: String(error?.message || error).slice(0, 350)})
  }
  addEventListener('error', event => {
    const line=event.lineno-extraLines
    if (event.message) fail(event.message + (line>0 ? ' (HTML line ' + line + ')' : ''))
  })
  addEventListener('unhandledrejection', e => fail(e.reason))
  const missing = new Set()
  function inspectImage(img) {
    const src = img.getAttribute('src') || ''
    if (!src || /^(data:|blob:)/i.test(src)) return
    const url = src.split(/[?#]/)[0]
    let name = url.split('/').pop()
    try {name = decodeURIComponent(name)} catch {}
    if (!name) return
    const file = files.find(([key]) => key.toLowerCase() === name.toLowerCase())
    if (file) {
      img.src = file[1]
    } else if (!missing.has(name) && missing.size < 40) {
      missing.add(name)
      post('missing', {name: name.slice(0,150)})
    }
  }
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes' && record.target.tagName === 'IMG') inspectImage(record.target)
      for (const el of record.addedNodes) {
        if (el.nodeType !== 1) continue
        if (el.tagName === 'IMG') inspectImage(el)
        el.querySelectorAll('img').forEach(inspectImage)
      }
    }
  })
  observer.observe(document, {childList:true, subtree:true, attributes:true, attributeFilter:['src']})
  function init() {
    if (failed) return
    const box = document.getElementById('stage') || document.querySelector('canvas') || document.body
    const width = box.offsetWidth, height = box.offsetHeight
    if (width > 0 && height > 0 && box !== document.body) post('size',{width,height})
    const explicit = window.STUDIO_TIMELINE
    const timeline = explicit || window.gsap?.globalTimeline
    const valid = timeline && ['totalDuration','totalTime','pause','play'].every(k=>typeof timeline[k] === 'function')
    if (explicit && !valid) return fail('STUDIO_TIMELINE must be a GSAP timeline.')
    let duration = valid ? timeline.totalDuration() : 0
    const animations = document.getAnimations().filter(a => a.effect?.getComputedTiming)
    const cssDuration = Math.max(0,...animations.map(a => a.effect.getComputedTiming().endTime / 1000))
    const hasGSAP = duration > 0
    if (!explicit || !duration) duration = Math.max(duration,cssDuration)
    if (!Number.isFinite(duration) || duration > 86400) duration = 30
    const auxiliary = explicit && window.gsap?.globalTimeline !== timeline ? window.gsap?.globalTimeline : null
    // Drive an explicit reel timeline and its playhead from the same clock.
    // Background throttling and GSAP lag smoothing can otherwise desynchronise them.
    const controlled=hasGSAP&&!!explicit&&duration===timeline.totalDuration()
    if(controlled)timeline.pause()
    let running=false, t=0, base=0, raf=0, last=-100
    function update() { post('position', {t,running}) }
    function sync(target) {
      t = Math.min(duration, Math.max(0,target))
      if (hasGSAP) timeline.totalTime(t,false)
      animations.forEach(a=>{ a.currentTime=t*1000 })
      base=performance.now()-t*1000
    }
    function pause() {
      running=false
      cancelAnimationFrame(raf)
      if (hasGSAP) timeline.pause()
      auxiliary?.pause()
      animations.forEach(a=>a.pause())
      update()
    }
    function frame(now) {
      if (!running) return
      t=Math.max(0,(now-base)/1000)
      if (t>=duration) { sync(duration);pause();return }
      if (controlled) timeline.totalTime(t,false)
      if (now-last>=33) {update();last=now}
      raf=requestAnimationFrame(frame)
    }
    function play() {
      if (!duration || running) return
      if (t>=duration) sync(0)
      auxiliary?.play()
      if (hasGSAP&&!controlled) timeline.play()
      animations.forEach(a=>a.play())
      base=performance.now()-t*1000
      running=true
      update()
      raf=requestAnimationFrame(frame)
    }
    addEventListener('message',event=>{
      if(event.source!==parent || event.data?.rcCommand!==1) return
      const {action,value}=event.data
      if (action==='pause') pause()
      if (action==='play') play()
      if (action==='replay') {pause();sync(0);play()}
      if (action==='seek' && Number.isFinite(value)) {pause();sync(value);update()}
    })
    post('ready',{duration, engine:hasGSAP?'GSAP':animations.length?'CSS':'HTML'})
    if (duration) {sync(0);play()}
  }
  // Wait for load handlers that construct timelines and give CSS a layout pass.
  addEventListener('load',()=>requestAnimationFrame(()=>requestAnimationFrame(init)),{once:true})
}

export async function buildDocument(source, files) {
  const raw=unwrap(source)
  if(!/<(?:!doctype|[a-z][\w:-]*[\s/>])/i.test(raw))
    throw Error('Paste a complete HTML reel or a fragment with HTML tags. Put JavaScript inside a <script> tag.')
  const gsap = /<script data-reelcraft-gsap>/.test(raw)?'':await runtime()
  // Core GSAP is bundled. Pasted CDN tags must not install a second ticker.
  const keepLines=text=>text.replace(/[^\n]/g,'')
  const body=raw.replace(/^\s*<!doctype[^>]*>/i,keepLines)
    .replace(/<script\b[^>]*\bsrc\s*=\s*["'][^"']*\/gsap(?:\.min)?\.js(?:[?#][^"']*)?["'][^>]*>\s*<\/script\s*>/gi,keepLines)
  const assets=JSON.stringify([...files]).replaceAll('<','\\u003c')
  const bridge=playerBridge.toString()
  const extraLines=bridge.split('\n').length+gsap.split('\n').length-2
  return '<!doctype html><meta charset="utf-8">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; base-uri \'none\'; form-action \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\' https://fonts.googleapis.com; font-src data: https://fonts.gstatic.com; img-src data: blob:; media-src data: blob:">'+
    '<meta name="referrer" content="no-referrer">'+
    '<style>html,body{margin:0;overflow:hidden}body{min-height:100vh}</style>'+
    '<script>('+bridge+')('+assets+','+extraLines+')</script>'+
    '<script>'+gsap+'</script>'+body
}

export function mountPlayer({host, source, files, ratio, onState, onError, onMissing}) {
  const iframe=document.createElement('iframe')
  iframe.title='Your HTML reel'
  iframe.setAttribute('sandbox','allow-scripts')
  iframe.setAttribute('referrerpolicy','no-referrer')
  iframe.setAttribute('allow',"camera 'none'; microphone 'none'; geolocation 'none'; clipboard-read 'none'; clipboard-write 'none'")
  let alive=true,ready=false
  let [width,height]=ratio==='16:9'?[1920,1080]:ratio==='1:1'?[1080,1080]:[1080,1920]
  function fit() {
    const scale=Math.min(host.clientWidth/width,host.clientHeight/height)
    Object.assign(iframe.style,{width:width+'px',height:height+'px',transform:'translate(-50%,-50%) scale('+scale+')'})
  }
  const observer=new ResizeObserver(fit)
  function dispose() {
    alive=false
    clearTimeout(timeout)
    observer.disconnect()
    removeEventListener('message',receive)
    iframe.remove()
  }
  function fail(message) {
    if (!alive) return
    dispose()
    onError(String(message).slice(0,350))
  }
  const timeout=setTimeout(()=>fail('The preview did not start. Check the markup and scripts, then run again.'),12000)
  function receive(e) {
    const msg=e.data
    if(!alive || e.source!==iframe.contentWindow || msg?.rcPlayer!==1) return
    if(msg.type==='error' && typeof msg.message==='string') return fail(msg.message)
    if(msg.type==='missing' && typeof msg.name==='string') onMissing(msg.name.slice(0,150))
    if(msg.type==='size' && [msg.width,msg.height].every(x=>Number.isFinite(x)&&x>0&&x<=8192)){
      width=msg.width;height=msg.height;fit()
    }
    if(msg.type==='ready' && Number.isFinite(msg.duration) && msg.duration>=0 && msg.duration<=86400){
      clearTimeout(timeout)
      ready=true
      onState({duration:msg.duration,engine:['HTML','GSAP','CSS'].includes(msg.engine)?msg.engine:'HTML'})
    }
    if(ready && msg.type==='position' && Number.isFinite(msg.t))onState({t:msg.t,running:msg.running===true})
  }
  buildDocument(source,files).then(html=>{
    if(!alive)return
    addEventListener('message',receive)
    iframe.srcdoc=html
    host.replaceChildren(iframe)
    fit()
    observer.observe(host)
  }).catch(e=>fail(e.message))
  return {dispose,send(action,value){
    if(ready && alive)iframe.contentWindow.postMessage({rcCommand:1,action,value},'*')
  }}
}
