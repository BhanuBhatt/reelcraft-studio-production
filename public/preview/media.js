// Local uploads outlive the tab without bloating scene JSON or undo history.
const urls=new Map()
let db
function database(){
  if(!db)db=new Promise((resolve,reject)=>{
    const account=document.documentElement.dataset.account
    const req=indexedDB.open(account?'rc-media:'+account:'rc-media',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('files')
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
  return db
}
async function transaction(method,fn){
  const connection=await database()
  return new Promise((resolve,reject)=>{
    const tx=connection.transaction('files',method)
    const req=fn(tx.objectStore('files'))
    tx.oncomplete=()=>resolve(req?.result)
    tx.onabort=()=>reject(tx.error)
  })
}
export const source=ref=>ref?.startsWith('media:')?urls.get(ref)||'':ref
export async function put(file,project){
  const ref='media:'+project+':'+crypto.randomUUID()
  await transaction('readwrite',s=>s.put(file,ref))
  urls.set(ref,URL.createObjectURL(file))
  return ref
}
// Store large HTML separately so pasted projects and media-rich copies cannot crowd
// other storyboards out of localStorage. The project owns its own IndexedDB key.
export function saveSource(id,html){
  return transaction('readwrite',s=>s.put(html,'media:'+id+':source'))
}
export function loadSource(id){
  return transaction('readonly',s=>s.get('media:'+id+':source'))
}
export async function restore(p){
  const refs=new Set([...p.assets.map(a=>a.ref),p.voiceRef,...p.scenes.flatMap(s=>[s.asset,s.overlay,s.part0,s.part1])])
  for(const item of [...(p.history||[]),...(p.future||[])]){
    for(const step of item.steps)if(step.meta){refs.add(step.before?.voiceRef);refs.add(step.after?.voiceRef)}
  }
  await Promise.all([...refs].filter(k=>k?.startsWith('media:')&&!urls.has(k)).map(async k=>{
    const file=await transaction('readonly',s=>s.get(k))
    if(file)urls.set(k,URL.createObjectURL(file))
  }))
}
export async function discardUpload(ref){
  if(!ref?.startsWith('media:'))return
  await transaction('readwrite',s=>s.delete(ref))
  if(urls.has(ref))URL.revokeObjectURL(urls.get(ref))
  urls.delete(ref)
}
export async function clearProject(id){
  const prefix='media:'+id+':'
  await transaction('readwrite',s=>s.delete(IDBKeyRange.bound(prefix,prefix+'\uffff')))
  for(const [key,url] of urls)if(key.startsWith(prefix)){URL.revokeObjectURL(url);urls.delete(key)}
}
export function readData(blob){
  return new Promise((resolve,reject)=>{
    const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob)
  })
}
export async function pixels(url){
  const img=new Image()
  img.src=url;await img.decode()
  const scale=Math.min(1,2560/Math.max(img.naturalWidth,img.naturalHeight))
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale))
  canvas.height=Math.max(1,Math.round(img.naturalHeight*scale))
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(img,0,0,canvas.width,canvas.height)
  const frame=ctx.getImageData(0,0,canvas.width,canvas.height)
  const orig=frame.data.slice()
  return {canvas,apply(tolerance,edges){
    frame.data.set(orig)
    removeWhite(frame.data,canvas.width,canvas.height,tolerance,edges)
    ctx.putImageData(frame,0,0)
  }}
}
// Flood from every outside edge to preserve white details inside a subject.
export function removeWhite(rgba,w,h,tolerance,edges){
  const limit=255-tolerance
  function white(i){
    return Math.min(rgba[i*4],rgba[i*4+1],rgba[i*4+2])>=limit || rgba[i*4+3]===0
  }
  function clear(i){
    const start=i*4
    const diff=255-Math.min(rgba[start],rgba[start+1],rgba[start+2])
    rgba[start+3]*=Math.max(0,Math.min(1,(diff-tolerance+12)/12))
  }
  if(!edges){for(let i=0;i<w*h;i++)if(white(i))clear(i);return}
  const queue=new Uint32Array(w*h),visited=new Uint8Array(w*h)
  let size=0
  function enqueue(i){
    if(visited[i])return
    visited[i]=1
    if(white(i))queue[size++]=i
  }
  for(let x=0;x<w;x++){enqueue(x);enqueue(x+(h-1)*w)}
  for(let y=0;y<h;y++){enqueue(y*w);enqueue((y+1)*w-1)}
  for(let n=0;n<size;n++){
    const i=queue[n]
    clear(i)
    if(i%w)enqueue(i-1)
    if(i%w<w-1)enqueue(i+1)
    if(i>=w)enqueue(i-w)
    if(i<w*(h-1))enqueue(i+w)
  }
}
export const png=canvas=>new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Could not encode PNG.')),'image/png'))
export async function waveform(url){
  const ctx=new AudioContext()
  try{
    const buffer=await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer())
    const channel=buffer.getChannelData(0)
    const n=280,step=Math.max(1,Math.floor(channel.length/n))
    return Array.from({length:n},(_,i)=>{
      let peak=0
      for(let j=i*step;j<Math.min(channel.length,(i+1)*step);j+=12)peak=Math.max(peak,Math.abs(channel[j]))
      return Math.round(100*peak)
    })
  }finally{ctx.close()}
}
