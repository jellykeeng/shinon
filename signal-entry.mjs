const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
const smoother=x=>{const t=clamp(x);return t*t*t*(t*(t*6-15)+10);};
const mix=(a,b,t)=>a+(b-a)*t;
const signals={
  red:{y:42,tint:'176,82,69',preview:.23},
  amber:{y:94,tint:'201,163,91',preview:.29},
  green:{y:145,tint:'121,157,122',preview:.35}
};
const signalNames=Object.keys(signals);

export function createSignalEntrance({reduced,sound,ready=()=>true}){
  const entry=document.querySelector('#entry-dialog');if(!entry)return null;
  const mark=entry.querySelector('.entry-mark'),letters=[...entry.querySelectorAll('[data-letter]')];
  const lamps=[...entry.querySelectorAll('.entry-lamp')],buttons=[...entry.querySelectorAll('[data-entry-lamp]')];
  const curtain=entry.querySelector('.entry-curtain'),aperture=entry.querySelector('[data-entry-aperture]');
  const radiance=entry.querySelector('.entry-radiance'),wordmark=entry.querySelector('.entry-wordmark');
  const root=document.documentElement,aim=[0,0],follow=[0,0];
  const off=new URL('./assets/logo-signal-off.png',import.meta.url).href;
  const on=new URL('./assets/logo-signal-on.png',import.meta.url).href;
  // Luminance makes the edge of the same opening feather into the city underneath.
  const svgNS='http://www.w3.org/2000/svg';
  const gradient=document.createElementNS(svgNS,'radialGradient');
  gradient.id='entry-soft-edge';
  const edge=document.createElementNS(svgNS,'stop');
  for(const [offset,colour] of [[0,'black'],[.68,'black'],[1,'white']]){
    const stop=offset===.68?edge:document.createElementNS(svgNS,'stop');
    stop.setAttribute('offset',offset);stop.setAttribute('stop-color',colour);gradient.append(stop);
  }
  curtain.querySelector('defs').append(gradient);
  aperture.setAttribute('fill','url(#entry-soft-edge)');
  const ring=document.createElement('div');ring.className='entry-light-ring';ring.setAttribute('aria-hidden','true');
  radiance.after(ring);

  let phase='closed',opened=0,started=0,last=0,hover=null,pinned=null,lit=null,pulse=0;
  let waitingPose={x:0,y:0,rx:0,ry:0,letters:[]},launch=null;
  let preview={x:0,y:0,radius:0},source=null;

  function paint(){
    const focused=buttons.find(button=>button.matches(':focus-visible'))?.dataset.entryLamp;
    const light=phase==='arming'||phase==='entering'?'green':hover||focused||pinned;
    if(light===lit)return;
    lit=light;
    entry.dataset.lit=light||'none';
    if(light)entry.style.setProperty('--entry-tint',signals[light].tint);
    for(const [i,lamp] of lamps.entries()){
      lamp.querySelector('image').setAttribute('href',light===signalNames[i]?on:off);
    }
  }

  function resetArtwork(){
    mark.style.opacity='1';mark.style.transform='none';
    letters.forEach(letter=>letter.style.transform='none');
    aperture.setAttribute('r','0');edge.setAttribute('offset','.68');
    radiance.style.opacity='0';ring.style.opacity='0';
    preview={x:0,y:0,radius:0};
  }

  function lightPoint(colour){
    const bounds=entry.getBoundingClientRect(),matrix=wordmark.getScreenCTM();
    if(!matrix)return null;
    const point=wordmark.createSVGPoint();point.x=313;point.y=signals[colour].y;
    const screen=point.matrixTransform(matrix);
    const x=screen.x-bounds.left,y=screen.y-bounds.top;
    return {x,y,shorter:Math.min(bounds.width,bounds.height),
      bulb:wordmark.getBoundingClientRect().width*.0265,
      cover:Math.hypot(Math.max(x,bounds.width-x),Math.max(y,bounds.height-y))+8};
  }

  function position(element,x,y,width){
    element.style.left=x+'px';element.style.top=y+'px';element.style.width=width+'px';
  }

  function reveal(point,radius,glowRadius,intensity){
    aperture.setAttribute('cx',point.x);aperture.setAttribute('cy',point.y);
    aperture.setAttribute('r',radius);
    position(radiance,point.x,point.y,2*glowRadius);radiance.style.opacity=String(intensity);
  }

  function previewLight(now,dt){
    const point=lit?lightPoint(lit):null;
    const immediate=reduced.matches,blend=immediate?1:1-Math.exp(-dt/118);
    const beat=pulse?(now-pulse)/760:1;
    let goal=0;
    if(point){
      if(preview.radius<1){preview.x=point.x;preview.y=point.y;}
      preview.x=mix(preview.x,point.x,blend);
      preview.y=mix(preview.y,point.y,blend);
      const kick=immediate?0:smooth(beat*7)*(1-smooth(beat));
      goal=point.shorter*(signals[lit].preview+.12*kick);
    }
    preview.radius=mix(preview.radius,goal,blend);
    const size=point?point.shorter:Math.min(innerWidth,innerHeight);
    const glow=clamp(preview.radius/(size*.30));
    reveal(preview,preview.radius,preview.radius*1.23,.70*glow);
    const visible=point&&pulse&&beat<1&&!immediate;
    if(visible){
      position(ring,point.x,point.y,2*mix(point.bulb*.95,point.shorter*.16,smoother(beat)));
      ring.style.opacity=String(.57*(1-smooth(beat)));
    }else ring.style.opacity='0';
  }

  function finish(){
    phase='closed';entry.dataset.state='closed';entry.close();resetArtwork();document.body.classList.remove('entry-active','entry-travelling');
    for(const key of ['--station-alpha','--station-copy','--station-progress'])root.style.removeProperty(key);
    try{sessionStorage.setItem('shinon-entry-seen','1');}catch{}
    document.querySelector('.brand')?.focus({preventScroll:true});
  }

  function open(){
    phase='waiting';opened=last=performance.now();hover=pinned=null;pulse=0;
    aim.fill(0);follow.fill(0);resetArtwork();lit=undefined;paint();
    entry.dataset.state='waiting';entry.dataset.progress='0';curtain.style.opacity='.54';
    for(const button of buttons)if(button.hasAttribute('aria-pressed'))button.setAttribute('aria-pressed','false');
    root.style.setProperty('--station-alpha','1');root.style.setProperty('--station-copy','0');root.style.setProperty('--station-progress','0');
    document.body.classList.remove('entry-travelling');document.body.classList.add('entry-active');
    if(!entry.open)entry.showModal();entry.focus({preventScroll:true});document.querySelector('#brand-story')?.scrollIntoView({behavior:'instant'});
  }

  function begin(){
    if(phase!=='waiting')return;
    if(reduced.matches){finish();return;}
    phase='arming';entry.dataset.state='arming';paint();
  }

  function tick(now){
    const dt=Math.min(80,Math.max(0,now-last));last=now;if(phase==='closed')return 1;
    if(phase==='waiting'||phase==='arming'){
      paint();
      if(!reduced.matches){
        const rate=1-Math.exp(-dt/150);for(let i=0;i<2;i++)follow[i]+=(aim[i]-follow[i])*rate;
        const age=(now-opened)/1000;
        waitingPose={x:follow[0]*9,y:follow[1]*6+Math.sin(age*1.2)*1.6,rx:-follow[1]*4,ry:follow[0]*5,letters:[]};
        mark.style.transform=`perspective(1100px) translate3d(${waitingPose.x}px,${waitingPose.y}px,0) rotateX(${waitingPose.rx}deg) rotateY(${waitingPose.ry}deg)`;
        for(const [i,letter] of letters.entries()){
          const rise=1-smooth((age-i*.055)/.65),y=rise*14+Math.sin(age*1.4-i*.65)*.65;
          waitingPose.letters.push(y);letter.style.transform=`translate(0,${y}px)`;
        }
      }
      previewLight(now,dt);
      const armedFor=now-pulse;
      if(phase==='arming'&&armedFor>=150&&(ready()||armedFor>=1600)){
        source=lightPoint('green');
        if(source){
          launch={pose:waitingPose,light:{...preview}};
          phase='entering';started=now;entry.dataset.state='entering';
          document.body.classList.add('entry-travelling');ring.style.opacity='0';
        }
      }
      return 0;
    }
    if(reduced.matches){finish();return 1;}
    const p=clamp((now-started)/3050),opening=smoother((p-.04)/.49),drift=1-smoother(p/.31);
    const {pose,light}=launch;
    const point={x:mix(light.x,source.x,smoother(p/.14)),y:mix(light.y,source.y,smoother(p/.14))};
    const radius=mix(light.radius,source.cover,opening);
    mark.style.transform=`perspective(1100px) translate3d(${pose.x*drift}px,${pose.y*drift}px,0) rotateX(${pose.rx*drift}deg) rotateY(${pose.ry*drift}deg)`;
    mark.style.opacity=String(1-smoother((p-.16)/.27));
    letters.forEach((letter,i)=>letter.style.transform=`translate(0,${(pose.letters[i]||0)*drift}px)`);
    edge.setAttribute('offset',String(.68+.20*smoother(p/.22)));
    reveal(point,radius,radius*1.23,(.74+.14*smoother(p/.16))*(1-smoother((p-.21)/.33)));
    curtain.style.opacity=String(.54*(1-smoother((p-.52)/.16)));
    root.style.setProperty('--station-progress',p);root.style.setProperty('--station-copy',smoother((p-.50)/.45));entry.dataset.progress=p.toFixed(4);
    if(p>=1){finish();return 1;}return p;
  }

  entry.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse'||phase!=='waiting')return;
    aim[0]=event.clientX/innerWidth-.5;aim[1]=event.clientY/innerHeight-.5;
    hover=event.target.closest?.('[data-entry-lamp]')?.dataset.entryLamp||null;
  },{passive:true});
  entry.addEventListener('pointerleave',()=>{aim.fill(0);hover=null;paint();});
  entry.addEventListener('keydown',()=>{hover=null;});
  for(const button of buttons){
    const colour=button.dataset.entryLamp;
    button.addEventListener('pointerenter',event=>{
      if(phase==='waiting'&&event.pointerType!=='touch'){hover=colour;paint();}
    });
    button.addEventListener('pointerleave',()=>{hover=null;paint();});
    button.addEventListener('click',()=>{
      if(phase!=='waiting')return;
      pulse=performance.now();
      if(colour==='green'){sound('call');begin();return;}
      pinned=pinned===colour?null:colour;
      for(const other of buttons)if(other.hasAttribute('aria-pressed'))other.setAttribute('aria-pressed',String(other.dataset.entryLamp===pinned));
      paint();sound('key');
    });
  }
  document.querySelectorAll('[data-replay-intro]').forEach(button=>button.addEventListener('click',open));
  entry.addEventListener('cancel',event=>{event.preventDefault();finish();});
  addEventListener('resize',()=>{
    if(phase!=='entering')return;
    const next=lightPoint('green');
    if(!next)return;
    launch.light.x+=next.x-source.x;launch.light.y+=next.y-source.y;
    launch.light.radius*=next.shorter/source.shorter;source=next;
  },{passive:true});
  let seen=false;try{seen=sessionStorage.getItem('shinon-entry-seen')==='1';}catch{}
  if(!seen&&!location.hash&&!document.body.dataset.initialChannel)open();
  return {tick,get active(){return entry.open;},get light(){return phase==='closed'?null:lit;}};
}
