import {createEntranceFilm} from './entrance-film.mjs?v=67';
import {inWatchRoom,windowExitEnd} from './station-camera.mjs?v=95';
import {createScrollStop,createTourScroll} from './station-scroll.mjs?v=108';
import {equipmentFrameAt,equipmentFrameRate,equipmentRanges} from './station-equipment-camera.mjs?v=95';
import {createSignalEntrance} from './signal-entry.mjs?v=81';
import {createStoryMotion,repairScrollStops,roomScrollProgress} from './story-motion.mjs?v=107';
import {createStationArchive} from './station-archive.mjs?v=93';
import {createStationRecords} from './station-records.mjs?v=93';
const $=selector=>document.querySelector(selector),$$=selector=>[...document.querySelectorAll(selector)];
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),base=new URL('./',import.meta.url),asset=path=>new URL(path,base).href;
if(/^#(?:short-\d+|image-(?:city|cctv|signals|relay)|gif-\d+)$/.test(location.hash)){
  location.replace(new URL('archive/'+location.hash,base));
}
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const fresh=()=>({watch:false,road:null,activeRoad:null,sent:false,signal:'red',fault:false,repaired:false,plugs:[false,false],clearUntil:0});
let state=fresh();try{const saved=JSON.parse(sessionStorage.getItem('shinon-ps1-state')||'null');if(saved&&Array.isArray(saved.plugs)&&saved.plugs.length===2)state={...fresh(),...saved,clearUntil:0};}catch{}
if(state.road===true)state.road='3-2';if(state.road===false)state.road=null;if(state.sent&&!state.activeRoad)state.activeRoad=state.road||'3-2';
const modelCanvas=$('#model-canvas');
const stillOnly=new URLSearchParams(location.search).get('view')==='still';
let model=null,sceneReady=!modelCanvas||stillOnly;
let faultTimer=0,drag=null,blockClick=0,audio=null,soundOn=false,poses=null;

fetch(asset('assets/ps1/poses.json?v=27')).then(response=>response.json()).then(value=>poses=value).catch(()=>{});
const plugs=[{point:[370,680],target:[520,370],anchor:[488,590]},{point:[885,720],target:[760,370],anchor:[800,590]}];
const announce=text=>{if($('#announce'))$('#announce').textContent=text;};
function persist(){try{sessionStorage.setItem('shinon-ps1-state',JSON.stringify({...state,clearUntil:0}));}catch{}}

// A small, deterministic paper field. No generated or stock scene images are used.
const grain=document.createElement('canvas');grain.width=grain.height=160;const gc=grain.getContext('2d'),pixels=gc.createImageData(160,160);let seed=1493;for(let i=0;i<pixels.data.length;i+=4){seed=(seed*1664525+1013904223)>>>0;pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=seed>>>24;pixels.data[i+3]=255;}gc.putImageData(pixels,0,0);$('.paper-grain').style.backgroundImage=`url(${grain.toDataURL()})`;

function openDialog(dialog){if(!dialog||dialog.open)return;dialog.showModal();if(!reduced.matches)dialog.animate([{opacity:0},{opacity:1}],{duration:260});}
const stationRecords=createStationRecords({reduced,sound});
for(const button of $$('[data-notes]'))button.addEventListener('click',()=>openDialog($('#notes-dialog')));
for(const button of $$('[data-close]'))button.addEventListener('click',()=>button.closest('dialog').close());
for(const dialog of $$('dialog'))dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();});

function sound(type='key'){
  if(!soundOn||!audio)return;
  const {context,master}=audio;
  if(type==='paper'){
    const now=context.currentTime;
    const brush=context.createBufferSource(),band=context.createBiquadFilter(),volume=context.createGain();
    brush.buffer=audio.textureNoise;
    band.type='bandpass';
    band.Q.value=.64;
    band.frequency.setValueAtTime(2300,now);
    band.frequency.exponentialRampToValueAtTime(1150,now+.24);
    for(const [time,level] of [[0,.001],[.032,3.5],[.077,.85],[.118,2.4],[.181,.7],[.26,.001]]){
      volume.gain.linearRampToValueAtTime(level,now+time);
    }
    brush.connect(band).connect(volume).connect(master);
    brush.onended=()=>{brush.disconnect();band.disconnect();volume.disconnect();};
    brush.start(now,Math.random()*1.2,.27);
    return;
  }
  const osc=context.createOscillator(),gain=context.createGain();osc.type='sine';const f=type==='call'?430:type==='fault'?125:type==='repair'?630:210;osc.frequency.setValueAtTime(f,context.currentTime);osc.frequency.exponentialRampToValueAtTime(f*.72,context.currentTime+.16);gain.gain.setValueAtTime(.07,context.currentTime);gain.gain.exponentialRampToValueAtTime(.001,context.currentTime+.17);osc.connect(gain);gain.connect(master);osc.start();osc.stop(context.currentTime+.18);
}
$('#sound')?.addEventListener('click',async()=>{
  if(!audio){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio){announce('Sound is unavailable. All interactions also have visible feedback.');return;}const context=new Audio(),master=context.createGain();master.gain.value=.25;master.connect(context.destination);const buffer=context.createBuffer(1,context.sampleRate*2,context.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.025;const noise=context.createBufferSource(),filter=context.createBiquadFilter(),ambient=context.createGain();noise.buffer=buffer;noise.loop=true;filter.type='bandpass';filter.frequency.value=250;ambient.gain.value=0;noise.connect(filter);filter.connect(ambient);ambient.connect(master);noise.start();audio={context,master,ambient,textureNoise:buffer};}
  await audio.context.resume();soundOn=!soundOn;audio.ambient.gain.setTargetAtTime(soundOn ? .3 : 0,audio.context.currentTime,.15);$('#sound').setAttribute('aria-pressed',String(soundOn));$('#sound').setAttribute('aria-label',soundOn?'Turn sound off':'Turn sound on');sound();
});

function refresh(){
  const phase=state.fault?'fault':state.repaired?'restored':state.sent&&state.signal==='green'?'live':state.watch?'observed':'quiet';document.body.dataset.phase=phase;
  for(const button of $$('[data-call]'))button.setAttribute('aria-pressed',String(state.watch));
  for(const button of $$('[data-road]'))button.setAttribute('aria-pressed',String(button.dataset.road===state.road));
  for(const button of $$('[data-signal]'))button.setAttribute('aria-pressed',String(state.activeRoad===state.road&&Boolean(state.road)&&state.signal===button.dataset.signal));
  for(const button of $$('[data-plug]')){const i=Number(button.dataset.plug);button.setAttribute('aria-pressed',String(state.plugs[i]));button.disabled=state.plugs[i];}
  $('#signal-instruction')&&($('#signal-instruction').textContent=state.fault?'Connection lost. The relay needs you.':state.sent?'Signal sent. Keep the connection.':state.road?'Now green.':'The white key. Then green.');
  $('#repair-instruction')&&($('#repair-instruction').textContent=state.repaired?(state.sent?'Power restored.':'Power restored. Send the signal.'):state.plugs.some(Boolean)?'One more connection.':'Drag the plugs to the terminals.');
  $('#relay-status')&&($('#relay-status').textContent=state.repaired?(state.sent?'City moving. Together.':'Relay connected.'):state.plugs.some(Boolean)?'1 / 2 connected.':'Two connections.');
  model?.setState(state);persist();
}
function scheduleFault(){clearTimeout(faultTimer);if(!modelCanvas||state.repaired)return;faultTimer=setTimeout(()=>{if(!state.sent||state.signal!=='green'||state.repaired)return;state.fault=true;refresh();sound('fault');announce('The relay has failed. Go to Repair and reconnect both cables.');},14000);}
for(const button of $$('[data-call]'))button.addEventListener('click',()=>{state.watch=true;sound('call');refresh();announce('CCTV monitor selected. The signal console controls the roads.');if(!reduced.matches)button.animate([{filter:'contrast(1.7)',transform:'translateY(2px)'},{filter:'contrast(1)',transform:'translateY(0)'}],{duration:350});});
for(const button of $$('[data-road]'))button.addEventListener('click',()=>{state.road=button.dataset.road;sound();refresh();announce(`Road ${state.road} selected.`);});
for(const button of $$('[data-signal]'))button.addEventListener('click',()=>{
  if(!state.road){announce('Select a white road button first.');return;}
  state.activeRoad=state.road;state.signal=button.dataset.signal;clearTimeout(faultTimer);sound(state.signal==='green'?'call':'key');
  if(state.fault){refresh();announce(`Road ${state.road} set to ${state.signal}. The relay needs repair.`);return;}
  if(state.signal==='green'){state.sent=true;state.watch=true;state.clearUntil=performance.now()+800;scheduleFault();announce(`Road ${state.road} is turning green.`);}else announce(`Road ${state.road} set to ${state.signal}.`);
  refresh();
});
function connect(index){if(state.plugs[index])return;state.plugs[index]=true;sound();if(state.plugs.every(Boolean)){clearTimeout(faultTimer);state.repaired=true;state.fault=false;if(state.sent)state.clearUntil=performance.now()+650;sound('repair');announce('Both cables connected. Power restored.');}else announce('One cable connected. Connect the other cable.');refresh();}
for(const button of $$('[data-plug]')){
  const index=Number(button.dataset.plug);
  button.addEventListener('pointerdown',event=>{if(state.plugs[index])return;event.preventDefault();button.setPointerCapture(event.pointerId);drag={index,start:[event.clientX,event.clientY],point:[event.clientX,event.clientY],moved:false,distance:Infinity};if(model)drag.distance=model.dragCable(index,event.clientX,event.clientY);});
  button.addEventListener('pointermove',event=>{if(drag?.index!==index)return;drag.point=[event.clientX,event.clientY];if(Math.hypot(event.clientX-drag.start[0],event.clientY-drag.start[1])>7)drag.moved=true;if(model)drag.distance=model.dragCable(index,event.clientX,event.clientY);});
  button.addEventListener('pointerup',()=>{if(drag?.index!==index)return;const current=drag;drag=null;const socket=anchorPoint(index?'plug-b':'plug-a',2);model?.endDrag();if(!current.moved||(model?current.distance<.65:socket&&Math.hypot(current.point[0]-socket.x,current.point[1]-socket.y)<65))connect(index);blockClick=performance.now()+120;});
  button.addEventListener('pointercancel',()=>{drag=null;model?.endDrag();});
  button.addEventListener('click',()=>{if(performance.now()>blockClick)connect(index);});
}
refresh();if(state.sent&&!state.repaired&&!state.fault&&state.signal==='green')scheduleFault();

// Each native control follows the actual rendered 3D surface, including the moving plugs.
let entrance=null,stationArchive=null;
let pointer=[0,0],lastScroll=scrollY,velocity=0,lastFrame=performance.now(),activeScene=0,activeChapter=0;
const tourScroll=createTourScroll();
const photoStop=createScrollStop();
let firstRoute=true,sectionJumpUntil=0;
let lastWheelAt=-Infinity,photoTouchY=null,lastNativeY=scrollY;
const tourPaused=()=>entrance?.active||stationRecords.manualOpen||stationArchive?.active||document.querySelector('dialog[open]');
function clearWheel(){
  tourScroll.clearWheel();
  sectionJumpUntil=0;
}
function sectionJump(){
  tourScroll.clearWheel();
  sectionJumpUntil=performance.now()+900;
}
function handlePhotoScroll(delta,fresh,now){
  if(!photoStop.active)return false;
  const position=photoStop.position;
  const handled=photoStop.input(delta,fresh,now);
  if(delta<0&&scrollY>position+1){
    scrollTo({top:position,behavior:'instant'});
    lastNativeY=scrollY;
  }
  return handled;
}
if(modelCanvas){
  window.addEventListener('wheel',event=>{
    const multiplier=event.deltaMode===1?16:event.deltaMode===2?innerHeight:1;
    if(event.ctrlKey||event.metaKey||event.shiftKey||Math.abs(event.deltaX)>=Math.abs(event.deltaY)||tourPaused())return;
    sectionJumpUntil=0;
    const delta=event.deltaY*multiplier;
    const now=performance.now();
    // Momentum events belong to the original gesture even after the camera stops.
    const fresh=now-lastWheelAt>210;
    lastWheelAt=now;
    if(handlePhotoScroll(delta,fresh,now)){
      if(event.cancelable)event.preventDefault();
      return;
    }
    if(!event.cancelable||reduced.matches)return;
    const page=document.scrollingElement;
    if(delta<0?scrollY<=0:scrollY>=page.scrollHeight-page.clientHeight-1){
      tourScroll.clearWheel();
      return;
    }
    event.preventDefault();
    tourScroll.queueWheel(delta,innerHeight);
  },{passive:false});
  window.addEventListener('hashchange',()=>{
    if(document.getElementById(location.hash.slice(1))?.matches('[data-scene]'))sectionJump();
  });
  for(const link of $$('.story-rail>a'))link.addEventListener('click',sectionJump);
  window.addEventListener('pointerdown',clearWheel,{passive:true});
  window.addEventListener('touchstart',event=>{
    clearWheel();
    photoTouchY=photoStop.active&&event.touches.length===1?event.touches[0].clientY:null;
  },{passive:true});
  window.addEventListener('touchmove',event=>{
    if(photoTouchY===null||event.touches.length!==1||tourPaused())return;
    const delta=photoTouchY-event.touches[0].clientY;
    if(Math.abs(delta)<12)return;
    photoTouchY=null;
    handlePhotoScroll(delta,true,performance.now());
  },{passive:true});
  window.addEventListener('touchend',()=>photoTouchY=null,{passive:true});
  window.addEventListener('touchcancel',()=>photoTouchY=null,{passive:true});
  window.addEventListener('keydown',event=>{
    clearWheel();
    if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||tourPaused()||event.target?.closest?.('button,input,textarea,select,[contenteditable]'))return;
    if(event.key==='Home'||event.key==='End'){sectionJump();return;}
    const direction=event.key==='ArrowDown'||event.key==='PageDown'?1:event.key==='ArrowUp'||event.key==='PageUp'?-1:event.key===' '?event.shiftKey?-1:1:0;
    if(direction&&handlePhotoScroll(direction,!event.repeat,performance.now()))event.preventDefault();
  });
  document.addEventListener('visibilitychange',()=>{
    clearWheel();
    lastWheelAt=-Infinity;
    lastNativeY=scrollY;
  });
  $('[data-photo-continue]')?.addEventListener('click',event=>{
    if(handlePhotoScroll(1,true,performance.now()))event.preventDefault();
  });
}
document.addEventListener('pointermove',event=>{if(event.pointerType==='mouse'&&!drag)pointer=[event.clientX/innerWidth-.5,event.clientY/innerHeight-.5];},{passive:true});
document.addEventListener('pointerleave',()=>pointer=[0,0]);
const scenes=$$('[data-scene]'),storyMotion=createStoryMotion({reduced});
const film=document.createElement('canvas');
film.id='station-film';
film.className='render-stage';
film.setAttribute('aria-hidden','true');
film.hidden=true;
modelCanvas?.after(film);
const filmContext=modelCanvas?film.getContext('2d',{alpha:false}):null;
const filmCache=new Map();let filmWanted='',paintedEquipment=null;
function loadFilmImage(url,priority='auto'){
  const cached=filmCache.get(url);
  if(cached)return cached;
  const image=new Image();
  image.decoding='async';
  image.fetchPriority=priority;
  const item={image:null,ready:new Promise(resolve=>{
    image.onload=async()=>{
      try{await image.decode();}catch{}
      item.image=image;
      resolve(image);
    };
    image.onerror=()=>{item.failed=true;resolve(null);};
  })};
  image.src=url;
  filmCache.set(url,item);
  return item;
}
function paintBackdrop(source,next,mix=0){
  if(!filmContext||!source.naturalWidth||!source.naturalHeight)return false;
  const width=source.naturalWidth,height=source.naturalHeight;
  if(film.width!==width)film.width=width;
  if(film.height!==height)film.height=height;
  filmContext.drawImage(source,0,0,width,height);
  if(next&&mix){
    filmContext.globalAlpha=mix;
    filmContext.drawImage(next,0,0,width,height);
    filmContext.globalAlpha=1;
  }
  paintedEquipment=null;
  if(film.hidden)document.body.classList.add('room-fallback-ready');
  film.hidden=false;
  film.classList.remove('backdrop-released','entrance-film-visible');
  if(!entrance?.active)entryFilm?.hide();
  return true;
}
const entryFilm=filmContext?createEntranceFilm(film):null;
const layoutName=()=>innerWidth/innerHeight<.8?'portrait':'landscape';
let sceneQueued=false,showingEntry=false,liveFrames=0,storyPoster,arrival;

function openingPoster(layout){
  if(storyPoster?.layout!==layout){
    storyPoster={layout,frame:loadFilmImage(asset(`assets/station-views/${layout}-opening.webp?v=66`),'low')};
  }
  return storyPoster.frame;
}

function paintLanding(layout){
  const url=asset(`assets/station-views/${layout}-landing.webp?v=66`);
  if(filmWanted===url)return;
  filmWanted=url;
  const poster=loadFilmImage(url,'high');
  const show=image=>{if(image&&filmWanted===url)paintBackdrop(image);};
  if(poster.image)show(poster.image);
  else poster.ready.then(image=>{
    if(image)show(image);
    else if(filmWanted===url)loadFilmImage(asset(`assets/station-views/${layout}-entry-000.jpg?v=30`),'high').ready.then(show);
  });
  openingPoster(layout);
}

function drawArrival(now,progress){
  // The first live frame matches the video pose. Advance the same camera
  // through the dissolve at the clip's cadence.
  if(now-arrival.lastDraw<28)return;
  const blend=clamp((progress-arrival.start)/(1-arrival.start));
  const intro=arrival.pose+(1-arrival.pose)*blend;
  model.draw(now,{route:0,intro});
  if(arrival.lastDraw)entryFilm.release();
  arrival.lastDraw=now;
}

// Prepare the live scene behind the landing motion and keep the backdrop painted
// until the first real frame is available. Scrolling is independent of startup.
async function queueScene(){
  if(sceneReady||sceneQueued)return;
  sceneQueued=true;
  try{
    const {createRetroRenderer}=await import('./retro-renderer.mjs?v=104');
    model=await createRetroRenderer(modelCanvas,{reduced:reduced.matches});
    model?.setState(state);
  }catch(error){console.warn('Using the matching render fallback.',error);}
  sceneReady=true;
}
let equipmentFrames,loadingEquipment;
const relayFirstFrame=Math.ceil(equipmentRanges[2][0]*equipmentFrameRate);
let routeLoads=0,lastFallbackRoute=0,fallbackDirection=1,paintedRoute=-1;
function loadRouteImage(url){
  const cached=filmCache.get(url);
  if(cached||routeLoads>=4)return cached;
  const item=loadFilmImage(url);
  routeLoads++;
  item.ready.then(()=>routeLoads--);
  if(filmCache.size>36){
    for(const [old,frame] of filmCache){
      if(frame.image||frame.failed){filmCache.delete(old);break;}
    }
  }
  return item;
}
function readyRouteFrame(index,frameUrl){
  for(const offset of [0,1,2,3]){
    const number=index-offset*fallbackDirection,url=frameUrl(number);
    const image=filmCache.get(url)?.image;
    if(image)return {number,url,image};
  }
  return null;
}
function paintRouteFrame(key,image,route,next,mix){
  const previous=filmWanted===key;
  if(!previous&&!paintBackdrop(image,next,mix))return false;
  filmWanted=key;
  paintedRoute=route;
  return !previous;
}
function paintEquipmentFrame(route,layout){
  // The exterior camera is stationary past the end of the walk.
  const number=equipmentFrameAt(Math.min(route,windowExitEnd),reduced.matches);
  if(number===null)return false;
  loadingEquipment??=fetch(asset('assets/station-views/equipment/poses.json?v=95'))
    .then(response=>response.ok?response.json():null)
    .then(data=>{equipmentFrames=data;})
    .catch(()=>{equipmentFrames=null;});
  const reel=equipmentFrames?.[layout];
  if(!reel)return equipmentFrames===undefined&&inWatchRoom(route);
  const source=index=>reel.frames[index]?.source??index;
  const frameUrl=index=>{
    if(!reel.frames[index])return null;
    const n=source(index);
    return asset(`assets/station-views/equipment/${layout}-${n}.webp?v=${n>=relayFirstFrame?95:93}`);
  };
  const url=frameUrl(number);
  if(!url)return false;
  const frame=loadRouteImage(url);
  if(frame?.failed)return false;
  const nearest=readyRouteFrame(number,frameUrl);
  if(nearest&&paintRouteFrame(nearest.url,nearest.image,nearest.number/equipmentFrameRate)){
    const pose=reel.frames[source(nearest.number)];
    paintedEquipment={...pose,width:reel.width,height:reel.height,chapter:Math.round(nearest.number/equipmentFrameRate)};
  }
  if(frame?.image){
    for(const offset of [1,2]){
      const next=frameUrl(number+offset*fallbackDirection);
      if(next)loadRouteImage(next);
    }
  }
  if(photoStop.active&&!photoStop.exiting){
    const exterior=frameUrl(equipmentFrameAt(windowExitEnd,reduced.matches));
    if(exterior)loadRouteImage(exterior);
  }
  return true;
}
function fallbackFilm(route){
  fallbackDirection=Math.sign(route-lastFallbackRoute)||fallbackDirection;
  lastFallbackRoute=route;
  const layout=layoutName();
  if(paintEquipmentFrame(route,layout))return;
  const position=route*90;
  const low=Math.floor(position),high=Math.ceil(position),mix=position-low;
  const frameUrl=n=>{
    if(n<0||n>360)return null;
    const version=n>=39&&n<=334?47:n<=128?46:30;
    return asset(`assets/station-views/${layout}-route-${String(n).padStart(3,'0')}.jpg?v=${version}`);
  };
  if(position===0){
    const poster=openingPoster(layout);
    if(poster.image){
      paintRouteFrame(layout+'-opening',poster.image,0);
      return;
    }
  }
  const closest=Math.round(position);
  const main=loadRouteImage(frameUrl(closest));
  if(main?.image){
    if(low!==high)loadRouteImage(frameUrl(closest===low?high:low));
    for(const offset of [1,2]){
      const next=frameUrl(closest+offset*fallbackDirection);
      if(next)loadRouteImage(next);
    }
  }
  const before=frameUrl(low),after=frameUrl(high);
  const image=filmCache.get(before)?.image,next=filmCache.get(after)?.image;
  if(low!==high&&image&&next){
    paintRouteFrame(before+'|'+after+'|'+mix.toFixed(3),image,route,next,mix);
  }else{
    const nearest=readyRouteFrame(closest,frameUrl);
    if(nearest)paintRouteFrame(nearest.url,nearest.image,nearest.number/90);
  }
}

function fallbackPoint(key,index){
  const variant=layoutName();
  const entry=paintedEquipment?.chapter===index+1?paintedEquipment:poses?.[variant]?.[index];
  const point=entry?.anchors?.[key];if(!point)return null;
  const scale=Math.max(innerWidth/entry.width,innerHeight/entry.height);
  const projected={x:innerWidth/2+(point.x-entry.width/2)*scale,y:innerHeight/2+(point.y-entry.height/2)*scale,width:point.width?point.width*scale:null,height:point.height?point.height*scale:null};
  projected.visible=projected.x>-innerWidth*.1&&projected.x<innerWidth*1.1&&projected.y>-innerHeight*.1&&projected.y<innerHeight*1.1;
  return projected;
}
function anchorPoint(key,index=activeScene){return model?model.projectAnchor(key):fallbackPoint(key,index);}
function frame(now){
  requestAnimationFrame(frame);const dt=Math.min(70,now-lastFrame);lastFrame=now;
  if(document.hidden||stationRecords.manualOpen){tourScroll.clearWheel();return;}
  if(model?.lost){
    model=null;
    arrival=null;
    liveFrames=0;
    filmWanted='';
    paintedRoute=-1;
    film.classList.remove('backdrop-released','entrance-film-visible');
    document.body.classList.remove('webgl-ready');
  }
  if(entrance?.active){
    liveFrames=0;
    showingEntry=true;
    const progress=entrance.tick(now);
    if(entrance.active){
      storyMotion.update(0);
      if(progress>0)queueScene();
      if(arrival){
        drawArrival(now,progress);
        return;
      }
      const layout=layoutName();
      if(!progress)paintLanding(layout);
      if(!reduced.matches&&entryFilm?.update(progress,layout)){
        filmWanted='';
        film.classList.add('entrance-film-visible');
        const pose=entryFilm.progress;
        if(model&&progress>=.76&&progress<.94&&pose>=.75){
          arrival={start:progress,pose,lastDraw:0};
          drawArrival(now,progress);
        }
      }else if(progress>0){
        paintLanding(layout);
      }
      return;
    }
  }
  if(showingEntry){
    const hasMatchedFrame=model&&(arrival||entryFilm?.progress>=.9);
    entryFilm?.stop();
    arrival=null;
    showingEntry=false;firstRoute=true;
    if(model&&!hasMatchedFrame){
      const closing=openingPoster(layoutName()).image;
      if(closing)paintBackdrop(closing);
    }
  }
  queueScene();
  const paused=tourPaused();
  const direct=firstRoute||paused||now<sectionJumpUntil;
  const nativeY=scrollY;
  const nativeDelta=nativeY-lastNativeY;
  lastNativeY=nativeY;
  if(!direct&&photoStop.active&&!photoStop.exiting){
    if(nativeDelta>1)photoStop.input(nativeDelta,false,now);
    if(nativeDelta< -1&&nativeY<photoStop.position)photoStop.input(nativeDelta,false,now);
  }
  const wasActive=photoStop.active;
  const leaving=photoStop.exiting&&!direct;
  const page=document.scrollingElement;
  const maxScroll=page.scrollHeight-page.clientHeight;
  const repairTop=scenes[3].offsetTop,outsideY=Math.min(scenes[4].offsetTop,maxScroll);
  const stops=repairScrollStops.map(progress=>repairTop+(outsideY-repairTop)*progress);
  if(paused||reduced.matches||photoStop.active)tourScroll.clearWheel();
  const step=paused||reduced.matches||photoStop.active?0:tourScroll.wheelStep(dt,innerHeight);
  const target=photoStop.limit(clamp(nativeY+step,0,maxScroll),stops,direct,dt,reduced.matches);
  const cameraOwned=photoStop.active||leaving;
  // Keep the document alongside the camera during the walk. At the photos,
  // align once on arrival so a stationary camera does not fight browser input.
  if((!cameraOwned||leaving||!wasActive)&&Math.abs(target-nativeY)>.5){
    scrollTo({top:target,behavior:'instant'});
    lastNativeY=scrollY;
  }
  const displayY=tourScroll.follow(cameraOwned?target:scrollY,dt,innerHeight,direct||reduced.matches||leaving);
  if(photoStop.displayed(displayY,now))announce('Scroll again to go outside.');
  firstRoute=false;
  const scrollDelta=displayY-lastScroll;lastScroll=displayY;velocity+=(clamp(scrollDelta,-30,30)-velocity)*(1-Math.exp(-dt/100));
  let route=0;
  for(let i=0;i<scenes.length-1;i++){
    const start=scenes[i].offsetTop,end=i===3?outsideY:scenes[i+1].offsetTop;
    if(displayY>=start)route=i+roomScrollProgress(i,clamp((displayY-start)/(end-start)));
  }
  route=clamp(route,0,4);
  activeChapter=Math.round(route);activeScene=activeChapter-1;
  const travelling=Math.abs(route-activeChapter)>.115,progress=route-activeChapter;
  stationArchive?.tick(route,now);
  if(model){
    model.draw(now,{object:activeScene,route,progress,pointer:reduced.matches?[0,0]:pointer,velocity:reduced.matches?0:velocity,dragging:Boolean(drag)});
    filmWanted='';
    // Give the live canvas a paint before fading out the opaque backdrop.
    if(liveFrames<2&&++liveFrames===2){
      film.classList.add('backdrop-released');
      entryFilm?.release();
      document.body.classList.add('webgl-ready');
    }
  }else if(modelCanvas)fallbackFilm(route);
  storyMotion.update(route,Boolean(model)||!modelCanvas||paintedRoute>=windowExitEnd-.006);
  const fallbackView=!model&&paintedEquipment?.chapter===activeChapter?paintedEquipment:null;
  for(const scope of $$('[data-device]'))scope.hidden=Number(scope.dataset.device)!==activeScene||travelling||(!model&&!poses&&!fallbackView);
  for(const button of $$('[data-anchor]')){
    if(button.closest('[hidden]'))continue;let p=anchorPoint(button.dataset.anchor);if(!model&&button.dataset.plug!==undefined){const i=Number(button.dataset.plug);p=state.plugs[i]?fallbackPoint(i?'plug-b':'plug-a',2):drag?.index===i?{x:drag.point[0],y:drag.point[1],visible:true}:fallbackPoint(i?'cable-b':'cable-a',2);}
    if(!p)continue;button.style.left=p.x+'px';button.style.top=p.y+'px';button.style.visibility=p.visible?'visible':'hidden';if(button.dataset.road||button.dataset.signal){const posePoint=p;if(posePoint?.width){button.style.width=posePoint.width+'px';button.style.height=Math.max(10,posePoint.height)+'px';}}
  }
  stationArchive?.layout(route,fallbackView);
  stationRecords.layout(route,{model,view:fallbackView,active:sceneReady&&Boolean(model||!film.hidden)&&!entrance?.active&&!stationArchive?.active});
  if(!model&&$('#fallback-cables')){const svg=$('#fallback-cables');svg.setAttribute('viewBox',`0 0 ${innerWidth} ${innerHeight}`);for(let i=0;i<2;i++){const root=fallbackPoint(i?'root-b':'root-a',2),button=$(`[data-plug="${i}"]`);if(!root)continue;const r=button.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;$('#fallback-wire-'+(i?'b':'a')).setAttribute('d',`M ${root.x} ${root.y} C ${root.x+(i?70:-70)} ${root.y+130} ${x+(i?-70:70)} ${y+100} ${x} ${y}`);}}
  $$('.story-rail>a').forEach((link,i)=>{if(i===activeChapter)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');});
}
requestAnimationFrame(frame);
if(!reduced.matches)$('.chapter-heading')?.classList.add('ink-page-enter');
const legacy={'#home':'#brand-story','#cctv':'#watch','#signals':'#signal','#floor-3':'#watch','#floor-2':'#signal','#floor-1':'#repair'};if(legacy[location.hash])location.replace(legacy[location.hash]);
if(modelCanvas&&location.hash)requestAnimationFrame(()=>{
  const id=location.hash.slice(1);
  if(/^[a-z0-9-]+$/.test(id)){
    document.getElementById(id)?.scrollIntoView({behavior:'instant'});
    firstRoute=true;
  }
});

stationArchive=createStationArchive({reduced,sound,getModel:()=>model,ready:()=>sceneReady,onActivate:()=>{state.watch=true;refresh();sound('call');}});
entrance=createSignalEntrance({
  reduced,sound,
  ready:()=>!film.hidden||Boolean(model)
});
