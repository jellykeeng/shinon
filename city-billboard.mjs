import {createImageIndex} from './archive-image-index.mjs?v=94';

const stage=document.querySelector('[data-billboard]');
const archiveMain=stage.closest('main');
const loadingCover=document.querySelector('[data-archive-loader]');
const screen=stage.querySelector('[data-board-screen]');
const canvas=stage.querySelector('[data-city-stage]');
const walkTools=stage.querySelector('[data-walk-tools]');
const walkStart=stage.querySelector('[data-walk-start]');
const walkStop=stage.querySelector('[data-walk-stop]');
const walkHelp=stage.querySelector('[data-walk-help]');
const walkPad=stage.querySelector('[data-walk-pad]');
const aimAction=stage.querySelector('[data-aim-action]');
const movement=new Set(['KeyW','KeyA','KeyS','KeyD']);
const touchControls=matchMedia('(pointer:coarse)');
const picture=stage.querySelector('[data-board-picture]');
const selection=stage.querySelector('[data-selected]');
const count=stage.querySelector('[data-count]');
const status=stage.querySelector('[data-on-air]');
const closerButton=stage.querySelector('[data-look]');
const viewExit=stage.querySelector('[data-view-exit]');
const powerButton=stage.querySelector('[data-power]');
const indexButton=stage.querySelector('[data-console-key="index"]');
const keys=[...stage.querySelectorAll('[data-console-key]')];
const keyByName=new Map(keys.map(button=>[button.dataset.consoleKey,button]));
const submit=stage.querySelector('[data-send]');
const banks=[...stage.querySelectorAll('[data-bank]')];
const previous=stage.querySelector('[data-dial="-1"]');
const next=stage.querySelector('[data-dial="1"]');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const asset=path=>new URL(path,import.meta.url).href;

const records={
  images:[
    {id:'image-city',title:'Beyond the station',src:'assets/ps1/city.jpg?v=28',alt:'Megacity seen across the field.'},
    {id:'image-cctv',title:'Watch the roads',src:'assets/ps1/monitor.jpg?v=47',alt:'The nine CRTs on the third floor.'},
    {id:'image-signals',title:'Change the signals',src:'assets/ps1/console.jpg?v=27',alt:'Road keys and three signal buttons.'},
    {id:'image-relay',title:'Keep the connection',src:'assets/ps1/relay.jpg?v=27',alt:'The repair cabinet on the first floor.'}
  ].map(record=>({...record,category:'city',collection:'Station environments'})),
  shorts:[1,2,3].map(n=>({id:'short-'+n,title:'Short '+n})),
  gif:[{id:'gif-1',title:'Loop 01'}]
};
let bank='images',index=0,powered=true,scene,request=0,onAir=null,animationEnd=0;
let pointed=null,aimed='',walking=false,locked=false,drag=null,touchWalking=false;
let unlockingForInspection=false;
const held=new Map(),down=new Set(),touchMove=new Map();
const imageIndex=createImageIndex(stage.querySelector('[data-image-index]'),chooseImage);
imageIndex.setImages(records.images,true);

function buttonPress(button){
  scene?.press(button.dataset.consoleKey);
  button.classList.add('is-pressed');
  setTimeout(()=>button.classList.remove('is-pressed'),135);
}
function tune(){
  const list=records[bank];
  selection.textContent=list[index].title;
  count.textContent=(index+1)+' / '+list.length;
  for(const link of banks){
    if(link.dataset.bank===bank)link.setAttribute('aria-current','true');
    else link.removeAttribute('aria-current');
  }
  previous.disabled=next.disabled=list.length===1;
  const pending=powered&&list[index].id!==onAir;
  submit.disabled=!powered;
  submit.dataset.ready=String(pending);
  scene?.sync({title:selection.textContent,count:count.textContent,bank,powered,pending});
}
function step(direction){
  const total=records[bank].length;
  index=(index+direction+total)%total;
  tune();
  send({userInitiated:true});
}
function setBank(nextBank,{updateHash=true}={}){
  if(!Object.hasOwn(records,nextBank))return;
  if(nextBank!==bank){bank=nextBank;index=0;}
  if(updateHash&&location.hash!=='#'+bank)history.replaceState(history.state,'','#'+bank);
  tune();
}
function chooseImage(id){
  const selectedIndex=records.images.findIndex(image=>image.id===id);
  if(selectedIndex<0)return;
  setBank('images',{updateHash:false});
  index=selectedIndex;
  history.replaceState(history.state,'','#'+id);
  tune();
  send({userInitiated:true});
}
function showInspection(active){
  const restoreFocus=!active&&document.activeElement===viewExit;
  viewExit.hidden=!active;
  closerButton.setAttribute('aria-pressed',String(active));
  closerButton.textContent=active?'Step back':'Look at display';
  if(active){
    clearMovement();
    if(document.pointerLockElement===canvas){
      unlockingForInspection=true;
      document.exitPointerLock();
    }
    viewExit.focus({preventScroll:true});
  }else if(restoreFocus){
    (scene?stage:closerButton).focus({preventScroll:true});
  }
}
function inspectDisplay(){
  if(scene){
    scene.inspect();
    return;
  }
  showInspection(stage.classList.toggle('is-near'));
}
function returnFromDisplay(){
  if(scene)scene.endInspection();
  else{
    stage.classList.remove('is-near');
    showInspection(false);
  }
}

function setPower(nextPower){
  powered=nextPower;
  powerButton.setAttribute('aria-pressed',String(powered));
  screen.classList.toggle('is-powered-off',!powered);
  picture.inert=!powered;
  if(!powered){
    request++;
    clearTimeout(animationEnd);
    screen.classList.remove('is-tuning');
    picture.querySelector('video')?.pause();
  }
  status.textContent=powered?'Billboard on':'Billboard off';
  tune();
  if(powered&&records[bank][index].id!==onAir)send({userInitiated:true});
  else if(powered)signal();
}
function signal(){
  clearTimeout(animationEnd);
  screen.classList.remove('is-tuning');
  if(!reduced.matches){
    // Force the short sync motion to start again on repeated sends.
    void screen.offsetWidth;
    screen.classList.add('is-tuning');
    animationEnd=setTimeout(()=>screen.classList.remove('is-tuning'),285);
  }
  scene?.transmit();
}
function put(node,ticket,record,animate){
  if(ticket!==request||!powered)return false;
  picture.querySelector('video')?.pause();
  const previewFeed=!animate&&!reduced.matches&&picture.querySelector('[data-archive-feed]');
  picture.replaceChildren(node);
  if(previewFeed){
    picture.append(previewFeed);
    const fade=previewFeed.animate([{opacity:1},{opacity:0}],{duration:280,easing:'ease-out'});
    fade.finished.catch(()=>{}).then(()=>previewFeed.remove());
  }
  onAir=record.id;
  status.textContent=node.matches('.billboard-unavailable')?record.title+' unavailable':record.title+' on the billboard';
  tune();
  if(animate)signal();
  return true;
}
function unavailable(ticket,record,text){
  const note=document.createElement('span');
  note.className='billboard-unavailable';
  note.textContent=text;
  put(note,ticket,record,true);
}
async function playRecording(media,ticket,record){
  try{
    await media.play();
  }catch(error){
    if(ticket!==request||!picture.contains(media))return;
    if(error.name==='NotAllowedError'&&!media.muted){
      media.muted=true;
      try{await media.play();return;}catch{}
    }
    if(ticket===request&&picture.contains(media))status.textContent='Press play for '+record.title;
  }
}
function showRecord(record,kind,ticket,{userInitiated,animate}){
  if(ticket!==request||!powered)return;
  if(!record.src){unavailable(ticket,record,'No recording');return;}
  if(kind==='shorts'){
    const media=document.createElement('video');
    media.controls=true;
    media.playsInline=true;
    media.muted=!userInitiated;
    media.preload='metadata';
    media.setAttribute('aria-label',record.title);
    if(record.poster)media.poster=asset(record.poster);
    media.src=asset(record.src);
    media.addEventListener('error',()=>unavailable(ticket,record,'Recording unavailable'),{once:true});
    if(put(media,ticket,record,animate))playRecording(media,ticket,record);
    return;
  }
  const image=new Image();
  image.alt=record.alt||record.title;
  if(kind==='gif')image.className='is-loop';
  image.addEventListener('load',()=>put(image,ticket,record,animate),{once:true});
  image.addEventListener('error',()=>unavailable(ticket,record,'Record unavailable'),{once:true});
  image.src=asset(record.src);
}
function send({userInitiated=false,animate=true}={}){
  if(!powered)return;
  const kind=bank;
  const record=records[kind][index];
  const ticket=++request;
  const options={userInitiated,animate};
  if(record.src)showRecord(record,kind,ticket,options);
  else{
    status.textContent='Loading '+record.title;
    mediaReady.then(()=>showRecord(record,kind,ticket,options));
  }
}

for(const button of keys){
  const name=button.dataset.consoleKey;
  button.addEventListener('click',event=>{
    if(!canUse(button)){
      event.preventDefault();
      event.stopImmediatePropagation();
      if(scene&&!button.disabled)updateHelp('Move a little closer');
      return;
    }
    updateHelp();
    buttonPress(button);
  });
  const highlight=()=>{pointed=button;scene?.focus(name);};
  const removeHighlight=()=>{if(pointed===button){pointed=null;scene?.focus('');}};
  button.addEventListener('pointerdown',event=>{
    if(event.button!==0||!canUse(button))return;
    held.set(event.pointerId,name);
    scene?.hold(name,true);
  });
  button.addEventListener('pointerenter',highlight);
  button.addEventListener('focusin',highlight);
  button.addEventListener('pointerleave',()=>{if(!button.matches(':focus-visible'))removeHighlight();});
  button.addEventListener('focusout',removeHighlight);
}


function release(event){
  if(event.type==='blur'){
    for(const name of held.values())scene?.hold(name,false);
    held.clear();
    return;
  }
  const name=held.get(event.pointerId);
  held.delete(event.pointerId);
  if(name&&![...held.values()].includes(name))scene?.hold(name,false);
}
for(const event of ['pointerup','pointercancel','blur'])addEventListener(event,release);

for(const link of banks){
  link.addEventListener('click',event=>{
    event.preventDefault();
    setBank(link.dataset.bank);
    send({userInitiated:true});
  });
}
previous.addEventListener('click',()=>step(-1));
next.addEventListener('click',()=>step(1));
submit.addEventListener('click',()=>send({userInitiated:true}));
closerButton.addEventListener('click',inspectDisplay);
viewExit.addEventListener('click',returnFromDisplay);
powerButton.addEventListener('click',()=>setPower(!powered));
indexButton.addEventListener('click',()=>{
  if(!canUse(indexButton))return;
  clearMovement();
  imageIndex.open(bank==='images'?records.images[index].id:'');
  if(locked)document.exitPointerLock?.();
});

function applyHash({display=false}={}){
  const value=location.hash.slice(1);
  if(Object.hasOwn(records,value)){
    setBank(value,{updateHash:false});
    if(display&&bank!=='images')send({animate:false});
    return;
  }
  for(const [kind,list] of Object.entries(records)){
    const recordIndex=list.findIndex(item=>item.id===value);
    if(recordIndex===-1)continue;
    setBank(kind,{updateHash:false});
    index=recordIndex;
    tune();
    if(display)send({animate:false});
    return;
  }
}
addEventListener('hashchange',()=>applyHash({display:!archiveMain.inert}));
function inView(){
  const rect=stage.getBoundingClientRect();
  return rect.bottom>Math.min(innerHeight*.66,rect.height*.52);
}
function canUse(button){
  if(!button||button.disabled)return false;
  return !walking||!scene||scene.canPress(button.dataset.consoleKey);
}
function updateMovement(){
  const input=new Set([...down,...touchMove.values()]);
  const right=Number(input.has('KeyD'))-Number(input.has('KeyA'));
  const forward=Number(input.has('KeyW'))-Number(input.has('KeyS'));
  scene?.motion(right,forward);
}
function clearMovement(){
  down.clear();
  touchMove.clear();
  drag=null;
  canvas.classList.remove('is-dragging');
  updateMovement();
}
function updateAim(name){
  if(name===aimed)return;
  aimed=name;
  const control=keyByName.get(name);
  aimAction.hidden=!walking||!control||touchWalking;
  aimAction.textContent=control?'E  '+(control.getAttribute('aria-label')||control.textContent.trim()):'';
  scene?.focus(walking&&locked?name:pointed?.dataset.consoleKey||name);
}
function useAim(){
  const button=keyByName.get(scene?.aimedKey());
  if(button&&canUse(button))button.click();
  else if(walking)updateHelp('Aim at a key within reach');
}
function updateHelp(text=''){
  walkHelp.textContent=text;
  walkHelp.hidden=!text;
}
function enterWalk({capture=false,touch=touchControls.matches}={}){
  if(!scene)return;
  walking=true;
  touchWalking=touch;
  walkStart.hidden=true;
  walkStop.hidden=false;
  walkPad.hidden=!touchWalking;
  stage.classList.add('is-walking');
  stage.focus({preventScroll:true});
  stage.scrollIntoView({block:'start',behavior:'instant'});
  scene.aimMode(true);
  updateHelp();
  if(capture&&!touchWalking&&viewExit.hidden&&typeof canvas.requestPointerLock==='function'){
    try{
      const pending=canvas.requestPointerLock();
      pending?.catch(()=>updateHelp());
    }catch{updateHelp();}
  }
}
function exitWalk(restoreFocus=true){
  if(!walking)return;
  if(!viewExit.hidden)returnFromDisplay();
  walking=false;
  clearMovement();
  locked=false;
  stage.classList.remove('is-walking','is-locked');
  walkStart.hidden=false;
  walkStop.hidden=true;
  walkPad.hidden=true;
  aimAction.hidden=true;
  scene?.aimMode(false);
  scene?.focus('');
  if(document.pointerLockElement===canvas)document.exitPointerLock?.();
  updateHelp();
  if(restoreFocus)walkStart.focus({preventScroll:true});
}

walkStart.addEventListener('click',()=>enterWalk({capture:true}));
walkStop.addEventListener('click',()=>exitWalk());
document.addEventListener('pointerlockchange',()=>{
  const wasLocked=locked;
  const keptWalk=unlockingForInspection;
  unlockingForInspection=false;
  locked=document.pointerLockElement===canvas;
  if(locked&&!walking){document.exitPointerLock?.();return;}
  stage.classList.toggle('is-locked',locked);
  if(!locked&&wasLocked&&!keptWalk&&!imageIndex.active){exitWalk();return;}
  updateHelp();
});
document.addEventListener('pointerlockerror',()=>updateHelp());
document.addEventListener('mousemove',event=>{
  if(locked&&!unlockingForInspection)scene?.rotate(event.movementX,event.movementY);
},{passive:true});
canvas.addEventListener('click',()=>{if(locked)useAim();});

canvas.addEventListener('pointerdown',event=>{
  if(!walking||locked||event.button!==0||drag)return;
  drag={pointer:event.pointerId,x:event.clientX,y:event.clientY};
  canvas.setPointerCapture(event.pointerId);
  canvas.classList.add('is-dragging');
});
canvas.addEventListener('pointermove',event=>{
  if(drag?.pointer!==event.pointerId||locked)return;
  scene?.rotate(event.clientX-drag.x,event.clientY-drag.y);
  drag.x=event.clientX;
  drag.y=event.clientY;
});
for(const name of ['pointerup','pointercancel','lostpointercapture']){
  canvas.addEventListener(name,event=>{
    if(drag?.pointer!==event.pointerId)return;
    drag=null;
    canvas.classList.remove('is-dragging');
  });
}
for(const button of walkPad.querySelectorAll('[data-walk-key]')){
  button.addEventListener('pointerdown',event=>{
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    touchMove.set(event.pointerId,button.dataset.walkKey);
    updateMovement();
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture']){
    button.addEventListener(name,event=>{
      touchMove.delete(event.pointerId);
      updateMovement();
    });
  }
}
addEventListener('keydown',event=>{
  if(imageIndex.active)return;
  if(event.code==='Escape'){
    if(event.repeat)return;
    if(!viewExit.hidden){
      event.preventDefault();
      returnFromDisplay();
    }else if(walking)exitWalk();
    return;
  }
  if(archiveMain.inert||event.defaultPrevented||event.metaKey||event.ctrlKey||event.altKey||!inView())return;
  const active=document.activeElement;
  if(active?.matches('input,textarea,select,video')||active?.isContentEditable)return;
  if(!locked&&active!==document.body&&!stage.contains(active))return;
  const key=event.code||event.key;
  if(scene&&movement.has(key)){
    event.preventDefault();
    if(!walking)enterWalk();
    updateHelp();
    down.add(key);
    updateMovement();
  }else if(walking&&key.startsWith('Arrow')){
    event.preventDefault();
    scene.rotate(key==='ArrowLeft'?-17:key==='ArrowRight'?17:0,key==='ArrowUp'?-15:key==='ArrowDown'?15:0);
  }else if(walking&&key==='KeyE'&&!event.repeat){
    event.preventDefault();
    useAim();
  }else if(!walking&&['ArrowLeft','ArrowRight','KeyP','Digit1','Digit2','Digit3'].includes(key)){
    const control={ArrowLeft:previous,ArrowRight:next,KeyP:powerButton,Digit1:banks[0],Digit2:banks[1],Digit3:banks[2]}[key];
    if(canUse(control)){event.preventDefault();control.click();}
  }
});
addEventListener('keyup',event=>{if(down.delete(event.code))updateMovement();});
addEventListener('blur',clearMovement);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearMovement();});

applyHash();
tune();
const mediaReady=fetch(asset('portfolio-media.json?v=89'))
  .then(response=>{if(!response.ok)throw new Error('Archive manifest unavailable');return response.json();})
  .then(media=>{
    for(const [type,key] of [['shorts','shorts'],['gif','gifs']]){
      for(const item of media[key]||[]){
        const slot=records[type].find(record=>record.id===item.id);
        if(slot)Object.assign(slot,item);
        else if(type==='gif'&&item.id&&item.src)records.gif.push(item);
      }
    }
    tune();
    return true;
  }).catch(()=>false);
const imagesReady=fetch(asset('archive-images.json?v=100'))
  .then(response=>{
    if(!response.ok)throw new Error('Image archive unavailable');
    return response.json();
  })
  .then(images=>{
    const builtIns=new Map(records.images.map(record=>[record.id,record]));
    for(const image of images){
      if(builtIns.has(image.id))builtIns.get(image.id).thumb=image.thumb;
      else records.images.push(image);
    }
    tune();
  })
  .catch(()=>{})
  .finally(()=>imageIndex.setImages(records.images));

async function initializeRoom(){
  archiveMain.inert=true;
  const controller=new AbortController();
  let timer;
  const deadline=new Promise((resolve,reject)=>{
    timer=setTimeout(()=>reject(new Error('Archive room initialization timed out')),12000);
  });
  async function start(){
    const {mountBillboardScene}=await import('./billboard-scene.mjs?v=101');
    if(controller.signal.aborted)return;
    scene=await mountBillboardScene(stage,{
      reduced,signal:controller.signal,aimChanged:updateAim,inspectionChanged:showInspection,
      roomLost(){exitWalk(false);scene=null;showInspection(false);walkTools.hidden=true;}
    });
    tune();
    if(await scene.firstFrame)walkTools.hidden=false;
  }
  try{
    await Promise.race([start(),deadline]);
  }catch(error){
    controller.abort(error);
    stage.classList.remove('has-webgl');
  }finally{
    clearTimeout(timer);
    const feed=loadingCover.querySelector('[data-archive-feed]');
    const image=feed.querySelector('img');
    if(image.naturalWidth){
      image.alt='Aerial view of the city roads.';
      picture.replaceChildren(feed);
    }
    loadingCover.hidden=true;
    archiveMain.inert=false;
    archiveMain.removeAttribute('aria-busy');
    if(scene&&!walkTools.hidden)enterWalk();
    const openedHash=location.hash;
    const initialRecord=openedHash.startsWith('#image-')?imagesReady:mediaReady;
    initialRecord.then(()=>{
      if(request===0&&location.hash===openedHash)applyHash({display:true});
    });
  }
}
initializeRoom();
