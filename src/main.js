import {makeEngine,initial,clamp} from './engine.js'
import {makeSound} from './sound.js'
import {items,chapters,email,gh,linkedin,voiceText,bio} from './content.js'
import speech from './envelope.json'

const $=id=>document.getElementById(id), body=document.body
const canvas=$('stage'), narration=$('voice'), intro=$('intro'), index=$('index'), panel=$('detail')
const sound=makeSound(), s=initial(), reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
s.still=reduced
const touch=matchMedia('(pointer:coarse)').matches
const ease=a=>a*a*(3-2*a), damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt))
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const two=n=>String(n).padStart(2,'0')
const routes=['key','cadence','vinyldeck','kinema','voxa','sketchsql','reveal','city']
let engine,position=0,targetPos=0,current=0,journey=null,pending=0,loading=false,unlocked=false,muted=false
let time=0,held=null,shut=false,link=false,spin=0,rpm=33,needle=true,customPress=true,velocity=0,split=.68
let seed=0,clicks=0,selected=-1,wireStart=-1,preselected=false,clock=0,hotUntil=0,mouseX=0,mouseY=0
let activeDrag=null,dragNode=null,pointers=new Map(),pinch=null,pixels=touch?775000:1480000,frames=0,frameMs=0
let stageVoice=0,delay=0,lastScrubCuePos=0,vinylGuideUpdated=false
const pressed={},pins=$('pins'),action=$('actions')
const linkOut=(url,title)=>'<a href="'+url+'" target="_blank" rel="noopener noreferrer">'+title+' <span>↗</span></a>'
const resume='<a href="./Rudraksh-Kapoor.pdf" target="_blank" rel="noopener">Résumé <span>↓</span></a>'
const contact='<div class="links"><a href="mailto:'+email+'">Email ↗</a>'+linkOut(gh,'GitHub')+linkOut(linkedin,'LinkedIn')+resume+'</div>'
function unlock(){
 if(!unlocked){try{sound.unlock();unlocked=true}catch{muted=true;setVolume()}}
}
function setVolume(){
 const silent=muted||document.hidden||index.open
 sound.setMuted(silent)
 intro.muted=narration.muted=silent
 $('sound').setAttribute('aria-pressed',String(!muted))
 $('sound').lastElementChild.textContent=muted?'Sound off':'Sound on'
 $('sound').setAttribute('aria-label',muted?'Enable sound':'Mute sound')
}
function toggleSound(){muted=!muted;unlock();setVolume()}
function clickNoise(n='click',f=1){if(!muted)sound.cue(n,f)}
const actAt=p=>Math.min(5,Math.max(0,Math.floor(p)))
function chapterAt(p){
 if(p<0.86)return 0
 if(p<2.05)return 1
 if(p<3.05)return 2
 if(p<3.96)return 3
 if(p<4.565)return 4
 if(p<5.15)return 5
 if(p<5.88)return 6
 return 7
}
function preloadAround(p){
 if(!engine)return
 const a=actAt(p)
 for(const idx of [a,a+1,a-1]){
  if(idx>=1&&idx<=5&&!engine.cache[idx])engine.prepare(idx).catch(console.warn)
 }
}
function cancelJourneyForScroll(){
 if(!journey&&!loading)return
 ++seed
 journey=null;loading=false
 intro.pause()
 targetPos=position
 body.classList.remove('moving')
 const chIdx=chapterAt(position)
 if(chIdx!==current)present(chIdx,true)
 else{
  $('next').firstElementChild.textContent=current===7?'About':current===6?'Explore':current===0?'Enter':'Next'
  $('back').hidden=current===0
 }
}
function indexContent(){
 $('directory').innerHTML='<div><div class="identity">Rudraksh<br><em>Kapoor</em></div><p>'+bio+'</p>'+contact+'<button class="under explore" id="walk">Explore the city <span>→</span></button></div><div>'+items.map((item,i)=>'<button class="line" data-item="'+i+'"><span class="seq">'+two(i+1)+'</span><strong>'+(i===7?'About & contact':item.name)+'</strong><small>'+(i===7?'Résumé & links':i>=5?item.role:item.tag)+'</small><b>↗</b></button>').join('')+'</div>'
 $('walk').onclick=()=>{index.close();go(7,true)}
 $('directory').querySelectorAll('[data-item]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.item);if(engine){index.close();go(i<5?i+1:7,true,i)}else details(i)})
 $('menu').onclick=()=>{unlock();releaseHold(true);index.showModal();setVolume()}
 for(const d of [index,panel]){
  d.querySelector('[data-dismiss]').onclick=()=>d.close()
  d.onclick=e=>{if(e.target===d && (e.clientX>d.getBoundingClientRect().right||e.clientY<d.getBoundingClientRect().top))d.close()}
 }
 index.onclose=setVolume
 panel.onclose=()=>{selected=-1;clickNoise('release',.4)}
 $('rail').innerHTML=chapters.map((ch,i)=>'<button aria-label="'+ch.title+'" title="'+ch.title+'" data-scene="'+i+'"></button>').join('')
 document.querySelectorAll('[data-scene]').forEach(b=>b.onclick=()=>go(Number(b.dataset.scene),true))
}
function details(i){
 const x=items[i],project=i<5
 selected=i
 $('section').textContent=(project?'Selected work':i===7?'About':'Experience')+'   /   '+two(i+1)
 $('page').innerHTML='<h3>'+x.name+'</h3><div class="stamp">'+x.tag+'</div><p class="lead">'+x.intro+'</p><p>'+x.text+'</p><p>'+x.detail+'</p><div class="stack">'+x.stack+'</div>'+
 (project?'<div class="links">'+(x.url?linkOut(x.url,'Visit project'):'')+linkOut(gh+'/'+x.repo,'Source code')+(x.release?linkOut(x.release,'Releases'):'')+'</div>':i===7?'<p><a href="mailto:'+email+'">'+email+'</a></p>'+contact:'<div class="links">'+resume+linkOut(linkedin,'LinkedIn')+'</div>')+
 (project?'<button class="under inScene" id="try">'+(current===7?'Enter '+x.name:'Back to '+x.name)+' →</button>':'')
 if($('try'))$('try').onclick=()=>{panel.close();if(current===7)go(i+1,true)}
 panel.showModal();panel.scrollTop=0
 clickNoise('zoom',.6)
}
function tour(i){s.selected=i;details(i)}
function makePins(){
 pins.replaceChildren();s.wire=null;wireStart=-1;preselected=false
 if(current===7){
  items.forEach((item,i)=>{
   const b=document.createElement('button')
   b.textContent=i===7?'About':item.name
   b.setAttribute('aria-label',i===7?'About and contact':item.name)
   b.onclick=()=>tour(i);pins.append(b)
  })
 }else if(current===5&&!link){
  for(let i=0;i<2;i++){
   const b=document.createElement('button')
   b.className='socket';b.setAttribute('aria-label',i?'Destination socket':'Source socket')
   b.onpointerdown=e=>{unlock();e.preventDefault();e.stopPropagation();wireStart=i;preselected=true;b.setPointerCapture(e.pointerId);clickNoise('node')}
   b.onpointermove=e=>{if(wireStart===i&&b.hasPointerCapture(e.pointerId))drawWire(e.clientX,e.clientY)}
   b.onpointerup=e=>{
    if(wireStart<0)return
    const pt=socket(1-wireStart)
    if(Math.hypot(pt.x-e.clientX,pt.y-e.clientY)<58)connect()
    else {wireStart=-1;s.wire=null}
   }
   b.onpointercancel=()=>{wireStart=-1;s.wire=null}
   b.onclick=e=>{if(!e.detail||!preselected)connect();preselected=false}
   pins.append(b)
  }
 }
}
function socket(i){
 const shot=engine.cache[4]?.shot
 if(!shot)return {x:-999,y:-999,visible:false}
 return engine.project(i?shot.destination:shot.source)
}
function drawWire(x,y){
 s.wire={from:wireStart,x:x/innerWidth*2-1,y:1-y/innerHeight*2}
}
function updatePins(){
 if(!pins.children.length || journey || loading || panel.open)return
 if(current===7 && !engine.cache[5])return
 if(current===5 && !engine.cache[4])return
 const pinWidth=innerWidth<740?89:119
 const used=[]
 for(const [i,b] of [...pins.children].entries()){
  const p=current===7?engine.project(engine.cache[5].shot.anchors[i]):socket(i)
  const width=b.offsetWidth||pinWidth
  const x=clamp(p.x,width/2+4,innerWidth-width/2-4)
  let y=p.y-(current===7?11:0)
  if(current===7){
   const rootY=y
   for(const correction of [0,-34,34,-68,68,-102,102]){
    y=rootY+correction
    if(used.every(q=>Math.abs(q.x-x)>(width+q.width)/2+4||Math.abs(q.y-y)>32))break
   }
   b.style.setProperty('--line',Math.max(4,p.y-y+6)+'px')
   used.push({x,y,width})
  }
  b.hidden=!p.visible||p.x<0||p.x>innerWidth||y<58||y>innerHeight-77
  b.style.left=x+'px';b.style.top=y+'px'
 }
}
function connect(){
 link=!link;clickNoise(link?'connect':'release');makePins()
 if($('link'))$('link').textContent=link?'Disconnect':'Connect nodes'
 if($('guide'))$('guide').textContent=link?'Signal received  /  Drag nodes to rearrange':'Drag nodes to rearrange  /  Drag sockets to connect'
}
function listen(){
 if(!narration.paused){narration.pause();return}
 if(muted)toggleSound()
 narration.currentTime=0;narration.play().catch(()=>{})
}
function voiceLabel(){
 if(current!==4||!$('listen'))return
 $('listen').textContent=narration.paused?'Play the voice':'Stop voice'
 $('caption').textContent=narration.paused?'':'“'+voiceText+'”'
}
narration.onplay=narration.onpause=voiceLabel
function vinylGuideText(){
 const info=engine?.cache[2]?.shot?.pressingInfo
 if(!customPress)return 'Classic audiophile black  /  Drag the record'
 if(info)return 'Pressed in '+info.ms+' ms  ·  '+info.name+'  /  Drag the record'
 return 'Midnight Pacific Drive  ·  Custom vinyl  /  Drag the record'
}
function tools(){
 const tool=(id,label,held=false)=>'<button id="'+id+'" class="tool'+(held?' press':'')+'">'+label+'</button>'
 const hint=label=>'<small id="guide">'+label+'</small>'
 vinylGuideUpdated=false
 action.innerHTML=[
  tool('press',touch?'Press and hold the key':'Hold <kbd>R</kbd> to engage',true)+hint('Or scroll smoothly to enter'),
  '<label class="tool">Separate layers<input id="split" type="range" min="0" max="100" aria-label="Separate keyboard layers" value="'+Math.round(split*100)+'"><strong id="degree">'+Math.round(split*100)+'%</strong></label>'+hint('WOB Rainy 75 · Kailh Cocoa  /  Type or tap a key'),
  '<div class="cluster"><button class="state" id="pause">'+(needle?'Lift needle':'Drop needle')+'</button><button id="rpm">'+(rpm===33?'33⅓':'45')+' RPM</button><button id="wax">'+(customPress?'Custom wax':'Classic black')+'</button></div>'+hint(vinylGuideText()),
  tool('shutter','Hold the shutter open',true)+hint('Drag to spin the globe'),
  tool('listen','Play the voice')+hint('Kokoro  /  06 sec'),
  '<div class="cluster"><button class="state" id="link">'+(link?'Disconnect':'Connect nodes')+'</button><button id="resetNodes">Reset layout</button></div>'+hint(link?'Signal received  /  Drag nodes to rearrange':'Drag nodes to rearrange  /  Drag sockets to connect'),
  tool('reveal','Lift the keycap'),
  '<div class="cluster"><button aria-label="Zoom out" id="less">−</button><button id="reset">Reset view</button><button aria-label="Zoom in" id="more">+</button></div>'+hint(touch?'Drag to orbit  /  Pinch to zoom':'Drag to orbit  /  Scroll to zoom')
 ][current]
 if($('press'))bindHold($('press'),'key')
 if($('shutter'))bindHold($('shutter'),'shutter')
 if($('split'))$('split').oninput=e=>{split=+e.target.value/100;$('degree').textContent=Math.round(split*100)+'%';if(time>hotUntil){clickNoise('lift',.13);hotUntil=time+.13}}
 if($('pause')){
  $('pause').onclick=()=>{needle=!needle;$('pause').textContent=needle?'Lift needle':'Drop needle';clickNoise('click')}
  $('rpm').onclick=()=>{rpm=rpm===33?45:33;$('rpm').textContent=(rpm===33?'33⅓':'45')+' RPM';clickNoise('key',.5)}
  $('wax').onclick=()=>{
   customPress=!customPress
   $('wax').textContent=customPress?'Custom wax':'Classic black'
   if($('guide'))$('guide').textContent=vinylGuideText()
   clickNoise('lift',.42)
  }
 }
 if($('listen'))$('listen').onclick=listen
 if($('link'))$('link').onclick=connect
 if($('resetNodes'))$('resetNodes').onclick=()=>{
  engine.cache[4]?.shot?.resetNodes?.()
  clickNoise('release',.5)
 }
 if($('reveal'))$('reveal').onclick=()=>go(7)
 if($('reset')){
  $('reset').onclick=()=>{yaw=0;pitch=0;distance=1}
  $('less').onclick=()=>distance=clamp(distance+.12,.6,1.3)
  $('more').onclick=()=>distance=clamp(distance-.12,.6,1.3)
 }
}
function present(i,fromScroll=false){
 const prev=current
 current=i;body.dataset.chapter=i
 if(prev===4&&i!==4)endSpeech()
 if(window.location.hash || i)try{history.replaceState(null,'','#'+routes[i])}catch{}
 const ch=chapters[i]
 $('words').firstElementChild.textContent=ch.kicker
 $('words').lastElementChild.innerHTML=ch.headline
 if(!reduced)$('words').animate([{opacity:0,transform:'translateY(11px)',filter:'blur(8px)'},{opacity:1,transform:'translateY(0)',filter:'blur(0)'}],{duration:fromScroll?420:710,easing:'cubic-bezier(.2,.6,.25,1)'})
 $('case').hidden=i===0||i>=6
 $('caption').textContent=''
 $('story').hidden=i===7
 $('ordinal').textContent='Act '+ch.act
 $('where').textContent=ch.title
 $('back').hidden=i===0
 $('next').firstElementChild.textContent=i===7?'About':i===6?'Explore':i===0?'Enter':'Next'
 document.querySelectorAll('[data-scene]').forEach((b,j)=>b.setAttribute('aria-current',String(i===j)))
 tools();makePins()
 if(i===7&&!fromScroll){yaw=0;pitch=0;distance=1}
 if(i===1&&!fromScroll)clicks=0
 body.classList.remove('moving')
}
let yaw=0,pitch=0,distance=1
function moving(){return !!journey||loading}
function endSpeech(){narration.pause();narration.currentTime=0}
function settle(i){
 journey=null;loading=false
 intro.pause();position=targetPos=chapters[i].p
 if(i===2)s.press=customPress?1:0
 present(i);hotUntil=time+.25
 preloadAround(position)
}
async function go(i,direct=false,detail=-1){
 if(!engine||i<0||i>=chapters.length)return
 if(navigator.userActivation?.hasBeenActive)unlock();releaseHold(true)
 if(i===current&&!moving()&&detail===-1&&Math.abs(position-chapters[i].p)<.03)return
 const token=++seed
 direct=direct||reduced||moving()||Math.abs(i-current)>1
 const p=chapters[i].p,from=position
 pending=i;loading=true;journey=null
 intro.pause();endSpeech()
 body.classList.add('moving')
 $('next').firstElementChild.textContent='Skip'
 $('back').hidden=false
 if(direct)$('mask').classList.add('on')
 await Promise.all([engine.prepare(actAt(p)),direct?sleep(reduced?10:250):Promise.resolve()])
 if(token!==seed)return
 if(direct){
  settle(i)
  if(detail>=0){if(i===7)tour(detail);else details(detail)}
  requestAnimationFrame(()=>requestAnimationFrame(()=>$('mask').classList.remove('on')))
  return
 }
 loading=false
 const enter=current===0&&i===1&&position<.18
 const span=enter?16.75:i===0?4.6:Math.abs(p-from)<.42?2.4:Math.abs(p-from)<.5?2.8:4.4
 journey={i,from,p,span,elapsed:0,enter}
 if(enter){
  intro.currentTime=0
  intro.play().catch(()=>{})
 }else clickNoise('transition',.72)
}
function move(dt){
 const j=journey
 if(!j)return
 j.elapsed+=dt*(j.rate??1)
 if(j.rate)j.rate=damp(j.rate,1,1.25,dt)
 if(j.enter){
  const z=(!intro.paused&&!intro.ended)?intro.currentTime:j.elapsed
  if(z<13.5 && j.elapsed<14.1){
   position=targetPos=clamp(z/14);j.elapsed=z
   return
  }
  const k=clamp((j.elapsed-13.5)/(j.span-13.5))
  position=targetPos=13.5/14+(j.p-13.5/14)*ease(k)+.23*k*(1-k)*(1-k)
 }else if(j.i===0){
  position=targetPos=j.from*(1-ease(clamp(j.elapsed/j.span)))
 }else{
  const k=clamp(j.elapsed/j.span)
  position=targetPos=j.from+(j.p-j.from)*ease(k)
 }
 if(j.elapsed>=j.span)settle(j.i)
}
function advance(dir){
 if(moving()){go(dir===1?pending:current,true);return}
 if(current===7&&dir===1){tour(7);return}
 go(current+dir)
}
function press(kind){
 if(moving()||held)return
 unlock();held={kind,at:time};shut=kind==='shutter';clickNoise(shut?'shutter':'key',.48)
}
function releaseHold(cancel=false){
 if(!held)return
 const short=time-held.at<.33,kind=held.kind
 held=null;shut=false;action.style.removeProperty('--hold')
 if(short&&!cancel){if(kind==='shutter'){s.shutter=1;clickNoise('shutter')}advance(1)}
 else if(!cancel)clickNoise('release',.35)
}
function bindHold(b,kind){
 b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);press(kind)}
 b.onpointerup=()=>releaseHold()
 b.onpointercancel=()=>releaseHold(true)
 b.oncontextmenu=e=>e.preventDefault()
 b.onclick=e=>{if(e.detail===0)advance(1)}
}
function keyPan(code){
 const keys=engine?.cache[1]?.shot?.keys
 if(!keys)return 0
 const found=keys.find(k=>k.code===code)
 return found?clamp(found.position.x/2.2,-1,1):0
}
function type(code){
 pressed[code]=time+.15
 clicks++
 if(!muted)sound.playKey(code,{panX:keyPan(code),split})
 if($('guide'))$('guide').textContent=code.replace(/^(Key|Digit)/,'')+'  /  '+clicks+' stroke'+(clicks>1?'s':'')+'  ·  Kailh Cocoa'
}
function hitNode(x,y){
 const mods=engine?.cache[4]?.shot?.modules
 if(!mods||current!==5)return null
 let best=Infinity,chosen=null
 const maxR=Math.max(innerWidth*.048,44)
 for(const m of mods){
  const wp=m.group.position
  const pt=engine.project(wp)
  if(!pt.visible)continue
  const d=Math.hypot(pt.x-x,pt.y-y)
  if(d<best&&d<maxR){best=d;chosen=m}
 }
 return chosen
}
function pick(x,y){
 if(current===1&&engine.cache[1]){
  let best=Infinity,key
  for(const k of engine.cache[1].shot.keys){
   const pt=engine.project(k.position),dist=Math.hypot(pt.x-x,pt.y-y)
   if(dist<best){key=k.code;best=dist}
  }
  if(best<Math.max(innerWidth*.05,34)){type(key);setTimeout(()=>{if(!muted)sound.playKeyUp(key,{panX:keyPan(key)})},75)}
 }else if(current===4)listen()
 else if(current===6)go(7)
 else if(current===7&&engine.cache[5]){
  let which=-1,r=Infinity
  engine.cache[5].shot.anchors.forEach((p,i)=>{
   const pt=engine.project(p),d=Math.hypot(pt.x-x,pt.y+innerHeight*.048-y)
   if(d<r){r=d;which=i}
  })
  if(r<Math.min(innerWidth,innerHeight)*.13)tour(which)
 }
}
function register(){
 $('case').onclick=()=>details(current-1)
 $('home').onclick=()=>go(0,true)
 $('next').onclick=()=>advance(1)
 $('back').onclick=()=>advance(-1)
 $('sound').onclick=toggleSound
 document.addEventListener('pointerdown',unlock,{capture:true})
 document.addEventListener('keydown',unlock,{capture:true})
 window.addEventListener('pointermove',e=>{
  if(e.pointerType==='mouse'&&!index.open&&!panel.open){
   mouseX=e.clientX/innerWidth*2-1;mouseY=e.clientY/innerHeight*2-1
   if(current===5&&!dragNode&&!moving()&&engine?.cache[4]){
    const h=hitNode(e.clientX,e.clientY)
    engine.cache[4].shot.setActiveNode?.(h?h.index:-1)
    canvas.style.cursor=h?'grab':''
   }else if(canvas.style.cursor&&!dragNode){
    canvas.style.cursor=''
   }
  }
 })
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onpointerdown=e=>{
  if(e.button!==0||moving())return
  document.activeElement?.blur()
  pointers.set(e.pointerId,e);canvas.setPointerCapture(e.pointerId)
  if(pointers.size===2&&current===7){const [a,b]=pointers.values();pinch={d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),orig:distance};return}
  activeDrag={x:e.clientX,y:e.clientY,px:e.clientX,py:e.clientY,prev:e.timeStamp,d:0,mode:null}
  if(current===5){
   const hit=hitNode(e.clientX,e.clientY)
   if(hit){
    const shot=engine.cache[4].shot
    const off=shot.getNodeOffset(hit.index)
    const camDist=Math.max(0.5,engine.camera.position.distanceTo(hit.group.position))
    const fovRad=(engine.camera.fov*Math.PI)/180
    const worldPerPx=(2*camDist*Math.tan(fovRad*0.5))/Math.max(1,innerHeight)
    dragNode={index:hit.index,origX:off.x,origY:off.y,startX:e.clientX,startY:e.clientY,worldPerPx}
    shot.setActiveNode?.(hit.index)
    canvas.style.cursor='grabbing'
    clickNoise('node',.55)
    return
   }
  }
  if(!current&&position<.18)press('key')
 }
 canvas.onpointermove=e=>{
  if(!activeDrag||!pointers.has(e.pointerId))return
  pointers.set(e.pointerId,e)
  if(pinch&&pointers.size===2){
   const [a,b]=pointers.values()
   distance=clamp(pinch.orig*pinch.d/Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)),.6,1.3)
   activeDrag.d=999;return
  }
  const g=activeDrag,dx=e.clientX-g.px,dy=e.clientY-g.py,dt=Math.max(8,e.timeStamp-g.prev)
  g.px=e.clientX;g.py=e.clientY;g.prev=e.timeStamp;g.d+=Math.abs(dx)+Math.abs(dy)
  if(dragNode){
   const shot=engine.cache[4]?.shot
   if(shot){
    const ndx=(e.clientX-dragNode.startX)*dragNode.worldPerPx
    const ndy=-(e.clientY-dragNode.startY)*dragNode.worldPerPx
    shot.setNodeOffset(dragNode.index,dragNode.origX+ndx,dragNode.origY+ndy)
   }
   return
  }
  if(moving())return
  if(current===0&&g.d>16)releaseHold(true)
  if(current===2&&g.d>4){
   const cx=innerWidth*(innerWidth/innerHeight>1.2?.64:.5),cy=innerHeight*.50
   const a=e.clientX-cx,b=(e.clientY-cy)*1.9
   let rad=clamp((b*dx-a*dy*1.9)/Math.max(2000,a*a+b*b),-.65,.65)
   if(Math.abs(rad)<.002)rad=dx*.009
   s.disc+=rad;velocity=clamp(rad*1000/dt,-15,15)
   if(!s.dragging)clickNoise('scratch',.6);s.dragging=true
   return
  }
  if(current===7){yaw-=dx*.006;pitch=clamp(pitch+dy*.004,-.33,.5);return}
  // Touch vertical scroll scrub (continuous, proportional to drag distance)
  if(touch&&!g.mode&&g.d>14){
   const adx=Math.abs(e.clientX-g.x),ady=Math.abs(e.clientY-g.y)
   if(ady>adx*1.25&&current!==2&&current!==7)g.mode='scroll'
   else g.mode='interact'
  }
  if(g.mode==='scroll'){
   cancelJourneyForScroll()
   targetPos=clamp(targetPos-dy*.0022,0,6)
   preloadAround(targetPos)
   return
  }
  if(current===3){s.spin+=dx*.007;spin=clamp(dx*6/dt,-5,5)}
 }
 function finish(e,cancel=false){
  pointers.delete(e.pointerId)
  if(pinch){pinch=null;activeDrag=null;return}
  if(dragNode){
   engine?.cache[4]?.shot?.setActiveNode?.(-1)
   dragNode=null;canvas.style.cursor=''
   activeDrag=null
   if(!cancel)clickNoise('release',.32)
   return
  }
  const g=activeDrag;activeDrag=null;s.dragging=false
  if(!g||moving())return
  releaseHold(cancel)
  if(cancel||moving())return
  if(g.d<12&&current!==0)pick(e.clientX,e.clientY)
 }
 canvas.onpointerup=e=>finish(e)
 canvas.onpointercancel=e=>finish(e,true)
 window.addEventListener('wheel',e=>{
  if(index.open||panel.open||e.ctrlKey)return
  e.preventDefault()
  unlock()
  if(held)releaseHold(true)
  if(journey||loading)cancelJourneyForScroll()
  const px=e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?innerHeight:1)
  // At City (position ~6): zoom in/out, and scrolling up past default zoom smoothly glides back to Act VI Reveal!
  if(position>=5.985 && (px>0 || distance<0.992)){
   distance=clamp(distance+px*.00085,.6,1.3)
   return
  }
  const delta=clamp(px,-220,220)*.00072
  targetPos=clamp(targetPos+delta,0,6)
  preloadAround(targetPos)
 },{passive:false})
 window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||index.open||panel.open||e.repeat)return
  if(e.target.tagName==='INPUT'&&e.code.startsWith('Arrow'))return
  if(e.target.tagName==='BUTTON'&&['Space','Enter'].includes(e.code))return
  if(e.key==='Escape'){if(moving())go(pending,true);else if(current)go(0,true);return}
  if(['ArrowDown','ArrowRight','PageDown'].includes(e.code)){e.preventDefault();advance(1);return}
  if(['ArrowUp','ArrowLeft','PageUp'].includes(e.code)){e.preventDefault();advance(-1);return}
  if(moving())return
  if(current===1&&engine.cache[1]?.shot?.keys?.some(k=>k.code===e.code)){e.preventDefault();type(e.code);return}
  if(!current&&e.code==='KeyR')press('key')
  if(e.code==='KeyM')toggleSound()
  if(e.code==='Space'){
   e.preventDefault()
   if(!current)press('key')
   else if(current===2)$('pause')?.click()
   else if(current===3)press('shutter')
   else if(current===4)listen()
   else if(current===5)connect()
   else advance(1)
  }
 })
 window.addEventListener('keyup',e=>{
  if(e.code==='KeyR'||e.code==='Space')releaseHold()
  if(pressed[e.code]){
   pressed[e.code]=Math.min(pressed[e.code],time+.055)
   if(current===1&&!muted)sound.playKeyUp(e.code,{panX:keyPan(e.code)})
  }
 })
 window.addEventListener('blur',()=>{releaseHold(true);activeDrag=null;dragNode=null;s.dragging=false;pointers.clear();pinch=null})
 window.addEventListener('resize',()=>{if(engine)resize()})
 document.addEventListener('visibilitychange',()=>{
  setVolume();clock=performance.now()
  if(document.hidden){intro.pause();narration.pause()}
  else if(journey?.enter&&journey.elapsed<13.5)intro.play().catch(()=>{})
 })
}
function resize(){
 const scale=Math.min(devicePixelRatio,Math.sqrt(pixels/(innerWidth*innerHeight)))
 engine.resize(Math.round(innerWidth*scale),Math.round(innerHeight*scale))
 delay=12;frames=frameMs=0
}
function tick(now){
 const raw=now-clock;clock=now
 const dt=clamp(raw/1000,.0001,.09)
 requestAnimationFrame(tick)
 if(document.hidden||!engine)return
 if(index.open){if(journey?.enter)intro.pause();return}
 if(journey?.enter&&intro.paused&&intro.currentTime>0&&intro.currentTime<13.49&&!intro.ended&&!intro.error)intro.play().catch(()=>{})
 time+=dt
 if(held){
  const v=clamp((time-held.at)/(shut?1.18:1.05))
  action.style.setProperty('--hold',v*100+'%')
  if(v===1){releaseHold(true);advance(1)}
 }
 const prevPos=position
 const actBefore=actAt(position)
 if(journey){
  move(dt)
 }else if(!loading){
  let effTarget=targetPos
  const tgtAct=actAt(effTarget)
  if(!engine.cache[tgtAct]){
   preloadAround(effTarget)
   effTarget=effTarget>position?Math.min(effTarget,actBefore+0.992):Math.max(effTarget,actBefore+0.004)
  }
  position=damp(position,effTarget,reduced?40:7.8,dt)
  if(Math.abs(effTarget-position)<0.00018)position=effTarget
  const nextCh=chapterAt(position)
  if(nextCh!==current)present(nextCh,true)
  // Subtle tactile scrub cues when scrolling manually through Act 0 keycap press & spark
  if(position<1&&Math.abs(position-prevPos)>0.0005){
   if((prevPos<0.18&&position>=0.18)||(prevPos>0.18&&position<=0.18)){
    if(Math.abs(position-lastScrubCuePos)>0.06){clickNoise('key',.45);lastScrubCuePos=position}
   }else if(prevPos<0.42&&position>=0.42){
    if(Math.abs(position-lastScrubCuePos)>0.06){clickNoise('lift',.38);lastScrubCuePos=position}
   }
  }
 }
 const act=actAt(position),u=position-act
 if(act!==actBefore)clickNoise('transition',.38)
 $('rail')?.style.setProperty('--progress',(position/6*100).toFixed(2)+'%')
 if(!engine.cache[act])return
 const scrubForce=(!journey&&act===0&&position>0.015&&position<0.58)?0.28*Math.sin(clamp((position-0.015)/0.54)*Math.PI):0
 const compression=held?.kind==='key' ? clamp(time-held.at)*.36 : journey?.enter ? .27*(1-clamp((position-.4)/.107)) : scrubForce
 s.force=damp(s.force,compression,8,dt)
 s.mx=damp(s.mx,reduced?0:mouseX,4,dt);s.my=damp(s.my,reduced?0:mouseY,4,dt)
 s.split=damp(s.split,split,6,dt)
 for(const key of Object.keys(pressed)){
  const on=pressed[key]>time
  s.keys[key]=damp(s.keys[key]||0,on?1:0,29,dt)
  if(!on&&s.keys[key]<.002){delete s.keys[key];delete pressed[key]}
 }
 s.needle=damp(s.needle,needle && act===2 && u>.24?1:0,5.2,dt)
 const pressTarget=(customPress && act===2 && u>.18)?clamp((u-.18)/.26,0,1):0
 s.press=damp(s.press,pressTarget,3.8,dt)
 if(current===2&&!vinylGuideUpdated&&engine.cache[2]?.shot?.pressingInfo&&$('guide')){
  $('guide').textContent=vinylGuideText()
  vinylGuideUpdated=true
 }
 if(!s.dragging){
  velocity=damp(velocity,needle?-Math.PI*(rpm===33?33.333:45)/30:0,4.4,dt)
  s.disc+=velocity*dt
 }else velocity=damp(velocity,0,6,dt)
 s.speed=clamp(Math.abs(velocity)/3.49,0,2)
 s.spin+=(spin+(reduced?0:.094))*dt;spin=damp(spin,0,3.1,dt)
 s.shutter=damp(s.shutter,shut||act===3&&((journey&&pending===4)||u>.74)?1:.1,4,dt)
 s.connect=damp(s.connect,link?1:0,4,dt)
 s.speaking=damp(s.speaking,narration.paused?0:1,10,dt)
 s.yaw=damp(s.yaw,yaw,8,dt);s.pitch=damp(s.pitch,pitch,8,dt);s.distance=damp(s.distance,distance,8,dt)
 s.zoom=damp(s.zoom,selected!==-1&&current===7?1:0,4.3,dt)
 if(s.zoom<.001&&selected===-1)s.selected=-1
 s.reading=damp(s.reading,panel.open?1:0,6,dt)
 const level=sound.tick(dt,act,u,s)||0
 stageVoice=narration.paused?0:speech[Math.floor(narration.currentTime*40)]||0
 s.level=damp(s.level,Math.max(level,stageVoice),17,dt)
 engine.show(position,time,s)
 updatePins()
 if(delay>0)delay--
 else if(raw>0&&raw<170){
  frames++;frameMs+=raw
  if(frames>=50){
   if(frameMs/frames>33&&pixels>490000){pixels=Math.max(480000,pixels*.72);resize()}
   frames=frameMs=0
  }
 }
}
async function start(){
 indexContent()
 try{
  engine=makeEngine(canvas)
  window.__portfolio={
   get position(){return position},
   get targetPos(){return targetPos},
   get current(){return current},
   get press(){return s.press},
   get pressingInfo(){return engine?.cache[2]?.shot?.pressingInfo||null},
   get nodesMoved(){return engine?.cache[4]?.shot?.hasMovedNodes?.()||false},
   go:(i,d=true)=>go(i,d),
   setTarget:(p)=>{cancelJourneyForScroll();targetPos=clamp(p,0,6);preloadAround(targetPos)},
  }
  const startRoute=routes.indexOf(location.hash.slice(1))
  register();resize();present(0);setVolume()
  window.addEventListener('hashchange',()=>{const n=routes.indexOf(location.hash.slice(1));if(n>=0){panel.close();index.close();go(n,true)}})
  await document.fonts.ready
  engine.show(0,0,s)
  body.classList.add('ready')
  clock=performance.now();requestAnimationFrame(tick)
  if(startRoute>0)go(startRoute,true)
  setTimeout(()=>engine?.prepare(1).catch(console.warn),500)
  setTimeout(()=>engine?.prepare(2).catch(console.warn),1400)
  canvas.addEventListener('webglcontextlost',event=>{
   event.preventDefault();engine=null;intro.pause();narration.pause();sound.setMuted(true)
   if(panel.open)panel.close();body.classList.add('no3d');index.showModal();index.oncancel=e=>e.preventDefault()
  })
 }catch(error){
  console.error(error);engine=null
  body.classList.add('no3d','ready');index.showModal()
  index.oncancel=e=>e.preventDefault()
 }
}
start()
