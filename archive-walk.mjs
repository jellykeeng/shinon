const eyeHeight=3.87;
const bodyRadius=.46;
const speed=3.8;
const sensitivity=.0034;
const clamp=(n,low,high)=>Math.max(low,Math.min(high,n));

export function createArchiveWalk({bounds,obstacles,portrait,reduced,inspectionChanged=()=>{}}){
  const position={x:portrait?-.32:.01,y:eyeHeight,z:portrait?1.02:2.00};
  let yaw=Math.atan2(-.21-position.x,12.50+position.z);
  let pitch=Math.atan2((portrait?2.74:3.58)-eyeHeight,12.50+position.z);
  let phase=0,stride=0,turn=null,returnView=null;
  let lens=1,lensTarget=1;

  function open(x,z){
    if(x<bounds.left+bodyRadius||x>bounds.right-bodyRadius||
       z<bounds.back+bodyRadius||z>bounds.front-bodyRadius)return false;
    return !obstacles.some(({min,max})=>{
      const dx=x-clamp(x,min.x,max.x);
      const dz=z-clamp(z,min.z,max.z);
      return dx*dx+dz*dz<bodyRadius*bodyRadius;
    });
  }

  function rotate(dx,dy){
    if(!dx&&!dy)return;
    endInspection(false);
    turn=null;
    yaw=(yaw+dx*sensitivity)%(Math.PI*2);
    pitch=clamp(pitch-dy*sensitivity,-1.23,1.23);
  }

  function endInspection(restore=true){
    if(!returnView)return false;
    turn=restore?returnView:null;
    returnView=null;
    lensTarget=1;
    inspectionChanged(false);
    return true;
  }

  function inspect(target,zoom){
    if(endInspection())return;
    returnView={yaw,pitch};
    const dx=target[0]-position.x,dz=target[2]-position.z;
    turn={yaw:Math.atan2(dx,-dz),pitch:Math.atan2(target[1]-eyeHeight,Math.hypot(dx,dz))};
    lensTarget=zoom;
    inspectionChanged(true);
  }

  function update(dt,right,forward){
    const input=Math.hypot(right,forward);
    if(input)endInspection(false);
    const easing=reduced.matches?1:1-Math.exp(-dt*13);
    if(turn){
      const angle=Math.atan2(Math.sin(turn.yaw-yaw),Math.cos(turn.yaw-yaw));
      yaw+=angle*easing;
      pitch+=(turn.pitch-pitch)*easing;
      if(Math.abs(angle)<.002&&Math.abs(turn.pitch-pitch)<.002)turn=null;
    }
    lens+=(lensTarget-lens)*easing;
    if(Math.abs(lensTarget-lens)<.001)lens=lensTarget;

    const distance=speed*dt/Math.max(1,input);
    const dx=(Math.cos(yaw)*right+Math.sin(yaw)*forward)*distance;
    const dz=(Math.sin(yaw)*right-Math.cos(yaw)*forward)*distance;
    const x=position.x,z=position.z;
    if(open(x+dx,z))position.x+=dx;
    if(open(position.x,z+dz))position.z+=dz;

    const walking=Math.hypot(position.x-x,position.z-z);
    phase+=walking*4.7;
    const goal=walking>.0001?1:0;
    stride+=(goal-stride)*(1-Math.exp(-dt*15));
    position.y=eyeHeight+(reduced.matches?0:Math.sin(phase)*stride*.037);
    return input>0||Boolean(turn)||stride>.007||lens!==lensTarget;
  }

  function aim(camera){
    camera.position.set(position.x,position.y,position.z);
    camera.rotation.set(pitch,-yaw,0,'YXZ');
    camera.zoom=lens;
  }

  return {position,rotate,inspect,endInspection,update,aim};
}
