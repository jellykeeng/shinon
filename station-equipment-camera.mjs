import {roomPose} from './station-camera.mjs?v=44';
import {operatorManual,recordSurface} from './station-records-data.mjs?v=47';
import {mainFilmScreen,screenCenters} from './station-archive-data.mjs?v=48';

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const subtract=(a,b)=>a.map((value,index)=>value-b[index]);
const lerp=(a,b,amount)=>a+(b-a)*amount;
const mix=(a,b,amount)=>a.map((value,index)=>lerp(value,b[index],amount));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=vector=>{const length=Math.hypot(...vector);return vector.map(value=>value/length);};
const box=(min,max)=>[min[0],max[0]].flatMap(x=>[min[1],max[1]].flatMap(y=>[min[2],max[2]].map(z=>[x,y,z])));
const monitor=screenCenters[mainFilmScreen];
const signalBounds=box([-1.95,10.29,-3.25],[2.22,10.63,-2.86]);
const keySlope=Math.atan2(.927827,.373011);
const roadCorners=[-4.84,4.84].flatMap(x=>[-1.105,1.105].map(y=>[
  .14+x,8.9602116+.4020263*4.72+y*Math.cos(keySlope)+.18*Math.sin(keySlope),
  -4.72-y*Math.sin(keySlope)+.18*Math.cos(keySlope)
]));

const shots={
  manual:{
    subject:operatorManual.position,bounds:recordSurface(operatorManual),
    eye:[.40,19.48,3.98],target:[2.39,17.26,1.88],fov:[34,49],zoom:2.8
  },
  monitors:{
    subject:monitor,bounds:box([4.64,19.12,-3.07],[4.70,20.13,-1.69]),
    eye:[1.02,19.91,-.92],target:[4.67,19.58,-2.66],fov:[41,57],zoom:2.35
  },
  roads:{
    subject:[.14,10.91,-4.50],bounds:roadCorners.concat(signalBounds),
    eye:[.14,13.41,2.72],portraitEye:[.14,14.18,2.65],target:[.14,11.39,-4.31],portraitY:11.05,fov:[45,73],zoom:1.32
  },
  signals:{
    subject:[.134,10.44,-3.055],bounds:signalBounds,
    eye:[.14,12.65,1.18],target:[.14,11.51,-3.19],portraitY:10.89,fov:[37,59],zoom:1.85
  },
  repair:{
    subject:[5.43,3.1,-2.22],bounds:box([5.34,.19,-3.78],[5.58,5.12,-.68]),
    eye:[1.05,3.90,.14],target:[5.42,3.06,-2.42],fov:[44,56],zoom:1.55
  },
  cables:{
    subject:[5.18,1.96,-2.22],bounds:box([4.83,.65,-3.69],[5.49,3.28,-.75]),
    eye:[2.28,2.97,-.74],target:[5.23,1.99,-2.36],fov:[37,52],zoom:1.98
  }
};

// Each sequence returns to the room pose before the pole or window journey begins.
const sequences=[
  {floor:0,cues:[[1.013],[1.042,'manual'],[1.056,'manual'],[1.081,'monitors'],[1.099,'monitors'],[1.119]]},
  {floor:1,cues:[[1.900],[1.966,'roads'],[2.036,'roads'],[2.072,'signals'],[2.096,'signals'],[2.119]]},
  {floor:2,cues:[[2.902],[2.978,'repair'],[3.038,'repair'],[3.075,'cables'],[3.101,'cables'],[3.119]]}
];

function activeSegment(route,reduced){
  for(const {floor,cues} of sequences){
    if(route<=cues[0][0]||route>=cues.at(-1)[0])continue;
    const end=cues.findIndex(([at])=>at>=route);
    const [startAt,from]=cues[end-1], [endAt,to]=cues[end];
    const t=(route-startAt)/(endAt-startAt);
    const amount=reduced?Number(t>=.5):t*t*t*(t*(t*6-15)+10);
    return {floor,from,to,amount};
  }
  return null;
}

function projection(pose){
  const forward=unit(subtract(pose.target,pose.position));
  const right=unit([-forward[2],0,forward[0]]);
  const up=[-right[2]*forward[1],right[2]*forward[0]-right[0]*forward[2],right[0]*forward[1]];
  return point=>{
    const relative=subtract(point,pose.position),depth=dot(relative,forward);
    return [dot(relative,right)/depth,dot(relative,up)/depth];
  };
}

function closePose(name,aspect){
  const shot=shots[name],portrait=aspect<.8;
  const position=portrait&&shot.portraitEye?shot.portraitEye:shot.eye;
  const target=portrait?[shot.subject[0],shot.portraitY??shot.target[1],shot.subject[2]]:shot.target;
  const pose={position,target,fov:shot.fov[Number(portrait)],roll:0};
  const projected=shot.bounds.map(projection(pose));
  const widthLimit=portrait&&name==='roads' ? .95 : .89;
  const safeFrustum=Math.max(...projected.map(([x,y])=>Math.max(Math.abs(x)/(aspect*widthLimit),Math.abs(y)/.85)));
  pose.fov=Math.max(pose.fov,Math.atan(safeFrustum)*360/Math.PI);
  return pose;
}

export function cameraOnEquipment(base,route,aspect,reduced=false){
  const segment=activeSegment(route,reduced);
  if(!segment)return base;
  const {from,to,amount}=segment;
  const start=from?closePose(from,aspect):base,end=to?closePose(to,aspect):base;
  return {
    ...base,
    position:mix(start.position,end.position,amount),
    target:mix(start.target,end.target,amount),
    fov:lerp(start.fov,end.fov,amount),
    roll:lerp(start.roll||0,end.roll||0,amount)
  };
}

// Reframe the existing render on devices that use the still-image station.
// The same transform is used for its interactive hit surfaces.
export function equipmentStillView(route,width,height,reduced=false){
  const segment=activeSegment(route,reduced);
  if(!segment)return null;
  const portrait=width/height<.8;
  const [frameW,frameH]=portrait?[390,844]:[1280,720];
  const fit=Math.max(width/frameW,height/frameH),imageW=frameW*fit,imageH=frameH*fit;
  const left=(width-imageW)/2,top=(height-imageH)/2;
  const pose=roomPose(segment.floor,frameW/frameH);
  const project=projection(pose),focal=imageH/(2*Math.tan(pose.fov*Math.PI/360));
  const pixels=point=>{const [x,y]=project(point);return [focal*x+imageW/2,imageH/2-focal*y];};
  function framing(name){
    if(!name)return [1,0,0];
    const shot=shots[name],[x,y]=pixels(shot.subject);
    const limits=shot.bounds.map(pixels);
    const span=index=>Math.max(...limits.map(point=>point[index]))-Math.min(...limits.map(point=>point[index]));
    const zoom=Math.max(1,Math.min(shot.zoom,width*.89/span(0),height*.83/span(1)));
    const preferredX=!portrait&&(name==='manual'||name==='monitors'||name==='repair'||name==='cables')?.56:.50;
    const xOffset=clamp(width*preferredX-x*zoom,width-imageW*zoom,0);
    const yOffset=clamp(height*.53-y*zoom,height-imageH*zoom,0);
    return [zoom,xOffset-left*zoom,yOffset-top*zoom];
  }
  const [zoom,x,y]=mix(framing(segment.from),framing(segment.to),segment.amount);
  return {zoom,x,y};
}

export function placeInEquipmentView(point,view){
  if(!view)return point;
  const {zoom,x,y}=view;
  return {...point,x:point.x*zoom+x,y:point.y*zoom+y,
    width:point.width==null?point.width:point.width*zoom,
    height:point.height==null?point.height:point.height*zoom};
}
