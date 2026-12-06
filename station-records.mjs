import {stationPose} from './station-camera.mjs?v=27';
import {manualStand,operatorManual,recordSurface} from './station-records-data.mjs?v=47';
import {pinSurface} from './station-projection.mjs?v=40';
import {placeInEquipmentView} from './station-equipment-camera.mjs?v=91';
import {mountPaperTurn} from './manual-paper-turn.mjs?v=61';

const picture = (name,alt,width=820,height=343,format='png') => `
  <img class="manual-illustration" src="${new URL('./assets/records/'+name+'-transparent.'+format,import.meta.url).href}" alt="${alt}" width="${width}" height="${height}" loading="lazy" decoding="async">`;
const recordsMarkup = `
  <dialog class="station-record-dialog manual-dialog" aria-labelledby="manual-title">
    <div class="manual-book">
      <header class="record-bar">
        <h2 class="sr-only" id="manual-title">Operator manual</h2>
        <button type="button" data-close autofocus>Close <span aria-hidden="true">×</span></button>
      </header>
      <div class="manual-binding">
        <div class="manual-pages">
          <section class="manual-leaf manual-left manual-intro manual-plate">
            <p class="manual-mark">City Traffic Service</p>
            <h3 class="manual-first"><span>Your first</span> <em>shift</em></h3>
            <p class="manual-prose">When the city’s AI goes offline, report to your floor.</p>
            <p class="manual-prose">Plug your wired headset into your workstation before putting it on. Speak to check the line.</p>
            ${picture('manual-city','Cars waiting at an elevated crossing after the city AI goes offline',820,343,'webp')}
          </section>
          <section class="manual-leaf manual-right">
            <h3>Control station</h3>
            <figure class="manual-map">
              ${picture('station-diagram','Station cross-section showing the three workrooms and the shared pole',820,404,'webp')}
              <figcaption>
                <dl class="manual-floors">
                  <div><dt>3F · Red</dt><dd>Watch the roads</dd></div>
                  <div><dt>2F · Yellow</dt><dd>Change the signals</dd></div>
                  <div><dt>1F · Green</dt><dd>Keep the equipment running</dd></div>
                </dl>
                <p class="manual-layout-note">The wired headsets carry speech automatically between the separate rooms. The shared pole connects the floors.</p>
              </figcaption>
            </figure>
          </section>
          <section class="manual-leaf manual-left manual-watch" data-ink="red" hidden>
            <p class="manual-mark">3F · CCTV</p>
            <h3>Watch the roads</h3>
            <div class="manual-flow">
              ${picture('manual-watch','The red-haired operator watches the wall of traffic monitors',820,446)}
              <ol class="manual-steps">
                <li>Scan the live feeds for queues and stopped traffic.</li>
                <li>Find the road label on the feed. Tell Yellow the road number and the signal colour it needs.</li>
                <li>Stay on that feed to verify the signal changes and traffic responds.</li>
              </ol>
            </div>
          </section>
          <section class="manual-leaf manual-right manual-plate" data-ink="yellow" hidden>
            <p class="manual-mark">2F · Signals</p>
            <h3>Send the signal</h3>
            <ol class="manual-steps">
              <li>Match the road number Red called to its white key.</li>
              <li>Press the white key first, then the requested colour. Correct the road selection before sending if needed.</li>
              <li>Wait for Red to verify the signal on CCTV.</li>
            </ol>
            ${picture('manual-signals','The console’s white road keys above three coloured signal keys',820,283)}
          </section>
          <section class="manual-leaf manual-left" data-ink="yellow" hidden>
            <p class="manual-mark">Equipment faults</p>
            <h3>Trace the fault</h3>
            <div class="manual-flow">
              <figure class="manual-headset-detail">
                ${picture('manual-fault','The wired headset rests beside the signal keys with its cable still connected',820,277)}
              </figure>
              <ol class="manual-steps">
                <li>If the line goes quiet, check whether the other operators can still hear you.</li>
                <li>If a CCTV feed drops, identify the monitor or road that is missing.</li>
                <li>If the signal fails to change after the correct keys were pressed, tell Green the console needs attention.</li>
              </ol>
            </div>
          </section>
          <section class="manual-leaf manual-right manual-handoff" data-ink="yellow" hidden>
            <p class="manual-mark">2F → 1F</p>
            <h3>Speak in person</h3>
            <ol class="manual-steps">
              <li>If your headset stops working, set it on the desk with the cable still plugged in.</li>
            </ol>
            ${picture('manual-handoff','The yellow and green operators meet beside the first-floor relay cabinet',820,357)}
            <ol class="manual-steps" start="2">
              <li>Take the pole down to 1F and walk toward Green. Nearby voices become clearer as you approach.</li>
              <li>Say which device failed and what happened when you last used it.</li>
            </ol>
          </section>
          <section class="manual-leaf manual-left manual-relay" data-ink="green" hidden>
            <p class="manual-mark">1F · Repair</p>
            <h3>Restore the relay</h3>
            <div class="manual-flow">
              ${picture('manual-repair','A loose lead clicks into the relay cabinet',820,483)}
              <ol class="manual-steps">
                <li>Use the operator’s report to identify the faulty equipment.</li>
                <li>Reconnect the loose leads to their matching terminals on the relay cabinet.</li>
                <li>Check both connections, then ask the operator to retest the device.</li>
              </ol>
            </div>
          </section>
          <section class="manual-leaf manual-right manual-plate" data-ink="green" hidden>
            <p class="manual-mark">Back on shift</p>
            <h3>Check the line</h3>
            <ol class="manual-steps">
              <li>Speak from separate floors to check that the wired line carries your voices.</li>
              <li>Retest the failed device. For a signal fault, Yellow sends a change and Red checks the road.</li>
              <li>Once the system responds, check traffic on CCTV before calling the next change.</li>
            </ol>
            ${picture('manual-resume','Traffic starts moving through an elevated intersection under manual control')}
          </section>
        </div>
      </div>
      <button class="manual-corner corner-previous" type="button" data-corner="-1" aria-label="Turn the previous page by its corner"></button>
      <button class="manual-corner corner-next" type="button" data-corner="1" aria-label="Turn the next page by its corner"></button>
    </div>
  </dialog>`;

function fallbackProjection(route,view) {
  const w=innerWidth,h=innerHeight;
  const [frameW,frameH]=w/h<.8?[390,844]:[1280,720];
  const {position,target,fov}=stationPose(route,frameW/frameH);
  const unit = v => {const n=Math.hypot(...v);return v.map(value=>value/n);};
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const forward=unit(target.map((value,i)=>value-position[i]));
  const right=unit([-forward[2],0,forward[0]]);
  const up=[-right[2]*forward[1],right[2]*forward[0]-right[0]*forward[2],right[0]*forward[1]];
  const zoom=Math.max(w/frameW,h/frameH)*frameH/(2*Math.tan(fov*Math.PI/360));
  return point=>{
    const relative=point.map((value,i)=>value-position[i]);
    const depth=dot(relative,forward);
    return placeInEquipmentView({x:w/2+zoom*dot(relative,right)/depth,y:h/2-zoom*dot(relative,up)/depth,depth},view);
  };
}

function standFaces(part) {
  const corners=[...recordSurface(part),...recordSurface(part,-part.depth)];
  const faces=[[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[4,5,1,0],[3,2,6,7]];
  const tones=[1,.72,.87,.79,1.10,.68];
  const rgb=[part.edge>>16,(part.edge>>8)&255,part.edge&255];
  return faces.map((face,i)=>({
    points:face.map(index=>corners[index]),
    colour:'rgb('+rgb.map(component=>Math.round(component*tones[i])).join(',')+')'
  }));
}

function drawStand(canvas,faces,project) {
  if(canvas.width!==innerWidth||canvas.height!==innerHeight){
    canvas.width=innerWidth;
    canvas.height=innerHeight;
  }
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  const layers=faces.map(face=>{
    const points=face.points.map(project);
    return {points,colour:face.colour,depth:points.reduce((sum,p)=>sum+p.depth,0)/4};
  }).sort((a,b)=>b.depth-a.depth);
  for(const {points,colour} of layers) {
    const [a,b,c,d]=points;
    const area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
    if(area<=0||points.some(point=>point.depth<=0))continue;
    ctx.beginPath();
    ctx.moveTo(a.x,a.y);
    ctx.lineTo(b.x,b.y);
    ctx.lineTo(c.x,c.y);
    ctx.lineTo(d.x,d.y);
    ctx.closePath();
    ctx.fillStyle=colour;
    ctx.fill();
  }
}

export function createStationRecords({reduced,sound}) {
  document.body.insertAdjacentHTML('beforeend',recordsMarkup);
  const manual=document.querySelector('.manual-dialog');
  const book=manual.querySelector('.manual-book');
  const pages=book.querySelector('.manual-pages'),leaves=[...pages.querySelectorAll('.manual-leaf')];
  const corners=[...book.querySelectorAll('[data-corner]')];
  const narrow=matchMedia('(max-width: 670px)');
  const illustrations=leaves.map(leaf=>leaf.querySelector('.manual-illustration'));
  const decoded=new Map();
  const settledIllustrations=new Set();
  let firstSpreadPrepared=false;
  let page=0,openRequest=0,turn=null,grab=null;

  function pageRange(index) {
    if(narrow.matches)return [index];
    const first=index-index%2;
    return [first,first+1];
  }

  function prepareIllustration(index) {
    if(!decoded.has(index)){
      const illustration=illustrations[index];
      illustration.loading='eager';
      decoded.set(index,illustration.decode().catch(()=>{}).then(()=>{
        settledIllustrations.add(index);
      }));
    }
    return decoded.get(index);
  }

  function prepareNearby() {
    const range=pageRange(page);
    const start=Math.max(0,range[0]-range.length);
    const end=Math.min(illustrations.length,range.at(-1)+range.length+1);
    for(let index=start;index<end;index++)prepareIllustration(index);
  }

  function paintPages(indices,scroll=0) {
    leaves.forEach((leaf,index)=>{leaf.hidden=!indices.includes(index);});
    pages.scrollTop=scroll;
  }

  function showPages(scroll=0) {
    const range=pageRange(page),first=range[0],last=range.at(-1);
    paintPages(range,scroll);
    const heldFocus=corners.find(corner=>corner===document.activeElement);
    corners[0].hidden=first===0;
    corners[1].hidden=last===leaves.length-1;
    if(heldFocus?.hidden)corners.find(corner=>!corner.hidden)?.focus({preventScroll:true});
  }

  function finishTurn(advance) {
    if(!turn)return;
    const current=turn;
    turn=null;
    cancelAnimationFrame(current.frame);
    current.paper.remove();
    if(advance)page=current.next;
    showPages(advance?0:current.scroll);
    if(manual.open)prepareNearby();
  }

  function resetMotion() {
    const held=grab;
    grab=null;
    if(held?.handle.hasPointerCapture(held.pointer))held.handle.releasePointerCapture(held.pointer);
    finishTurn(false);
    book.classList.remove('paper-grabbed');
  }

  function startTurn(direction) {
    if(grab||book.hasAttribute('data-preparing'))return false;
    if(turn)finishTurn(turn.advance===true);
    const before=pageRange(page);
    const next=before[0]+direction*before.length;
    if(next<0||next>=leaves.length)return false;
    if(reduced.matches){
      page=next;
      showPages();
      prepareNearby();
      sound('paper');
      return false;
    }
    const after=pageRange(next),single=before.length===1;
    const forward=direction>0;
    const width=pages.clientWidth/before.length,height=pages.clientHeight,scroll=pages.scrollTop;
    const paper=mountPaperTurn(book,{
      front:leaves[forward?before.at(-1):before[0]],
      reverse:leaves[forward?after[0]:after.at(-1)],
      width,height,scroll,direction
    });
    paintPages(single?after:forward?[before[0],after[1]]:[after[0],before[1]]);
    turn={paper,next,scroll,width,height,direction,progress:0,lift:0,frame:0};
    return true;
  }

  function settleTurn(advance,automatic=false) {
    const current=turn;
    if(!current)return;
    current.advance=advance;
    if(advance)sound('paper');
    const start=performance.now(),from=current.progress,to=advance?1:0;
    const duration=automatic?660:190+330*Math.abs(to-from);
    function draw(now) {
      const fraction=Math.min(1,(now-start)/duration);
      const eased=automatic?fraction*fraction*(3-2*fraction):1-(1-fraction)**3;
      current.paper.pose(from+(to-from)*eased,current.lift*(1-fraction));
      if(fraction<1)current.frame=requestAnimationFrame(draw);
      else finishTurn(advance);
    }
    current.frame=requestAnimationFrame(draw);
  }

  function turnPage(direction) {
    if(startTurn(direction))settleTurn(true,true);
  }

  function dragCorner(event) {
    if(grab?.pointer!==event.pointerId||!turn)return;
    const time=performance.now();
    const distance=turn.direction*(grab.x-event.clientX);
    grab.moved||=Math.hypot(distance,event.clientY-grab.y)>8;
    grab.velocity=turn.direction*(grab.lastX-event.clientX)/Math.max(1,time-grab.time);
    grab.lastX=event.clientX;
    grab.time=time;
    const reach=turn.width*(narrow.matches ? .86 : 1.77);
    const travel=Math.max(0,Math.min(1,distance/reach));
    turn.progress=Math.acos(1-2*travel)/Math.PI;
    turn.lift=Math.max(-.15,Math.min(.10,(event.clientY-grab.y)/turn.height));
    turn.paper.pose(Math.max(.024,turn.progress),turn.lift);
  }

  function releaseCorner(event,cancel=false) {
    if(grab?.pointer!==event.pointerId||!turn)return;
    const {pointer,handle,moved,velocity,time}=grab;
    grab=null;
    book.classList.remove('paper-grabbed');
    if(handle.hasPointerCapture(pointer))handle.releasePointerCapture(pointer);
    const flick=turn.progress>.23&&velocity>.42&&performance.now()-time<90;
    settleTurn(!cancel&&(!moved||turn.progress>=.43||flick));
  }

  function openManual() {
    if(manual.open)return;
    resetMotion();
    page=0;
    showPages();
    const requested=++openRequest;
    const range=pageRange(page);
    const waiting=range.some(index=>!settledIllustrations.has(index));
    book.toggleAttribute('data-preparing',waiting);
    book.setAttribute('aria-busy',String(waiting));
    manual.showModal();
    Promise.all(range.map(prepareIllustration)).then(()=>{
      if(requested!==openRequest||!manual.open)return;
      book.removeAttribute('data-preparing');
      book.removeAttribute('aria-busy');
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        if(requested===openRequest&&manual.open)prepareNearby();
      }));
    });
  }

  for(const handle of corners){
    const direction=Number(handle.dataset.corner);
    handle.addEventListener('pointerdown',event=>{
      if(event.button!==0||reduced.matches||!startTurn(direction))return;
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
      grab={handle,pointer:event.pointerId,x:event.clientX,y:event.clientY,lastX:event.clientX,time:performance.now(),moved:false,velocity:0};
      book.classList.add('paper-grabbed');
      turn.paper.pose(.024);
    });
    handle.addEventListener('pointermove',dragCorner);
    handle.addEventListener('pointerup',event=>releaseCorner(event));
    handle.addEventListener('pointercancel',event=>releaseCorner(event,true));
    handle.addEventListener('lostpointercapture',event=>releaseCorner(event,true));
    handle.addEventListener('click',event=>{
      if(reduced.matches||event.detail===0)turnPage(direction);
    });
  }
  manual.addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey)return;
    if(event.key==='ArrowRight'||event.key==='ArrowLeft'){
      event.preventDefault();
      turnPage(event.key==='ArrowRight'?1:-1);
    }
  });
  manual.querySelector('[data-close]').addEventListener('click',()=>manual.close());
  manual.addEventListener('click',event=>{
    if(event.target===manual)manual.close();
  });
  manual.addEventListener('close',()=>{
    openRequest++;
    resetMotion();
    book.removeAttribute('data-preparing');
    book.removeAttribute('aria-busy');
  });
  narrow.addEventListener('change',()=>{resetMotion();showPages();if(manual.open)prepareNearby();});
  reduced.addEventListener('change',resetMotion);

  const standArt=document.createElement('canvas');
  standArt.className='record-stand-art';
  standArt.setAttribute('aria-hidden','true');
  standArt.hidden=true;
  document.body.append(standArt);
  const standLayers=[...manualStand,operatorManual].flatMap(standFaces);
  let standView='';

  const record=operatorManual;
  const host=document.querySelector('[data-device="'+(record.floor-1)+'"]');
  const art=document.createElement('img');
  art.className='record-prop-art manual-cover-art';
  art.src=record.artwork;
  art.alt='';
  art.hidden=true;
  document.body.append(art);
  const button=document.createElement('button');
  button.type='button';
  button.className='model-control record-prop';
  button.dataset.record=record.id;
  button.setAttribute('aria-label',record.label);
  button.setAttribute('aria-haspopup','dialog');
  button.hidden=true;
  const svgNamespace='http://www.w3.org/2000/svg';
  const outline=document.createElementNS(svgNamespace,'svg');
  const perimeter=document.createElementNS(svgNamespace,'polygon');
  outline.classList.add('record-outline');
  outline.setAttribute('aria-hidden','true');
  outline.append(perimeter);
  button.append(outline);
  button.addEventListener('click',openManual);
  host.append(button);

  return {
    get manualOpen(){return manual.open;},
    layout(route,{model,view,active}){
      let surface=null,project=null;
      if(active&&!firstSpreadPrepared){
        firstSpreadPrepared=true;
        prepareIllustration(0);
        prepareIllustration(1);
      }
      if(active&&Math.abs(route-record.floor)<.105) {
        if(model)surface=model.projectRecord(record);
        else{
          project=fallbackProjection(route,view);
          surface=recordSurface(record).map(project);
        }
      }
      if(!surface) {
        art.hidden=button.hidden=standArt.hidden=true;
        return;
      }
      const xs=surface.map(point=>point.x),ys=surface.map(point=>point.y);
      const left=Math.min(...xs),top=Math.min(...ys);
      const width=Math.max(...xs)-left,height=Math.max(...ys)-top;
      const x=left+width/2,y=top+height/2;
      const visible=x>4&&x<innerWidth-4&&y>4&&y<innerHeight-4;
      art.hidden=!visible||Boolean(model);
      button.hidden=!visible;
      standArt.hidden=!visible||!project;
      if(!visible)return;
      button.style.left=x+'px';
      button.style.top=y+'px';
      const hitWidth=Math.max(44,width),hitHeight=Math.max(44,height);
      button.style.width=hitWidth+'px';
      button.style.height=hitHeight+'px';
      outline.setAttribute('viewBox',`0 0 ${hitWidth} ${hitHeight}`);
      perimeter.setAttribute('points',surface.map(point=>
        `${point.x-x+hitWidth/2},${point.y-y+hitHeight/2}`
      ).join(' '));
      if(project){
        pinSurface(art,surface,128,128);
        const view=innerWidth+'x'+innerHeight+':'+route.toFixed(4);
        if(view!==standView){
          drawStand(standArt,standLayers,project);
          standView=view;
        }
      }
    }
  };
}
