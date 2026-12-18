import * as T from 'three'
import {opening} from './film.js'
import {createLens} from './lens.js'

const rooms=[null,()=>import('./cadence.js'),()=>import('./platter.js'),()=>import('./cinema.js'),()=>import('./voice.js'),()=>import('./capital.js')]
const files=['','cadence','platter','cinema','voice','capital']
export const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n))
const smooth=T.MathUtils.smoothstep
export const initial=()=>({keys:{},split:.62,spin:0,shutter:.17,disc:0,needle:1,press:0,level:.21,speed:1,dragging:false,connect:0,speaking:0,selected:-1,zoom:0,yaw:0,pitch:0,distance:1,force:0,mx:0,my:0,still:false,reading:0})
export function makeEngine(canvas,proof=false){
 const mobile=matchMedia('(pointer:coarse)').matches
 const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:proof})
 renderer.setPixelRatio(1)
 renderer.shadowMap.enabled=true
 renderer.info.autoReset=false
 const camera=new T.PerspectiveCamera(36,1,.012,128),aim=new T.Vector3(),axis=new T.Vector3(),side=new T.Vector3()
 const cache=[],loads=[],active=new T.Scene()
 cache[0]={scene:active,shot:opening(renderer,active,mobile)}
 const lens=createLens(renderer,active,camera,mobile)
 const first=new T.WebGLRenderTarget(2,2,{type:T.HalfFloatType,depthBuffer:false})
 let w=2,h=2
 function resize(width,height){
  w=width;h=height
  renderer.setSize(w,h,false);lens.resize(w,h);camera.aspect=w/h
  first.setSize(w,h)
 }
 async function prepare(i){
  if(cache[i])return cache[i]
  if(!loads[i])loads[i]=(async()=>{
   const {build}=await rooms[i]()
   const scene=new T.Scene()
   scene.environment=active.environment
   scene.background=new T.Color(0x080808)
   const shot=build(scene)
   if(typeof shot!=='function')throw new Error('No camera in '+files[i])
   cache[i]={scene,shot}
   // Warm the same HDR shader variants used during the camera handoff.
   if(!proof && renderer.compileAsync){
    const prev=renderer.getRenderTarget()
    try {
     const scout=camera.clone()
     shot(scout,i===4?.37:.55,0,initial())
     renderer.setRenderTarget(first)
     renderer.compileAsync(scene,scout).catch(console.warn)
    } finally {renderer.setRenderTarget(prev)}
   }
   return cache[i]
  })()
  return loads[i]
 }
 function shotAt(i,u,t,s,blend){
  const {scene,shot}=cache[i]
  camera.clearViewOffset()
  camera.aspect=w/h;camera.up.set(0,1,0);camera.zoom=1
  camera.near=.012;camera.far=128
  const focus=shot(camera,clamp(u),t,s)
  const idle=s.still?0:1
  const hero=i===0 ? 1-smooth(u,0,.23) : i===5?1-smooth(u,.58,.84):smooth(u,.09,.33)*(1-smooth(u,.75,.95))
  const dx=(s.mx*.038+.011*Math.sin(t*.43)*idle)
  const dy=(-s.my*.026+.005*Math.cos(t*.64)*idle)
  if(i!==5 || u<.9){
   camera.getWorldDirection(axis)
   aim.copy(camera.position).addScaledVector(axis,focus)
   const amt=i===0 && u>.30?.18:s.dragging||i===1?.62:1
   side.set(1,0,0).applyQuaternion(camera.quaternion)
   camera.position.addScaledVector(side,dx*focus*amt)
   camera.position.y+=dy*focus*amt
   const before=camera.quaternion.clone()
   const shift=aim.sub(camera.position).normalize()
   camera.quaternion.setFromUnitVectors(axis,shift).multiply(before)
  }
  const wide=smooth(w/h,.94,1.3)
  const dxScreen=(1-s.reading)*wide*(i===0?.178:i===5?.119:i===4&&u>.58?.114:i===3?.134:.143)*hero
  const up=(1-wide)*(i===0?-.045:i===5?-.022:i===1?-.082:i===4?-.044:-.016)*hero
  const pan=dxScreen+wide*s.reading*.19
  const elevate=up*(1-s.reading)-(1-wide)*s.reading*.246
  if(s.reading>0)camera.fov+=s.reading*(1-wide)*10
  if(i===1||i===4)camera.fov+=hero*(1-wide)*(i===1?7:2)
  if(pan||elevate)camera.setViewOffset(w,h,-pan*w,-elevate*h,w,h)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  if(i===4)shot.patch?.(camera,s.wire)
  let aperture=[.66,.56,.64,.56,.49,.5][i]
  if(i===0)aperture=1-.42*smooth(u,.18,.53)-.18*smooth(u,.59,.8)
  if(i===5)aperture*=1-.57*smooth(u,.74,1)
  lens.render(t,focus,aperture,[.56,.48,.5,.44,.39,.32][i],scene,blend)
 }
 function show(position,t,s){
  renderer.info.reset()
  const section=Math.min(5,Math.floor(position)),u=position-section
  const boundary=Math.round(position)
  const radius=boundary===1?.072:.088
  const cross=boundary>0&&boundary<=5&&Math.abs(position-boundary)<radius && cache[boundary]&&cache[boundary-1]
  if(!cross)return shotAt(section,u,t,s)
  const v=smooth(position,boundary-radius,boundary+radius)
  renderer.setRenderTarget(first)
  shotAt(boundary-1,1+(position-boundary)*.5-radius*.5,t,s,{raw:true})
  renderer.setRenderTarget(null)
  shotAt(boundary,(position-boundary+radius)*.5,t,s,{texture:first.texture,mix:v,cool:boundary>=4})
 }
 const v=new T.Vector3()
 function project(pt){
  v.copy(pt).project(camera)
  return {x:((v.x+1)*.5)*innerWidth,y:(1-v.y)*.5*innerHeight,visible:Math.abs(v.z)<1}
 }
 return {prepare,resize,show,project,cache,camera,stats:()=>({...renderer.info.render,...renderer.info.memory})}
}
