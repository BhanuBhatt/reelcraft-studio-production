// Recipes set motion parameters. Text, brand and media of existing projects remain the creator's.
import {baseFX,file} from './motion.js'
export const recipes=[
  {name:'Air time',category:'Object',text:'STRIDE',object:'sprint',sec:2.7,scale:85,y:55,motion:'Push in',
    fx:{layout:'Poster',plate:'Studio',type:'Kinetic',object:'Float',ground:'#ff5019',label:'Track & field',note:'Built for speed',cue:'Impact',cueAt:11,cut:'Cut',tilt:11,grain:18}},
  {name:'Soft focus',category:'Camera',text:'Above the clouds',photo:'alps',sec:3.1,font:'Fraunces',motion:'Rack focus',
    fx:{layout:'Editorial',type:'Focus',label:'Field notes',note:'The Alps',cut:'Curtain',cue:'Whoosh',grain:14}},
  {name:'Bass drop',category:'Object',text:'BASS',object:'phones',color:'#f7fb83',scale:81,y:55,motion:'Dolly',sec:2.6,
    fx:{layout:'Poster',plate:'Ink',ground:'#20231f',type:'Line mask',object:'Drop',label:'In the studio',note:'Feel every beat',cut:'Shutter',cue:'Impact',cueAt:'contact',tilt:-18}},
  {name:'Speed ramp',category:'Type',text:'No shortcuts.',photo:'runner',font:'DM Sans',motion:'Crash zoom',color:'#ff5923',sec:2.1,
    fx:{layout:'Split',type:'Word rise',label:'Training diary',note:'Sprint sessions',cut:'Whip',cue:'Whoosh',grain:13}},
  {name:'On the rise',category:'Data',text:'Weekly plays',font:'DM Sans',color:'#ff4b16',sec:3,motion:'Still',
    fx:{layout:'Editorial',plate:'Paper',ground:'#f5efde',ink:'#1e211f',label:'Studio report',note:'Mon   /   Sun',type:'Marker',chart:'Bars',values:'12, 28, 18, 43, 36, 68, 94',unit:'k',cut:'Paper tear',cue:'Click',grain:21}},
  {name:'Slow spin',category:'Object',text:'On repeat',object:'record',font:'Fraunces',color:'#fff4d8',sec:3.6,scale:78,y:39,motion:'Parallax',
    fx:{layout:'Split',plate:'Studio',ground:'#28524d',type:'Word rise',label:'Stereo',note:'33 ⅓  RPM',object:'Spin',cut:'Iris',cue:'Whoosh'}},
  {name:'Contact sheet',category:'Object',text:'SNAP',object:'compact',color:'#201e1b',scale:82,y:54,motion:'Parallax',sec:2.5,
    fx:{layout:'Poster',plate:'Paper',ground:'#f4dfb7',ink:'#27211e',type:'Kinetic',label:'Analog series',note:'35 mm • Color film',object:'Tilt',cut:'Paper tear',cue:'Shutter',cueAt:18,grain:26}},
  {name:'Word mask',category:'Type',text:'Follow the tide',photo:'coast',font:'DM Sans',color:'#97eadb',sec:2.6,motion:'Pan right',
    fx:{layout:'Cover',type:'Line mask',label:'Coastlines',note:'Black sand beach',cut:'Match zoom',cue:'Whoosh',grain:18}},
  {name:'Count up',category:'Data',text:'First milestone',font:'DM Sans',color:'#f8fe9f',motion:'Still',sec:2.6,
    fx:{layout:'Cover',type:'Word rise',label:'Growth',note:'Subscribers',chart:'Counter',values:'0, 10000',unit:'',plate:'Ink',ground:'#212325',cut:'Curtain',cue:'Click'}},
  {name:'Depth shift',category:'Camera',text:'In frame',photo:'alps',object:'compact',font:'Fraunces',motion:'Parallax',scale:57,y:46,sec:3.2,
    fx:{layout:'Caption',type:'Focus',object:'Slide',label:'Daybreak',note:'Out in the field',tilt:-9,cut:'Shutter',cue:'Shutter'}},
  {name:'Trend line',category:'Data',text:'Full speed',font:'DM Sans',motion:'Still',color:'#fa5b32',sec:2.9,
    fx:{layout:'Editorial',plate:'Ink',ground:'#19191d',type:'Line mask',label:'Performance',note:'Week over week',chart:'Line',values:'26,32,30,51,48,79,92',unit:'%',cut:'Iris',cue:'Click'}},
  {name:'On location',category:'Camera',text:'The long way',photo:'coast',font:'Fraunces',color:'#fffde3',motion:'Handheld',sec:3.25,
    fx:{layout:'Editorial',type:'Word rise',label:'Travel log',note:'South coast',chart:'Route',from:'Reykjavík',to:'Vík',cut:'Paper tear',cue:'Whoosh'}}
]
export function example(i){
  const r=recipes[i]
  return {key:'example-'+i,art:'m-'+(r.photo||'alps'),text:r.text,sec:r.sec,motion:r.motion,
    font:r.font||'Bebas Neue',color:r.color||'#fff9ea',captionStyle:r.color?'Highlight':'Classic',captions:true,
    overlay:r.object?file(r.object):null,scale:r.scale,y:r.y,fx:{...baseFX,...r.fx}}
}
export function applyLook(i,s){
  const sample=example(i),data=sample.fx
  // In a creator's scene only motion and layout change. No sample copy or data.
  const fx={...baseFX,...s.fx,action:'None',autoAction:false,layout:data.layout,type:data.type,object:data.object,cut:data.cut,
    grain:data.grain,speed:data.speed,power:data.power,cue:data.cue,cueAt:data.cueAt}
  if(sample.fx.chart!=='None'){
    fx.chart=data.chart
    if(!s.fx?.chart||s.fx.chart==='None'){
      const nums=s.text.match(/\d+(?:[.,]\d+)*/g)?.map(n=>n.replaceAll(',',''))
      fx.values=nums?.join(', ')||''
      fx.unit=s.text.match(/[₹$%€£]/)?.[0]||''
      fx.from='';fx.to=''
    }
  }else fx.chart='None'
  if(i===0&&fx.plate==='Photo'&&!s.overlay)fx.layout='Editorial'
  return {...s,motion:sample.motion,fx}
}
