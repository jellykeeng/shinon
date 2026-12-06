import {roomPose} from './station-camera.mjs?v=27';
import {fieldHeight} from './station-landscape.mjs?v=27';
import {manualStand,recordSurface} from './station-records-data.mjs?v=41';

const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{const u=clamp(t,0,1);return u*u*(3-2*u);};
const floorY=level=>(level-1)*7.56;
const eye=3.94,bodyRadius=.34;
const pole={x:-5.544,z:4.144,reach:2.34,clearance:1.53};
const trayCorners=recordSurface(manualStand.find(part=>part.label.endsWith('tray')));
const trayBounds=[
  Math.min(...trayCorners.map(p=>p[0])),Math.max(...trayCorners.map(p=>p[0])),
  Math.min(...trayCorners.map(p=>p[2])),Math.max(...trayCorners.map(p=>p[2]))
];
// Clearance around the original desk, chair and cabinet footprints.
const equipment={
  3:[[4.19,7.34,-5.77,1.12],[1.36,2.79,-2.90,-1.39],trayBounds],
  2:[[-5.35,5.61,-5.83,-2.66],[-.56,.84,-1.31,.48]],
  1:[[-7.50,-4.87,-5.38,1.28],[5.44,7.45,-4.05,-.56]]
};

export function canWalk(level,x,z){
  const indoors=Math.abs(x)<=7.10&&z>=-6.12&&z<=6.10;
  const passage=level===1&&x>=-5.15&&x<=4.96&&z>=-7.48&&z<-6.12;
  const field=level===1&&Math.abs(x)<=17&&z>=-28&&z<-7.48;
  if(!(indoors||passage||field))return false;
  const poleRadius=level===1?.44:pole.clearance;
  if(Math.hypot(x-pole.x,z-pole.z)<poleRadius)return false;
  return !equipment[level].some(([left,right,back,front])=>x>left-bodyRadius&&x<right+bodyRadius&&z>back-bodyRadius&&z<front+bodyRadius);
}

function facing(pose){
  const [x,y,z]=pose.target.map((v,i)=>v-pose.position[i]);
  return {yaw:Math.atan2(x,-z),pitch:Math.atan2(y,Math.hypot(x,z))};
}

export function createStationWalk({reduced}){
  let level,x,z,yaw,pitch,drop,phase=0,stride=0;
  function enter(next,aspect,outdoors=false){
    level=next;
    const start=roomPose(outdoors?3:3-level,aspect);
    [x,,z]=start.position;
    if(!outdoors)z=Math.min(z,5.85);
    ({yaw,pitch}=facing(start));
    drop=null;
    phase=stride=0;
  }

  const nearPole=()=>!drop&&level>1&&Math.hypot(x-pole.x,z-pole.z)<pole.reach;
  function descend(){
    if(!nearPole())return false;
    const dx=x-pole.x,dz=z-pole.z,dist=Math.hypot(dx,dz);
    const ux=dx/dist,uz=dz/dist;
    const landing=canWalk(level-1,pole.x+ux*1.78,pole.z+uz*1.78)?1.78:1.55;
    drop={x,z,yaw,pitch,dx:ux,dz:uz,landing,time:0};
    return true;
  }

  function rotate(dx,dy){
    if(drop)return;
    yaw=(yaw+dx)%(2*Math.PI);
    pitch=clamp(pitch+dy,-1.22,1.22);
  }

  function camera(y,aspect,bob=0){
    const cp=Math.cos(pitch);
    return {
      position:[x,y+bob,z],
      target:[x+5*Math.sin(yaw)*cp,y+bob+5*Math.sin(pitch),z-5*Math.cos(yaw)*cp],
      fov:aspect<.8?84:65,
      travel:drop?'free-pole':'free-roam'
    };
  }

  function step(dt,aspect,move,turn){
    if(drop){
      drop.time+=reduced.matches?1.5:dt;
      const t=drop.time,approach=smooth(t/.25),down=smooth((t-.25)/.76),release=smooth((t-1.01)/.28);
      const rx=mix(drop.x-pole.x,drop.dx*.49,approach),rz=mix(drop.z-pole.z,drop.dz*.49,approach);
      x=pole.x+mix(rx,drop.dx*drop.landing,release);
      z=pole.z+mix(rz,drop.dz*drop.landing,release);
      yaw=drop.yaw;
      pitch=mix(mix(drop.pitch,-.42,approach),drop.pitch,release);
      const y=floorY(level)+eye-down*7.56;
      if(t>=1.29){level-=1;drop=null;}
      return camera(y,aspect);
    }
    rotate(turn[0]*1.65*dt,turn[1]*1.36*dt);
    const length=Math.hypot(...move),speed=3.65*dt/Math.max(length,1);
    const sin=Math.sin(yaw),cos=Math.cos(yaw);
    const dx=(move[0]*cos+move[1]*sin)*speed,dz=(move[0]*sin-move[1]*cos)*speed;
    const beforeX=x,beforeZ=z;
    if(canWalk(level,x+dx,z))x+=dx;
    if(canWalk(level,x,z+dz))z+=dz;
    const moved=Math.hypot(x-beforeX,z-beforeZ);
    phase+=moved*5.3;
    stride=mix(stride,moved>.0001?1:0,1-Math.exp(-dt*13));
    const terrain=level===1?fieldHeight(x,z)*smooth((-z-6.70)/1.20):0;
    return camera(floorY(level)+eye+terrain,aspect,reduced.matches?0:Math.sin(phase)*.043*stride);
  }

  return {
    enter,descend,nearPole,rotate,step,
    get level(){return level;},
    get outside(){return level===1&&z<-7.48;},
    get travelling(){return Boolean(drop);}
  };
}
