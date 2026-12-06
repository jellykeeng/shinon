import * as THREE from './assets/vendor/three.module.min.js';
import {createTrafficModel} from './traffic.mjs';
import {addOvercastSky,CITY_FOG} from './city-architecture.mjs?v=65';
import {createStationInterior} from './station-interior.mjs?v=95';
import {prepareEnvironment,yieldToPaint} from './scene-preparation.mjs?v=65';
import {recordSurface} from './station-records-data.mjs?v=47';
import {archivePose,archiveItems,mainFilmScreen,filmControls} from './station-archive-data.mjs?v=48';
import {createScreenMedia} from './station-screen-media.mjs?v=48';
import {createStationCctv} from './station-cctv.mjs?v=65';
import {stationPose,cityAiPose,cityPrologueMix} from './station-camera.mjs?v=95';
import {cameraOnEquipment} from './station-equipment-camera.mjs?v=95';
import {createCityAIRobot,batchAsset,CITY_SCALE,CITY_AI_POSITION} from './ai-terminal.mjs?v=27';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const colour={ink:0x182627,steel:0x58675b,cream:0xd4c39c,red:0xb05245,amber:0xc9a35b,green:0x799d7a};
const V=()=>new THREE.Vector3();
const cityAspect=1.51;
const scenePixelBudget=5600000;
function renderSize(width,height,scale,pixelBudget,maxEdge){
  const ratio=Math.min(scale,Math.sqrt(pixelBudget/(width*height)),maxEdge/width,maxEdge/height);
  return [Math.max(1,Math.floor(width*ratio)),Math.max(1,Math.floor(height*ratio))];
}
function cityWorld(street,clouds){
  const scene=new THREE.Scene();scene.background=new THREE.Color(CITY_FOG);scene.fog=new THREE.Fog(CITY_FOG,32,210);
  scene.add(new THREE.HemisphereLight(0xedf2f5,0xb1aaa0,2.4));const sun=new THREE.DirectionalLight(0xffead1,1.45);sun.position.set(-18,34,22);scene.add(sun);const fill=new THREE.DirectionalLight(0xcddfec,.65);fill.position.set(18,16,-24);scene.add(fill);
  const material=(c,map=null)=>new THREE.MeshLambertMaterial({color:c,map,flatShading:true});
  const road=material(0x555e64),concrete=material(0xb0b0a7),line=material(0xdad5c2),centre=material(0xb3a274),dark=material(0x35414b);
  function box(w,h,d,x,y,z,m,parent=scene){const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);parent.add(mesh);return mesh;}
  box(350,.20,350,0,-16,0,material(0x8797a2));
  for(const axis of [0,1]){
    box(axis?2.55:160,.55,axis?160:2.55,0,-.38,0,concrete);box(axis?2.2:160,.10,axis?160:2.2,0,-.1,0,road);
    for(const side of [-1,1])for(const sign of [-1,1]){box(axis?.64:78,.20,axis?78:.64,axis?side*1.48:sign*41,-.12,axis?sign*41:side*1.48,concrete);box(axis?.065:78,.075,axis?78:.065,axis?side*1.18:sign*41,-.025,axis?sign*41:side*1.18,concrete);}
  }
  for(const x of [-1.65,1.65])for(const z of [-1.65,1.65])box(1.05,.22,1.05,x,-.12,z,concrete);
  for(let n=-78;n<=78;n+=.82)if(Math.abs(n)>1.95)for(const side of [-1,1]){box(.76,.003,.022,n,-.047,side*.028,centre);box(.022,.003,.76,side*.028,-.047,n,centre);}
  for(let n=-.85;n<=.85;n+=.23)for(const sign of [-1,1]){box(.26,.003,.095,sign*1.43,-.047,n,line);box(.095,.003,.26,n,-.047,sign*1.43,line);}
  box(.055,.003,.83,-1.72,-.047,.55,line);box(.055,.003,.83,1.72,-.047,-.55,line);box(.83,.003,.055,.55,-.047,1.72,line);box(.83,.003,.055,-.55,-.047,-1.72,line);
  const rail=material(0x3a4650),marker=new THREE.MeshBasicMaterial({color:0xc8a46c,toneMapped:false});
  for(const axis of [0,1])for(const side of [-1,1])for(const sign of [-1,1]){
    const x=axis?side*1.80:sign*14.9,z=axis?sign*14.9:side*1.80;
    box(axis?.035:25.6,.035,axis?25.6:.035,x,.30,z,rail);box(axis?.035:25.6,.025,axis?25.6:.035,x,.12,z,rail);
    for(let n=2.15;n<=27.6;n+=.9){const px=axis?side*1.80:sign*n,pz=axis?sign*n:side*1.80;box(.035,.36,.035,px,.12,pz,rail);if(Math.round(n*10)%3===0)box(.05,.065,.05,px,.32,pz,marker);}
  }
  scene.add(street);
  const signalParts=[];
  for(const [x,z,group,yaw]of [[-1.72,1.3,'ew',-Math.PI/2],[1.72,-1.3,'ew',Math.PI/2],[-1.3,-1.72,'ns',Math.PI],[1.3,1.72,'ns',0]]){
    box(.027,.96,.027,x,.48,z,dark);box(.12,.10,.12,x,.02,z,concrete);const head=new THREE.Group();head.position.set(x,0,z);head.rotation.y=yaw;scene.add(head);
    box(.17,.43,.12,0,1.01,0,dark,head);box(.21,.035,.20,0,1.245,.03,dark,head);const lights=[];
    for(let i=0;i<3;i++){const mesh=new THREE.Mesh(new THREE.SphereGeometry(.045,6,4),new THREE.MeshBasicMaterial({color:0x414e48}));mesh.position.set(0,1.15-i*.135,.075);head.add(mesh);lights.push(mesh);}signalParts.push({lights,group});
  }
  const model=createTrafficModel(),vehicles=[];for(const lane of model.lanes)for(const vehicle of lane.cars)vehicles.push({vehicle,lane});
  const capsule=new THREE.Group(),white=material(0xffffff),glass=material(0x283b49);
  function hull(sections,m){const positions=[],rings=sections.map(([x,b,t,w])=>[[x,b,-w],[x,b,w],[x,t,w*.83],[x,t,-w*.83]]),tri=(a,b,c)=>positions.push(...a,...c,...b);for(let n=0;n<rings.length-1;n++)for(let j=0;j<4;j++){const a=rings[n][j],b=rings[n][(j+1)%4],c=rings[n+1][(j+1)%4],d=rings[n+1][j];tri(a,b,c);tri(a,c,d);}tri(rings[0][0],rings[0][3],rings[0][2]);tri(rings[0][0],rings[0][2],rings[0][1]);const end=rings.at(-1);tri(end[0],end[1],end[2]);tri(end[0],end[2],end[3]);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();capsule.add(new THREE.Mesh(g,m));}
  hull([[-.32,.045,.11,.105],[-.24,.035,.15,.14],[.17,.035,.14,.14],[.32,.055,.105,.104]],white);
  hull([[-.25,.13,.17,.108],[-.16,.13,.267,.11],[.10,.13,.253,.11],[.24,.13,.145,.105]],glass);
  box(.21,.022,.18,-.055,.269,0,white,capsule);box(.48,.035,.22,-.01,.048,0,dark,capsule);
  box(.012,.021,.185,.32,.095,0,new THREE.MeshBasicMaterial({color:0x91baca,toneMapped:false}),capsule);box(.012,.019,.17,-.32,.10,0,new THREE.MeshBasicMaterial({color:0xb36959,toneMapped:false}),capsule);
  batchAsset(THREE,capsule);const fleet=[];const paints=[0xc5c6bf,0xb9c3c6,0xd0cdc3,0xa2adb2,0xb9bcb4,0xb0b8bd];
  for(const part of capsule.children.filter(o=>o.isMesh)){const mesh=new THREE.InstancedMesh(part.geometry,part.material,vehicles.length);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.frustumCulled=false;if(part.material===white)vehicles.forEach(({vehicle},i)=>mesh.setColorAt(i,new THREE.Color(paints[vehicle.id%paints.length])));scene.add(mesh);fleet.push(mesh);}
  const staticCity=new THREE.Group();staticCity.name='Batched suspended intersection';scene.add(staticCity);for(const child of [...scene.children])if(child.isMesh&&!child.isInstancedMesh)staticCity.add(child);batchAsset(THREE,staticCity);
  const world=new THREE.Group();world.name='City / streets at station world scale';for(const child of [...scene.children])world.add(child);scene.add(world);world.scale.setScalar(CITY_SCALE);scene.fog.near*=CITY_SCALE;scene.fog.far*=CITY_SCALE;
  addOvercastSky(THREE,scene,3200,clouds);
  const robot=createCityAIRobot(THREE);robot.position.set(...CITY_AI_POSITION);scene.add(robot);
  box(9,.28,9,CITY_AI_POSITION[0],-.02,CITY_AI_POSITION[2],material(0x9a9e99));
  const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=64;const sc=shadowCanvas.getContext('2d'),gradient=sc.createRadialGradient(32,32,4,32,32,31);gradient.addColorStop(0,'#202b35bb');gradient.addColorStop(.55,'#202b3566');gradient.addColorStop(1,'#202b3500');sc.fillStyle=gradient;sc.fillRect(0,0,64,64);
  const contact=new THREE.Mesh(new THREE.PlaneGeometry(3.5,3.3),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false,toneMapped:false}));contact.rotation.x=-Math.PI/2;contact.position.set(CITY_AI_POSITION[0],.125,CITY_AI_POSITION[2]+.20);scene.add(contact);
  let previous=0;const transform=new THREE.Object3D();
  return {
    scene,model,robot,
    update(time,state,visible=true){
      const dt=previous?Math.min(.12,(time-previous)/1000):0;
      previous=time;
      const moving=state.sent&&state.signal==='green'&&!state.fault&&time>=state.clearUntil;
      model.update(state.reduced?0:dt,{ew:moving?'green':'red',ns:'red'});
      if(!visible)return;
      vehicles.forEach(({vehicle,lane},i)=>{
        const [dx,dz]=lane.direction;
        transform.position.set((dx*(vehicle.s-9)-dz*24)/60,-.07,(dz*(vehicle.s-9)+dx*24)/60);
        transform.rotation.y=-Math.atan2(dz,dx);
        transform.updateMatrix();
        for(const mesh of fleet)mesh.setMatrixAt(i,transform.matrix);
      });
      for(const mesh of fleet)mesh.instanceMatrix.needsUpdate=true;
      for(const signal of signalParts){
        const current=signal.group==='ew'&&moving?2:signal.group==='ew'&&state.signal==='amber'&&!state.fault?1:0;
        signal.lights.forEach((light,i)=>light.material.color.setHex(i===current?[colour.red,colour.amber,colour.green][i]:0x414b48));
      }
    },
    reset(){model.reset();previous=0;}
  };
}

export async function createRetroRenderer(canvas,{reduced=false,poster=false}={}){
  if(new URLSearchParams(location.search).get('view')==='still')return null;
  let renderer;try{renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:false,logarithmicDepthBuffer:true,powerPreference:'high-performance',preserveDrawingBuffer:poster});}catch{return null;}
  renderer.setPixelRatio(1);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.toneMapping=THREE.NoToneMapping;
  const gl=renderer.getContext();
  const maxEdge=Math.min(renderer.capabilities.maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
  const samples=Math.min(2,gl.getParameter(gl.MAX_SAMPLES));
  const filters={minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter};
  const target=new THREE.WebGLRenderTarget(1,1,{...filters,samples});
  const prologueTarget=new THREE.WebGLRenderTarget(1,1,filters);
  const feedTarget=new THREE.WebGLRenderTarget(640,480,filters);
  const {street,distant,clouds}=await prepareEnvironment(THREE);
  await yieldToPaint();
  const city=cityWorld(street,clouds),cityCamera=new THREE.PerspectiveCamera(48,cityAspect,.05,4500);
  const feedCamera=new THREE.PerspectiveCamera(60,4/3,.05,4500);
  const feedFocus=new THREE.Vector3(0,2*CITY_SCALE,-5*CITY_SCALE),cityFocus=new THREE.Vector3();
  feedCamera.position.set(3.5*CITY_SCALE,15*CITY_SCALE,15*CITY_SCALE);
  feedCamera.lookAt(feedFocus);
  await yieldToPaint();
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(58,1,.08,13000);
  scene.background=new THREE.Color(CITY_FOG);scene.fog=new THREE.Fog(CITY_FOG,1800,11000);addOvercastSky(THREE,scene,1900);
  // Skylight through the city-facing glazing and a muted floor bounce.
  scene.add(new THREE.HemisphereLight(0xd5dde5,0xa29881,2.22));
  const key=new THREE.DirectionalLight(0xbdd6ed,1.42);key.position.set(-10,24,-21);key.target.position.set(2,11,0);scene.add(key.target);key.castShadow=true;
  const shadowSize=Math.min(maxEdge,innerWidth>=900?2048:1024);
  key.shadow.mapSize.set(shadowSize,shadowSize);Object.assign(key.shadow.camera,{left:-15,right:15,top:17,bottom:-17,near:.5,far:70});key.shadow.normalBias=.04;key.shadow.bias=-.0002;scene.add(key);
  const anisotropy=Math.min(12,renderer.capabilities.getMaxAnisotropy());
  const interior=await createStationInterior(THREE,{screenTexture:feedTarget.texture,anisotropy,distantCity:distant});scene.add(interior.group);
  for(const floor of interior.floors){
    const light=new THREE.PointLight(0xffd2a0,58,18,2);
    light.position.copy(floor.lamp);
    light.position.y-=.24;
    scene.add(light);
  }
  const props=interior.props;
  const cctv=createStationCctv(THREE,renderer,{city:city.scene,screens:interior.screens});
  const screenMedia=createScreenMedia(THREE,interior.screens);
  let archiveOpen=false,archiveScreen=mainFilmScreen,archiveZoom=false,archiveMove=null,lastCameraPose=null,archiveProgress=0,filmPlayer=null;
  const ease=t=>{t=clamp(t,0,1);return t*t*t*(t*(t*6-15)+10);};
  const mixPose=(a,b,t)=>({position:a.position.map((v,k)=>v+(b.position[k]-v)*t),target:a.target.map((v,k)=>v+(b.target[k]-v)*t),fov:a.fov+(b.fov-a.fov)*t,roll:(a.roll||0)+((b.roll||0)-(a.roll||0))*t});
  const postScene=new THREE.Scene(),postCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  const postMaterial=new THREE.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,
    uniforms:{
      image:{value:target.texture},cityImage:{value:prologueTarget.texture},cityMix:{value:0}
    },
    vertexShader:'varying vec2 uvOut;void main(){uvOut=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`
      precision highp float;
      uniform sampler2D image,cityImage;
      uniform float cityMix;
      varying vec2 uvOut;
      float bayer(vec2 p) {
        vec2 q=mod(floor(p),4.);
        float a=mod(q.x,2.)*2.+mod(q.y,2.)*3.;
        float b=mod(floor(q.x/2.),2.)*2.+mod(floor(q.y/2.),2.)*3.;
        return mod(a,4.)*.25+mod(b,4.)*.0625;
      }
      void main() {
        vec4 tex=texture2D(image,uvOut);
        if(cityMix>0.)tex=mix(tex,texture2D(cityImage,uvOut),cityMix);
        vec3 color=pow(max(tex.rgb,vec3(0.)),vec3(1./2.2));
        float dither=(bayer(gl_FragCoord.xy)-.5)/255.;
        color=floor(clamp(color+dither,0.,1.)*112.+.5)/112.;
        gl_FragColor=vec4(color,tex.a);
      }`
  });
  postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),postMaterial));
  let lost=false,width=1,height=1,index=0,lastTime=0,lastFeed=-100,dragPoint=null,renderedFrames=0,state={sent:false,signal:'red',fault:false,road:false,watch:false,repaired:false,plugs:[false,false],clearUntil:0},lastPose=null;
  const cableMaterial=new THREE.MeshLambertMaterial({color:0x343d31,flatShading:true}),plugMaterial=new THREE.MeshLambertMaterial({color:0x78795b,flatShading:true}),pinMaterial=new THREE.MeshLambertMaterial({color:0xc3b894,flatShading:true});
  const cables=[];for(let i=0;i<2;i++){
    const plug=new THREE.Group(),barrel=new THREE.Mesh(new THREE.CylinderGeometry(.14,.16,.35,8),plugMaterial);barrel.rotation.x=Math.PI/2;plug.add(barrel);for(const x of [-.065,.065]){const pin=new THREE.Mesh(new THREE.CylinderGeometry(.026,.026,.18,6),pinMaterial);pin.rotation.x=Math.PI/2;pin.position.set(x,0,.24);plug.add(pin);}const end=new THREE.Mesh(new THREE.CylinderGeometry(.095,.13,.16,8),cableMaterial);end.rotation.x=Math.PI/2;end.position.z=-.22;plug.add(end);plug.traverse(o=>{if(o.isMesh)o.castShadow=true;});props[2].group.add(plug);const wire=new THREE.Mesh(new THREE.BufferGeometry(),cableMaterial);wire.castShadow=true;props[2].group.add(wire);cables.push({plug,wire,point:V(),last:V().set(999,999,999)});
  }
  function localAnchor(prop,name){const anchor=prop.anchors[name];if(!anchor)return V();prop.group.updateMatrixWorld(true);const value=anchor.getWorldPosition(V());return prop.group.worldToLocal(value);}
  function updateCables(){const prop=props[2];for(let i=0;i<2;i++){
    const end=state.plugs[i]?localAnchor(prop,i?'plug-b':'plug-a'):dragPoint?.index===i?dragPoint.point:localAnchor(prop,i?'cable-b':'cable-a'),start=localAnchor(prop,i?'root-b':'root-a'),item=cables[i];item.plug.visible=item.wire.visible=!poster;item.plug.position.copy(end);item.plug.rotation.set(state.plugs[i]?0:-.36,0,state.plugs[i]?0:i?-.35:.35);item.point.copy(end);
    if(item.last.distanceTo(end)>.006){const a=start.clone().add(new THREE.Vector3(i?1.1:-1.1,-.8,.3)),b=end.clone().add(new THREE.Vector3(i?-.55:.55,state.plugs[i]?-.9:-.22,-.18)),curve=new THREE.CubicBezierCurve3(start,a,b,end.clone().add(new THREE.Vector3(0,0,-.2)));item.wire.geometry.dispose();item.wire.geometry=new THREE.TubeGeometry(curve,24,.065,6,false);item.last.copy(end);}
  }}
  function resize(){
    // Use the stable CSS canvas size, even when Safari's toolbar changes the
    // visual viewport during a scroll.
    const nextWidth=Math.max(1,canvas.clientWidth||innerWidth);
    const nextHeight=Math.max(1,canvas.clientHeight||innerHeight);
    // Allocate at display density from the first frame. Camera moves never
    // change the framebuffer size or resample a previously rendered room.
    const scale=poster?1:clamp(devicePixelRatio||1,1.35,3);
    const [renderWidth,renderHeight]=renderSize(nextWidth,nextHeight,scale,scenePixelBudget,maxEdge);
    if(nextWidth===width&&nextHeight===height&&target.width===renderWidth&&target.height===renderHeight)return;
    width=nextWidth;height=nextHeight;
    renderer.setSize(renderWidth,renderHeight,false);
    target.setSize(renderWidth,renderHeight);
    prologueTarget.setSize(renderWidth,renderHeight);
    // Match the original centered crop in the camera projection so each
    // rendered city pixel appears in the viewport, even in portrait.
    const fullWidth=Math.max(width,height*cityAspect),fullHeight=Math.max(height,width/cityAspect);
    cityCamera.setViewOffset(fullWidth,fullHeight,(fullWidth-width)/2,(fullHeight-height)/2,width,height);
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
  }
  resize();addEventListener('resize',resize,{passive:true});
  if(!poster){
    // Upload both sides of the city-to-station blend behind the entrance.
    // The small target keeps that pass independent of the display resolution.
    const warmTarget=new THREE.WebGLRenderTarget(48,32,filters);
    const close=cityAiPose(0,width/height);
    cityCamera.position.set(...close.position);
    cityCamera.lookAt(...close.target);
    cityCamera.fov=close.fov;
    cityCamera.updateProjectionMatrix();
    city.update(performance.now(),{...state,reduced});
    await yieldToPaint();
    renderer.setRenderTarget(warmTarget);
    await renderer.compileAsync(city.scene,cityCamera);
    renderer.render(city.scene,cityCamera);
    do { await yieldToPaint(); } while(cctv.prepareNext());

    const watch=cameraOnEquipment(stationPose(1,width/height,{reduced}),1,width/height,reduced);
    camera.position.set(...watch.position);
    camera.lookAt(...watch.target);
    camera.fov=watch.fov;
    camera.updateProjectionMatrix();
    updateCables();
    renderer.setRenderTarget(warmTarget);
    await renderer.compileAsync(scene,camera);
    await yieldToPaint();
    renderer.shadowMap.needsUpdate=true;
    renderer.render(scene,camera);
    renderer.setRenderTarget(null);
    warmTarget.dispose();
    await yieldToPaint();
    await renderer.compileAsync(postScene,postCamera);
    renderer.initRenderTarget(target);
    renderer.initRenderTarget(prologueTarget);
  }
  function draw(time,{object=0,route=object,progress=0,pointer=[0,0],velocity=0,cityOpen=false,dragging=false,intro=1,entryLight=null,archiveCapture=null,walkPose=null}={}){
    const dt=lastTime?Math.min(.1,(time-lastTime)/1000):1/60;lastTime=time;index=Math.max(0,Math.min(2,Math.round(route)-1));
    const aspect=width/height;
    let pose=walkPose||cameraOnEquipment(stationPose(route,aspect,{intro,reduced}),route,aspect,reduced);
    if(archiveCapture){
      const item=archiveItems.find(item=>item.id===archiveCapture.id)||archiveItems[0];
      screenMedia.set({open:true});screenMedia.update(time,{immediate:true});
      pose=mixPose(pose,archivePose(item.screen,width/height,archiveCapture.zoom),ease(archiveCapture.progress??1));
    }else if(!walkPose&&archiveMove){
      const destination=archiveOpen?archivePose(archiveScreen,width/height,archiveZoom):pose;
      archiveProgress=reduced?1:clamp((time-archiveMove.start)/archiveMove.duration,0,1);
      pose=mixPose(archiveMove.from,destination,ease(archiveProgress));
      if(archiveProgress===1)archiveMove=null;
    }else if(!walkPose&&archiveOpen){pose=archivePose(archiveScreen,width/height,archiveZoom);archiveProgress=1;}
    lastCameraPose={...pose,position:[...pose.position],target:[...pose.target]};
    const prologue=!walkPose&&!cityOpen&&route<1,cityBlend=cityOpen||walkPose?0:reduced?(route<.5?1:0):cityPrologueMix(route);
    const showCity=cityOpen||cityBlend>0,showStation=!cityOpen&&cityBlend<1;
    const watchFloor=showStation&&pose.position[1]>=15.12;
    state.reduced=reduced;state.entrance=1;
    city.update(time,prologue?{...state,sent:false,signal:'red',fault:false}:state,showCity||watchFloor);
    const film=archiveOpen?{powered:filmPlayer?.powered,press:reduced?0:.038*clamp(1-(time-(filmPlayer?.pressedAt??-Infinity))/155,0,1)}:archiveCapture?.id==='film'?{powered:false}:null;
    camera.fov=pose.fov;camera.aspect=width/height;
    camera.position.set(...pose.position);if(!walkPose&&!reduced&&!archiveOpen&&!archiveMove&&!archiveCapture){camera.position.x+=pointer[0]*.09;camera.position.y+=pointer[1]*.035;}
    camera.lookAt(...pose.target);camera.rotateZ(pose.roll||0);camera.updateProjectionMatrix();camera.updateMatrixWorld();
    if(showCity){
      if(cityOpen){
        cityCamera.aspect=width/height;
        cityCamera.view.enabled=false;
        cityCamera.position.set((3.7+pointer[0]*.65)*CITY_SCALE,(5+pointer[1]*.25)*CITY_SCALE,9.5*CITY_SCALE);
        cityCamera.lookAt(0,3*CITY_SCALE,-8*CITY_SCALE);
        cityCamera.fov=64;
      }else{
        cityCamera.aspect=cityAspect;
        cityCamera.view.enabled=true;
        const close=cityAiPose(route,width/height,{intro}),t=clamp((route-.72)/.28,0,1),blend=t*t*(3-2*t);
        cityCamera.position.set(...close.position).lerp(feedCamera.position,blend);
        cityCamera.lookAt(cityFocus.set(...close.target).lerp(feedFocus,blend));
        cityCamera.fov=close.fov+((state.watch?55:60)-close.fov)*blend;
      }
      cityCamera.updateProjectionMatrix();
      renderer.setRenderTarget(cityOpen||cityBlend>=1?target:prologueTarget);
      renderer.setClearColor(CITY_FOG,1);
      renderer.render(city.scene,cityCamera);
    }
    if(showStation){
      if(watchFloor&&time-lastFeed>150){
        feedCamera.fov=state.watch?55:60;
        feedCamera.updateProjectionMatrix();
        renderer.setRenderTarget(feedTarget);
        renderer.setClearColor(CITY_FOG,1);
        renderer.render(city.scene,feedCamera);
        lastFeed=time;
      }
      interior.update?.(time,{power:1,entryDoorOpen:0,film});
      for(const item of props)item.update?.(state,time);
      if(!archiveCapture)screenMedia.update(time,{immediate:reduced});
      updateCables();scene.updateMatrixWorld(true);
      if(watchFloor)cctv.update(time,{still:poster||reduced});
      if(dragging)renderer.shadowMap.needsUpdate=true;
      renderer.setRenderTarget(target);renderer.setClearColor(0,0);renderer.render(scene,camera);
    }
    postMaterial.uniforms.cityMix.value=cityBlend<1?cityBlend:0;
    renderer.setRenderTarget(null);renderer.setClearColor(0,0);renderer.render(postScene,postCamera);
    canvas.dataset.frameCount=String(++renderedFrames);canvas.dataset.cameraRoute=route.toFixed(5);canvas.dataset.travel=archiveOpen?'monitor-focus':pose.travel||'room-or-walk';canvas.dataset.archiveProgress=archiveProgress.toFixed(3);canvas.dataset.enclosure='opaque-non-city-walls';canvas.dataset.view=walkPose?'free-roam':cityBlend>.5?'city-ai':route<1?'cctv-portal':'station';canvas.dataset.aiLocation=city.robot.userData.location;canvas.dataset.aiState=city.robot.userData.state;lastPose={object:index,route,progress,pointer,velocity,cityOpen};
  }
  function projectAnchor(key){const prop=props[index];let world;
    if(key==='cable-a'||key==='cable-b'){const item=cables[key==='cable-a'?0:1];world=prop.group.localToWorld(item.point.clone());}
    else{const node=prop.anchors[key];if(!node)return null;world=node.getWorldPosition(V());}
    const v=world.project(camera),result={x:(v.x*.5+.5)*width,y:(-.5*v.y+.5)*height,visible:v.z<1&&v.x>-1.2&&v.x<1.2&&v.y>-1.2&&v.y<1.2};
    const node=prop.anchors[key],size=node?.userData.hitSize;
    if(size){const pts=[[-1,-1],[-1,1],[1,-1],[1,1]].map(([x,y])=>node.localToWorld(new THREE.Vector3(x*size[0]/2,y*size[1]/2,0)).project(camera));result.width=(Math.max(...pts.map(p=>p.x))-Math.min(...pts.map(p=>p.x)))*width/2;result.height=(Math.max(...pts.map(p=>p.y))-Math.min(...pts.map(p=>p.y)))*height/2;}
    return result;
  }
  function dragCable(i,x,y){const prop=props[2],target=prop.anchors[i?'plug-b':'plug-a'];if(!target)return null;const world=target.getWorldPosition(V()),normal=new THREE.Vector3(0,0,1).transformDirection(prop.group.matrixWorld),plane=new THREE.Plane().setFromNormalAndCoplanarPoint(normal,world),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2(x/width*2-1,1-y/height*2),camera);const hit=ray.ray.intersectPlane(plane,V());if(!hit)return null;const point=prop.group.worldToLocal(hit);dragPoint={index:i,point};return point.distanceTo(localAnchor(prop,i?'plug-b':'plug-a'));}
  function setArchive({open=archiveOpen,screen=archiveScreen,zoom=archiveZoom,hovered=-1,film=filmPlayer}={}){
    filmPlayer=film;
    screenMedia.set({open,hovered,filmPlayer});
    if(open!==archiveOpen||(open&&(screen!==archiveScreen||zoom!==archiveZoom))){
      archiveMove={from:lastCameraPose||stationPose(1,width/height,{reduced}),start:performance.now(),duration:open===archiveOpen?1000:1250};archiveProgress=0;
    }
    archiveOpen=open;archiveScreen=screen;archiveZoom=zoom;
  }
  function projectScreen(screenIndex){
    const screen=interior.screens[screenIndex],bounds=screen.mesh.geometry.boundingBox;
    const corners=[[bounds.min.z,bounds.max.y],[bounds.max.z,bounds.max.y],[bounds.max.z,bounds.min.y],[bounds.min.z,bounds.min.y]].map(([z,y])=>{
      const p=new THREE.Vector3(bounds.max.x-.01,y,z).project(camera);return {x:(p.x*.5+.5)*width,y:(.5-p.y*.5)*height,z:p.z};
    });
    return {corners,visible:corners.every(p=>p.z<1)&&corners.some(p=>p.x>0&&p.x<width&&p.y>0&&p.y<height)};
  }
  function projectRecord(record){
    const points=recordSurface(record).map(point=>new THREE.Vector3(...point).project(camera));
    if(points.some(point=>point.z<=-1||point.z>=1))return null;
    return points.map(point=>({x:(point.x*.5+.5)*width,y:(.5-point.y*.5)*height}));
  }
  function projectFilmControl(name){
    const {center,diameter}=filmControls[name],p=new THREE.Vector3(...center).project(camera);
    const edge=new THREE.Vector3(center[0],center[1]+diameter,center[2]).project(camera);
    return {x:(p.x*.5+.5)*width,y:(.5-p.y*.5)*height,size:Math.abs(edge.y-p.y)*height/2,visible:p.z<1};
  }
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;document.body.classList.remove('webgl-ready');canvas.hidden=true;});
  return {draw,projectAnchor,projectScreen,projectRecord,projectFilmControl,setArchive,get archiveProgress(){return archiveProgress;},dragCable,get lost(){return lost;},endDrag(){dragPoint=null;},setState(value){state={...state,...value};},reset(){city.reset();},get passed(){return city.model.passed;},get object(){return index;},get pose(){return lastPose;},resize};
}
