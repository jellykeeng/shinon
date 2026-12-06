import { createScene } from './renderer.mjs';
import { createTrafficScene, signalState } from './traffic.mjs';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const traffic = createTrafficScene();
const equipment = $('#equipment-dialog');
const teaser = $('#teaser-dialog');
const video = $('#teaser-video');
const view = $('#floor-view');
const station = $('#station');
const stops = $$('.floor-stop');
const canvas = $('#equipment-city');
const outcome = $('#outcome-city');
const initialState = () => ({ briefed:false, greenSent:false, requestedSignal:'red', relayFault:false, repaired:false, terminals:{a:false,b:false}, selectedRoad:null, channel:1, clearanceUntil:0, windowOpen:true });
let state = initialState();
let activeTool = 'watch', activeFloor = 3, faultTimer = null, scene = null;
let equipmentScroll=0, modalNavigating=false;
let previousStatus = '', frameId = 0, lastFrame = -100, lastCityDraw = -100;
let positions = [], stationEnd = 0, heroHeight = 0;
let audio = null, soundOn = false;
const rooms = [
  { floor:3, name:'CCTV room', role:'THE WATCHER', lines:['EYES ON','THE CITY.'], description:'You see what the others can’t. Find the road that needs a green light.', action:'Look through the CCTV', tool:'watch', accent:'#cfa495', anchor:[4.47,2.80,6.96], equipment:'CCTV monitors', label:'01 / WATCH', align:'left' },
  { floor:2, name:'Signal room', role:'THE CONTROLLER', lines:['MAKE THE','RIGHT CALL.'], description:'One road. Two buttons. Your next move changes what happens out there.', action:'Take the controls', tool:'control', accent:'#d2bc8c', anchor:[3.35,3.52,3.94], equipment:'Signal console', label:'02 / CONTROL', align:'right' },
  { floor:1, name:'Machinery room', role:'THE FIXER', lines:['KEEP IT','TOGETHER.'], description:'When the system breaks, the city stops. Get your hands on the problem.', action:'Inspect the machinery', tool:'repair', accent:'#bacdaf', anchor:[4.78,2.85,1.45], equipment:'Power relay', label:'03 / REPAIR', align:'right' }
];
const actors = [
  {role:3,player:{x:3.74,y:2.62,z:5.4},phase:0,gait:.12,yaw:-2.05},
  {role:2,player:{x:3.44,y:2.78,z:2.7},phase:0,gait:.12,yaw:2.65},
  {role:1,player:{x:4.02,y:2.48,z:0},phase:0,gait:.12,yaw:1.95}
];

function announce(text) { $('#preview-announcement').textContent = text; }
function phase() { return state.relayFault?'relay-down':state.repaired?'restored':state.greenSent?'signal-live':state.briefed?'observed':'waiting'; }
function cityStatus(now=performance.now()) {
  if(state.relayFault) return 'Signal relay offline';
  if(state.greenSent && state.requestedSignal==='green') return now<state.clearanceUntil?'Clearing the crossing':'Traffic moving';
  if(state.greenSent && state.requestedSignal==='amber') return 'Signal preparing';
  return 'City on hold';
}
function setText(selector, text) { const element=$(selector); if(element && element.textContent!==text) element.textContent=text; }
function refreshStatus(now) {
  const text=cityStatus(now);
  if(text!==previousStatus) { $$('[data-city-status]').forEach(element=>element.textContent=text); previousStatus=text; }
  const lights = activeTool==='watch'&&state.channel!==2?{ew:'red',ns:'red'}:signalState(state,now);
  setText('#feed-signal',lights.ew==='green'?'3-2 GREEN / CROSS TRAFFIC RED':lights.ew==='amber'?'3-2 AMBER / CROSS TRAFFIC RED':'ALL SIGNALS RED');
}
function refresh() {
  traffic.setState(state);
  document.body.dataset.phase=phase();
  refreshStatus(performance.now());
  const completion = { watch:state.briefed, control:state.greenSent, repair:state.repaired };
  $$('.tour-progress li').forEach(element=>element.dataset.complete=String(completion[element.dataset.step]));
  $('#equipment-link').dataset.complete=String(completion[rooms.find(room=>room.floor===activeFloor).tool]);
  $$('[data-channel]').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.channel)===state.channel)));
  $$('[data-road]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.road===state.selectedRoad)));
  $$('[data-signal]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.signal===state.requestedSignal && state.greenSent)));
  $$('[data-terminal]').forEach(button=>{
    const seated=state.terminals[button.dataset.terminal];
    button.setAttribute('aria-pressed',String(seated));
    button.disabled=!state.greenSent||state.repaired;
    button.querySelector('small').textContent=seated?'Seated':'Loose';
  });
  $('#reset-relay').disabled=!(state.terminals.a&&state.terminals.b&&state.greenSent&&!state.repaired);
  $('#reset-relay').dataset.complete=String(state.repaired);
  $('#reset-relay small').textContent=state.repaired?'Power restored':state.terminals.a&&state.terminals.b?'Ready to reset':'Seat both terminals first';
  $('#relay-call').disabled=!state.briefed;
  $('#go-repair').hidden=!state.greenSent;
  setText('#cctv-call',state.repaired?'3-2 is clear. Good work, all three of you.':state.briefed?'“3-2 green!” Pass it to the floor below.':'Find road 3-2. It’s waiting for a green.');
  if(state.relayFault) setText('#console-message','The relay has tripped. Signals are safely red. Get the fixer on 1F.');
  else if(state.repaired) setText('#console-message','Power restored. Your signal is live — and the city is moving.');
  else if(state.greenSent) setText('#console-message','Signal sent. Traffic is moving, but the power relay is unstable. Check 1F.');
  else setText('#console-message','CCTV calls “3-2 green!” Select 3-2, then green.');
  setText('#repair-message',state.repaired?'The relay is back. Your signal reaches the city again.':state.greenSent?'Loose terminals are interrupting the signal. Seat both, then reset the relay.':'The relay is idle. Send the signal from 2F before checking its connections.');
  const next = $('#repair-next');
  next.href=state.repaired?'#how-it-works':'#floor-2';
  next.innerHTML=state.repaired?'See your city <span aria-hidden="true">↗</span>':'Visit the signal room <span aria-hidden="true">↑</span>';
  next.hidden=state.greenSent&&!state.repaired;
  setText('#outcome-caption',state.repaired?'A clear road. A working signal. Three operators making it happen.':state.relayFault?'The signal relay has failed. The fixer on 1F can bring it back.':state.greenSent?'Your signal reached road 3-2. Secure the relay on 1F to keep it working.':state.briefed?'Road 3-2 is waiting for your call. Head to the signal room on 2F.':'The city is waiting. Try the controls in the station above.');
  if($('#window-toggle')) { $('#window-toggle').textContent=state.windowOpen?'Close the city-facing window ↗':'Open the city-facing window ↗'; $('#window-toggle').setAttribute('aria-pressed',String(state.windowOpen)); }
  lastCityDraw=-100;
}

function startAudio() {
  if(audio) return;
  const AudioClass=window.AudioContext||window.webkitAudioContext;
  if(!AudioClass) return;
  const context=new AudioClass();
  const master=context.createGain();master.gain.value=0;master.connect(context.destination);
  const buffer=context.createBuffer(1,context.sampleRate*2,context.sampleRate);
  const data=buffer.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*.18;
  const noise=context.createBufferSource();noise.buffer=buffer;noise.loop=true;
  const lowpass=context.createBiquadFilter();lowpass.type='lowpass';lowpass.frequency.value=350;
  const noiseGain=context.createGain();noiseGain.gain.value=.045;
  noise.connect(lowpass);lowpass.connect(noiseGain);noiseGain.connect(master);noise.start();
  audio={context,master};
}
function sound(kind='click') {
  if(!soundOn||!audio) return;
  const {context,master}=audio;
  const notes={click:[170,.045],call:[520,.14],signal:[340,.10],fault:[110,.22],repair:[650,.20]};
  const [frequency,duration]=notes[kind]||notes.click;
  const oscillator=context.createOscillator(),gain=context.createGain();
  oscillator.type=kind==='fault'?'triangle':'sine';oscillator.frequency.setValueAtTime(frequency,context.currentTime);
  oscillator.frequency.exponentialRampToValueAtTime(frequency*.7,context.currentTime+duration);
  gain.gain.setValueAtTime(.12,context.currentTime);gain.gain.exponentialRampToValueAtTime(.001,context.currentTime+duration);
  oscillator.connect(gain);gain.connect(master);oscillator.start();oscillator.stop(context.currentTime+duration);
}
$('#sound-toggle').addEventListener('click',async()=>{
  startAudio();
  if(!audio) { announce('Sound is unavailable in this browser. All instructions are also shown as text.'); return; }
  if(audio.context.state==='suspended') await audio.context.resume();
  soundOn=!soundOn;audio.master.gain.setTargetAtTime(soundOn?.32:0,audio.context.currentTime,.12);
  $('#sound-toggle').setAttribute('aria-pressed',String(soundOn));
  $('#sound-toggle').setAttribute('aria-label',soundOn?'Turn sound off':'Turn sound on');
  setText('#sound-label',soundOn?'Sound on':'Sound off');sound();
});

function fitCanvas(target) {
  const rect=target.getBoundingClientRect();
  if(!rect.width||!rect.height) return;
  const ratio=Math.min(window.devicePixelRatio||1,1.5,1600/rect.width);
  const w=Math.round(rect.width*ratio),h=Math.round(rect.height*ratio);
  if(target.width!==w||target.height!==h) { target.width=w;target.height=h;lastCityDraw=-100; }
}
function openEquipment(tool='watch',stationSource=false) {
  if(stationSource)window.scrollTo({top:positions[3-activeFloor],behavior:'instant'});
  equipmentScroll=window.scrollY;modalNavigating=false;
  activeTool=tool;
  const metadata={watch:['03 / CCTV MONITORING','Eyes on the city.'],control:['02 / SIGNAL CONTROL','Make the right call.'],repair:['01 / MACHINE MAINTENANCE','Keep it together.']}[tool];
  setText('#equipment-eyebrow',metadata[0]);setText('#equipment-title',metadata[1]);
  $$('[data-tool]').forEach(section=>section.hidden=section.dataset.tool!==tool);
  setText('#feed-road',`ROAD ${tool==='watch'?`3-${state.channel}`:'3-2'}`);
  refresh();
  if(!equipment.open) equipment.showModal();
  fitCanvas(canvas);traffic.draw(canvas,{camera:tool==='watch'?state.channel:2});sound();
}
$('#floor-action').addEventListener('click',()=>openEquipment(rooms.find(room=>room.floor===activeFloor).tool,true));
$('#equipment-link').addEventListener('click',()=>openEquipment(rooms.find(room=>room.floor===activeFloor).tool,true));
$$('[data-open-city]').forEach(button=>button.addEventListener('click',()=>openEquipment('watch')));
$$('[data-close-equipment]').forEach(button=>button.addEventListener('click',()=>equipment.close()));
for(const dialog of [equipment,teaser]) dialog.addEventListener('click',event=>{
  if(event.target!==dialog) return;
  const r=dialog.getBoundingClientRect();
  if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom) dialog.close();
});
$$('[data-open-teaser]').forEach(button=>button.addEventListener('click',()=>{teaser.showModal();if(audio)audio.master.gain.setTargetAtTime(0,audio.context.currentTime,.12);}));
teaser.addEventListener('close',()=>{video.pause();if(audio)audio.master.gain.setTargetAtTime(soundOn?.32:0,audio.context.currentTime,.12);});

$$('[data-channel]').forEach(button=>button.addEventListener('click',()=>{
  state.channel=Number(button.dataset.channel);
  setText('#feed-road',`ROAD 3-${state.channel}`);
  if(state.channel===2) {state.briefed=true;announce('Road 3-2 identified. The CCTV operator calls: 3-2 green. Relay this instruction to 2F.');sound('call');}
  else sound();
  refresh();
  if(state.channel!==2) setText('#cctv-call',`Road 3-${state.channel} is on hold. The call is for road 3-2.`);
}));
$('#relay-call').addEventListener('click',()=>{modalNavigating=true;equipment.close();window.location.hash='floor-2';sound('call');});
$$('[data-road]').forEach(button=>button.addEventListener('click',()=>{
  state.selectedRoad=button.dataset.road;refresh();sound();
  setText('#console-message',state.selectedRoad==='3-2'?'Road 3-2 selected. Now press green.':`You selected ${state.selectedRoad}. The CCTV call is for 3-2.`);
}));
$$('[data-signal]').forEach(button=>button.addEventListener('click',()=>{
  if(!state.selectedRoad) {setText('#console-message','White button first. Select road 3-2, then choose a signal.');announce('Select a white road button before choosing the signal.');return;}
  if(state.selectedRoad!=='3-2') {setText('#console-message',`The call is for road 3-2. Select its white button first.`);return;}
  if(state.relayFault) {setText('#console-message','The relay is offline. The fixer on 1F needs to restore the connection.');sound('fault');return;}
  clearTimeout(faultTimer);
  state.requestedSignal=button.dataset.signal;
  if(state.requestedSignal==='green') {
    state.briefed=true;state.greenSent=true;state.clearanceUntil=performance.now()+1000;sound('signal');
    announce('Road 3-2 is turning green. Cross traffic stays red. The power relay needs attention on 1F.');
    if(!state.repaired) faultTimer=setTimeout(()=>{
      if(state.repaired||state.requestedSignal!=='green')return;
      state.relayFault=true;refresh();sound('fault');announce('The signal relay has tripped. Traffic is safely stopped. Repair the relay on 1F.');
    },9000);
  } else {sound('click');announce(`Road 3-2 set to ${state.requestedSignal}. Cross traffic remains red.`);}
  refresh();
  if(state.requestedSignal==='red') setText('#console-message','Road 3-2 is safely stopped. Press green when you’re ready.');
  if(state.requestedSignal==='amber') setText('#console-message','Road 3-2 is on amber. Traffic is holding. Press green to release it.');
}));
$('#go-repair').addEventListener('click',()=>{modalNavigating=true;equipment.close();window.location.hash='floor-1';});
$$('[data-terminal]').forEach(button=>button.addEventListener('click',()=>{
  if(!state.greenSent||state.repaired)return;
  const terminal=button.dataset.terminal;state.terminals[terminal]=!state.terminals[terminal];refresh();sound();
  if(state.terminals.a&&state.terminals.b) {setText('#repair-message','Both terminals are seated. Reset the relay to restore the signal.');announce('Both terminals are seated. The reset relay button is ready.');}
}));
$('#reset-relay').addEventListener('click',()=>{
  if(!state.terminals.a||!state.terminals.b||!state.greenSent||state.repaired)return;
  clearTimeout(faultTimer);state.relayFault=false;state.repaired=true;state.requestedSignal='green';state.clearanceUntil=performance.now()+900;
  refresh();sound('repair');announce('Power restored. Road 3-2 is green. The city is moving again.');
});
$('#repair-next').addEventListener('click',()=>{modalNavigating=true;equipment.close();});
const windowToggle=document.createElement('button');windowToggle.id='window-toggle';windowToggle.className='text-link window-toggle';windowToggle.type='button';windowToggle.style.cssText='font-size:12px;margin-top:15px;color:var(--muted)';
$('[data-tool=repair]').append(windowToggle);
windowToggle.addEventListener('click',()=>{state.windowOpen=!state.windowOpen;refresh();sound();announce(state.windowOpen?'The ground-floor window opens toward the city.':'The ground-floor city window is closed.');});
$('#reset-tour').addEventListener('click',()=>{
  clearTimeout(faultTimer);state=initialState();traffic.reset();refresh();sound();announce('Interactive preview reset. The city is waiting for the three operators again.');
});

function measure() {
  positions=stops.map(stop=>stop.getBoundingClientRect().top+window.scrollY);
  stationEnd=station.getBoundingClientRect().bottom+window.scrollY;
  heroHeight=$('#intro').offsetHeight;
  if(scene) scene.resize(view.clientWidth,view.clientHeight);
  fitCanvas(outcome);if(equipment.open)fitCanvas(canvas);
}
function showFloor(index) {
  const room=rooms[index];activeFloor=room.floor;
  setText('#floor-number',`0${room.floor}`);setText('#floor-role',room.role);
  setText('#floor-line-1',room.lines[0]);setText('#floor-line-2',room.lines[1]);
  setText('#floor-description',room.description);
  $('#floor-action').innerHTML=`${room.action} <span aria-hidden="true">↗</span>`;
  setText('#floor-code',`${room.floor}F`);setText('#room-name',room.name);
  setText('#hotspot-number',room.label);setText('#hotspot-label',room.equipment);
  $('#equipment-link').setAttribute('aria-label',`Inspect ${room.equipment.toLowerCase()}`);
  $('#equipment-link').dataset.align=room.align;
  document.documentElement.style.setProperty('--accent',room.accent);
  $$('[data-floor]').forEach(link=>{if(Number(link.dataset.floor)===room.floor)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');});
  $$('.tour-progress li').forEach(li=>li.dataset.active=String(li.dataset.step===room.tool));
  const next=$('#next-floor');next.href=room.floor===1?'#how-it-works':`#floor-${room.floor-1}`;
  next.innerHTML=room.floor===1?'About the game <span aria-hidden="true">↓</span>':'Next floor <span aria-hidden="true">↓</span>';
  refresh();
}
let previousFloor=-1;
function frame(now) {
  frameId=requestAnimationFrame(frame);
  if(document.hidden||now-lastFrame<32)return;lastFrame=now;
  const y=window.scrollY,h=view.clientHeight;
  const inStation=y>=positions[0]-h*.22&&y<stationEnd-h*.4;
  const section=inStation?'station':y>=stationEnd-h*.4?'about':'intro';
  if(document.body.dataset.section!==section) document.body.dataset.section=section;
  const interval=y<positions[1]?0:1;
  const t=clamp((y-positions[interval])/Math.max(1,positions[interval+1]-positions[interval]),0,1);
  const travel=clamp((t-.14)/.76,0,1),ease=travel*travel*(3-2*travel);
  const progress=clamp(interval+ease,0,2),index=Math.round(progress),value=reduced.matches?index:progress;
  if(index!==previousFloor) {previousFloor=index;showFloor(index);}
  const outcomeBounds=outcome.getBoundingClientRect();
  if(inStation||equipment.open||(outcomeBounds.bottom>0&&outcomeBounds.top<window.innerHeight))traffic.tick(now,reduced.matches);
  refreshStatus(now);
  if(scene&&inStation) {
    scene.setCamera(6.75-value*2.7);
    actors.forEach((actor,i)=>actor.phase=reduced.matches?0:now*.0009+i*1.5);
    scene.draw(actors,{...state,moving:signalState(state,now).ew==='green'});view.dataset.ready='true';
    const p=scene.project(rooms[index].anchor),anchor=$('#equipment-link');
    anchor.style.left=`${clamp(p.x,52,view.clientWidth-54)}px`;anchor.style.top=`${clamp(p.y,155,h-210)}px`;
  }
  const fractional=Math.abs(progress-index);
  const opacity=reduced.matches?1:clamp(1-fractional*2.6,0,1);
  $('.floor-copy').style.opacity=String(opacity);
  $('.floor-copy').inert=opacity<.5;
  $('#equipment-link').style.visibility=opacity>.65?'visible':'hidden';
  $('#equipment-link').style.opacity=String(opacity);
  if(!reduced.matches&&y<heroHeight) $('.intro-scene').style.transform=`translateY(${y*.15}px) scale(1.025)`;
  if(now-lastCityDraw>(reduced.matches?1000:65)) {
    if(equipment.open)traffic.draw(canvas,{camera:activeTool==='watch'?state.channel:2});
    if(outcomeBounds.bottom>0&&outcomeBounds.top<window.innerHeight)traffic.draw(outcome,{poster:true});
    lastCityDraw=now;
  }
}
window.addEventListener('resize',measure,{passive:true});window.addEventListener('pageshow',measure);
new ResizeObserver(measure).observe(view);
equipment.addEventListener('close',()=>{lastCityDraw=-100;if(!modalNavigating)window.scrollTo({top:equipmentScroll,behavior:'instant'});modalNavigating=false;});
document.addEventListener('visibilitychange',()=>{if(audio)audio.master.gain.setTargetAtTime(!document.hidden&&soundOn&&!teaser.open?.32:0,audio.context.currentTime,.12);});
measure();refresh();frameId=requestAnimationFrame(frame);
createScene($('#world'),$('#software'),{},traffic).then(result=>{scene=result;measure();}).catch(error=>console.warn('The illustrated station preview remains available.',error));
