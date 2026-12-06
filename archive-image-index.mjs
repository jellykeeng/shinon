const pageSize=18;

export function createImageIndex(dialog,onSelect){
  const grid=dialog.querySelector('[data-image-list]');
  const search=dialog.querySelector('[data-image-search]');
  const category=dialog.querySelector('[data-image-category]');
  const position=dialog.querySelector('[data-image-position]');
  const previous=dialog.querySelector('[data-image-page="-1"]');
  const next=dialog.querySelector('[data-image-page="1"]');
  let images=[],page=0,selected='',loading=true;

  function tile(image){
    const button=document.createElement('button');
    button.type='button';
    button.className='image-index-record';
    button.dataset.imageId=image.id;
    if(image.id===selected)button.setAttribute('aria-current','true');
    const thumbnail=new Image();
    thumbnail.alt='';
    thumbnail.loading='lazy';
    thumbnail.decoding='async';
    thumbnail.src=new URL(image.thumb||image.src,import.meta.url).href;
    const title=document.createElement('span');
    title.textContent=image.title;
    const collection=document.createElement('small');
    collection.textContent=image.collection;
    button.append(thumbnail,title,collection);
    return button;
  }

  function render(){
    const terms=search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches=images.filter(image=>{
      const name=(image.title+' '+image.collection).toLowerCase();
      return (!category.value||image.category===category.value)&&terms.every(term=>name.includes(term));
    });
    const lastPage=Math.max(0,Math.ceil(matches.length/pageSize)-1);
    page=Math.min(page,lastPage);
    const start=page*pageSize,last=Math.min(start+pageSize,matches.length);
    grid.replaceChildren(...matches.slice(start,last).map(tile));
    grid.scrollTop=0;
    const count=matches.length;
    if(count===1)position.textContent='1 image';
    else if(count)position.textContent=(start+1)+'–'+last+' of '+count+' images';
    else position.textContent=loading?'Loading images…':'No matching images';
    previous.disabled=page===0;
    next.disabled=page===lastPage;
    next.parentElement.hidden=lastPage===0;
  }

  for(const input of [search,category])input.addEventListener('input',()=>{page=0;render();});
  previous.addEventListener('click',()=>{page--;render();});
  next.addEventListener('click',()=>{page++;render();});
  grid.addEventListener('click',event=>{
    const tile=event.target.closest('[data-image-id]');
    if(!tile)return;
    dialog.close();
    onSelect(tile.dataset.imageId);
  });
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog)return;
    const {left,right,top,bottom}=dialog.getBoundingClientRect();
    if(event.clientX<left||event.clientX>right||event.clientY<top||event.clientY>bottom)dialog.close();
  });

  return {
    get active(){return dialog.open;},
    setImages(items,waiting=false){
      images=items;
      loading=waiting;
      if(dialog.open)render();
    },
    open(current){
      if(dialog.open)return;
      selected=current;
      render();
      dialog.showModal();
    }
  };
}
