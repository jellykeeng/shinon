import {archiveItems,archivePaths,archiveHome,archiveAsset,firstItemForScreen,mainFilmScreen,screenTitles,archivePose,filmControls,drawPowerMark} from './station-archive-data.mjs?v=48';
import {createStationFilm} from './station-film.mjs?v=36';
import {pinSurface} from './station-projection.mjs?v=40';
import {placeInEquipmentView} from './station-equipment-camera.mjs?v=91';

export function createStationArchive({reduced,getModel,ready,onActivate=()=>{},sound=()=>{}}){
  const items=archiveItems,byId=id=>items.findIndex(item=>item.id===id),wrap=i=>(i+items.length)%items.length;
  const panel=document.createElement('section');panel.id='station-archive';panel.className='station-archive';panel.hidden=true;panel.setAttribute('aria-label','Station monitors');
  panel.innerHTML=`<button type="button" class="station-archive-back" aria-label="Step back into the station">← Station</button><div class="station-archive-dock"><button type="button" data-archive-step="-1" aria-label="Previous monitor">←</button><div class="station-archive-caption" aria-live="polite" aria-atomic="true"><h2></h2></div><button type="button" data-archive-step="1" aria-label="Next monitor">→</button><button type="button" class="station-archive-zoom" aria-label="Look closer at the monitor" aria-pressed="false">+</button></div><div class="station-video-controls" hidden><button type="button" data-archive-play aria-label="Play video">Play</button><input type="range" min="0" max="100" value="0" step="0.1" aria-label="Video progress"><button type="button" data-archive-mute aria-label="Unmute video">Sound off</button></div>`;
  const power=document.createElement('button');
  power.type='button';power.className='station-crt-power';power.hidden=true;
  power.setAttribute('aria-label','Main film monitor power');
  power.setAttribute('aria-pressed','false');
  const powerMark=drawPowerMark(document.createElement('canvas'));
  powerMark.setAttribute('aria-hidden','true');
  power.append(powerMark);
  panel.querySelector('.station-archive-back').after(power);
  const lamp=document.createElement('span');lamp.className='station-crt-lamp';lamp.hidden=true;lamp.setAttribute('aria-hidden','true');panel.append(lamp);
  const videoStatus=document.createElement('p');videoStatus.className='station-crt-status';videoStatus.hidden=true;panel.append(videoStatus);
  const description=document.createElement('p');description.id='station-archive-description';description.className='sr-only';panel.append(description);panel.setAttribute('aria-describedby',description.id);
  document.body.append(panel);
  const $=s=>panel.querySelector(s),watch=document.querySelector('#watch');
  const bank=document.querySelector('[data-device="0"]');
  const buttons=screenTitles.map((label,screen)=>{
    const button=document.createElement('button');
    button.type='button';button.className='model-control archive-monitor';
    button.dataset.archiveScreen=screen;
    button.setAttribute('aria-label',`Open ${label} on this monitor`);
    button.hidden=true;
    bank.append(button);
    return button;
  });
  const fallback=document.createElement('img');fallback.className='station-archive-fallback';fallback.alt='';fallback.setAttribute('aria-hidden','true');fallback.hidden=true;document.querySelector('#model-canvas').after(fallback);
  const status=document.querySelector('#announce'),announce=text=>{if(status)status.textContent=text;};
  const film=createStationFilm({reduced,announce,status:videoStatus});
  let phase='idle',index=0,zoom=false,hovered=-1,returnY=0,returnUrl=archiveHome.href+'#watch',returnFocus=null,pushed=false,closingAt=0,modelSeen=null,projectionData=null,restoration='auto',focusedAt=0,fallbackKey='',loadSerial=0,jumpToWatch=false;
  const story=document.querySelector('.station-story'),main=document.querySelector('.narrative'),rail=document.querySelector('.story-rail'),soundToggle=document.querySelector('#sound');
  function inert(active){for(const el of [story,main,rail,soundToggle,...document.querySelectorAll('.skip-link,.model-controls:not([data-device="0"])')])if(el)el.inert=active;}
  function focusScreen(){
    getModel()?.setArchive({open:true,screen:items[index].screen,zoom,hovered,film});
    focusedAt=performance.now();
  }
  function title(){
    const item=items[index],isFilm=item.id==='film';
    description.textContent=isFilm?'Main film on the central CRT.':item.title+' CCTV feed.';
    $('.station-archive-caption h2').textContent=item.title;
    document.title=item.title+' — SHINON';
    panel.dataset.item=item.id;
  }
  function writeUrl(){history.replaceState({...history.state,shinonArchive:{id:items[index].id,returnY,returnUrl,pushed}},'',new URL('#'+items[index].id,archiveHome));}
  function select(next,{url=true}={}){
    next=wrap(next);if(next===index&&phase!=='idle')return;
    if(items[index].id==='film')film.stop();
    index=next;zoom=false;$('.station-archive-zoom').setAttribute('aria-pressed','false');$('.station-archive-zoom').setAttribute('aria-label','Look closer at the monitor');$('.station-archive-zoom').textContent='+';title();
    if(phase==='focused')focusScreen();if(url&&phase!=='idle')writeUrl();
    if(!reduced.matches)$('.station-archive-caption').animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'translateY(0)'}],{duration:400,easing:'ease-out'});
    sound();
  }
  function open(id,{direct=false,fromHistory=false,trigger=null}={}){
    const next=byId(id);if(next<0)return;
    if(phase!=='idle'&&phase!=='closing'){select(next,{url:!fromHistory});return;}
    const saved=fromHistory?history.state?.shinonArchive:null;
    returnY=saved?.returnY??(direct?watch.offsetTop:scrollY);returnUrl=saved?.returnUrl||(direct?archiveHome.href+'#watch':location.href);returnFocus=trigger||document.activeElement;pushed=Boolean(saved?.pushed)||(!direct&&!fromHistory);restoration=history.scrollRestoration;history.scrollRestoration='manual';
    if(!direct&&!fromHistory)history.pushState({...history.state,shinonArchive:{id,returnY,returnUrl,pushed}},'',new URL('#'+id,archiveHome));
    index=next;zoom=false;hovered=-1;$('.station-archive-zoom').setAttribute('aria-pressed','false');$('.station-archive-zoom').setAttribute('aria-label','Look closer at the monitor');$('.station-archive-zoom').textContent='+';title();phase='travelling';panel.hidden=false;panel.dataset.stage=phase;document.body.classList.add('archive-open');document.body.classList.remove('archive-closing');inert(true);
    jumpToWatch=direct||fromHistory||reduced.matches;
    scrollTo({top:watch.offsetTop,behavior:jumpToWatch?'instant':'smooth'});
    if(direct)writeUrl();onActivate();$('.station-archive-back').focus({preventScroll:true});
  }
  function close(){
    if(phase==='idle'||phase==='closing')return;
    if(items[index].id==='film')film.stop();
    const hadFocus=phase==='focused';phase='closing';closingAt=performance.now()+(hadFocus&&!reduced.matches?1300:0);panel.dataset.stage=phase;document.body.classList.add('archive-closing');
    getModel()?.setArchive({open:false,hovered:-1});
  }
  function requestClose(){if(phase==='idle'||phase==='closing')return;if(pushed&&history.state?.shinonArchive)history.back();else{const state={...history.state};delete state.shinonArchive;history.replaceState(state,'',returnUrl);close();}}
  function finishClose(){
    phase='idle';panel.hidden=true;panel.dataset.stage=phase;fallback.hidden=true;fallbackKey='';loadSerial++;document.body.classList.remove('archive-open','archive-closing','archive-focused','archive-fallback');inert(false);history.scrollRestoration=restoration;
    document.title='SHINON — KEEP THE CITY MOVING';
    const state={...history.state};delete state.shinonArchive;history.replaceState(state,'',returnUrl);
    scrollTo({top:returnY,behavior:reduced.matches?'instant':'smooth'});if(returnFocus?.isConnected&&!returnFocus.closest('dialog:not([open])'))returnFocus.focus({preventScroll:true});else document.querySelector('.brand')?.focus({preventScroll:true});
  }
  power.addEventListener('click',()=>film.toggle());
  $('.station-archive-back').addEventListener('click',requestClose);
  for(const button of panel.querySelectorAll('[data-archive-step]'))button.addEventListener('click',()=>select(index+Number(button.dataset.archiveStep)));
  $('.station-archive-zoom').addEventListener('click',()=>{zoom=!zoom;$('.station-archive-zoom').setAttribute('aria-pressed',String(zoom));$('.station-archive-zoom').setAttribute('aria-label',zoom?'Step back from the monitor':'Look closer at the monitor');$('.station-archive-zoom').textContent=zoom?'−':'+';if(phase==='focused')focusScreen();sound();});
  $('[data-archive-play]').addEventListener('click',()=>film.togglePlayback());
  $('[data-archive-mute]').addEventListener('click',()=>{film.media.muted=!film.media.muted;});
  $('.station-video-controls input').addEventListener('input',event=>{
    const proportion=Number(event.target.value)/100;
    film.seek(film.duration*proportion);
  });
  for(const button of buttons){
    const screen=Number(button.dataset.archiveScreen);
    button.addEventListener('click',()=>open(firstItemForScreen(screen).id,{trigger:button}));
    const hover=on=>{hovered=on?screen:-1;getModel()?.setArchive({hovered});button.classList.toggle('is-hovered',on);};
    button.addEventListener('pointerenter',()=>hover(true));button.addEventListener('pointerleave',()=>hover(false));button.addEventListener('focus',()=>hover(true));button.addEventListener('blur',()=>hover(false));
  }
  addEventListener('keydown',event=>{
    if(phase==='idle'||document.querySelector('dialog[open]'))return;
    if(event.key==='Escape'){event.preventDefault();requestClose();}
    if(event.target.matches('input'))return;
    if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();select(index+(event.key==='ArrowRight'?1:-1));}
  });
  document.addEventListener('click',event=>{
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey)return;
    const link=event.target.closest('a[href]');if(!link||link.target==='_blank'||link.hasAttribute('download'))return;
    const url=new URL(link.href);if(url.origin!==archiveHome.origin||!url.pathname.startsWith(archiveHome.pathname))return;
    const relative=url.pathname.slice(archiveHome.pathname.length),id=archivePaths[relative]||(byId(url.hash.slice(1))>=0?url.hash.slice(1):null);
    if(id){event.preventDefault();open(id,{trigger:link});}
    else if(phase!=='idle'&&(link.classList.contains('brand')||document.getElementById(url.hash.slice(1))?.matches('[data-scene]'))){event.preventDefault();const target=link.classList.contains('brand')?document.querySelector('#brand-story'):document.getElementById(url.hash.slice(1));returnY=target.offsetTop;returnUrl=new URL('#'+target.id,archiveHome).href;requestClose();}
  });
  addEventListener('popstate',()=>{const id=history.state?.shinonArchive?.id||location.hash.slice(1);if(byId(id)>=0)open(id,{fromHistory:true});else close();});
  fetch(archiveAsset('portfolio-media.json?v=37')).then(r=>{
    if(!r.ok)throw new Error('Media slots are unavailable.');
    return r.json();
  }).then(data=>{
    if(data.mainFilm?.src)film.configure(archiveAsset(data.mainFilm.src));
    getModel()?.setArchive({film});
  }).catch(()=>announce('The main film is unavailable.'));
  fetch(archiveAsset('assets/station-archive/poses.json?v=48')).then(r=>r.json()).then(data=>projectionData=data).catch(()=>{});

  function showFallback(){
    const item=items[index],layout=innerWidth/innerHeight<.8?'portrait':'landscape',key=`${layout}-${item.id}${zoom?'-close':''}`;
    document.body.classList.add('archive-fallback');
    if(key!==fallbackKey){
      fallbackKey=key;const serial=++loadSerial,image=new Image();image.onload=()=>{if(serial!==loadSerial)return;fallback.src=image.src;fallback.hidden=false;if(!reduced.matches)fallback.animate([{opacity:0},{opacity:1}],{duration:600,easing:'ease-out'});};image.src=archiveAsset(`assets/station-archive/${key}.jpg?v=48`);
    }
  }
  function fallbackPose(){
    const layout=innerWidth/innerHeight<.8?'portrait':'landscape';
    const key=phase==='focused'?`${layout}-${items[index].id}${zoom?'-close':''}`:`${layout}-overview`;
    return projectionData?.[key];
  }
  function projectionFor(screen,view=null){
    const model=getModel();if(model)return model.projectScreen(screen);
    const pose=fallbackPose(),value=pose?.screens?.[screen];if(!value)return null;
    const scale=Math.max(innerWidth/pose.width,innerHeight/pose.height),ox=(innerWidth-pose.width*scale)/2,oy=(innerHeight-pose.height*scale)/2;
    const corners=value.corners.map(p=>placeInEquipmentView({x:p.x*scale+ox,y:p.y*scale+oy,z:p.z},view));
    return {...value,corners,visible:value.visible&&corners.some(point=>point.x>0&&point.x<innerWidth&&point.y>0&&point.y<innerHeight)};
  }
  function controlPoint(name){
    const model=getModel();if(model)return model.projectFilmControl(name);
    const pose=fallbackPose();if(!pose)return null;
    const {center,diameter}=filmControls[name];
    const camera=archivePose(mainFilmScreen,pose.width/pose.height,zoom);
    const scale=Math.max(innerWidth/pose.width,innerHeight/pose.height);
    const unit=scale*pose.height/(2*Math.tan(camera.fov*Math.PI/360)*(center[0]-camera.position[0]));
    return {x:innerWidth/2+(center[2]-camera.position[2])*unit,y:innerHeight/2-(center[1]-camera.position[1])*unit,size:diameter*unit,visible:true};
  }
  function positionControl(control,target,minimum){
    const size=Math.max(target.size,minimum);
    control.style.cssText=`left:${target.x}px;top:${target.y}px;width:${size}px;height:${size}px`;
  }
  function layoutFilm(){
    const model=getModel(),active=phase==='focused'&&items[index].id==='film';
    const projection=active?projectionFor(mainFilmScreen):null;
    const visible=Boolean(projection?.corners.every(point=>point.z<1));
    film.present(visible,Boolean(model));
    if(visible)pinSurface(film.surface,projection.corners,768,508);
    const point=visible?controlPoint('power'):null;
    power.hidden=!point?.visible||point.x<0||point.x>innerWidth||point.y<0||point.y>innerHeight;
    if(!power.hidden){
      positionControl(power,point,44);
      const {markWidth,diameter}=filmControls.power;
      power.style.setProperty('--switch-mark',`${point.size*markWidth/diameter}px`);
      power.toggleAttribute('data-fallback',!model);
      power.disabled=!film.ready;
      power.setAttribute('aria-pressed',String(film.powered));
      power.title=film.powered?'Power off':'Power on';
    }
    const indicator=visible&&!model?controlPoint('lamp'):null;
    lamp.hidden=!indicator;
    if(indicator){positionControl(lamp,indicator,0);lamp.toggleAttribute('data-lit',film.powered);}
  }
  const initial=byId(location.hash.slice(1))>=0?location.hash.slice(1):document.body.dataset.initialChannel;
  if(initial)open(initial,{direct:!history.state?.shinonArchive,fromHistory:Boolean(history.state?.shinonArchive)});
  return {
    get active(){return phase!=='idle';},
    tick(route,now){
      const model=getModel();if(model!==modelSeen){modelSeen=model;if(model){model.setArchive({open:phase==='focused',screen:items[index].screen,zoom,film});document.body.classList.remove('archive-fallback');fallback.hidden=true;}}
      if(phase==='travelling'&&jumpToWatch&&Math.abs(scrollY-watch.offsetTop)>1)scrollTo({top:watch.offsetTop,behavior:'instant'});
      if(phase==='travelling'&&Math.abs(route-1)<.006&&ready()){phase='focused';panel.dataset.stage=phase;document.body.classList.add('archive-focused');focusScreen();}
      if(phase==='focused'||phase==='closing'){if(Math.abs(scrollY-watch.offsetTop)>1)scrollTo({top:watch.offsetTop,behavior:'instant'});}
      if(phase==='closing'&&now>=closingAt)finishClose();
      if(phase==='focused'&&!model)showFallback();
      const media=phase==='focused'&&items[index].id==='film'&&film.powered&&film.ready?film.media:null;$('.station-video-controls').hidden=!media;
      if(media){
        const paused=!film.playing,duration=film.duration,time=film.position;
        $('[data-archive-play]').textContent=paused?'Play':'Pause';$('[data-archive-play]').setAttribute('aria-label',paused?'Play video':'Pause video');
        $('[data-archive-mute]').textContent=media.muted?'Sound off':'Sound on';$('[data-archive-mute]').setAttribute('aria-label',media.muted?'Unmute video':'Mute video');
        if(document.activeElement!==$('.station-video-controls input'))$('.station-video-controls input').value=duration?time/duration*100:0;
      }
      panel.style.setProperty('--archive-ui',phase==='focused'?Math.min(1,(now-focusedAt)/700):0);
    },
    layout(route,view){
      layoutFilm();
      for(const button of buttons){
        const projection=projectionFor(Number(button.dataset.archiveScreen),phase==='focused'?null:view),visible=Math.abs(route-1)<.11&&phase!=='closing'&&projection?.visible;
        button.hidden=!visible;if(!visible)continue;
        const xs=projection.corners.map(p=>p.x),ys=projection.corners.map(p=>p.y),x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
        button.style.left=x+'px';button.style.top=y+'px';button.style.width=w+'px';button.style.height=h+'px';button.style.clipPath='polygon('+projection.corners.map(p=>`${(p.x-x)/w*100}% ${(p.y-y)/h*100}%`).join(',')+')';button.style.transform='none';button.title=screenTitles[Number(button.dataset.archiveScreen)];
      }
    }
  };
}
