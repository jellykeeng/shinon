import {createInkTraffic} from './ink-traffic.mjs';
const $=selector=>document.querySelector(selector),$$=selector=>[...document.querySelectorAll(selector)];
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),base=new URL('./',import.meta.url),asset=path=>new URL(path,base).href;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const fresh=()=>({watch:false,road:false,sent:false,signal:'red',fault:false,repaired:false,plugs:[false,false],clearUntil:0});
let state=fresh();try{const saved=JSON.parse(sessionStorage.getItem('shinon-ink-state')||'null');if(saved&&Array.isArray(saved.plugs)&&saved.plugs.length===2)state={...fresh(),...saved,clearUntil:0};}catch{}
const traffic=createInkTraffic($$('[data-traffic]'),reduced);let faultTimer=0,cityTimer=0,drag=null,blockClick=0,audio=null,soundOn=false;
const plugs=[{point:[370,680],target:[520,370],anchor:[488,590]},{point:[885,720],target:[760,370],anchor:[800,590]}];
const announce=text=>{if($('#announce'))$('#announce').textContent=text;};
function persist(){try{sessionStorage.setItem('shinon-ink-state',JSON.stringify({...state,clearUntil:0}));}catch{}}

// A small, deterministic paper field. No generated or stock scene images are used.
const grain=document.createElement('canvas');grain.width=grain.height=160;const gc=grain.getContext('2d'),pixels=gc.createImageData(160,160);let seed=1493;for(let i=0;i<pixels.data.length;i+=4){seed=(seed*1664525+1013904223)>>>0;pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=seed>>>24;pixels.data[i+3]=255;}gc.putImageData(pixels,0,0);$('.paper-grain').style.backgroundImage=`url(${grain.toDataURL()})`;

function openDialog(dialog){if(!dialog||dialog.open)return;dialog.showModal();if(!reduced.matches)dialog.animate([{opacity:0},{opacity:1}],{duration:260});}
for(const button of $$('[data-index]'))button.addEventListener('click',()=>openDialog($('#index-dialog')));
for(const button of $$('[data-notes]'))button.addEventListener('click',()=>openDialog($('#notes-dialog')));
for(const button of $$('[data-close]'))button.addEventListener('click',()=>button.closest('dialog').close());
for(const dialog of $$('dialog'))dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();});

function sound(type='key'){
  if(!soundOn||!audio)return;const context=audio.context,osc=context.createOscillator(),gain=context.createGain();osc.type='sine';const f=type==='call'?430:type==='fault'?125:type==='repair'?630:210;osc.frequency.setValueAtTime(f,context.currentTime);osc.frequency.exponentialRampToValueAtTime(f*.72,context.currentTime+.16);gain.gain.setValueAtTime(.07,context.currentTime);gain.gain.exponentialRampToValueAtTime(.001,context.currentTime+.17);osc.connect(gain);gain.connect(audio.master);osc.start();osc.stop(context.currentTime+.18);
}
$('#sound')?.addEventListener('click',async()=>{
  if(!audio){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio){announce('Sound is unavailable. All interactions also have visible feedback.');return;}const context=new Audio(),master=context.createGain();master.gain.value=.25;master.connect(context.destination);const buffer=context.createBuffer(1,context.sampleRate*2,context.sampleRate),data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.025;const noise=context.createBufferSource(),filter=context.createBiquadFilter(),ambient=context.createGain();noise.buffer=buffer;noise.loop=true;filter.type='bandpass';filter.frequency.value=250;ambient.gain.value=0;noise.connect(filter);filter.connect(ambient);ambient.connect(master);noise.start();audio={context,master,ambient};}
  await audio.context.resume();soundOn=!soundOn;audio.ambient.gain.setTargetAtTime(soundOn ? .3 : 0,audio.context.currentTime,.15);$('#sound').setAttribute('aria-pressed',String(soundOn));$('#sound').setAttribute('aria-label',soundOn?'Turn sound off':'Turn sound on');sound();
});

function refresh(){
  const phase=state.fault?'fault':state.repaired?'restored':state.sent&&state.signal==='green'?'live':state.watch?'observed':'quiet';document.body.dataset.phase=phase;
  for(const button of $$('[data-call]'))button.setAttribute('aria-pressed',String(state.watch));
  $('[data-road]')?.setAttribute('aria-pressed',String(state.road));
  for(const button of $$('[data-signal]'))button.setAttribute('aria-pressed',String(state.sent&&state.signal===button.dataset.signal&&!state.fault));
  for(const button of $$('[data-plug]')){const i=Number(button.dataset.plug);button.setAttribute('aria-pressed',String(state.plugs[i]));button.disabled=state.plugs[i];}
  $('#signal-instruction')&&($('#signal-instruction').textContent=state.fault?'Connection lost. The relay needs you.':state.sent?'Signal sent. Keep the connection.':state.road?'Now green.':'The white key. Then green.');
  $('#repair-instruction')&&($('#repair-instruction').textContent=state.repaired?(state.sent?'Power restored.':'Power restored. Send the signal.'):state.plugs.some(Boolean)?'One more connection.':'Drag the plugs to the terminals.');
  $('#relay-status')&&($('#relay-status').textContent=state.repaired?(state.sent?'City moving. Together.':'Relay connected.'):state.plugs.some(Boolean)?'1 / 2 connected.':'Two connections.');
  if($('#go-repair')){$('#go-repair').hidden=!state.sent||state.repaired;$('#go-repair').textContent=state.fault?'Connection lost. Repair ↓':'Keep the connection ↓';}
  if($('#reset'))$('#reset').hidden=!state.repaired;
  traffic.setState(state);persist();
}
function scheduleFault(){clearTimeout(faultTimer);if(state.repaired)return;faultTimer=setTimeout(()=>{if(!state.sent||state.signal!=='green'||state.repaired)return;state.fault=true;refresh();sound('fault');announce('The relay has failed. Go to Repair and reconnect both cables.');},14000);}
function openCity(){const city=$('#city-dialog');if(!city)return;openDialog(city);traffic.tick(performance.now());}
for(const button of $$('[data-city]'))button.addEventListener('click',openCity);
$('#go-repair')?.addEventListener('click',()=>{$('#city-dialog').close();});
for(const button of $$('[data-call]'))button.addEventListener('click',()=>{state.watch=true;sound('call');refresh();announce('CCTV calls: 3-2 green. Scroll to the signal console.');if(!reduced.matches)button.animate([{filter:'contrast(1.7)',transform:'translateY(2px)'},{filter:'contrast(1)',transform:'translateY(0)'}],{duration:350});});
$('[data-road]')?.addEventListener('click',()=>{state.road=true;sound();refresh();announce('Road 3-2 selected. Press the green signal.');});
for(const button of $$('[data-signal]'))button.addEventListener('click',()=>{
  if(!state.road){$('#signal-instruction').textContent='Select the white 3–2 key first.';announce('Select the white 3-2 road button first.');if(!reduced.matches)$('[data-road]').animate([{transform:'translateY(0)'},{transform:'translateY(-6px)'},{transform:'translateY(0)'}],{duration:350});return;}
  if(state.fault){$('#signal-instruction').textContent='Connection lost. Repair the relay.';announce('The relay needs repair.');return;}
  state.signal=button.dataset.signal;clearTimeout(faultTimer);clearTimeout(cityTimer);sound(state.signal==='green'?'call':'key');
  if(state.signal==='green'){state.sent=true;state.watch=true;state.clearUntil=performance.now()+800;scheduleFault();cityTimer=setTimeout(openCity,1050);announce('Road 3-2 is turning green. The city is moving.');}else announce(`Road 3-2 set to ${state.signal}.`);
  refresh();
});
function connect(index){if(state.plugs[index])return;state.plugs[index]=true;sound();if(state.plugs.every(Boolean)){clearTimeout(faultTimer);state.repaired=true;state.fault=false;if(state.sent){state.signal='green';state.clearUntil=performance.now()+650;cityTimer=setTimeout(openCity,900);}sound('repair');announce('Both cables connected. Power restored.');}else announce('One cable connected. Connect the other cable.');refresh();}
for(const button of $$('[data-plug]')){
  const index=Number(button.dataset.plug);
  button.addEventListener('pointerdown',event=>{if(state.plugs[index])return;event.preventDefault();button.setPointerCapture(event.pointerId);const rect=$('.relay-rig').getBoundingClientRect();drag={index,start:[event.clientX,event.clientY],moved:false,point:[(event.clientX-rect.left)/rect.width*1200,(event.clientY-rect.top)/rect.height*900]};$('.relay-rig').classList.add('is-connecting');});
  button.addEventListener('pointermove',event=>{if(drag?.index!==index)return;const rect=$('.relay-rig').getBoundingClientRect();drag.point=[(event.clientX-rect.left)/rect.width*1200,(event.clientY-rect.top)/rect.height*900];if(Math.hypot(event.clientX-drag.start[0],event.clientY-drag.start[1])>7)drag.moved=true;});
  button.addEventListener('pointerup',()=>{if(drag?.index!==index)return;const current=drag;drag=null;$('.relay-rig').classList.remove('is-connecting');if(!current.moved||Math.hypot(current.point[0]-plugs[index].target[0],current.point[1]-plugs[index].target[1])<100)connect(index);blockClick=performance.now()+120;});
  button.addEventListener('pointercancel',()=>{drag=null;$('.relay-rig').classList.remove('is-connecting');});
  button.addEventListener('click',()=>{if(performance.now()>blockClick)connect(index);});
}
$('#reset')?.addEventListener('click',()=>{clearTimeout(faultTimer);clearTimeout(cityTimer);state=fresh();traffic.reset();refresh();announce('The station has been reset.');});
refresh();if(state.sent&&!state.repaired&&!state.fault&&state.signal==='green')scheduleFault();

// Scroll gives the equipment weight; pointer movement adds a small independent layer.
let pointer=[0,0],lastScroll=scrollY,velocity=0,lastFrame=performance.now(),lastTraffic=-100,activeScene=-1;
document.addEventListener('pointermove',event=>{if(event.pointerType==='mouse')pointer=[event.clientX/innerWidth-.5,event.clientY/innerHeight-.5];},{passive:true});
document.addEventListener('pointerleave',()=>pointer=[0,0]);
const scenes=$$('[data-scene]'),landing=$('#landing'),heroLogo=$('.hero-logo'),heroRig=$('.home-page .monitor-rig');
function frame(now){
  requestAnimationFrame(frame);const dt=Math.min(70,now-lastFrame);lastFrame=now;if(document.hidden)return;
  const scrollDelta=scrollY-lastScroll;lastScroll=scrollY;velocity+=(clamp(scrollDelta,-30,30)-velocity)*(1-Math.exp(-dt/100));
  if(landing){const rect=landing.getBoundingClientRect(),p=clamp(-rect.top/(rect.height-innerHeight));heroLogo.style.opacity=String(1-clamp(p*2));heroLogo.style.transform=reduced.matches?'none':`translate3d(${-pointer[0]*10}px,${-p*130-pointer[1]*6}px,0)`;$('.hero-line').style.opacity=String(clamp((p-.12)*2.5));$('.hero-line').style.transform=`translateY(${(1-clamp(p*2))*25}px)`;if(!reduced.matches){heroRig.style.transform=`translate(-50%,-50%) translate3d(${-p*innerWidth*.27+pointer[0]*24}px,${-p*45+pointer[1]*14}px,0) rotate(${-3+p*3+velocity*.04}deg) scale(${1+p*.23})`;$('.dial-needle').style.rotate=`${-35+pointer[0]*50}deg`;}}
  for(let i=0;i<scenes.length;i++){
    const scene=scenes[i],rect=scene.getBoundingClientRect(),p=clamp(-rect.top/(rect.height-innerHeight)),visible=rect.bottom>0&&rect.top<innerHeight;
    if(visible&&!reduced.matches&&!drag){const rig=scene.querySelector('[data-rig]'),direction=i%2?-1:1;rig.style.transform=`translate(-50%,-50%) translate3d(${direction*(.5-p)*45+pointer[0]*15}px,${(p-.5)*-75+pointer[1]*9}px,0) rotate(${direction*(p-.5)*3+velocity*.035}deg) scale(${.98+p*.14})`;}
    if(rect.top<innerHeight*.45&&rect.bottom>innerHeight*.45&&activeScene!==i){activeScene=i;$$('.story-rail>a').forEach((link,n)=>{if(i===n)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');});}
  }
  if($('.relay-rig'))for(let i=0;i<plugs.length;i++){
    const item=plugs[i],point=state.plugs[i]?item.target:drag?.index===i?drag.point:innerWidth<650?(i?[815,710]:[390,680]):item.point;
    const path=`M ${item.anchor[0]} ${item.anchor[1]} C ${item.anchor[0]+(i?100:-120)} ${item.anchor[1]+190} ${point[0]+(i?-60:80)} ${point[1]+140} ${point[0]} ${point[1]+30}`;
    for(const prefix of ['cable-shadow-','cable-','cable-sheen-'])$('#'+prefix+(i?'b':'a')).setAttribute('d',path);
    const button=$(`[data-plug="${i}"]`);button.style.left=`${point[0]/12}%`;button.style.top=`${point[1]/9}%`;
  }
  if(now-lastTraffic>35){traffic.tick(now);lastTraffic=now;}
  if($('.story-ending'))document.body.classList.toggle('is-paper',$('.story-ending').getBoundingClientRect().top<innerHeight*.5);
  if($('#city-status'))$('#city-status').textContent=state.fault?'Relay offline':state.sent&&state.signal==='green'&&now>=state.clearUntil?'3—2 green / City moving':state.signal==='amber'?'Amber':'All red';
}
requestAnimationFrame(frame);
if(!reduced.matches){$('.hero-logo')?.animate([{opacity:0,clipPath:'inset(0 100% 0 0)'},{opacity:1,clipPath:'inset(0)'}],{duration:1100,easing:'cubic-bezier(.16,1,.3,1)'});$('.chapter-heading')?.classList.add('ink-page-enter');}
const legacy={'#cctv':'#watch','#signals':'#signal','#floor-3':'#watch','#floor-2':'#signal','#floor-1':'#repair'};if(document.body.dataset.page==='story'&&legacy[location.hash])location.replace(legacy[location.hash]);

if($('#art-dialog')){
  const dialog=$('#art-dialog'),items=$$('[data-art]');let active=0;
  function show(index){active=(index+items.length)%items.length;const figure=items[active].closest('figure'),source=figure.querySelector('img');$('#art-image').src=source.src;$('#art-image').alt=source.alt;$('#art-caption').textContent=figure.querySelector('figcaption').textContent;}
  for(const [index,button]of items.entries())button.addEventListener('click',()=>{show(index);openDialog(dialog);if(!reduced.matches)$('#art-image').animate([{transform:'scale(.94)',opacity:0},{transform:'scale(1)',opacity:1}],{duration:550,easing:'cubic-bezier(.16,1,.3,1)'});});
  $('#previous-art').addEventListener('click',()=>show(active-1));$('#next-art').addEventListener('click',()=>show(active+1));dialog.addEventListener('keydown',event=>{if(event.key==='ArrowLeft'){event.preventDefault();show(active-1);}if(event.key==='ArrowRight'){event.preventDefault();show(active+1);}});
}
async function hydrateMedia(){
  if(!$('.media-slot'))return;
  try{const manifest=await(await fetch(asset('portfolio-media.json'))).json(),entries=[['mainFilm',manifest.mainFilm],...(manifest.shorts||[]).map(item=>[item.id,item]),...(manifest.gifs||[]).map(item=>[item.id,item])];for(const [id,item]of entries){const slot=document.querySelector(`[data-slot="${id}"]`);if(!slot||!item?.src)continue;const gif=id.startsWith('gif'),media=document.createElement(gif?'img':'video');media.src=asset(item.src);if(gif)media.alt=item.alt||'SHINON loop';else{media.controls=true;media.playsInline=true;media.preload='metadata';if(item.poster)media.poster=asset(item.poster);}slot.append(media);slot.classList.add('is-filled');}if($$('.media-slot').every(slot=>slot.classList.contains('is-filled')))$$('.pending-note').forEach(note=>note.hidden=true);}catch(error){console.warn('Portfolio media could not be loaded.',error);}
}
hydrateMedia();
