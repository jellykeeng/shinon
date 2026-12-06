import {createStationWalk} from './station-walk.mjs?v=42';

const movementKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown']);

export function createStationRoam({reduced,getView,announce}){
  const main=document.querySelector('#main');
  document.body.insertAdjacentHTML('beforeend',`
    <button type="button" class="roam-launch" aria-keyshortcuts="P" aria-label="Free roam">
      <kbd aria-hidden="true">P</kbd> Free roam
    </button>
    <p class="roam-notice" role="status" hidden></p>
    <section class="roam-controls" aria-label="Free roam" hidden>
      <div class="roam-look" tabindex="0" aria-label="Drag to look around"></div>
      <header class="roam-band">
        <span>Free roam <strong data-roam-level></strong></span>
        <button type="button" class="roam-exit" aria-keyshortcuts="P Escape">Exit <kbd aria-hidden="true">P</kbd></button>
      </header>
      <button type="button" class="roam-pole" aria-keyshortcuts="E" hidden><kbd aria-hidden="true">E</kbd> Slide down</button>
      <footer class="roam-footer">
        <p class="roam-hint"><kbd>W A S D</kbd> Move <span>·</span> Drag to look</p>
        <div class="roam-touch" aria-label="Move">
          <button type="button" data-roam-move="KeyW" aria-label="Move forward">↑</button>
          <button type="button" data-roam-move="KeyA" aria-label="Move left">←</button>
          <button type="button" data-roam-move="KeyS" aria-label="Move backward">↓</button>
          <button type="button" data-roam-move="KeyD" aria-label="Move right">→</button>
        </div>
        <nav class="roam-floors" aria-label="Go to floor">
          <button type="button" data-roam-floor="3" aria-label="Go to floor 3">3F</button>
          <button type="button" data-roam-floor="2" aria-label="Go to floor 2">2F</button>
          <button type="button" data-roam-floor="1" aria-label="Go to floor 1">1F</button>
        </nav>
      </footer>
    </section>`);
  const launch=document.querySelector('.roam-launch'),hud=document.querySelector('.roam-controls');
  const look=hud.querySelector('.roam-look'),stop=hud.querySelector('.roam-exit'),pole=hud.querySelector('.roam-pole');
  const levelLabel=hud.querySelector('[data-roam-level]'),floors=[...hud.querySelectorAll('[data-roam-floor]')];
  const notice=document.querySelector('.roam-notice'),walk=createStationWalk({reduced});
  const down=new Set(),touch=new Map();
  let active=false,drag=null,returnFocus=null,wasInert=false,noticeTimer=0,shownLevel='';
  const aspect=()=>innerWidth/innerHeight;

  function clearMotion(){
    down.clear();touch.clear();drag=null;
    look.classList.remove('looking');
  }

  function message(text){
    clearTimeout(noticeTimer);
    notice.textContent=text;notice.hidden=false;
    noticeTimer=setTimeout(()=>{notice.hidden=true;},3200);
  }

  function start(){
    const {ready,model,blocked,route}=getView();
    if(blocked)return;
    if(!model){message(ready?'Free roam needs the live 3D view.':'The station is loading.');return;}
    const scene=Math.max(1,Math.min(4,Math.round(route)));
    walk.enter(scene===4?1:4-scene,aspect(),scene===4);
    clearMotion();notice.hidden=true;
    returnFocus=document.activeElement;wasInert=main.inert;main.inert=true;
    active=true;document.body.classList.add('free-roam');
    hud.hidden=false;look.focus({preventScroll:true});
    announce('Free roam. Use W A S D to move and drag to look around. Press P to return.');
  }

  function exit(){
    if(!active)return;
    clearMotion();active=false;hud.hidden=true;
    document.body.classList.remove('free-roam');main.inert=wasInert;
    const previous=returnFocus?.isConnected&&returnFocus.getClientRects().length?returnFocus:launch;
    previous.focus({preventScroll:true});returnFocus=null;
    announce('Returned to the station tour.');
  }

  function slide(){
    if(walk.descend()){clearMotion();look.focus({preventScroll:true});}
  }

  function goFloor(level){
    if(walk.travelling||(walk.level===level&&!walk.outside))return;
    clearMotion();walk.enter(level,aspect());
  }

  launch.addEventListener('click',start);stop.addEventListener('click',exit);pole.addEventListener('click',slide);
  for(const floor of floors)floor.addEventListener('click',()=>goFloor(Number(floor.dataset.roamFloor)));
  window.addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||event.target.closest?.('input,textarea,select,[contenteditable]'))return;
    if(event.code==='KeyP'||event.key.toLowerCase()==='p'){
      if(event.repeat||getView().blocked)return;
      event.preventDefault();if(active)exit();else start();return;
    }
    if(!active||getView().blocked)return;
    if(event.key==='Escape'){event.preventDefault();exit();return;}
    if(event.code==='KeyE'&&walk.nearPole()){event.preventDefault();if(!event.repeat)slide();return;}
    if(movementKeys.has(event.code)){event.preventDefault();down.add(event.code);}
  });
  window.addEventListener('keyup',event=>down.delete(event.code));
  window.addEventListener('blur',clearMotion);
  window.addEventListener('popstate',exit);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)clearMotion();});

  look.addEventListener('pointerdown',event=>{
    if(!active||drag||event.button!==0||walk.travelling)return;
    look.setPointerCapture(event.pointerId);drag={id:event.pointerId,x:event.clientX,y:event.clientY};
    look.classList.add('looking');event.preventDefault();
  });
  look.addEventListener('pointermove',event=>{
    if(drag?.id!==event.pointerId)return;
    walk.rotate((event.clientX-drag.x)*.0039,(drag.y-event.clientY)*.0035);
    drag.x=event.clientX;drag.y=event.clientY;
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])look.addEventListener(event,e=>{
    if(drag?.id===e.pointerId){drag=null;look.classList.remove('looking');}
  });
  for(const button of hud.querySelectorAll('[data-roam-move]')){
    button.addEventListener('pointerdown',event=>{
      button.setPointerCapture(event.pointerId);touch.set(event.pointerId,button.dataset.roamMove);
      event.preventDefault();
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(event,e=>touch.delete(e.pointerId));
  }

  return {
    get active(){return active;},
    step(dt){
      if(!active)return null;
      const {model,blocked}=getView();
      if(!model||blocked){exit();return null;}
      const touched=new Set(touch.values()),held=key=>Number(down.has(key)||touched.has(key));
      const pose=walk.step(dt,aspect(),[held('KeyD')-held('KeyA'),held('KeyW')-held('KeyS')],
        [held('ArrowRight')-held('ArrowLeft'),held('ArrowUp')-held('ArrowDown')]);
      const nextLevel=walk.outside?'Field':walk.level+'F';
      if(nextLevel!==shownLevel){
        shownLevel=nextLevel;levelLabel.textContent=nextLevel;
        for(const floor of floors)floor.setAttribute('aria-pressed',String(!walk.outside&&Number(floor.dataset.roamFloor)===walk.level));
      }
      pole.hidden=!walk.nearPole();
      return pose;
    }
  };
}
