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
let engine,position=0,current=0,journey=null,pending=0,loading=false,unlocked=false,muted=false
let time=0,held=null,shut=false,link=false,spin=0,rpm=33,needle=true,velocity=0,split=.68
let seed=0,clicks=0,selected=-1,wireStart=-1,preselected=false,clock=0,hotUntil=0,mouseX=0,mouseY=0
let activeDrag=null,pointers=new Map(),pinch=null,pixels=touch?775000:1480000,frames=0,frameMs=0
let stageVoice=0,delay=0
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
const actAt=p=>Math.min(5,Math.floor(p))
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
   b.onpointerdown=e=>{unlock();e.preventDefault();wireStart=i;preselected=true;b.setPointerCapture(e.pointerId);clickNoise('node')}
   b.onpointermove=e=>{if(wireStart===i&&b.hasPointerCapture(e.pointerId))drawWire(e.clientX,e.clientY)}
   b.onpointerup=e=>{
    if(wireStart<0)return
    const pt=socket(1-wireStart)
    if(Math.hypot(pt.x-e.clientX,pt.y-e.clientY)<54)connect()
    else {wireStart=-1;s.wire=null}
   }
   b.onpointercancel=()=>{wireStart=-1;s.wire=null}
   b.onclick=e=>{if(!e.detail||!preselected)connect();preselected=false}
   pins.append(b)
  }
 }
}
function socket(i){
 const shot=engine.cache[4].shot
 return engine.project(i?shot.destination:shot.source)
}
function drawWire(x,y){
 s.wire={from:wireStart,x:x/innerWidth*2-1,y:1-y/innerHeight*2}
}
function updatePins(){
 if(!pins.children.length || journey || loading || panel.open)return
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
 $('link').textContent=link?'Disconnect':'Connect nodes'
 $('guide').textContent=link?'Signal received':'Drag one socket to the other'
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
function tools(){
 const tool=(id,label,held=false)=>'<button id="'+id+'" class="tool'+(held?' press':'')+'">'+label+'</button>'
 const hint=label=>'<small id="guide">'+label+'</small>'
 action.innerHTML=[
  tool('press',touch?'Press and hold the key':'Hold <kbd>R</kbd> to engage',true),
  '<label class="tool">Separate layers<input id="split" type="range" min="0" max="100" aria-label="Separate keyboard layers" value="'+Math.round(split*100)+'"><strong id="degree">'+Math.round(split*100)+'%</strong></label>'+hint('Type or tap a key'),
  '<div class="cluster"><button class="state" id="pause">'+(needle?'Lift needle':'Drop needle')+'</button><button id="rpm">'+(rpm===33?'33⅓':'45')+' RPM</button></div>'+hint('Drag the record'),
  tool('shutter','Hold the shutter open',true)+hint('Drag to spin the globe'),
  tool('listen','Play the voice')+hint('Kokoro  /  06 sec'),
  tool('link',link?'Disconnect':'Connect nodes')+hint(link?'Signal received':'Drag one socket to the other'),
  tool('reveal','Lift the keycap'),
  '<div class="cluster"><button aria-label="Zoom out" id="less">−</button><button id="reset">Reset view</button><button aria-label="Zoom in" id="more">+</button></div>'+hint(touch?'Drag to orbit  /  Pinch to zoom':'Drag to orbit  /  Scroll to zoom')
 ][current]
 if($('press'))bindHold($('press'),'key')
 if($('shutter'))bindHold($('shutter'),'shutter')
 if($('split'))$('split').oninput=e=>{split=+e.target.value/100;$('degree').textContent=Math.round(split*100)+'%';if(time>hotUntil){clickNoise('lift',.13);hotUntil=time+.13}}
 if($('pause')){
  $('pause').onclick=()=>{needle=!needle;$('pause').textContent=needle?'Lift needle':'Drop needle';clickNoise('click')}
  $('rpm').onclick=()=>{rpm=rpm===33?45:33;$('rpm').textContent=(rpm===33?'33⅓':'45')+' RPM';clickNoise('key',.5)}
 }
 if($('listen'))$('listen').onclick=listen
 if($('link'))$('link').onclick=connect
 if($('reveal'))$('reveal').onclick=()=>go(7)
 if($('reset')){
  $('reset').onclick=()=>{yaw=0;pitch=0;distance=1}
  $('less').onclick=()=>distance=clamp(distance+.12,.6,1.3)
  $('more').onclick=()=>distance=clamp(distance-.12,.6,1.3)
 }
}
function present(i){
 current=i;body.dataset.chapter=i
 if(window.location.hash || i)try{history.replaceState(null,'','#'+routes[i])}catch{}
 const ch=chapters[i]
 $('words').firstElementChild.textContent=ch.kicker
 $('words').lastElementChild.innerHTML=ch.headline
 if(!reduced)$('words').animate([{opacity:0,transform:'translateY(11px)',filter:'blur(8px)'},{opacity:1,transform:'translateY(0)',filter:'blur(0)'}],{duration:710,easing:'cubic-bezier(.2,.6,.25,1)'})
 $('case').hidden=i===0||i>=6
 $('caption').textContent=''
 $('story').hidden=i===7
 $('ordinal').textContent='Act '+ch.act
 $('where').textContent=ch.title
 $('back').hidden=i===0
 $('next').firstElementChild.textContent=i===7?'About':i===6?'Explore':i===0?'Enter':'Next'
 document.querySelectorAll('[data-scene]').forEach((b,j)=>b.setAttribute('aria-current',String(i===j)))
 tools();makePins()
 if(i===7){yaw=0;pitch=0;distance=1}
 if(i===1)clicks=0
 body.classList.remove('moving')
}
let yaw=0,pitch=0,distance=1
function moving(){return !!journey||loading}
function endSpeech(){narration.pause();narration.currentTime=0}
function settle(i){
 journey=null;loading=false
 intro.pause();position=chapters[i].p
 present(i);hotUntil=time+.3
 const following=actAt(chapters[Math.min(7,i+1)].p)
 if(!engine.cache[following])setTimeout(()=>engine?.prepare(following).catch(console.warn),240)
}
async function go(i,direct=false,detail=-1){
 if(!engine||i<0||i>=chapters.length)return
 if(navigator.userActivation?.hasBeenActive)unlock();releaseHold(true)
 if(i===current&&!moving()&&detail===-1)return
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
 const enter=current===0&&i===1
 const span=enter?16.75:i===0?5:Math.abs(p-from)<.42?2.9:Math.abs(p-from)<.5?3.2:5.2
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
   position=clamp(z/14);j.elapsed=z
   return
  }
  const k=clamp((j.elapsed-13.5)/(j.span-13.5))
  position=13.5/14+(j.p-13.5/14)*ease(k)+.23*k*(1-k)*(1-k)
 }else if(j.i===0){
  position=j.from*(1-ease(clamp(j.elapsed/j.span)))
 }else{
  const k=clamp(j.elapsed/j.span)
  position=j.from+(j.p-j.from)*ease(k)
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
function type(code){
 pressed[code]=time+.15
 clicks++;clickNoise('key',.7)
 $('guide').textContent=code.replace(/^(Key|Digit)/,'')+'  /  '+clicks+' stroke'+(clicks>1?'s':'')
}
function pick(x,y){
 if(current===1){
  let best=Infinity,key
  for(const k of engine.cache[1].shot.keys){
   const pt=engine.project(k.position),dist=Math.hypot(pt.x-x,pt.y-y)
   if(dist<best){key=k.code;best=dist}
  }
  if(best<Math.max(innerWidth*.05,34))type(key)
 }else if(current===4)listen()
 else if(current===6)go(7)
 else if(current===7){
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
  if(e.pointerType==='mouse'&&!index.open&&!panel.open){mouseX=e.clientX/innerWidth*2-1;mouseY=e.clientY/innerHeight*2-1}
 })
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onpointerdown=e=>{
  if(e.button!==0||moving())return
  document.activeElement?.blur()
  pointers.set(e.pointerId,e);canvas.setPointerCapture(e.pointerId)
  if(pointers.size===2&&current===7){const [a,b]=pointers.values();pinch={d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),orig:distance};return}
  activeDrag={x:e.clientX,y:e.clientY,px:e.clientX,py:e.clientY,prev:e.timeStamp,d:0}
  if(!current)press('key')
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
  if(moving())return
  if(current===0&&g.d>18)releaseHold(true)
  if(current===2&&g.d>4){
   const cx=innerWidth*(innerWidth/innerHeight>1.2?.64:.5),cy=innerHeight*.50
   const a=e.clientX-cx,b=(e.clientY-cy)*1.9
   let rad=clamp((b*dx-a*dy*1.9)/Math.max(2000,a*a+b*b),-.65,.65)
   if(Math.abs(rad)<.002)rad=dx*.009
   s.disc+=rad;velocity=clamp(rad*1000/dt,-15,15)
   if(!s.dragging)clickNoise('scratch',.6);s.dragging=true
  }
  if(current===3){s.spin+=dx*.007;spin=clamp(dx*6/dt,-5,5)}
  if(current===7){yaw-=dx*.006;pitch=clamp(pitch+dy*.004,-.33,.5)}
 }
 function finish(e,cancel=false){
  pointers.delete(e.pointerId)
  if(pinch){pinch=null;activeDrag=null;return}
  const g=activeDrag;activeDrag=null;s.dragging=false
  if(!g||moving())return
  releaseHold(cancel)
  if(cancel||moving())return
  const dy=e.clientY-g.y
  if(g.d<12&&current!==0)pick(e.clientX,e.clientY)
  else if(current!==7&&current!==2&&Math.abs(dy)>64&&Math.abs(dy)>1.35*Math.abs(e.clientX-g.x))advance(dy<0?1:-1)
 }
 canvas.onpointerup=e=>finish(e)
 canvas.onpointercancel=e=>finish(e,true)
 let accumulated=0,wheelAt=-1
 window.addEventListener('wheel',e=>{
  if(index.open||panel.open||e.ctrlKey)return
  e.preventDefault()
  if(journey&&!journey.enter&&journey.elapsed>.38){
   const intent=Math.sign(journey.p-journey.from)*Math.sign(e.deltaY)
   journey.rate=clamp((journey.rate??1)+intent*.26,.25,2.2)
  }
  if(moving()||held||time<hotUntil)return
  if(current===7){distance=clamp(distance+e.deltaY*.00085,.6,1.3);return}
  if(time-wheelAt>.2)accumulated=0
  accumulated+=e.deltaY*(e.deltaMode?25:1);wheelAt=time
  if(Math.abs(accumulated)>48){advance(Math.sign(accumulated));accumulated=0}
 },{passive:false})
 window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||index.open||panel.open||e.repeat)return
  if(e.target.tagName==='INPUT'&&e.code.startsWith('Arrow'))return
  if(e.target.tagName==='BUTTON'&&['Space','Enter'].includes(e.code))return
  if(e.key==='Escape'){if(moving())go(pending,true);else if(current)go(0,true);return}
  if(['ArrowDown','ArrowRight','PageDown'].includes(e.code)){e.preventDefault();advance(1);return}
  if(['ArrowUp','ArrowLeft','PageUp'].includes(e.code)){e.preventDefault();advance(-1);return}
  if(moving())return
  if(current===1&&engine.cache[1].shot.keys.some(k=>k.code===e.code)){e.preventDefault();type(e.code);return}
  if(!current&&e.code==='KeyR')press('key')
  if(e.code==='KeyM')toggleSound()
  if(e.code==='Space'){
   e.preventDefault()
   if(!current)press('key')
   else if(current===2)$('pause').click()
   else if(current===3)press('shutter')
   else if(current===4)listen()
   else if(current===5)connect()
   else advance(1)
  }
 })
 window.addEventListener('keyup',e=>{
  if(e.code==='KeyR'||e.code==='Space')releaseHold()
  if(pressed[e.code])pressed[e.code]=Math.min(pressed[e.code],time+.055)
 })
 window.addEventListener('blur',()=>{releaseHold(true);activeDrag=null;s.dragging=false;pointers.clear();pinch=null})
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
 const actBefore=actAt(position)
 move(dt)
 const act=actAt(position),u=position-act
 if(act!==actBefore)clickNoise('transition',.45)
 if(!engine.cache[act])return
 const compression=held?.kind==='key' ? clamp(time-held.at)*.36 : journey?.enter ? .27*(1-clamp((position-.4)/.107)) : 0
 s.force=damp(s.force,compression,8,dt)
 s.mx=damp(s.mx,reduced?0:mouseX,4,dt);s.my=damp(s.my,reduced?0:mouseY,4,dt)
 s.split=damp(s.split,split,6,dt)
 for(const key of Object.keys(pressed)){
  const on=pressed[key]>time
  s.keys[key]=damp(s.keys[key]||0,on?1:0,29,dt)
  if(!on&&s.keys[key]<.002){delete s.keys[key];delete pressed[key]}
 }
 s.needle=damp(s.needle,needle && act===2 && u>.26?1:0,5.2,dt)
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
  const startRoute=routes.indexOf(location.hash.slice(1))
  register();resize();present(0);setVolume()
  window.addEventListener('hashchange',()=>{const n=routes.indexOf(location.hash.slice(1));if(n>=0){panel.close();index.close();go(n,true)}})
  await document.fonts.ready
  engine.show(0,0,s)
  body.classList.add('ready')
  clock=performance.now();requestAnimationFrame(tick)
  if(startRoute>0)go(startRoute,true)
  setTimeout(()=>engine?.prepare(1).catch(console.warn),700)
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
