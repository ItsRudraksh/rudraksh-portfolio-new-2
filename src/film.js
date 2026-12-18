import * as T from 'three'
import {buildStudio} from './studio.js'
import {buildKeyboard} from './keyboard.js'
import {buildSwitch} from './switch.js'
import {buildBoard,lane} from './board.js'


const smooth=T.MathUtils.smoothstep, mix=T.MathUtils.lerp
// Non-uniform Hermite tracks with harmonic-mean velocities at shared keys.
// Each row: seconds, crane XYZ, look-at XYZ, field of view, bank degrees, iris.
function track(keys){
 const slopes=keys.map((k,i)=>k.slice(1).map((_,j)=>{
   const v=m=>(keys[m+1][j+1]-keys[m][j+1])/(keys[m+1][0]-keys[m][0])
   if(!i)return v(0)
   if(i===keys.length-1)return 0
   const a=v(i-1),b=v(i)
   return a*b<=0?0:2*a*b/(a+b)
 }))
 return time=>{
   let i=0
   while(i<keys.length-2 && time>keys[i+1][0])i++
   const a=keys[i],b=keys[i+1],d=b[0]-a[0],u=T.MathUtils.clamp((time-a[0])/d,0,1)
   return slopes[i].map((s,j)=>mix(a[j+1],b[j+1],u*u*(3-2*u))+d*u*(1-u)*((1-u)*s-u*slopes[i+1][j]))
 }
}
const desktop=track([
 [0,-1.56,4.72,2.53,0,2.56,0,30,-9,.98],
 [1.6,-.25,5.64,3.56,0,2.59,0,32,-4,1],
 [3.2,1.85,5.85,4.65,0,2.57,0,34,4,.94],
 [4.05,2.16,4.57,4.96,0,2.07,0,34,6,.75],
 [4.87,1.25,2.30,4.05,0,1.36,.08,34,3,.78],
 [5.6,.55,1.41,3.08,0,1,.18,33,-3,.81],
 [6.35,-.22,.96,2.10,0,.75,.36,35,-6,.65],
 [7.24,-.14,.70,1.39,0,.56,.49,35,-3,.63],
 [7.62,.12,.72,1.33,.24,.753,.49,39,1,.54],
 [8.05,.24,.43,1.275,.367,.327,.56,41,6,.58],
 [8.45,.055,.224,1.19,0,.065,.615,43,4,.55],
 [8.93,0,.144,.65,0,.09,-.12,47,0,.52],
 [9.58,0,.144,-.82,0,.078,-2.28,49,-6,.43],
 [10.06,0,.37,-2.69,0,.12,-4.6,50,-10,.44],
 [10.65,0,.57,-5.55,0,.12,-7.58,51,8,.42],
 [11.25,0,.76,-8.55,0,.15,-10.8,49,12,.35],
 [11.85,0,1.45,-10.43,0,.18,-13.52,46,-6,.46],
 [12.55,.55,3.83,-11.5,0,.39,-15.55,43,-10,.5],
 [13.3,.71,5.19,-12.76,0,.42,-16,40,-4,.65],
 [14,.69,5.59,-13.24,0,.42,-16,39,-2,.72]
])
const portrait=track([
 [0,-.98,5.43,2.33,0,2.59,0,54,-6,.94],
 [1.6,.10,6.35,2.91,0,2.6,0,56,1,.95],
 [3.2,1.62,6.45,3.87,0,2.53,0,57,6,.88],
 [4.05,1.86,4.96,4.44,0,1.95,0,57,7,.70],
 [4.87,1.08,2.43,4.25,0,1.36,.06,55,3,.7],
 [5.6,.36,1.54,3.37,0,1.08,.10,56,-3,.78],
 [6.35,-.29,1.02,2.23,0,.78,.32,59,-5,.71],
 [7.24,-.085,.73,1.48,0,.56,.49,60,-2,.58],
 [7.62,.13,.74,1.44,.24,.74,.49,61,0,.53],
 [8.05,.24,.43,1.34,.355,.33,.57,64,4,.52],
 [8.45,.046,.24,1.245,0,.075,.61,66,3,.49],
 [8.93,0,.15,.715,0,.085,-.1,68,0,.42],
 [9.58,0,.156,-.68,0,.072,-2.25,71,-4,.41],
 [10.06,0,.46,-2.51,0,.085,-4.52,72,-6,.36],
 [10.65,0,.76,-5.35,0,.086,-7.54,72,5,.35],
 [11.25,0,.97,-8.31,0,.10,-10.75,69,7,.34],
 [11.85,0,1.92,-10.30,0,.20,-13.5,67,-4,.45],
 [12.55,.24,4.75,-11.71,0,.38,-15.57,65,-6,.51],
 [13.3,.54,6.61,-12.65,0,.43,-16,64,-4,.69],
 [14,.62,7.15,-12.95,0,.43,-16,63,-2,.77]
])
const signal=track([[0,0],[8.45,0],[8.93,.66],[9.58,2.62],[10.06,4.72],[10.65,7.68],[11.25,10.82],[11.85,13.38],[12.25,14.89],[12.72,15.91],[12.98,16.66],[14,16.66]])
export function opening(renderer,scene,mobile){
 const target=new T.Vector3()
 const studio=buildStudio(renderer,scene,mobile),keys=buildKeyboard(scene),actuate=buildSwitch(scene),board=buildBoard(scene)
 return function(camera,u,clock,s) {
  const t=u*14
  const m=1-smooth(camera.aspect,.62,1.48),W=desktop(t)
  const [x,y,z,tx,ty,tz,fov,roll,iris]=portrait(t).map((v,i)=>mix(W[i],v,m))
  const chase=smooth(t,8.65,9.55)
  camera.position.set(x+chase*mix(lane(z),lane(-16),smooth(t,11.45,12.75)),y,z)
  target.set(tx+chase*lane(tz),ty,tz)
  camera.lookAt(target)
  camera.rotateZ(roll*Math.PI/180)
  camera.fov=fov+Math.max(0,.5625-camera.aspect)*70
  camera.updateProjectionMatrix()
  const press=Math.min(1,s.force+.75*smooth(t,5.6,7.24)+.25*smooth(t,7.15,7.25))
  const [head]=signal(t)
  keys(t,press,smooth(t,3.08,5.48))
  actuate(t,press,smooth(t,4.54,6.34),t<=8.45?(t-7.25)/1.2:0)
  board(t,head,smooth(t,8.33,8.56))
  studio(t,head,lane(.66-head),.66-head,clock)
  return camera.position.distanceTo(target)
 }
}
