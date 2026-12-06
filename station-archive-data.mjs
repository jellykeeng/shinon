import {roadViews} from './station-cctv.mjs?v=48';

export const mainFilmScreen=4;
export const cctvRowRise=1.6128;
export const cctvScale=.82;
export const cctvOrigin=[4.628,17.556,-2.38];
export function cctvPosition(x,y,z){
  return [x,y,z].map((value,axis)=>cctvOrigin[axis]+(value-cctvOrigin[axis])*cctvScale);
}
export const screenCenters=Array.from({length:9},(_,screen)=>cctvPosition(
  4.67855,21.686-Math.floor(screen/3)*cctvRowRise,-4.592+(screen%3)*2.212
));

export const archiveItems=[
  {id:'film',screen:mainFilmScreen,title:'Main film'},
  ...roadViews.map(({id,screen,title})=>({id,screen,title}))
];
export const firstItemForScreen=screen=>archiveItems.find(item=>item.screen===screen);
export const screenTitles=screenCenters.map((_,screen)=>firstItemForScreen(screen).title);
export const archivePaths={'film/':'film'};
export const archiveAsset=path=>new URL(path,import.meta.url).href;
export const archiveHome=new URL('./',import.meta.url);

// Switch and indicator mounted below the middle CRT's glass.
export const filmControls={
  power:{center:cctvPosition(4.6452,19.4432,-3.0184),diameter:.1456*cctvScale,markWidth:.100*cctvScale},
  lamp:{center:cctvPosition(4.6704,19.4404,-2.744),diameter:.0616*cctvScale}
};

// The engraved switch mark is shared by the mesh and the still-image view.
export function drawPowerMark(canvas){
  canvas.width=canvas.height=32;
  const ctx=canvas.getContext('2d');
  const mark=[
    [[14,4],[18,4],[18,15],[14,15]],
    [[9,8],[11,10],[8,13],[8,19],[12,23],[20,23],[24,19],[24,13],[21,10],[23,8],[27,12],[27,20],[21,26],[11,26],[5,20],[5,12]]
  ];
  for(const [offset,color] of [[1.2,'#b7bc914f'],[0,'#30392ce3']]){
    ctx.fillStyle=color;
    for(const path of mark){
      ctx.beginPath();
      ctx.moveTo(path[0][0],path[0][1]+offset);
      for(const [x,y] of path.slice(1))ctx.lineTo(x,y+offset);
      ctx.closePath();
      ctx.fill();
    }
  }
  return canvas;
}

export function archivePose(screen,aspect,zoom=false){
  const c=screenCenters[screen],portrait=aspect<.8;
  const distance=cctvScale*(portrait?(zoom?2.76:3.18):(zoom?1.93:2.65));
  return {position:[c[0]-distance,c[1],c[2]],target:[...c],fov:portrait?65:38,roll:0};
}
