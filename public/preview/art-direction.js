// One art direction per project, per-scene snapshots for locked shots and undo.
import {props,seatCount} from './stage-actions.js'
import {dataPoint} from './direction.js'

function luminance(hex){
  const rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255)
  return rgb.reduce((sum,v,i)=>sum+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4),0)
}
function readable(color,ground,limit){
  const a=luminance(color),b=luminance(ground)
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=limit?color:b>.179?'#111111':'#ffffff'
}
export function styleShot(s,b){
  if(!b)return s
  const photo=s.fx.plate==='Photo',ground=photo?'#161616':b.ground
  const fx={...s.fx,bible:b,ground:b.ground,tint:photo?b.ground:'',ink:readable(b.ink,ground,4.5)}
  if(!photo&&fx.plate==='Paper')fx.plate='Ink'
  return {...s,fx,color:readable(b.accent,ground,3),font:b.font}
}
export function choreograph(s,o){
  const fx={...s.fx}
  const rig=o.rig??(o.parts?.length?(fx.parts?.length?fx.action:'Layers'):null)
  if(o.partEdit&&fx.parts?.[o.partEdit.index]){
    fx.parts=fx.parts.map((part,i)=>i===o.partEdit.index?{...part,prompt:o.partEdit.prompt}:part)
  }
  if(rig){
    const action=rig
    if((fx.action||'None')!==action){
      delete fx.clip;delete fx.renderedConcept
      if(!o.concept)s={...s,concept:''}
    }
    fx.action=action;fx.autoAction=false
    if(action==='None')delete fx.parts
    else{
      const defaults={Balance:['Left','Right'],Layers:[],Grid:['Unit'],Stamp:[],Drop:['Object'],Split:[],Dust:[]}
      const desired=defaults[action]
      const list=o.parts?.length?o.parts:(s.fx.action===action?fx.parts:[])||[]
      const size=action==='Grid'?1:Math.max(desired.length,list.length)
      fx.parts=Array.from({length:size},(_,i)=>list[i]||{name:desired[i],prompt:desired[i]+' comparison object'})
      if(s.overlay&&!s.part0&&size&&!fx.parts[0].stock&&action!=='Dust'){
        s={...s,part0:s.overlay,overlay:null}
      }
      fx.rule=false;delete fx.detail
      if(action!=='Dust'){
        Object.assign(fx,{layout:'Caption',chart:'None',autoCounter:false})
        if(action==='Grid'){
          const point=dataPoint(s.text)
          if(point&&seatCount(point))Object.assign(fx,point)
          else fx.action='Layers'
        }
        if(!s.asset&&(!s.direction?.matched||s.overlay||s.part0||fx.plate==='Studio'))fx.plate='Ink'
      }
      if(fx.cue==='Impact')fx.cueAt=({Balance:51,Stamp:43,Drop:46})[action]??fx.cueAt
    }
  }
  if(o.concept){
    if(fx.autoAction){fx.action='None';fx.autoAction=false}
    if(!rig&&fx.parts?.length&&fx.action!=='Layers'){
      fx.action='Layers'
      delete fx.renderedConcept
    }
    if(fx.action==='Layers'||!fx.action||fx.action==='None'){
      Object.assign(fx,{chart:'None',autoCounter:false,layout:'Caption',rule:false})
    }
  }
  return {...s,fx}
}
export function bindAssets(s){
  const parts=s.fx.parts
  if(!parts)return s
  return {...s,...Object.fromEntries(parts.flatMap((p,i)=>p.stock&&props[p.stock]&&!s['part'+i]?[['part'+i,props[p.stock]]]:[]))}
}
