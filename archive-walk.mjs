const eyeHeight=3.87;
const bodyRadius=.46;
const speed=3.8;
const sensitivity=.0034;
const clamp=(n,low,high)=>Math.max(low,Math.min(high,n));

export function createArchiveWalk({bounds,obstacles,portrait,reduced,viewChanged=()=>{}}){
  const position={x:portrait?-.32:.01,y:eyeHeight,z:portrait?1.02:2.00};
  let yaw=Math.atan2(-.21-position.x,12.50+position.z);
  let pitch=Math.atan2((portrait?2.74:3.58)-eyeHeight,12.50+position.z);
  let phase=0,stride=0,viewTarget=null;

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
    unlockView();
    yaw=(yaw+dx*sensitivity)%(Math.PI*2);
    pitch=clamp(pitch-dy*sensitivity,-1.23,1.23);
  }

  function unlockView(){
    if(!viewTarget)return false;
    viewTarget=null;
    viewChanged(false);
    return true;
  }

  function toggleView(target){
    if(unlockView())return;
    viewTarget=target;
    viewChanged(true);
  }

  function trackView(dt){
    if(!viewTarget)return false;
    const dx=viewTarget[0]-position.x,dz=viewTarget[2]-position.z;
    const bearing=Math.atan2(dx,-dz);
    const elevation=Math.atan2(viewTarget[1]-position.y,Math.hypot(dx,dz));
    const angle=Math.atan2(Math.sin(bearing-yaw),Math.cos(bearing-yaw));
    const tilt=elevation-pitch;
    const turning=!reduced.matches&&(Math.abs(angle)>.001||Math.abs(tilt)>.001);
    const easing=turning?1-Math.exp(-dt*13):1;
    yaw+=angle*easing;
    pitch+=tilt*easing;
    return turning;
  }

  function update(dt,right,forward){
    const input=Math.hypot(right,forward);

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
    // Track the billboard from the new position, without changing the lens.
    const turning=trackView(dt);
    return input>0||turning||stride>.007;
  }

  function aim(camera){
    camera.position.set(position.x,position.y,position.z);
    camera.rotation.set(pitch,-yaw,0,'YXZ');
  }

  return {position,rotate,toggleView,unlockView,update,aim};
}
