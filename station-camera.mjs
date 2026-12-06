import {CITY_AI_POSITION} from './ai-terminal.mjs?v=27';
import {cctvScale,mainFilmScreen,screenCenters} from './station-archive-data.mjs?v=44';
// Pure, distance-based camera rails. Still frames and WebGL share every pose.
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
const smoother=x=>{const t=clamp(x);return t*t*t*(t*(t*6-15)+10);};
const lerp=(a,b,t)=>a+(b-a)*t;
const mix=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mul=(a,t)=>a.map(v=>v*t);
const length=a=>Math.hypot(...a);
const unit=a=>mul(a,1/(length(a)||1));
const distance=(a,b)=>length(sub(a,b));
const bases=[15.12,7.56,0];
const cache=new Map();

export const inWatchRoom=route=>route>=.89&&route<=1.12;
export const windowExitStart=3.21,windowExitEnd=3.78;

export function roomPose(index,aspect){
  const portrait=aspect<.8,b=bases[Math.min(2,index)];
  if(index===3)return {position:[0,2.9,-12],target:[0,31,-330],fov:portrait?76:60};
  if(index===0)return portrait?{position:[-6.23,b+4.61,6.44],target:[.43,b+3.25,-1.85],fov:96}:
    {position:[-5.15,b+4.30,6.42],target:[.08,b+3.27,-2.04],fov:62};
  if(index===1)return portrait?{position:[.14,b+5.2,6.1],target:[.14,b+3.2,-4.3],fov:101}:
    {position:[.14,b+4.7,5.6],target:[.14,b+3.15,-4.3],fov:62};
  return portrait?{position:[-.4,4.0,6.1],target:[3.3,2.65,-2.6],fov:96}:
    {position:[0,3.65,6.2],target:[0,2.9,-3],fov:68};
}
export function cctvArrivalPose(aspect){
  const fov=roomPose(0,aspect).fov;
  const t=smooth((1.65-aspect)/.97);
  return {
    position:mix([2.32,19.71,-2.82],[1.87,19.88,-2.96],t),
    target:mix([4.67,19.63,-2.89],[4.67,19.32,-2.40],t),
    fov,roll:0
  };
}
export function windowApproachPose(aspect){
  return {position:[-1.56,3.82,-2.70],target:[-.14,3.33,-8.20],fov:roomPose(2,aspect).fov,roll:0};
}
export function aiPose(aspect){
  // This is the remote station's CRT portal, not the physical AI location.
  const [x,y,z]=screenCenters[mainFilmScreen];
  const fov=roomPose(0,aspect).fov,h=.9412*cctvScale,w=1.422*cctvScale;
  const d=Math.min(h,w/aspect)/(2*Math.tan(fov*Math.PI/360));
  return {position:[x-.05055*cctvScale-d,y,z],target:[x,y,z],fov};
}
export function cityAiPose(route,aspect,{intro=1}={}){
  const [x,y,z]=CITY_AI_POSITION,portrait=aspect<.8;
  const close=portrait?{position:[x+.10,y+4.7,z+7.5],target:[x,y+3.65,z+.15],fov:52}:
    {position:[x-1.55,y+4.75,z+7.5],target:[x-1.45,y+4.05,z+.15],fov:54};
  const wide=portrait?{position:[x+3.5,y+6.7,z+15.8],target:[x,y+2.75,z],fov:51}:
    {position:[x+4.0,y+7.6,z+15.5],target:[x+.2,y+3.1,z-.2],fov:54};
  let pose=poseMix(close,wide,smoother((route-.10)/.40));
  if(intro<1){const t=smoother(intro),start={position:add(close.position,[1.6,.7,4.2]),target:add(close.target,[.35,-.10,0]),fov:close.fov+5};pose=poseMix(start,close,t);pose.position[0]+=.42*Math.sin(Math.PI*t);}

  return pose;
}
export const cityPrologueMix=route=>1-smoother((route-.43)/.17);

const poseMix=(a,b,t)=>({position:mix(a.position,b.position,t),target:mix(a.target,b.target,t),fov:lerp(a.fov,b.fov,t),roll:lerp(a.roll||0,b.roll||0,t)});

// Ease only at the beginning/end of an entire journey, with constant cruise speed.
function travel(u,a=.10){
  u=clamp(u);const edge=t=>(t*t*t/(a*a)-t*t*t*t/(2*a*a*a))/(1-a);
  return u<a?edge(u):u>1-a?1-edge(1-u):(u-a/2)/(1-a);
}
function rail(points,radius=.42){
  const parts=[];let last=points[0],total=0;
  const line=(a,b)=>{const len=distance(a,b);if(len<1e-7)return;parts.push({a,b,len,start:total});total+=len;};
  for(let i=1;i<points.length-1;i++){
    const p=points[i],before=points[i-1],after=points[i+1];
    const r=Math.min(Array.isArray(radius)?radius[i]??.42:radius,distance(before,p)*.42,distance(p,after)*.42);
    const a=add(p,mul(unit(sub(before,p)),r)),b=add(p,mul(unit(sub(after,p)),r));line(last,a);
    const at=t=>add(add(mul(a,(1-t)*(1-t)),mul(p,2*(1-t)*t)),mul(b,t*t));
    const lut=[0];let previous=a,len=0;
    for(let n=1;n<=32;n++){const q=at(n/32);len+=distance(previous,q);lut.push(len);previous=q;}
    if(len>1e-7){parts.push({a,b,p,at,lut,len,start:total});total+=len;}last=b;
  }
  line(last,points.at(-1));
  function point(d){
    d=Math.max(0,Math.min(total,d));const part=parts.find(s=>d<=s.start+s.len+1e-7)||parts.at(-1),local=d-part.start;
    if(!part.p)return mix(part.a,part.b,clamp(local/part.len));
    let lo=0,hi=32;while(hi-lo>1){const mid=(lo+hi)>>1;if(part.lut[mid]<local)lo=mid;else hi=mid;}
    const t=(lo+clamp((local-part.lut[lo])/(part.lut[hi]-part.lut[lo]||1)))/32;return part.at(t);
  }
  return {length:total,point};
}
function gazeAt(path,d,start,end,lookAhead){
  const p=path.point(d),ahead=path.point(Math.min(path.length,d+lookAhead)),behind=path.point(Math.max(0,d-.35)),dir=unit(sub(ahead,behind));
  let target=add(p,add(mul(dir,5),[0,-.42,0]));
  target=mix(start.target,target,smooth(d/4.1));return mix(target,end.target,smooth(1-(path.length-d)/4.6));
}
function motionDistance(path,u,start,end,lookAhead){
  // Turning costs time: the operator slows around landings without coming to a stop.
  if(!path.motion){
    const count=Math.max(64,Math.ceil(path.length/.075)),table=[{d:0,cost:0}];let cost=0,last=pDirection(0);
    function pDirection(d){const p=path.point(d);return unit(sub(gazeAt(path,d,start,end,lookAhead),p));}
    for(let n=1;n<=count;n++){
      const d=path.length*n/count,heading=pDirection(d),angle=Math.acos(Math.max(-1,Math.min(1,heading.reduce((sum,v,k)=>sum+v*last[k],0))));
      cost+=path.length/count+angle*7.0;table.push({d,cost});last=heading;
    }
    path.motion={table,cost};
  }
  const {table,cost}=path.motion,value=travel(u)*cost;let lo=0,hi=table.length-1;
  while(hi-lo>1){const mid=(lo+hi)>>1;if(table[mid].cost<value)lo=mid;else hi=mid;}
  return lerp(table[lo].d,table[hi].d,clamp((value-table[lo].cost)/(table[hi].cost-table[lo].cost||1)));
}
function walking(path,u,start,end,{gait=.045,lookAhead=2.0}={}){
  const d=motionDistance(path,u,start,end,lookAhead),p=path.point(d),envelope=smooth(d/1.5)*smooth((path.length-d)/1.5),phase=d/1.56*Math.PI*2;
  const position=add(p,[Math.cos(phase*.5)*gait*.32*envelope,Math.sin(phase)*gait*envelope,0]);
  return {position,target:gazeAt(path,d,start,end,lookAhead),fov:lerp(start.fov,end.fov,smooth(u)),roll:Math.sin(phase*.5)*.002*envelope};
}
function paths(aspect){
  const key=(aspect<.8?'portrait:':'landscape:')+aspect.toFixed(3);if(cache.has(key))return cache.get(key);
  const cctv=roomPose(0,aspect),console=roomPose(1,aspect),relay=roomPose(2,aspect),outside=roomPose(3,aspect),ai=aiPose(aspect),monitor=cctvArrivalPose(aspect);
  const grip3={position:[-5.094,18.72,4.294],target:[-5.544,15.92,3.594],fov:aspect<.8?96:68};
  const landed2={position:[-5.094,11.26,4.294],target:[-5.544,8.46,3.594],fov:aspect<.8?96:68};
  const approach3=rail([cctv.position,[-5.08,19.15,5.30],grip3.position],.38);
  const leavePole2=rail([landed2.position,[-4.06,11.32,4.294],[-2.2,11.85,5.0],console.position],.38);
  const grip={position:[-5.094,11.16,4.294],target:[-5.544,8.36,3.594],fov:aspect<.8?96:68};
  const landed={position:[-5.094,3.7,4.294],target:[-5.544,.9,3.594],fov:aspect<.8?96:68};
  const approach=rail([console.position,[-3.2,11.66,4.6],grip.position],.42);
  const leavePole=rail([landed.position,[-4.7,3.65,5.0],relay.position],.38);
  const exitStart=windowApproachPose(aspect);
  const exit=rail([exitStart.position,[0,3.3,-7.4],[0,3.0,-10.2],outside.position],.38);
  const pullback=rail([ai.position,[3.27,19.66,-2.49],monitor.position],.25);
  const result={approach3,leavePole2,grip3,landed2,approach,leavePole,exit,exitStart,pullback,grip,landed,cctv,console,relay,outside,ai,monitor};cache.set(key,result);if(cache.size>8)cache.delete(cache.keys().next().value);return result;
}
export function stationPose(route,aspect,{intro=1,reduced=false}={}){
  const r=Math.max(0,Math.min(4,route)),p=paths(aspect);let pose;
  const chapter=Math.round(r);
  if(reduced)pose=chapter===0?p.ai:r<1?p.monitor:r>=windowExitStart&&chapter===3?p.exitStart:roomPose(chapter-1,aspect);
  else if(r<1){
    const t=smoother((r-.48)/.40),d=t*p.pullback.length;
    pose={position:p.pullback.point(d),target:mix(p.ai.target,p.monitor.target,t),fov:p.monitor.fov,roll:0};
  }else{
    const i=Math.min(3,Math.floor(r)),f=r-i,u=clamp((f-.12)/.76);
    if(i===1){
      if(u<.30)pose=walking(p.approach3,u/.30,p.cctv,p.grip3,{gait:.036});
      else if(u<.69){const t=smoother((u-.30)/.39),position=mix(p.grip3.position,p.landed2.position,t);pose={position,target:add(position,[-.45,-2.8,-.7]),fov:p.grip3.fov,roll:Math.sin(Math.PI*t)*.012,travel:'pole-3-to-2'};}
      else pose=walking(p.leavePole2,(u-.69)/.31,p.landed2,p.console,{gait:.036});
    }
    else if(i===2){
      if(u<.34)pose=walking(p.approach,u/.34,p.console,p.grip,{gait:.036});
      else if(u<.72){
        const t=smoother((u-.34)/.38),position=mix(p.grip.position,p.landed.position,t);
        pose={position,target:add(position,[-.45,-2.8,-.7]),fov:p.grip.fov,roll:Math.sin(Math.PI*t)*.012,travel:'pole-2-to-1'};
      }else pose=walking(p.leavePole,(u-.72)/.28,p.landed,p.relay,{gait:.038});
    }else pose={...walking(p.exit,clamp((r-windowExitStart)/(windowExitEnd-windowExitStart)),p.exitStart,p.outside,{gait:.025,lookAhead:2.2}),travel:'north-window-exit'};
  }
  if(intro>=1||reduced)return {...pose,door:1};
  // The city camera handles the opening. Station fixtures stay operational.
  return {...pose,door:1};
}

export function createRouteFollower(initial=0){
  let value=initial,velocity=0;
  return {
    get value(){return value;},
    reset(next){value=next;velocity=0;return value;},
    step(target,dt){
      const h=Math.max(0,Math.min(.06,dt/1000)),omega=15,offset=value-target,temp=(velocity+omega*offset)*h,e=Math.exp(-omega*h);
      value=target+(offset+temp)*e;velocity=(velocity-omega*temp)*e;
      if(Math.abs(value-target)<.000005&&Math.abs(velocity)<.00005){value=target;velocity=0;}
      return value;
    }
  };
}
