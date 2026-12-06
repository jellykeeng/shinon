import * as THREE from './assets/vendor/three.module.min.js';
import {pinSurface} from './station-projection.mjs?v=40';
import {cityConcreteTexture} from './city-surfaces.mjs?v=65';
import {addOvercastSky} from './city-sky.mjs?v=65';
import {createArchiveRoom,archiveAperture,archiveDeskOrigin,archiveRoomBounds} from './archive-room.mjs?v=86';
import {buildBillboardConsole} from './billboard-console.mjs?v=94';
import {createArchiveWalk} from './archive-walk.mjs?v=101';
import {prepareEnvironment} from './scene-preparation.mjs?v=76';

const screenHeight=386;
const width=27.4;
const height=width*screenHeight/960;
const center=[-.18,5.45,-30];
const surfaceZ=center[2]+.055;
const corners=[
  [-width/2,center[1]+height/2,surfaceZ],
  [width/2,center[1]+height/2,surfaceZ],
  [width/2,center[1]-height/2,surfaceZ],
  [-width/2,center[1]-height/2,surfaceZ]
].map(([x,y,z])=>new THREE.Vector3(x+center[0],y,z));
const aperture=archiveAperture.map(point=>new THREE.Vector3(...point));

function mountTowerDisplay(scene,concrete){
  const sign=new THREE.Group();
  sign.name='City tower / upper facade display';
  sign.position.set(...center);
  scene.add(sign);

  const matte=(color,map=null)=>new THREE.MeshLambertMaterial({color,map,flatShading:true});
  const towerStone=matte(0xa8aaa0,concrete),lightStone=matte(0xc0bbae,concrete);
  const sill=matte(0x727f7f,concrete),frame=matte(0x485853,concrete),bezel=matte(0x1e2a27);
  const window=matte(0x4c5b61),deepWindow=matte(0x35464c);
  const indicator=new THREE.MeshBasicMaterial({color:0x879879,toneMapped:false});
  function box(w,h,d,x,y,z,finish){
    const shape=new THREE.BoxGeometry(w,h,d);
    if(finish.map){
      const uv=shape.attributes.uv;
      const normal=shape.attributes.normal,points=shape.attributes.position;
      for(let i=0;i<uv.count;i++){
        const u=Math.abs(normal.getX(i))>.9?points.getZ(i):points.getX(i);
        const v=Math.abs(normal.getY(i))>.9?points.getZ(i):points.getY(i);
        uv.setXY(i,u*.09+.16,v*.085+.22);
      }
    }
    const item=new THREE.Mesh(shape,finish);
    item.position.set(x,y,z);sign.add(item);
    return item;
  }
  // The cladding continues down to the streets. The enclosure sits on a service
  // ledge just below the parapet, with brackets fastened into the building.
  const towerWidth=37.2;
  const roof=8.08,base=-83.5,d=16.4,depth=-8.81;
  box(towerWidth,roof-base,d,0,(roof+base)/2,depth,towerStone);
  box(towerWidth+3.8,17.5,20.2,0,base+8.75,depth,lightStone);
  box(towerWidth+1.4,.88,17.2,0,roof-.27,depth+.21,sill);
  box(towerWidth+1.7,.46,17.9,0,roof+.29,depth+.16,lightStone);
  box(10.5,1.65,5.8,-5.0,roof+1.18,-10.15,towerStone);
  box(9.3,.21,5.4,-5.0,roof+2.12,-10.2,sill);
  const pilasterX=towerWidth/2-.35;
  for(const x of [-pilasterX,pilasterX]){
    box(1.02,roof-base,1.18,x,(roof+base)/2,-.36,lightStone);
    for(let level=0;level<9;level++){
      const y=roof-2.8-level*8.1;
      box(1.80,4.70,.11,x*.932,y,-.531,level%3?window:deepWindow);
    }
  }
  for(let level=0;level<8;level++){
    const y=-9.1-level*8.15;
    box(towerWidth-3.9,.33,.91,0,y-2.51,-.482,sill);
    for(const column of [-2,-1,0,1,2]){
      const x=column*towerWidth*.158;
      box(3.27,3.52,.13,x,y,-.498,level%3?deepWindow:window);
      if(level%2===0)box(.14,3.49,.16,x-.52,y,-.405,sill);
    }
  }
  box(width+.94,.46,1.25,0,-height/2-.76,-.103,sill);
  for(const side of [-1,1]){
    const rail=side*(width/2+.58);
    const mountingPlate=side*(width/2+1.18);
    box(.34,height+.58,.36,rail,0,-.43,frame);
    for(const y of [-height*.30,height*.30]){
      box(.56,.72,.22,mountingPlate,y,-.49,sill);
      box(1.43,.21,.42,side*(width/2+.56),y,-.18,frame);
      for(const offset of [-.22,.22])box(.095,.095,.07,mountingPlate,y+offset,-.36,deepWindow);
    }
  }
  box(width+.76,height+.67,.48,0,0,-.19,frame);
  box(width+.09,height+.09,.10,0,0,-.03,bezel);
  box(.32,.093,.048,width/2-.42,-height/2-.24,.103,indicator);
  return indicator;
}

export async function mountBillboardScene(stage,{reduced,aimChanged,inspectionChanged,roomLost,signal}){
  const canvas=stage.querySelector('[data-city-stage]');
  const surface=stage.querySelector('[data-board-frame]');
  const windowLayer=stage.querySelector('[data-window-layer]');
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});
  renderer.outputColorSpace=THREE.SRGBColorSpace;

  const scene=new THREE.Scene();
  scene.fog=new THREE.Fog(0xa3b0b6,75,420);
  scene.add(new THREE.HemisphereLight(0xd5dde5,0xa29881,2.22));
  const northLight=new THREE.DirectionalLight(0xc4d8ec,1.25);
  northLight.position.set(-10,22,-21);
  scene.add(northLight);
  const camera=new THREE.PerspectiveCamera(64,1,.075,13000);
  const anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  let layout;
  try{
    const environment=prepareEnvironment(THREE,{streetOnly:true,signal});
    const street=environment.then(({street})=>street);
    const [room,{clouds}]=await Promise.all([createArchiveRoom(THREE,{anisotropy,street}),environment]);
    if(signal?.aborted)throw signal.reason;
    layout=room;
    addOvercastSky(THREE,scene,2600,clouds);
    scene.add(layout.room);
  }catch(error){
    renderer.dispose();
    throw error;
  }

  const concrete=cityConcreteTexture(THREE);
  const indicator=mountTowerDisplay(scene,concrete);
  const buttons=new Map([...stage.querySelectorAll('[data-console-key]')].map(button=>[button.dataset.consoleKey,button]));
  const transmitter=buildBillboardConsole(THREE,concrete,buttons,request);
  transmitter.root.scale.setScalar(1.23);
  transmitter.root.position.set(...archiveDeskOrigin);
  scene.add(transmitter.root);
  const obstacles=[...layout.obstacles,transmitter.root].map(object=>new THREE.Box3().setFromObject(object));
  const walk=createArchiveWalk({
    bounds:archiveRoomBounds,obstacles,reduced,inspectionChanged,portrait:stage.clientWidth/stage.clientHeight<.82
  });
  const ray=new THREE.Raycaster();
  const middle=new THREE.Vector2();
  const touch=matchMedia('(pointer:coarse)');
  let size=[0,0],frame=0,dead=false,pulseAt=0,powered=true,last=0;
  let motion=[0,0],aiming=false,aimed='';
  let finishFirstFrame;
  const firstFrame=new Promise(resolve=>{finishFirstFrame=resolve;});

  function request(){if(!dead&&!frame)frame=requestAnimationFrame(draw);}
  function visibleAperture(){
    const plane=-camera.near-.012;
    const view=aperture.map(point=>point.clone().applyMatrix4(camera.matrixWorldInverse));
    const clipped=[];
    for(let i=0;i<view.length;i++){
      const a=view[i],b=view[(i+1)%view.length];
      if(a.z<plane)clipped.push(a);
      if((a.z<plane)!==(b.z<plane))clipped.push(a.clone().lerp(b,(plane-a.z)/(b.z-a.z)));
    }
    return clipped.map(projectView);
  }
  function projectView(point){
    const q=point.applyMatrix4(camera.projectionMatrix);
    return {x:(q.x+1)*size[0]/2,y:(1-q.y)*size[1]/2};
  }
  function projectWorld(point){
    const view=point.clone().applyMatrix4(camera.matrixWorldInverse);
    return view.z<-.086?projectView(view):null;
  }
  function draw(now){
    frame=0;
    if(dead||size[0]<1||size[1]<1)return;
    const moving=walk.update(Math.min(.044,last?(now-last)/1000:.016),...motion);
    last=now;
    const aspect=size[0]/size[1];
    const baseFov=aspect<.82?99:64;
    camera.fov=Math.max(baseFov,THREE.MathUtils.radToDeg(2*Math.atan(.55/aspect)));
    camera.aspect=aspect;
    walk.aim(camera);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    const clearGlass=visibleAperture();
    const screenCorners=corners.map(projectWorld);
    const canSeeDisplay=clearGlass.length>=3&&screenCorners.every(Boolean);
    windowLayer.style.visibility=canSeeDisplay?'':'hidden';
    if(canSeeDisplay){
      windowLayer.style.clipPath='polygon('+clearGlass.map(point=>point.x.toFixed(2)+'px '+point.y.toFixed(2)+'px').join(',')+')';
      pinSurface(surface,screenCorners,960,screenHeight);
    }
    const keyInMotion=transmitter.tick(now,reduced.matches);
    transmitter.project(projectWorld,touch.matches);
    if(aiming){
      ray.setFromCamera(middle,camera);
      aimed=transmitter.aim(ray,camera.position);
      aimChanged(aimed);
    }

    indicator.color.setHex(powered?(now<pulseAt?0xe0d6a0:0x929f7f):0x555d55);
    try{renderer.render(scene,camera);}
    catch{unmount();return;}
    finishFirstFrame?.(true);
    finishFirstFrame=null;
    if(moving||keyInMotion||now<pulseAt)request();
    else last=0;
  }
  function resize(){
    const {clientWidth,clientHeight}=stage;
    size=[clientWidth,clientHeight];
    const ratio=Math.min(devicePixelRatio||1,1.36,Math.sqrt(2400000/Math.max(1,clientWidth*clientHeight)));
    renderer.setPixelRatio(ratio);
    renderer.setSize(clientWidth,clientHeight,false);
    request();
  }
  const observe=new ResizeObserver(resize);
  observe.observe(stage);
  function unmount(){
    if(dead)return;
    dead=true;
    cancelAnimationFrame(frame);
    observe.disconnect();
    renderer.dispose();
    signal?.removeEventListener('abort',unmount);
    stage.classList.remove('has-webgl');
    surface.style.transform='';
    windowLayer.style.clipPath='';
    windowLayer.style.visibility='';
    transmitter.clear();
    roomLost();
    finishFirstFrame?.(false);
    finishFirstFrame=null;
  }
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    unmount();
  },{once:true});
  signal?.addEventListener('abort',unmount,{once:true});
  resize();
  stage.classList.add('has-webgl');

  return {
    firstFrame,
    motion(right,forward){motion=[right,forward];request();},
    rotate(dx,dy){walk.rotate(dx,dy);request();},
    inspect(){
      const framing=camera.clone(false);
      framing.zoom=1;
      framing.lookAt(...center);
      framing.updateProjectionMatrix();
      framing.updateMatrixWorld(true);
      const edge=Math.max(...corners.map(corner=>{
        const point=corner.clone().project(framing);
        return Math.max(Math.abs(point.x),Math.abs(point.y));
      }));
      walk.inspect(center,Math.min(1.24,.965/edge));
      request();
    },
    endInspection(){if(walk.endInspection())request();},
    aimMode(active){aiming=active;if(!active){aimed='';aimChanged('');}request();},
    aimedKey(){return aimed;},
    canPress(id){return transmitter.canReach(id,camera.position);},
    press(id){transmitter.press(id,performance.now());},
    hold(id,held){transmitter.hold(id,held);},
    focus(id){transmitter.focus(id);},
    sync(panel){powered=panel.powered;transmitter.sync(panel);},
    transmit(){pulseAt=performance.now()+260;request();}
  };
}
