import {mountClip,accents} from './motion-code.js'
import {actionCSS,mountAction,balancePose,seatPlan,seatCount,layerRefs} from './stage-actions.js'
export {layerRefs} from './stage-actions.js'
// Inline the same styles and sampler in the HTML player, including procedural textures.
export const motionCSS=`${actionCSS}
.rc-stage{isolation:isolate;position:relative;overflow:hidden;container-type:inline-size;background:#1e1e1e;line-height:1}
.rc-stage [hidden]{display:none!important}
.rc-stage *{box-sizing:border-box}
.rc-previous,.rc-current,.rc-scene,.rc-world,.rc-wash,.rc-paper-edge{position:absolute;inset:0;overflow:hidden}
.rc-current,.rc-previous{contain:paint;backface-visibility:hidden}
.rc-paper-edge{background:#fffaf0}
.rc-scene{--rc-pop:#fe4d16;--rc-ink:white;color:var(--rc-ink);font-family:"DM Sans",sans-serif;font-weight:700;background:var(--rc-color)}
.rc-world{background:var(--rc-color)}
.rc-scene[data-placeholder=true] .rc-world:before{content:"";position:absolute;inset:0;background:radial-gradient(ellipse at 50% 95%,color-mix(in srgb,var(--rc-pop) 20%,transparent),transparent 63%),repeating-linear-gradient(125deg,#fff1 0 1px,transparent 1px 5cqw);mask-image:linear-gradient(15deg,#000,transparent 75%)}
.rc-scene[data-placeholder=true] .rc-world:after{content:"◇";position:absolute;inset:5% 7%;border:1px dashed #ffffff36;border-radius:2cqw;color:var(--rc-ink);padding:2%;opacity:.5;font-size:4cqw}
.rc-stage .rc-scene .rc-photo{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.rc-halo{position:absolute;inset:-20%;background:radial-gradient(ellipse at 46% 37%,#fffbf357,transparent 58%)}
.rc-scene[data-plate=Photo] .rc-halo{display:none}
.rc-scene[data-plate=Photo] .rc-wash:after{content:"";position:absolute;inset:0;background:var(--rc-tint,transparent);opacity:.27}
.rc-scene[data-plate=Photo] .rc-wash{background:linear-gradient(180deg,#0e0d082b,transparent 32%,#09050114 50%,#090702a3)}
.rc-scene[data-plate=Photo]:is([data-layout=Editorial],[data-layout=Poster]) .rc-wash{background:linear-gradient(180deg,#0a0a0b92,#0a0a0b2b 50%,#16110f42)}
.rc-stage .rc-scene[data-dim=true] .rc-wash{background:linear-gradient(175deg,#0c1514a6,#09141380 40%,#091413cf)}
.rc-scene[data-rule=true] .rc-type:after{content:"";position:absolute;left:40%;top:115%;height:1.3cqw;width:20%;border-radius:99px;background:var(--rc-pop);transform-origin:left;transform:scaleX(var(--rc-line))}
.rc-scene[data-plate=Studio] .rc-wash{background:linear-gradient(169deg,transparent 45%,#5e1e0912 73%,#44130030 79%,transparent)}
.rc-scene[data-plate=Paper] .rc-wash{background:linear-gradient(95deg,#07070908,transparent 20%,transparent 55%,#ffe4a12b),repeating-linear-gradient(to bottom,#00000012 0 .18cqw,transparent .18cqw 7.65cqw)}
.rc-scene[data-plate=Ink] .rc-halo{background:radial-gradient(ellipse at 64% 53%,#ffffff15,transparent 49%)}
.rc-scene[data-plate=Ink] .rc-wash{box-shadow:inset 0 0 25cqw #0006}
.rc-meta,.rc-note,.rc-brand{position:absolute;width:86%;left:7%;text-transform:uppercase;letter-spacing:.15em;font-size:3.15cqw;line-height:1.28}
.rc-meta{top:7.6%;display:flex;align-items:center;justify-content:center;gap:2cqw}
.rc-burst{width:5.5cqw;height:5.5cqw;background:repeating-conic-gradient(currentColor 0deg 12deg,transparent 12deg 30deg);border-radius:50%;flex:none}
.rc-label,.rc-note,.rc-brand{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rc-note{bottom:9%;text-align:center;font-size:2.86cqw;letter-spacing:.13em}
.rc-brand{bottom:3.8%;text-align:center;font-size:2.48cqw}
.rc-scene[data-layout=Editorial] .rc-meta{justify-content:flex-start}
.rc-scene[data-layout=Editorial] .rc-note{text-align:left}
.rc-streaks{position:absolute;top:54%;width:122%;left:-11%;display:grid;gap:1.3cqw;opacity:.55}
.rc-streak{background:linear-gradient(90deg,currentColor,transparent 45%,transparent 60%,currentColor);height:.28cqw}
.rc-type{position:absolute;width:86%;left:7%;bottom:15%;line-height:1;text-wrap:balance;overflow-wrap:anywhere;z-index:1}
.rc-scene[data-layout=Poster] .rc-type{top:15%;bottom:auto;left:4%;width:92%;z-index:0}
.rc-scene[data-layout=Poster] .rc-type .rc-word{padding:.105em .05em}
.rc-scene[data-plate=Photo] .rc-type{text-shadow:0 .5cqw 3cqw #0003}
.rc-scene[data-layout=Editorial] .rc-type{top:16%;bottom:auto;line-height:1.12}
.rc-scene[data-layout=Cover] .rc-type{top:50%;transform:translateY(-50%);bottom:auto}
.rc-scene[data-layout=Split] .rc-type{bottom:13%}
.rc-scene:not([data-chart=None]) .rc-type{top:17%;bottom:auto;transform:none}
.rc-type[data-style=Boxed]{background:#151514ed;padding:2cqw;color:white;border-radius:1.75cqw}
.rc-glyph{display:inline-block;backface-visibility:hidden}
.rc-word,.rc-token{display:inline-block;vertical-align:middle}
.rc-word{max-width:100%;padding:.105em .05em;margin:-.105em -.05em}
.rc-token{max-width:100%;white-space:normal;backface-visibility:hidden;word-break:normal}
.rc-scene[data-lettering="Line mask"] .rc-word{overflow:hidden}
.rc-mark{position:relative;isolation:isolate}
.rc-mark:before{content:"";position:absolute;inset:18% -2% 1%;z-index:-1;transform-origin:left;background:var(--rc-pop);transform:scaleX(var(--mark)) rotate(-2deg)}
.rc-stage .rc-scene .rc-object,#canvas.rc-stage .rc-object{position:absolute;inset:auto;object-fit:contain;height:67%;filter:drop-shadow(0 4cqw 3.6cqw #11090042);backface-visibility:hidden}
.rc-shadow{position:absolute;left:50%;width:69%;height:5%;bottom:15%;border-radius:50%;background:radial-gradient(ellipse closest-side,#1d1109,transparent);filter:blur(1cqw)}
.rc-graphic{position:absolute;top:46%;height:38%;left:6%;width:88%;z-index:1;display:grid;place-items:center;color:var(--rc-ink);font:700 4cqw "DM Sans",sans-serif}
.rc-graphic svg{width:100%;max-height:100%;overflow:visible}
.rc-scene[data-chart=Route] .rc-graphic{inset:0;width:100%;height:100%}
.rc-scene[data-chart=Route] .rc-graphic svg{width:100%;height:100%;filter:drop-shadow(0 .3cqw .5cqw #0004)}
.rc-number{font-weight:700;letter-spacing:-.085em;white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--rc-pop)}
.rc-grain{position:absolute;inset:-5%;pointer-events:none;z-index:2;background-size:148px 148px;background-image:url("data:image/svg+xml,%3Csvg viewBox='0 0 150 150' xmlns='http://www.w3.org/2000/svg' width='150' height='150'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Cpath fill='white' filter='url(%23g)' d='M0 0h150v150H0z'/%3E%3C/svg%3E")}
.rc-scene[data-ratio="1:1"] .rc-meta{font-size:2.7cqw;top:6%}
.rc-scene[data-ratio="16:9"] :is(.rc-note,.rc-brand,.rc-meta){font-size:1.8cqw}
.rc-scene[data-ratio="16:9"] .rc-burst{width:3cqw;height:3cqw}
.rc-scene[data-ratio="16:9"] .rc-type{width:67%;left:16.5%}
.rc-scene[data-ratio="16:9"][data-layout=Editorial] .rc-type{left:7%;width:58%}
.rc-scene[data-ratio="16:9"] .rc-graphic{left:25%;width:50%}
.rc-scene[data-ratio="16:9"] .rc-number{font-size:min(12cqw,var(--count-size))!important}
.rc-scene[data-ratio="1:1"] .rc-number{font-size:min(17cqw,var(--count-size))!important}
`

// Normalize defaults only once per scene revision. Legacy projects keep their original treatment.
export function compose(s,project,image,overlay,parts=layerRefs(s)){
  const fx=s.fx?effect(s):{...baseFX,type:'Static',cue:'Whoosh',power:80,grain:0,object:'Still',y:43,legacy:true}
  if(fx.action==='Seats'&&(fx.chart!=='Counter'||!seatCount(fx)))fx.action='None'
  const staged=fx.action!=='None'&&fx.action!=='Petals'
  if(staged){fx.rule=false;fx.chart='None'}
  const {text,sec,motion,font,color,scale,y}=s
  return {text,sec,motion,font,color,scale,y,pages:s.direction?captionPages(text,sec):null,captionStyle:s.captionStyle||project.captionStyle,
    captions:s.captions??project.captions,image,overlay,
    parts,fx}
}
// Use the same word groups in the live preview, the editor and the embedded player.
// Avoid splitting a quantity from its unit or leaving one trailing word on screen.
export function captionPages(text,sec){
  const words=text.trim().split(/\s+/)
  if(words.length<2)return [{text,start:0,end:1}]
  const measure=w=>w.length>9?1.45:1
  const units=/^(?:hazaa?r|hajaa?r|lakh|crore|percent|million|billion|thousand|rupees?|हज़ार|हजार|लाख|करोड़)\b/i
  const chunks=Math.max(1,Math.min(Math.ceil(words.length/7),Math.floor(sec/1.18)),Math.ceil(text.length/65))
  const parts=[]
  let cursor=0
  for(let k=chunks;k>1&&cursor<words.length-3;k--){
    let best=Infinity,cut=0
    const ideal=(words.length-cursor)/k
    for(let j=cursor+2;j<=Math.min(words.length-2,cursor+Math.ceil(ideal)+2);j++){
      const left=words[j-1],right=words[j]
      let score=Math.abs(j-cursor-ideal)
      if(/\d$/.test(left)&&units.test(right))score+=8
      if(/^(?:a|the|of|to|aur|ki|ke|ka|in|ko|or|and|with)$/i.test(left))score+=1.2
      if(/^(?:se|mein|of|hain|hai|the|tha)$/i.test(right))score+=1.2
      if(/[,;!?]$/.test(left))score-=1.1
      if(/^(?:par|but|jabki|lekin|agar|tumhari|sabse|kyunki|क्योंकि)$/i.test(right))score-=.8
      if(score<best){best=score;cut=j}
    }
    if(!cut)break
    parts.push(words.slice(cursor,cut));cursor=cut
  }
  parts.push(words.slice(cursor))
  const weights=parts.map(part=>part.reduce((n,w)=>n+measure(w),0))
  const sum=weights.reduce((a,b)=>a+b,0)
  let n=0
  return parts.map((part,i)=>{
    const start=n/sum
    n+=weights[i]
    return {text:part.join(' '),start,end:n/sum}
  })
}
export function runtimeCode(){
  return [mountClip,accents,seatCount,seatPlan,balancePose,mountAction,locate,sceneWindow,cueOffset,cueCrossed,routePath,camera,transition,makeRenderer].map(fn=>fn.toString()).join('\n')
}


// Time is absolute. Export, scrubbing and preview never depend on previous frame deltas.
export const cameras=['Push in','Pull back','Pan left','Pan right','Still','Dolly','Rack focus','Handheld','Crash zoom','Parallax']
export const lettering=['Line mask','Word rise','Kinetic','Marker','Focus','Static']
export const objects=['Float','Drop','Spin','Tilt','Slide','Still']
export const cuts=['Cut','Whip','Paper tear','Iris','Match zoom','Curtain','Shutter']
export const graphics=['None','Counter','Bars','Line','Route']
export const layouts=['Poster','Editorial','Cover','Split','Caption']
export const sounds=['Off','Whoosh','Click','Impact','Shutter']
export const plates=['Photo','Studio','Paper','Ink']
export const art=['sprint','phones','compact','record','alps','runner','coast']
export const file=id=>'assets/m-'+id+'.webp'
export const baseFX={action:'None',layout:'Caption',plate:'Photo',type:'Word rise',object:'Float',cut:'Cut',chart:'None',cue:'Off',power:70,speed:100,
  ground:'#ff5728',ink:'#ffffff',label:'',note:'',grain:12,delay:0,values:'12, 34, 65, 54, 82',unit:'%',from:'',to:'',x:50,tilt:0,focusX:50,focusY:50,startX:16,startY:71,endX:83,endY:58,volume:55,cutTime:.45,cueAt:0}
export const effect=scene=>({...baseFX,...scene.fx})
export function sceneWindow(s,t){
  const f=s.fx||{},clamp=n=>Math.min(1,Math.max(0,n)),rate=(f.speed||100)/100
  return {progress:clamp(t/s.sec),entry:clamp(t/Math.min(.72/rate,s.sec*.51)),
    cut:clamp(t/Math.min(s.sec*.36,f.cutTime||.45)),words:clamp(t/Math.min(s.sec*.52,1.08/rate))}
}
// Store a relative cue, or follow the exact contact frame of a falling object.
export function cueOffset(scene){
  const f=scene.fx||{}
  if(f.cueAt==='contact'&&scene.overlay&&f.object==='Drop')return .6*Math.min(.72*100/(f.speed||100),scene.sec*.51)
  return scene.sec*Math.min(99,Math.max(0,Number(f.cueAt)||0))/100
}
export function cueCrossed(scene,before,now){
  const at=cueOffset(scene)
  return scene.fx?.cue!=='Off'&&before<at&&now>=at
}
export function locate(scenes,time){
  let index=0,offset=0
  while(index<scenes.length-1&&offset+scenes[index].sec<=time+1e-7)offset+=scenes[index++].sec
  return {index,local:Math.min(scenes[index].sec,Math.max(0,time-offset))}
}
export function transition(name,q){
  const t=q<.5?4*q*q*q:1-(2-2*q)**3/2, blur=Math.sin(Math.PI*q)
  const r={clip:'none',transform:'none',filter:'none',leave:'none',edge:0}
  if(q>=1||!name||name==='Cut')return r
  if(name==='Whip'){
    r.transform='translate3d('+(100*(1-t))+'%,0,0) scale('+(1+.1*blur)+')'
    r.leave='translate3d('+(-98*t)+'%,0,0) scale('+(1+.13*blur)+')'
    r.filter='blur('+(blur*1.1)+'cqw)'
  }
  if(name==='Paper tear'){
    const x=-11+124*t
    const path=Array.from({length:55},(_,i)=>(x+Math.sin(i*2.7)*1.16+Math.cos(i*7.4)*.8+(.5-i/54)*13)+'% '+(100*i/54)+'%')
    r.clip='polygon(-15% 0,'+path.join(',')+',-15% 100%)'
    r.edge=1.7
  }
  if(name==='Iris'||name==='Match zoom')r.clip='circle('+(73*t)+'% at 50% 50%)'
  if(name==='Match zoom'){
    r.leave='scale('+(1+q*.55)+')'
    r.transform='scale('+(1.6-.6*t)+')'
    r.filter='blur('+(blur*.78)+'cqw)'
  }
  if(name==='Curtain')r.clip='inset('+(100-100*t)+'% 0 0)'
  if(name==='Shutter')r.clip='inset('+(50-50*t)+'% 0)'
  return r
}
export function routePath(f,h){
  // Points use percentages of the uncropped composition, before camera movement.
  const x=5*f.startX,y=h*f.startY/100,tx=5*f.endX,ty=h*f.endY/100
  const dx=tx-x,dy=ty-y
  const curve=Math.min(72,.17*Math.hypot(dx,dy),h*.12)
  const within=n=>Math.max(10,Math.min(h-10,n))
  return {x,y,tx,ty,d:'M'+x+' '+y+' C'+(x+dx*.25)+' '+within(y+dy*.26-curve)+' '+(x+dx*.34)+' '+within(y+dy*.63+curve)+' '+(x+dx*.5)+' '+(y+dy*.5)+' S'+(x+dx*.78)+' '+within(ty-dy*.2-curve)+' '+tx+' '+ty}
}
export function camera(name,p,amount){
  const s=p*p*(3-2*p),j=1-(1-Math.min(1,p*3))**4
  let x=0,y=0,angle=0,zoom=0,blur=0
  switch(name){
    case 'Pan left':case 'Pan right':zoom=.22;x=(name==='Pan left'?1:-1)*(8-16*p);break
    case 'Push in':zoom=.16*p;break
    case 'Pull back':zoom=.16*(1-p);break
    case 'Dolly':zoom=.055+.2*s;x=1.9-3.6*s;y=.8-2.4*s;break
    case 'Rack focus':zoom=.12*p;blur=2.6*(1-j);break
    case 'Parallax':zoom=.22;x=6-12*s;y=-2+4*s;break
    case 'Handheld':zoom=.15+.06*p;x=1.15*Math.sin(p*10)+.25*Math.sin(37*p);y=.8*Math.sin(18*p);angle=.56*Math.cos(14*p);break
    case 'Crash zoom':zoom=.36*(1-j)+.13*p+.03*Math.sin(p*32)*Math.exp(-8*p);blur=1.1*(1-j);break
  }
  return {x:x*amount,y:y*amount,angle:angle*amount,scale:1+zoom*amount,blur:blur*amount}
}

// An instance owns two reusable surfaces, so even a long project only draws two scenes.
export function makeRenderer(root){
  const clamp=n=>Math.min(1,Math.max(0,n)),ease=n=>1-(1-clamp(n))**4
  const mix=(a,b,n)=>a+(b-a)*n,fix=n=>Number(n.toFixed(4))
  const node=(parent,cls,tag='div')=>{
    const el=document.createElement(tag);el.className='rc-'+cls
    if(tag==='img'){el.alt='';el.draggable=false}
    parent.append(el);return el
  }
  const attrs=(el,o)=>{for(const [k,v] of Object.entries(o))el.setAttribute(k,v);return el}
  function svg(parent,tag,o){
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag)
    parent.append(el);return attrs(el,o)
  }
  function img(el,url){
    if(url&&el.getAttribute('src')!==url)el.src=url
    if(!url)el.removeAttribute('src')
    el.hidden=!url
  }
  function stack(cls){
    const frame=node(root,cls),canvas=node(frame,'scene')
    const world=node(canvas,'world'),bg=node(world,'photo','img')
    const halo=node(world,'halo'),wash=node(canvas,'wash')
    const action=node(canvas,'action'),accent=node(canvas,'accent')
    for(let i=0;i<3;i++)node(accent,'accent-part','i')
    const meta=node(canvas,'meta'),star=node(meta,'burst','span'),label=node(meta,'label','span')
    const lines=node(canvas,'streaks')
    for(let i=0;i<8;i++)node(lines,'streak','i')
    const type=node(canvas,'type'),shade=node(canvas,'shadow'),prop=node(canvas,'object','img')
    const graphic=node(canvas,'graphic'),note=node(canvas,'note'),sig=node(canvas,'brand')
    const grain=node(canvas,'grain')
    return {frame,canvas,action,accent,world,bg,halo,wash,meta,label,star,lines,type,shade,prop,graphic,note,sig,grain}
  }
  root.replaceChildren();root.classList.add('rc-stage')
  const last=stack('previous'),paper=node(root,'paper-edge'),now=stack('current')
  function buildChart(a,f){
    const g=a.graphic
    g.replaceChildren();g.hidden=f.chart==='None'
    g.style.transform='none'
    if(g.hidden)return
    const parsed=String(f.values).split(',').slice(0,16).filter(x=>x.trim()).map(Number).filter(Number.isFinite)
    const series=parsed.length?parsed:[0]
    if(f.chart==='Counter'){
      const el=node(g,'number'),v=series.at(-1)
      const digits=Math.min(3,String(v).split('.')[1]?.length||0)
      const fmt=new Intl.NumberFormat('en-IN',{minimumFractionDigits:digits,maximumFractionDigits:digits})
      const prefix=/^[₹$€£]$/.test(f.unit)
      const str=n=>(prefix?f.unit:'')+fmt.format(n)+(prefix?'':f.unit)
      el.style.setProperty('--count-size',Math.min(25,(a.canvas.dataset.ratio==='16:9'?69:119)/Math.max(1,str(v).length,str(series[0]).length))*(f.fit||1)+'cqw')
      el.style.fontSize='var(--count-size)'
      return p=>{
        const value=str(mix(series.length>1?series[0]:0,v,ease(p)))
        if(el.textContent!==value)el.textContent=value
        g.style.transform='scale('+(1-.1*(1-ease(p)))+')'
      }
    }
    const plot=svg(g,'svg',{viewBox:'0 0 500 250',fill:'none','aria-hidden':'true'})
    const stroke='var(--rc-pop)',max=Math.max(1,...series),min=Math.min(0,...series)
    const valueY=v=>216-166*(v-min)/(max-min)
    const point=i=>[28+444*i/Math.max(1,series.length-1),valueY(series[i])]
    let path,caption
    if(f.chart==='Route'){
      const ratio=a.canvas.dataset.ratio,h=ratio==='9:16'?500*16/9:ratio==='1:1'?500:500*9/16
      const r=routePath(f,h)
      attrs(plot,{viewBox:'0 0 500 '+h,preserveAspectRatio:'none'})
      path=r.d
      svg(plot,'path',{d:path,stroke:'currentColor','stroke-width':2,'stroke-dasharray':'4 7'})
      for(const [x,y,str,sign] of [[r.x,r.y,f.from,1],[r.tx,r.ty,f.to,-1]]){
        svg(plot,'circle',{cx:x,cy:y,r:6,fill:'currentColor'})
        const dy=y<h*.14?1:y>h*.86?-1:sign
        const size=ratio==='16:9'?14:20
        svg(plot,'text',{x,y:y+size*(dy===1?1.85:-1),'font-size':size,fill:'currentColor','text-anchor':x<250?'start':'end'}).textContent=(str||'').slice(0,15)
      }
    }else{
      for(const y of [50,105,160,216])svg(plot,'path',{d:'M16 '+y+'H484',stroke:'currentColor',opacity:.28,'stroke-width':1.5,'stroke-dasharray':y===216?'none':'4 5'})
      if(f.chart==='Bars'){
        const w=460/series.length
        const bars=series.map((v,i)=>{
          const x=20+w*(i+.5),y=valueY(v),base=valueY(0)
          const bar=svg(plot,'rect',{x:x-w*.35,width:w*.70,rx:Math.min(w*.1,7),fill:i===series.indexOf(Math.max(...series))?stroke:'currentColor'})
          const label=svg(plot,'text',{x,y:y+(v<0?24:-10),fill:'currentColor','text-anchor':'middle','font-size':Math.min(24,w*.33)})
          label.textContent=/^[₹$€£]$/.test(f.unit)?f.unit+v:v+(f.unit||'')
          const fit=w*1.36/label.textContent.length
          if(fit<12&&series.length>7&&i%2===0&&i!==series.length-1)label.textContent=''
          label.setAttribute('font-size',Math.min(24,w*.34,fit<12&&series.length>7?fit*1.7:fit))
          return {bar,label,base,y}
        })
        return p=>bars.forEach(({bar,label,base,y},i)=>{
          const t=ease(1.32*p-.32*i/Math.max(1,bars.length-1))
          attrs(bar,{height:Math.abs(y-base)*t,y:Math.min(base,mix(base,y,t))})
          attrs(label,{opacity:clamp((t-.8)*5)})
        })
      }
      if(series.length===1)series.push(series[0])
      path=series.map((_,i)=>(i?'L':'M')+point(i).join(' ')).join(' ')
      const end=point(series.length-1)
      caption=svg(plot,'text',{x:end[0],y:end[1]-17,'font-size':27,fill:'currentColor','text-anchor':'end'})
      caption.textContent=/^[₹$€£]$/.test(f.unit)?f.unit+series.at(-1):series.at(-1)+(f.unit||'')
    }
    const line=svg(plot,'path',{d:path,stroke,'stroke-width':6,'stroke-linecap':'round','stroke-linejoin':'round',pathLength:1,'stroke-dasharray':1})
    const dot=svg(plot,'circle',{r:10,fill:stroke,stroke:'white','stroke-width':4})
    const length=line.getTotalLength()
    return p=>{
      const len=p*p*(3-2*p),pos=line.getPointAtLength(length*len)
      attrs(line,{'stroke-dashoffset':1-len})
      attrs(dot,{cx:pos.x,cy:pos.y})
      if(caption)attrs(caption,{opacity:clamp((len-.92)*12.5)})
    }
  }


  function typography(a,s,f,brand,ratio,t,p){
    const title=a.type
    title.hidden=s.captions===false||!s.text
    if(title.hidden)return
    if(s.pages){
      a.blocks=s.pages
      a.raw=null
    }else if(a.raw!==s.text){
      a.raw=s.text
      const blocks=[]
      let line='',count=0
      for(const w of s.text.trim().split(/\s+/)){
        if(line&&((line+' '+w).length>62||count>=11)){blocks.push(line);line='';count=0}
        line+=(line?' ':'')+w;count++
      }
      blocks.push(line)
      a.blocks=blocks.length===1?[s.text.trim()]:blocks
    }
    const page=s.pages?p>=1?a.blocks.length-1:a.blocks.findIndex(item=>item.end>p):Math.min(a.blocks.length-1,Math.floor(p*a.blocks.length))
    const block=a.blocks[page]
    const str=s.pages?block.text:block,font=s.font||brand.font||'DM Sans'
    if(a.page!==page){
      a.page=page
      title.replaceChildren()
      const words=str.split(/\s+/),display=font==='Bebas Neue',poster=f.layout==='Poster'
      const latin=/^[\x00-\x7f₹€£’–—…]+$/.test(str)
      const big=display&&latin
      const maxWord=Math.max(...words.map(w=>w.length))
      const width=big?176:129
      const limit=poster?46:f.layout==='Split'?27:f.layout==='Caption'?18:25
      const scale=ratio==='16:9'?.54:ratio==='1:1'?.76:1
      const size=Math.min(a.staged?(big?10:7.6):Infinity,big?limit:limit*.71,width/(maxWord+.05),(poster?109:84)/Math.sqrt(Math.max(1,str.length))*(big?1:.78))
      title.style.fontFamily='"'+font+'",sans-serif'
      title.style.fontWeight=font==='DM Sans'?'700':'400'
      title.style.fontStyle=font==='Fraunces'?'italic':'normal'
      title.style.letterSpacing=display||!latin?'.002em':'-.052em'
      title.style.fontSize=(Math.max(4,size)*scale*(f.fit||1))+'cqw'
      title.style.lineHeight=big?1:latin?1.06:1.27
      title.dataset.style=s.captionStyle
      // Letter stagger for short display headlines. Keep joining scripts and emoji intact.
      const stagger=f.type==='Kinetic'&&latin&&words.length===1&&str.length<=14
      a.letters=words.flatMap((word,i)=>{
        const wrap=node(title,'word','span'),el=node(wrap,'token','span')
        const letters=stagger?Array.from(word,ch=>{const glyph=node(el,'glyph','span');glyph.textContent=ch;return glyph}):null
        if(!stagger)el.textContent=word
        if(s.captionStyle==='Highlight'&&i>=Math.floor(words.length*.7)&&f.type!=='Marker')el.style.color='var(--rc-pop)'
        if(f.type==='Marker'&&i===words.length-1)el.classList.add('rc-mark')
        if(i!==words.length-1)title.append(document.createTextNode(' '))
        return letters||el
      })
      // Refit on scene, face, size or caption change. No per-frame layout loop.
      if(title.offsetWidth){
        const h=title.parentElement.clientHeight*(a.staged?.147:f.clip&&f.layout==='Caption'?.22:f.chart!=='None'?.26:f.layout==='Split'?.35:s.overlay&&poster?.237:.59)
        for(let i=0;i<12&&(title.scrollWidth>title.clientWidth+1||title.offsetHeight>h);i++)
          title.style.fontSize=parseFloat(title.style.fontSize)*.9+'cqw'
      }
    }
    const count=a.letters.length,duration=s.pages?s.sec*(block.end-block.start):s.sec/a.blocks.length
    const elapsed=s.pages?(p-block.start)*s.sec:(p*a.blocks.length-page)*duration
    const v=(elapsed-duration*f.delay/100)/Math.min(duration*.51,(s.pages?.length>1?.76:1.05)*100/f.speed)
    title.style.opacity=elapsed+1e-6<duration*f.delay/100?'0':'1'
    a.letters.forEach((el,i)=>{
      const frac=i/Math.max(1,count-1)
      const n=f.type==='Static'?1:clamp((v-.52*frac)/.48)
      const start=(i===0||el.classList.contains('rc-glyph'))&&!f.delay&&(page===0||s.pages)
      const rem=(1-ease(n))*(start?.22:1),energy=f.power/80
      let transform='none'
      el.style.opacity=String(start?.86+.14*n:clamp(n*3))
      if(f.type==='Word rise')transform='translateY('+fix(rem*70*energy)+'%)'
      if(f.type==='Line mask')transform='translateY('+fix(rem*112)+'%)'
      if(f.type==='Focus')el.style.filter=rem>.015?'blur('+fix(rem*.23)+'em)':'none'
      if(f.type==='Kinetic'){
        const spring=Math.exp(-5.5*n)*Math.sin(n*11)*(1-n)
        const stagger=el.classList.contains('rc-glyph')
        const rise=stagger?(1-ease(n))*(12+22*frac):rem*27
        transform='translateY('+fix(energy*(rise-spring*19))+'%) scale('+fix(1-.5*rem*energy+.24*energy*spring)+') rotate('+fix(-rem*6)+'deg)'
      }
      if(f.type==='Marker')el.style.setProperty('--mark',clamp((v-.42)*2))
      el.style.transform=transform
    })
  }
  function draw(a,s,t,brand,ratio){
    const f=s.fx,{progress:p,entry,words}=sceneWindow(s,t)
    const power=f.power/80,k=ease(entry),c=camera(s.motion,p,power)
    const box=a.canvas
    if(a.scene!==s){
      a.scene=s;a.page=-1
      a.accent.hidden=true
      a.custom?.dispose()
      a.custom=mountClip(box,s)
      if(f.action&&f.action!=='None')box.dataset.action=f.action
      else delete box.dataset.action
      a.staged=!!box.dataset.action&&f.action!=='Petals'
      a.actionFrame=mountAction(a.action,s,node)
      box.dataset.placeholder=!!f.background&&f.plate!=='Photo'
      box.dataset.plate=f.plate;box.dataset.layout=f.layout;box.dataset.ratio=ratio
      box.dataset.dim=!!f.contrast;box.dataset.rule=!!f.rule&&f.layout==='Cover'&&f.chart==='None';box.dataset.chart=f.chart;box.dataset.lettering=f.type
      box.style.setProperty('--rc-color',f.ground)
      box.style.setProperty('--rc-tint',f.tint||'transparent')
      box.style.setProperty('--rc-pop',s.color||brand.color)
      box.style.setProperty('--rc-ink',f.ink)
      img(a.bg,f.plate==='Photo'?s.image:'');img(a.prop,s.overlay);a.prop.style.filter=''
      a.shade.style.left=f.x+'%'
      a.shade.hidden=!s.overlay||f.plate==='Photo'||f.layout!=='Poster'
      a.label.textContent=f.label;a.meta.hidden=!f.label
      a.note.textContent=f.note;a.note.hidden=!f.note
      a.sig.textContent=brand.name||'';a.sig.hidden=!brand.name
      a.grain.style.opacity=f.grain/100
      a.lines.hidden=a.staged||f.layout!=='Poster'||f.chart!=='None'
      a.bg.style.objectPosition=f.focusX+'% '+f.focusY+'%'
      a.prop.style.left=f.x+'%';a.prop.style.top=(s.y||f.y||51)+'%'
      // Reserve headline and footer space on square and landscape product shots.
      a.prop.style.maxHeight=f.layout==='Poster'&&ratio!=='9:16'?'45%':''
      a.prop.style.width=(s.scale||74)+'%'
      a.type.style.textAlign=f.layout==='Editorial'?'left':'center'
      a.update=buildChart(a,f)
    }
    const drift=Math.sin(p*Math.PI*1.4)
    a.world.style.transform='translate3d('+fix(c.x)+'%,'+fix(c.y)+'%,0) scale('+fix(c.scale)+') rotate('+fix(c.angle)+'deg)'
    if(f.chart==='Route')a.graphic.style.transform=a.world.style.transform
    a.world.style.filter=c.blur>.012?'blur('+fix(c.blur)+'cqw)':'none'
    a.halo.style.transform='translateX('+fix((p-.5)*25*power)+'%)'
    a.meta.style.transform='translateY('+fix((1-k)*65)+'%)'
    a.star.style.transform='rotate('+fix(p*145*power)+'deg)'
    if(f.rule)a.type.style.setProperty('--rc-line',ease(words*1.8-.65))
    a.note.style.opacity=clamp(.4+words*1.7)
    a.note.style.transform='translateY('+fix((1-ease(words))*60)+'%)'
    if(!a.lines.hidden)a.lines.style.transform='translateX('+fix((-1+p*2)*5*power)+'%) skewY(-8deg)'
    if(!a.prop.hidden){
      let x=0,y=0,z=1,r=f.tilt
      const u=1-k
      if(f.object==='Drop'){
        // Accelerate to contact, then two rebounds with decreasing flight times.
        const e=Math.min(entry/.6,1)
        y=entry<.6?-44*(1-e*e):entry<.864?-6.1*Math.sin((entry-.6)/.264*Math.PI):-1.24*Math.sin((entry-.864)/.136*Math.PI)
        r+=-14*u+3*Math.sin(entry*4*Math.PI)*(1-entry)
        z+=.035*Math.exp(-Math.abs(entry-.6)*36)
      }else if(f.object==='Spin'){r+=p*360;z-=.26*u}
      else if(f.object==='Float'){y=-drift*4+8*u;r+=-7*u+drift*4;z+=.045*p-.14*u}
      else if(f.object==='Tilt'){r+=mix(-13,10,p)-14*u;y=3*u;z+=.08*drift}
      else if(f.object==='Slide'){x=79*u;r+=-12*u+2*drift}
      if(s.motion==='Parallax'){x-=1.45*c.x;y-=1.15*c.y}
      if(s.motion==='Rack focus')a.prop.style.filter=c.blur>.012?'blur('+fix(c.blur)+'cqw) drop-shadow(0 4cqw 3.6cqw #11090042)':''
      if(s.motion==='Dolly'||s.motion==='Push in')z+=.6*(c.scale-1)
      if(s.motion==='Pull back')z+=.72*(c.scale-1)
      if(s.motion==='Crash zoom')z+=c.scale-1
      if(f.legacy)z=1-.24*Math.exp(-t*6)
      y*=power;x*=power
      a.prop.style.transform='translate3d('+fix(x-50)+'%,'+fix(y-50)+'%,0) rotate('+fix(r)+'deg) scale('+fix(z)+')'
      a.shade.style.transform='translateX(-50%) scale('+fix(Math.max(.45,1+y*.011))+')'
      a.shade.style.opacity=clamp(.26+y*.006)
    }
    a.grain.style.transform='translate('+(Math.floor(t*13)%4-2)+'%,'+(Math.floor(t*17)%4-2)+'%)'
    typography(a,s,f,brand,ratio,t,p)
    a.actionFrame?.(p)
    a.custom?.seek(t)
    accents(a,s,p)
    a.update?.(clamp(t/Math.min(s.sec*.78,1.84*100/f.speed)))
  }
  function invalidate(){last.scene=now.scene=null}
  function paint(s,t,brand,ratio,prev){
    const q=sceneWindow(s,t).cut,cut=s.fx.cut
    const blend=prev&&q<1&&cut!=='Cut'
    last.frame.hidden=!blend;paper.hidden=!blend||cut!=='Paper tear'
    if(blend){
      draw(last,prev,prev.sec,brand,ratio)
      const m=transition(cut,q)
      last.frame.style.transform=m.leave
      last.frame.style.filter=cut==='Whip'?m.filter:'none'
      now.frame.style.transform=m.transform;now.frame.style.filter=m.filter
      now.frame.style.clipPath=m.clip
      if(!paper.hidden){paper.style.clipPath=m.clip;paper.style.transform='translateX('+m.edge+'%)'}
    }else{
      now.frame.style.transform=now.frame.style.filter=now.frame.style.clipPath='none'
    }
    draw(now,s,t,brand,ratio)
  }
  function destroy(){last.custom?.dispose();now.custom?.dispose()}
  return {paint,invalidate,destroy}
}
