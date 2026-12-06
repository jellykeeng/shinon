import {setupPortfolioIndex} from './portfolio-index.mjs?v=55';

setupPortfolioIndex();

const terminal=document.querySelector('.record-terminal');
const enlarge=terminal.querySelector('[data-enlarge]');
const caption=terminal.querySelector('[data-record-caption]');
const position=terminal.querySelector('[data-record-position]');
const controls=terminal.querySelector('[data-record-controls]');
const indexTitle=terminal.querySelector('#record-index-title');
const viewer=document.querySelector('.image-viewer');
const viewerCaption=viewer.querySelector('figcaption');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const formats=new Map([...terminal.querySelectorAll('[data-record-format]')].map(key=>{
  const name=key.dataset.recordFormat;
  const list=terminal.querySelector(`[data-record-list="${name}"]`);
  return [name,{name,key,list,selected:list.querySelector('[data-record]')}];
}));
const images=formats.get('images');
const mediaByRecord=new Map();
const asset=path=>new URL(path,import.meta.url).href;
let currentFormat;

const loseSync=[
  {transform:'translate(2px, -2px) scaleY(1.014)',filter:'brightness(.86)',easing:'step-end'},
  {transform:'translate(-2px, 3px) scaleY(.987)',filter:'brightness(.6)',offset:.5},
  {transform:'translate(-2px, 3px) scaleY(.987)',filter:'brightness(.6)'}
];
const regainSync=[
  {transform:'translate(1px, -1px) scaleY(1.007)',filter:'brightness(.83)'},
  {transform:'none',filter:'brightness(1)'}
];

function createDisplay(frames){
  let revision=0;
  let animation;

  return async (incoming,tune)=>{
    const ticket=++revision;
    animation?.cancel();
    animation=null;
    const previous=frames.firstElementChild;
    if(previous instanceof HTMLImageElement&&incoming instanceof HTMLImageElement&&previous.src===incoming.src&&previous.alt===incoming.alt)return;
    if(previous instanceof HTMLVideoElement)previous.pause();

    if(!tune||!previous||reducedMotion.matches||typeof frames.animate!=='function'){
      frames.replaceChildren(incoming);
      return;
    }

    const ready=typeof incoming.decode!=='function'||await incoming.decode().then(()=>true,()=>false);
    if(ticket!==revision)return;
    if(!ready||reducedMotion.matches){
      frames.replaceChildren(incoming);
      return;
    }

    animation=frames.animate(loseSync,{duration:76,fill:'forwards'});
    const finished=await animation.finished.then(()=>true,()=>false);
    if(!finished||ticket!==revision)return;

    animation.cancel();
    frames.replaceChildren(incoming);
    animation=reducedMotion.matches?null:frames.animate(regainSync,{duration:100,easing:'ease-out'});
  };
}

const displayRecord=createDisplay(terminal.querySelector('[data-record-frames]'));
const displayFullRecord=createDisplay(viewer.querySelector('[data-viewer-frames]'));
const pageNumber=number=>String(number).padStart(2,'0');
const getRecords=format=>[...format.list.querySelectorAll('[data-record]')];

function makeImage(src,alt){
  const image=new Image();
  image.src=src;
  image.alt=alt;
  return image;
}

function makeRecordContent(format,record){
  if(format===images)return makeImage(record.href,record.dataset.alt);
  const media=mediaByRecord.get(record);
  if(!media){
    const empty=document.createElement('div');
    empty.className='record-empty';
    empty.dataset.format=format.name;
    const aperture=document.createElement('span');
    aperture.className='record-empty-aperture';
    aperture.setAttribute('aria-hidden','true');
    const status=document.createElement('span');
    status.textContent=format.name==='shorts'?'No clip loaded':'No loop loaded';
    empty.append(aperture,status);
    return empty;
  }
  if(!media.video)return makeImage(media.src,media.alt);

  const video=document.createElement('video');
  video.src=media.src;
  video.playsInline=true;
  video.controls=true;
  video.preload='metadata';
  video.loop=format.name==='gif';
  video.setAttribute('aria-label',media.alt);
  if(media.poster)video.poster=media.poster;
  return video;
}

function renderSelection(tune){
  const record=currentFormat.selected;
  const records=getRecords(currentFormat);
  caption.textContent=record.dataset.caption;
  position.textContent=`${pageNumber(records.indexOf(record)+1)} / ${pageNumber(records.length)}`;
  position.hidden=records.length<2;
  controls.hidden=records.length<2;
  enlarge.hidden=currentFormat!==images;
  if(!enlarge.hidden){
    enlarge.href=record.href;
    enlarge.setAttribute('aria-label','Enlarge '+record.dataset.caption);
  }else if(viewer.open)viewer.close();

  displayRecord(makeRecordContent(currentFormat,record),tune&&!viewer.open);
  if(viewer.open){
    viewerCaption.textContent=record.dataset.caption;
    displayFullRecord(makeRecordContent(currentFormat,record),tune);
  }
}

function select(format,record=format.selected,{tune=true,historyMode,hash=record.id}={}){
  if(currentFormat===format&&format.selected===record)return false;
  if(currentFormat!==format){
    for(const entry of formats.values()){
      const active=entry===format;
      entry.list.hidden=!active;
      if(active)entry.key.setAttribute('aria-current','true');
      else entry.key.removeAttribute('aria-current');
    }
    indexTitle.textContent=format.list.dataset.title;
    currentFormat=format;
  }
  format.selected.removeAttribute('aria-current');
  format.selected=record;
  record.setAttribute('aria-current','true');
  renderSelection(tune);
  if(historyMode&&location.hash!=='#'+hash)history[historyMode](history.state,'','#'+hash);
  return true;
}

const plainClick=event=>event.button===0&&!(event.metaKey||event.ctrlKey||event.altKey||event.shiftKey);
document.querySelector('.archive-top-link')?.addEventListener('click',event=>{
  if(!plainClick(event))return;
  event.preventDefault();
  document.querySelector('.site-header .brand')?.focus({preventScroll:true});
  window.scrollTo({top:0});
});

for(const format of formats.values()){
  format.key.addEventListener('click',event=>{
    if(!plainClick(event))return;
    event.preventDefault();
    select(format,format.selected,{historyMode:'pushState',hash:format.name});
  });
  format.list.addEventListener('click',event=>{
    const record=event.target.closest('[data-record]');
    if(!record||!plainClick(event))return;
    event.preventDefault();
    select(format,record,{historyMode:'replaceState'});
  });
}

enlarge.addEventListener('click',event=>{
  if(!plainClick(event))return;
  event.preventDefault();
  viewerCaption.textContent=images.selected.dataset.caption;
  displayFullRecord(makeRecordContent(images,images.selected),false);
  viewer.showModal();
});

function move(step){
  const records=getRecords(currentFormat);
  const next=(records.indexOf(currentFormat.selected)+step+records.length)%records.length;
  select(currentFormat,records[next],{historyMode:'replaceState'});
}

for(const button of terminal.querySelectorAll('[data-record-step]')){
  button.addEventListener('click',()=>move(Number(button.dataset.recordStep)));
}
for(const button of viewer.querySelectorAll('[data-step]')){
  button.addEventListener('click',()=>move(Number(button.dataset.step)));
}

for(const target of [terminal,viewer]){
  target.addEventListener('keydown',event=>{
    if(event.metaKey||event.altKey||event.ctrlKey||event.shiftKey)return;
    if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
    if(event.target.closest('[data-record-format], video')||getRecords(currentFormat).length<2)return;
    event.preventDefault();
    move(event.key==='ArrowRight'?1:-1);
    if(event.target.closest('[data-record]'))currentFormat.selected.focus({preventScroll:true});
  });
}

function selectFromHash(){
  const hash=location.hash.slice(1);
  const format=formats.get(hash);
  if(format)return select(format,format.selected,{tune:false});
  const record=document.getElementById(hash);
  if(record?.hasAttribute('data-record')){
    const owner=[...formats.values()].find(group=>group.list.contains(record));
    if(owner)return select(owner,record,{tune:false});
  }
  if(!currentFormat||!hash)return select(images,images.selected,{tune:false});
  return false;
}

selectFromHash();
addEventListener('hashchange',selectFromHash);

viewer.addEventListener('click',event=>{
  if(event.target!==viewer)return;
  const box=viewer.getBoundingClientRect();
  if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)viewer.close();
});

viewer.addEventListener('close',()=>{
  const target=enlarge.hidden?currentFormat.key:enlarge;
  target.focus({preventScroll:true});
});

function loadMedia(format,items){
  for(const item of items){
    if(!item?.id||!item.src)continue;
    let record=document.getElementById(item.id);
    if(record&&!format.list.contains(record))continue;
    if(!record){
      record=document.createElement('button');
      record.type='button';
      record.className='record-key';
      record.id=item.id;
      record.dataset.record='';
      const icon=document.createElement('span');
      icon.className='record-slot';
      icon.setAttribute('aria-hidden','true');
      record.append(icon,document.createElement('span'));
      format.list.append(record);
    }
    const title=item.title||item.alt||record.dataset.caption||'Recording';
    const poster=item.poster?asset(item.poster):null;
    mediaByRecord.set(record,{
      src:asset(item.src),poster,alt:item.alt||title,
      video:format.name==='shorts'||/\.(mp4|webm|mov)([?#]|$)/i.test(item.src)
    });
    record.dataset.caption=title;
    record.lastElementChild.textContent=title;
    if(poster)record.firstElementChild.replaceWith(makeImage(poster,''));
  }
}

fetch(asset('./portfolio-media.json?v=48'))
  .then(response=>response.ok?response.json():{})
  .then(data=>{
    loadMedia(formats.get('shorts'),data.shorts||[]);
    loadMedia(formats.get('gif'),data.gifs||[]);
    if(!selectFromHash()&&currentFormat!==images&&mediaByRecord.size)renderSelection(false);
  })
  .catch(()=>{});
