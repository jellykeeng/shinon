import {createMetropolis} from './city-architecture.mjs?v=65';
import {yieldToPaint} from './scene-preparation.mjs?v=65';
import {createStationLandscape} from './station-landscape.mjs?v=27';
import {cctvRowRise,cctvScale,cctvOrigin,cctvPosition,screenCenters,mainFilmScreen,filmControls,drawPowerMark} from './station-archive-data.mjs?v=44';
import {manualStand,operatorManual} from './station-records-data.mjs?v=47';

const workbenchPhotographs=[
  {name:'The station beneath the skyline',file:'workbench-station',z:-.16,width:1.48,ratio:1672/941,lean:22},
  {name:'Red, Yellow and Green',file:'workbench-crew',z:-1.62,width:1.58,ratio:1.5,lean:25},
  {name:'City crossroads',file:'workbench-crossroads',z:-3.04,width:1.33,ratio:1672/941,lean:29}
];
/* Original SHINON shell and exact original equipment layout.
 * Source coordinates are Z-up metres; the website uses Y-up at 2.8 units/metre.
 * No visibility swaps, character meshes or extra practical fixtures.
 */
export async function createStationInterior(THREE, {screenTexture,anisotropy=1,distantCity} = {}) {
  const url = path => new URL(path, import.meta.url);
  const [metaResponse, meshResponse] = await Promise.all([
    fetch(url('./assets/station/scene.json')),
    fetch(url('./assets/station/station.mesh'))
  ]);
  if (!metaResponse.ok || !meshResponse.ok) throw new Error('The approved station structure could not be loaded.');
  const [source, buffer] = await Promise.all([metaResponse.json(), meshResponse.arrayBuffer()]);
  const raw = new Float32Array(buffer);
  if (source.stride !== 9 || raw.length !== source.vertices * 9) throw new Error('The station mesh has an invalid layout.');

  const group = new THREE.Group(); group.name = 'SHINON / permanent three-floor station';
  const shell = new THREE.Group(); shell.name = 'Approved structure / original geometry'; group.add(shell);
  const dressing = new THREE.Group(); dressing.name = 'Fixed furnishings / all floors'; group.add(dressing);
  const outside = new THREE.Group(); outside.name = 'Field and distant northern city'; group.add(outside);
  const makeCanvas=(w,h=w)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
  function filterTexture(texture){
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.magFilter=THREE.LinearFilter;
    texture.minFilter=THREE.LinearMipmapLinearFilter;
    texture.anisotropy=anisotropy;
    return texture;
  }
  const canvasTexture=canvas=>filterTexture(new THREE.CanvasTexture(canvas));

  const textureLoader = new THREE.TextureLoader();
  // Keep the finish baked into the existing UVs, with no per-frame noise pass.
  const finishPaths=[source.textures[0],...['enamel','concrete','floor','hardware'].map(
    name=>`./assets/station/finish-${name}.webp`
  )];
  const [textures,photographTextures]=await Promise.all([
    Promise.all(finishPaths.map(async path=>{
      const texture=filterTexture(await textureLoader.loadAsync(url(path).href));
      texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
      return texture;
    })),
    Promise.all(workbenchPhotographs.map(async ({file})=>
      filterTexture(await textureLoader.loadAsync(url('./assets/records/'+file+'.webp').href))
    ))
  ]);
  const hardwareFinish=new Set([2,3,6,13,25]);
  const sourceMaterials = new Map();
  const linearColor = rgb => new THREE.Color().setRGB(rgb[0],rgb[1],rgb[2],THREE.LinearSRGBColorSpace);
  for (const index of [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,16,17,18,19,20,21,22,23,24,25]) {
    const m=source.materials[index];
    const options={
      name:m.name,color:linearColor(m.color),map:textures[hardwareFinish.has(index)?4:m.texture]||null,
      flatShading:true,side:THREE.DoubleSide,transparent:index===14,
      opacity:index===14?.15:1,depthWrite:index!==14
    };
    let material;
    if(index>=22&&index<=24)material=new THREE.MeshBasicMaterial({
      name:m.name,map:screenTexture,color:0xffffff,toneMapped:false,side:THREE.DoubleSide
    });
    else if([2,3,5,6,13,25].includes(index)){
      const bareMetal=index===3||index===25;
      if(hardwareFinish.has(index))options.color.multiplyScalar(index===2?1.62:1.17);
      const specular=bareMetal?0x65665c:index===2||index===5?0x414637:0x30332c;
      material=new THREE.MeshPhongMaterial({...options,specular,shininess:bareMetal?24:14});
    }else material=new THREE.MeshLambertMaterial(options);
    if([7,8,16].includes(index)){ material.emissive=linearColor(m.emit); material.emissiveIntensity=.68; }
    sourceMaterials.set(index,material);
  }
  // mat17 contains both real perforated floor slabs. Its triangulated holes are
  // deliberately copied exactly, rather than covered with a replacement plane.
  const approvedMats=new Set(sourceMaterials.keys());
  // Only the old twelve road keys are replaced; desk, chair and RGB keys stay put.
  const replacedRanges=[[55944,58104],[59700,63552],[63552,63732],[63840,64200]];
  const isReplaced=i=>replacedRanges.some(([a,b])=>i>=a&&i<b);
  const chunks=new Map(),screenChunks=new Map(),raisedCabinets=new Map(),filmChunks={};
  const crtHardware=new Set([2,3,4,5,7,8]);
  function cabinetTriangle(start,baseY){
    for(let i=start;i<start+3;i++){
      const j=i*9,x=(raw[j]-2.8)*2.8,y=raw[j+2]*2.8,z=(2.4-raw[j+1])*2.8;
      if(x<4.59||x>7.17||y<baseY||y>20.76||z< -5.75||z>1.13)return false;
    }
    return true;
  }
  function controlAt(material,x,y,z) {
    const part=material===3?'power':material===7||material===8?'lamp':null;
    if(!part)return null;
    const {center,diameter}=filmControls[part];
    return Math.abs(x-center[0])<.10&&Math.abs(y-center[1])<diameter/2+.0001&&Math.abs(z-center[2])<diameter/2+.0001?part:null;
  }
  let sliceStart=performance.now();
  for(const item of source.static) {
    if(!approvedMats.has(item.mat)||item.part==='closed')continue;
    if(!chunks.has(item.mat))chunks.set(item.mat,{p:[],n:[],uv:[]});
    const isRackMaterial=item.mask===4&&crtHardware.has(item.mat);
    let inCabinet=false,raiseCabinet=false;
    for(let i=item.start;i<item.start+item.count;i++) {
      if(i%768===0&&performance.now()-sliceStart>8){
        await yieldToPaint();
        sliceStart=performance.now();
      }
      if(isReplaced(i))continue;
      // The two interactive loose leads replace the old fixed cabinet wires.
      if(item.mask===1&&(item.mat===9||item.mat===10)&&raw[i*9]>4.1)continue;
      const j=i*9;
      // Scale the existing cabinets around the desktop so all three rows clear the ceiling beams.
      const feed=item.mat>=22&&item.mat<=24;
      const row=raw[j+2]*2.8>19?0:1,screenIndex=row*3+(24-item.mat);
      if(feed&&!screenChunks.has(screenIndex))screenChunks.set(screenIndex,{p:[],n:[],uv:[]});
      const x=(raw[j]-2.8)*2.8,y=raw[j+2]*2.8,z=(2.4-raw[j+1])*2.8;
      if(isRackMaterial&&(i-item.start)%3===0){
        inCabinet=cabinetTriangle(i,17.50);
        raiseCabinet=inCabinet&&cabinetTriangle(i,19.115);
      }
      const point=inCabinet?cctvPosition(x,y,z):[x,y,z];
      const control=inCabinet?controlAt(item.mat,...point):null;
      const target=feed?screenChunks.get(screenIndex):control?(filmChunks[control]??={p:[],n:[],uv:[],material:item.mat}):chunks.get(item.mat);
      target.p.push(...point);
      target.n.push(raw[j+3],raw[j+5],-raw[j+4]);
      target.uv.push(feed?1-raw[j+6]:raw[j+6],feed?1-raw[j+7]:raw[j+7]);
      if(raiseCabinet){
        if(!raisedCabinets.has(item.mat))raisedCabinets.set(item.mat,{p:[],n:[],uv:[]});
        const raised=raisedCabinets.get(item.mat);
        raised.p.push(...cctvPosition(x,y+cctvRowRise,z));
        raised.n.push(raw[j+3],raw[j+5],-raw[j+4]);
        raised.uv.push(raw[j+6],raw[j+7]);
      }
    }
  }
  const geometryFrom = ({p,n,uv,color}) => {
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    if(n)g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));else g.computeVertexNormals();
    if(uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    if(color)g.setAttribute('color',new THREE.Float32BufferAttribute(color,3));
    g.computeBoundingBox();g.computeBoundingSphere();return g;
  };
  for(const [index,data]of chunks) {
    if(performance.now()-sliceStart>8){
      await yieldToPaint();
      sliceStart=performance.now();
    }
    if(!data.p.length)continue;
    const mesh=new THREE.Mesh(geometryFrom(data),sourceMaterials.get(index));
    mesh.name=`Approved / ${source.materials[index].name}`;
    mesh.castShadow=index!==14&&index!==16&&index<22;mesh.receiveShadow=index!==14;shell.add(mesh);
  }
  for(const [index,data]of raisedCabinets){
    const mesh=new THREE.Mesh(geometryFrom(data),sourceMaterials.get(index));
    mesh.name='Upper CRT row / '+source.materials[index].name;
    mesh.castShadow=mesh.receiveShadow=true;shell.add(mesh);
  }
  const filmHardware={};
  for(const [name,data] of Object.entries(filmChunks)){
    const mesh=new THREE.Mesh(geometryFrom(data),sourceMaterials.get(data.material).clone());
    mesh.name='Film monitor / '+name;
    mesh.castShadow=name==='power';mesh.receiveShadow=true;
    shell.add(mesh);
    filmHardware[name]=mesh;
  }
  function crtGlass(data,film){
    const original=geometryFrom(data),bounds=original.boundingBox,center=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
    original.dispose();
    // A consistent rounded rectangle with straight sides and a shallow convex
    // face. The entire rim sits ahead of the recess, so it cannot clip the glass.
    const w=size.z,h=size.y,hw=w/2,hh=h/2,r=h*.085,rimX=bounds.min.x+.014,bulge=film ? .064 : .022;
    const corners=[];
    for(const [u,v,a]of [[hw-r,hh-r,0],[-hw+r,hh-r,Math.PI/2],[-hw+r,-hh+r,Math.PI],[hw-r,-hh+r,Math.PI*1.5]]){
      for(let n=0;n<=6;n++){const angle=a+n/6*Math.PI/2;corners.push([u+Math.cos(angle)*r,v+Math.sin(angle)*r]);}
    }
    const outline=film?corners.flatMap((point,index)=>{
      if(index%7!==6)return [point];
      const next=corners[(index+1)%corners.length];
      return Array.from({length:8},(_,step)=>point.map((value,axis)=>value+(next[axis]-value)*step/8));
    }):corners;
    const verts=[[rimX-bulge,center.y,center.z]],uvs=[[.5,.5]],rings=4,count=outline.length;
    for(let j=1;j<=rings;j++)for(const [u,v]of outline){
      const t=j/rings,ux=u*t,vy=v*t;
      const xBend=film?1-.032*(vy/hh)**2:1,yBend=film?1-.038*(ux/hw)**2:1;
      verts.push([rimX-bulge*(1-t*t),center.y+vy*yBend,center.z+ux*xBend]);
      uvs.push([.5+ux/w,.5+vy/h]);
    }
    const result={p:[],uv:[]},tri=(a,b,c)=>{for(const i of [a,b,c]){result.p.push(...verts[i]);result.uv.push(...uvs[i]);}};
    for(let n=0;n<count;n++){const next=(n+1)%count;tri(0,1+n,1+next);for(let j=1;j<rings;j++){const a=1+(j-1)*count+n,b=1+j*count+n,c=1+j*count+next,d=1+(j-1)*count+next;tri(a,b,c);tri(a,c,d);}}
    return geometryFrom(result);
  }
  const screens=screenCenters.map((_,index)=>{
    const data=screenChunks.get(index<3?index:index-3);
    const geometry=crtGlass(data,index===mainFilmScreen),material=sourceMaterials.get(24-index%3).clone();
    if(index<3)geometry.translate(0,cctvRowRise,0);
    geometry.scale(cctvScale,cctvScale,cctvScale);
    geometry.translate(...cctvOrigin.map(value=>value*(1-cctvScale)));
    const mesh=new THREE.Mesh(geometry,material);mesh.name=`Rounded CRT glass ${index+1}`;mesh.castShadow=false;mesh.receiveShadow=true;shell.add(mesh);
    const center=geometry.boundingBox.getCenter(new THREE.Vector3()),size=geometry.boundingBox.getSize(new THREE.Vector3());
    return {index,mesh,center,width:size.z,height:size.y};
  });

  // A small shared palette. Wear is broad paint variation, not pixel noise.
  if(filmHardware.power){
    const {center,markWidth}=filmControls.power;
    const sign=new THREE.Mesh(
      new THREE.PlaneGeometry(markWidth,markWidth),
      new THREE.MeshLambertMaterial({
        map:canvasTexture(drawPowerMark(makeCanvas(32))),
        transparent:true,depthWrite:false
      })
    );
    sign.name='Engraved CRT switch mark';
    sign.position.set(center[0]-.002,center[1],center[2]);
    sign.rotation.y=-Math.PI/2;
    filmHardware.power.add(sign);
  }
  function paintTexture(base) {
    const c=makeCanvas(128),x=c.getContext('2d');x.fillStyle=base;x.fillRect(0,0,128,128);
    x.fillStyle='rgba(25,31,26,.08)';x.fillRect(3,4,122,2);x.fillRect(5,122,119,3);
    x.fillRect(10,76,42,1);x.fillRect(70,31,37,1);
    x.fillStyle='rgba(223,214,171,.12)';x.fillRect(1,1,2,123);x.fillRect(0,0,128,1);
    return canvasTexture(c);
  }
  const material=(color,extra={})=>new THREE.MeshLambertMaterial({color,flatShading:true,...extra});
  const olive=material('#858d72',{map:paintTexture('#c3c4a2')});
  const teal=material('#668b80',{map:paintTexture('#b0bb9e')});
  const cream=material('#b9b498',{map:paintTexture('#e6dfc2')});
  const dark=material('#252f2c');
  const metal=material('#8c917d');
  const brass=material('#aa9b70');
  const cloth=material('#414c40');
  const steelDark=material('#414e48');
  const paper=material('#d6cbb0');
  const red=material('#a1614c');
  const green=material('#859d76');

  const geomCache=new Map();
  function bevelBox(w,h,d,b=.035) {
    const k=[w,h,d,b].join(':');if(geomCache.has(k))return geomCache.get(k);
    b=Math.min(b,w*.23,h*.23,d*.23);
    const shape=new THREE.Shape();shape.moveTo(-w/2+b,-h/2+b);shape.lineTo(w/2-b,-h/2+b);
    shape.lineTo(w/2-b,h/2-b);shape.lineTo(-w/2+b,h/2-b);shape.closePath();
    const g=new THREE.ExtrudeGeometry(shape,{depth:d-2*b,bevelEnabled:true,bevelThickness:b,bevelSize:b,bevelSegments:1,steps:1,curveSegments:1});
    g.translate(0,0,-d/2+b);g.computeVertexNormals();geomCache.set(k,g);return g;
  }
  function mesh(parent,g,m,x=0,y=0,z=0) {
    const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;parent.add(o);return o;
  }
  const box=(p,w,h,d,m,x=0,y=0,z=0,b=.035)=>mesh(p,bevelBox(w,h,d,b),m,x,y,z);
  function cylinder(p,r,h,m,x,y,z,n=12,axis='y',r2=r) {
    const o=mesh(p,new THREE.CylinderGeometry(r2,r,h,n,1,false),m,x,y,z);
    if(axis==='z')o.rotation.x=Math.PI/2;if(axis==='x')o.rotation.z=Math.PI/2;return o;
  }
  function tube(p,points,r,m,segments=points.length*4) {
    return mesh(p,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(a=>new THREE.Vector3(...a)),false,'centripetal'),segments,r,6,false),m);
  }
  function smallLabel(p,text,x,y,z,w=.6,h=.12) {
    const c=makeCanvas(256,64),ctx=c.getContext('2d');ctx.fillStyle='#d1ccb0';ctx.fillRect(0,0,256,64);
    ctx.fillStyle='#2d3930';ctx.font='bold 35px Courier New, monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,128,34,241);
    const m=new THREE.MeshBasicMaterial({map:canvasTexture(c),toneMapped:false});const o=mesh(p,new THREE.PlaneGeometry(w,h),m,x,y,z);o.castShadow=false;return o;
  }
  function papers(p,x,y,z) {
    box(p,.76,.035,.57,paper,x,y,z,.004);
    const page=box(p,.70,.014,.53,paper,x+.035,y+.027,z+.03,.003);page.rotation.y=.12;
    for(let i=0;i<3;i++)box(p,.43,.004,.008,metal,x+.03,y+.039,z-.16+i*.07,.001);
  }
  function cup(p,x,y,z) {
    cylinder(p,.12,.27,cream,x,y+.135,z,12,'y',.14);
    cylinder(p,.112,.007,dark,x,y+.274,z,12);
    const handle=mesh(p,new THREE.TorusGeometry(.105,.025,4,10,Math.PI*1.6),cream,x+.14,y+.14,z);handle.rotation.y=Math.PI/2;
  }
  function commonRoom(p,level) {
    // Thin panelling follows existing solid side walls and stops at the door.
    box(p,.10,2.02,13.12,teal,-7.69,1.01,-.03,.025);
    for(const z of [-5.3,-3.05,-.8,1.45,3.7,5.65])box(p,.07,2.0,.028,steelDark,-7.61,1.0,z,.006);
    box(p,.11,.17,13.16,steelDark,-7.59,.15,-.03,.018);
    box(p,.12,2.02,8.6,olive,7.67,1.01,-2.20,.025);
    box(p,.12,2.02,1.18,olive,7.67,1.01,5.91,.025);
    box(p,.14,.17,8.67,steelDark,7.56,.15,-2.20,.018);
    box(p,.14,.17,1.18,steelDark,7.56,.15,5.91,.018);
    if(level>1){box(p,15.1,2.15,.10,teal,0,1.08,-6.60,.02);box(p,15.1,.16,.12,steelDark,0,.15,-6.51,.018);}
    // Heavy transverse beams provide depth without touching the pole aperture.
    for(const z of [-4.92,-.50,2.35])box(p,15.34,.28,.32,steelDark,0,6.91,z,.025);
    for(const x of [-7.48,7.46])box(p,.22,.25,12.87,steelDark,x,6.93,-.03,.022);
    // Surface conduit, real junction boxes and service rails, all unlit.
    tube(p,[[-7.43,.30,-4.48],[-7.43,5.50,-4.48],[-7.40,6.48,-4.58],[-6.55,6.63,-6.40],[6.65,6.63,-6.40],[7.39,6.18,-5.66],[7.39,1.44,-5.66]],.047,metal,43);
    tube(p,[[-7.40,5.50,-4.43],[-7.40,5.50,-2.45],[-7.42,5.50,-.45]],.032,steelDark,16);
    box(p,.22,.41,.44,olive,-7.34,5.46,-4.48,.025);
    box(p,.21,.38,.39,olive,7.31,1.35,-5.66,.025);
    // A front service rail follows the open architectural section, not a wall.
    box(p,15.35,.17,.24,steelDark,0,6.98,6.48,.02);
  }

  const floors=[
    {level:1,role:'relay',baseY:0,ceilingY:7.112},
    {level:2,role:'console',baseY:7.56,ceilingY:14.672},
    {level:3,role:'cctv',baseY:15.12,ceilingY:22.68}
  ];
  for(const floor of floors) {
    const room=new THREE.Group();room.name=`${floor.level}F fixed ${floor.role} room`;room.position.y=floor.baseY;dressing.add(room);
    commonRoom(room,floor.level);
    floor.lamp=new THREE.Vector3(-7.441,floor.baseY+6.44,-1.652);
    floor.doorCenter=new THREE.Vector3(7.84,floor.baseY+2.982,3.71);
    floor.footprint={minX:-7.84,maxX:7.84,minZ:-6.72,maxZ:6.72};
    // The original mesh owns every desk, chair, CCTV and mechanical cabinet.
    // Small working objects occupy free edges of those original surfaces only.
    if(floor.level===3){papers(room,5.72,2.46,.61);cup(room,6.88,2.44,.66);}
    if(floor.level===1){papers(room,-5.48,2.49,.67);cup(room,-5.40,2.48,-4.85);}
  }

  // Complete the three non-city-facing sides without changing the room footprint.
  const enclosure=new THREE.Group();enclosure.name='Opaque south and west enclosure / city-facing glazing retained';group.add(enclosure);
  const wallInfill=[];
  for(const floor of floors){
    const panels=[{side:'south',center:[0,floor.baseY+3.78,6.902],size:[16.408,7.56,.364]},{side:'west',center:[-8.022,floor.baseY+3.78,2.94],size:[.364,7.56,6.72]}];
    for(const panel of panels){const wall=box(enclosure,...panel.size,sourceMaterials.get(12),...panel.center,.008);wall.name=`${floor.level}F opaque ${panel.side} wall`;wallInfill.push({floor:floor.level,...panel});}
  }

  // Original open door meshes are replaced by correctly hinged, permanent leaves.
  const doorGroups=[];
  const doorPaint=material('#68776a',{map:paintTexture('#aeb49d')});
  for(const floor of floors) {
    const pivot=new THREE.Group();pivot.name=`${floor.level}F outward-opening door`;
    pivot.position.set(7.84,floor.baseY,2.24);group.add(pivot);doorGroups.push(pivot);
    box(pivot,.16,5.88,2.90,doorPaint,.08,3.0,1.47,.045);
    for(const side of [-1,1]){
      box(pivot,.023,2.16,2.42,teal,.08+side*.092,4.35,1.47,.012);
      box(pivot,.023,2.14,2.42,teal,.08+side*.092,1.62,1.47,.012);
      cylinder(pivot,.075,.12,metal,.08+side*.16,3.03,2.59,10,'x');
      box(pivot,.075,.075,.36,metal,.08+side*.23,3.03,2.47,.014);
    }
    for(const y of [.62,2.94,5.34])cylinder(pivot,.07,.30,metal,.08,y,.045,10);
    pivot.rotation.y=0;
    floor.door=pivot;
  }

  // Batch only static dressing, preserving original holes and dynamic door pivots.
  async function mergeStatic(root) {
    root.updateMatrixWorld(true);const buckets=new Map();
    const meshes=[];
    root.traverse(o=>{if(o.isMesh)meshes.push(o);});
    let sliceStart=performance.now();
    for(const o of meshes){
      if(performance.now()-sliceStart>8){
        await yieldToPaint();
        sliceStart=performance.now();
      }
      const key=o.material.uuid;
      if(!buckets.has(key))buckets.set(key,{material:o.material,p:[],n:[],uv:[]});
      const b=buckets.get(key),g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(o.matrixWorld);
      const pa=g.getAttribute('position'),na=g.getAttribute('normal'),ua=g.getAttribute('uv');
      for(let i=0;i<pa.count;i++){b.p.push(pa.getX(i),pa.getY(i),pa.getZ(i));b.n.push(na?na.getX(i):0,na?na.getY(i):1,na?na.getZ(i):0);b.uv.push(ua?ua.getX(i):0,ua?ua.getY(i):0);}g.dispose();
    }
    root.clear();
    for(const b of buckets.values()){const o=new THREE.Mesh(geometryFrom(b),b.material);o.castShadow=o.receiveShadow=true;o.name='Permanent room furnishing';root.add(o);}
  }
  await yieldToPaint();
  await mergeStatic(dressing);

  const rim=material('#514638'),mount=material('#d0c2a2');
  workbenchPhotographs.forEach(({name,z,width,ratio,lean},index)=>{
    const height=width/ratio,frameHeight=height+.14,depth=.074;
    const tilt=THREE.MathUtils.degToRad(lean);
    const frame=new THREE.Group();
    frame.name='Framed print at the base of the 1F workbench / '+name;
    // The lower edge rests on the tiles. The upper back edge meets the
    // front of the existing workbench cabinet.
    const cabinetFace=-4.984;
    frame.position.set(cabinetFace+frameHeight*Math.sin(tilt)+depth*.5*Math.cos(tilt),depth*.5*Math.sin(tilt),z);
    frame.rotation.y=Math.PI/2;
    const panel=new THREE.Group();
    panel.rotation.x=-tilt;
    frame.add(panel);
    box(panel,width+.14,frameHeight,depth,rim,0,frameHeight/2,0,.012);
    box(panel,width+.072,height+.072,.009,mount,0,frameHeight/2,depth/2+.002,.003);
    const print=new THREE.MeshLambertMaterial({color:0xf3ead5,map:photographTextures[index]});
    mesh(panel,new THREE.PlaneGeometry(width,height),print,0,frameHeight/2,depth/2+.009).castShadow=false;
    dressing.add(frame);
  });
  const shadeMap=makeCanvas(64),shadeCtx=shadeMap.getContext('2d');
  const contact=shadeCtx.createRadialGradient(32,32,6,32,32,31);
  contact.addColorStop(0,'#1a221fa3');
  contact.addColorStop(.53,'#1a221f6b');
  contact.addColorStop(1,'#1a221f00');
  shadeCtx.fillStyle=contact;shadeCtx.fillRect(0,0,64,64);
  const contactMaterial=new THREE.MeshBasicMaterial({
    map:canvasTexture(shadeMap),transparent:true,opacity:.56,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1
  });
  for(const [w,h,x,y,z] of [
    [4.4,8.2,5.65,15.12,-2.26],[1.8,1.86,2.11,15.12,-2.17],[1.38,1.32,2.76,15.12,1.82],
    [12.5,4.4,.14,7.56,-4.28],[1.8,1.8,.14,7.56,-.48],
    [3.7,7.6,-6.2,0,-2.02],[3.0,5.0,6.45,0,-2.23]
  ]){
    const shadow=new THREE.Mesh(new THREE.PlaneGeometry(w,h),contactMaterial);
    shadow.name='Soft object contact shadow';
    shadow.position.set(x,y+.005,z);
    shadow.rotation.x=-Math.PI/2;
    dressing.add(shadow);
  }

  for(const record of [...manualStand,operatorManual]){
    const holder=new THREE.Group();
    holder.name=record.label;holder.position.set(...record.position);
    holder.rotation.set(...record.rotation,0,'YXZ');
    dressing.add(holder);
    const [w,h]=record.size;
    box(holder,w,h,record.depth,material(record.edge),0,0,-record.depth/2,.004);
    if(!record.artwork)continue;
    const map=filterTexture(textureLoader.load(record.artwork));
    mesh(holder,new THREE.PlaneGeometry(w,h),material('#ffffff',{map}),0,0,.002).castShadow=false;
    if(record.id==='manual'){
      box(holder,.035,h,record.depth,material('#405447'),-w/2+.014,0,-record.depth/2,.005);
    }
  }

  // Painted terrain, sparse plants and the worn service track share the live scene.
  await yieldToPaint();
  outside.add(createStationLandscape(THREE));
  const city=distantCity||createMetropolis(THREE,{distant:true});city.name='Distant northern megacity / staggered districts and deep viaducts';city.position.set(180,90,-2450);city.rotation.y=.34;city.scale.setScalar(8);outside.add(city);city.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
  // Broad remote ridges remain low, flat shaded and beneath the skyline.
  for(const [x,z,sx,sy,sz]of [[-235,-370,140,14,65],[78,-400,180,17,65],[290,-384,140,13,60]]) {
    const ridge=mesh(outside,new THREE.IcosahedronGeometry(1,1),material('#7f8f78'),x,-6,z);ridge.scale.set(sx,sy,sz);ridge.castShadow=false;ridge.receiveShadow=false;
  }

  const anchors=(parent,values)=>Object.fromEntries(Object.entries(values).map(([name,p])=>{
    const a=new THREE.Object3D();a.position.set(...p);parent.add(a);return[name,a];
  }));
  const cctv=new THREE.Group();cctv.name='3F nine-screen bank / controller';group.add(cctv);
  const cctvAnchors=anchors(cctv,{call:[4.80,19.2276,-2.38]});
  for(const screen of screens){const a=new THREE.Object3D();a.position.copy(screen.center);a.rotation.y=-Math.PI/2;a.userData.hitSize=[screen.width,screen.height];cctv.add(a);cctvAnchors['archive-screen-'+screen.index]=a;}
  const console=new THREE.Group();console.name='Original 2F sloped desk / 32 roads';group.add(console);
  const panel=new THREE.Group();panel.position.set(.14,8.9602116+.4020263*4.72,-4.72);
  panel.rotation.x=-Math.atan2(.927827,.373011);console.add(panel);
  const cell=128,atlas=makeCanvas(cell*8,cell*4),ctx=atlas.getContext('2d');
  ctx.fillStyle='#253128';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 64px Courier New, monospace';
  for(let r=0;r<4;r++)for(let c=0;c<8;c++)ctx.fillText(`${r+1}-${c+1}`,(c+.5)*cell,(r+.5)*cell,cell-10);
  const legendMat=new THREE.MeshBasicMaterial({map:canvasTexture(atlas),transparent:true,alphaTest:.15,depthWrite:false,toneMapped:false});
  const consoleAnchors={},keys=[];
  for(let row=0;row<4;row++)for(let col=0;col<8;col++){
    const x=-4.27+col*1.22,y=.84-row*.56,road=`${row+1}-${col+1}`;
    box(panel,1.10,.50,.045,dark,x,y,.020,.018);
    const key=new THREE.Group();key.name='road '+road;key.position.set(x,y,.105);panel.add(key);
    box(key,1.02,.43,.13,sourceMaterials.get(6),0,0,0,.028);
    const g=new THREE.PlaneGeometry(.84,.30),uv=g.attributes.uv;
    for(let n=0;n<uv.count;n++)uv.setXY(n,(col+uv.getX(n))/8,1-(row+1-uv.getY(n))/4);
    mesh(key,g,legendMat,0,0,.067).castShadow=false;
    const a=new THREE.Object3D();a.position.z=.075;a.userData.hitSize=[1.14,.53];key.add(a);
    consoleAnchors['road-'+road]=a;keys.push({key,road});
  }
  consoleAnchors.road=consoleAnchors['road-3-2'];
  const signalKeys=[];
  for(const [name,start,matIndex]of [['amber',63552,18],['green',63840,19],['red',64020,20]]){
    const data={p:[],n:[],uv:[]};
    for(let i=start;i<start+180;i++){
      const j=i*9;data.p.push((raw[j]-2.8)*2.8,raw[j+2]*2.8,(2.4-raw[j+1])*2.8);
      data.n.push(raw[j+3],raw[j+5],-raw[j+4]);data.uv.push(raw[j+6],raw[j+7]);
    }
    const g=geometryFrom(data),center=g.boundingBox.getCenter(new THREE.Vector3());
    const k=new THREE.Group();k.name=name+' original signal key';console.add(k);
    const m=new THREE.Mesh(g,sourceMaterials.get(matIndex));m.castShadow=m.receiveShadow=true;k.add(m);
    const a=new THREE.Object3D();a.position.copy(center).add(new THREE.Vector3(0,.10,.035));k.add(a);
    a.quaternion.copy(panel.quaternion);a.userData.hitSize=[.98,.52];
    consoleAnchors[name]=a;signalKeys.push({name,k});
  }
  const relay=new THREE.Group();relay.name='Original 1F east-wall repair cabinet / controller';
  relay.position.set(5.4656,0,-2.2204);relay.rotation.y=-Math.PI/2;group.add(relay);
  const relayAnchors=anchors(relay,{
    'plug-a':[.938,3.0996,.03],'plug-b':[-.938,3.0996,.03],
    'root-a':[1.10,1.60,.03],'root-b':[-1.10,1.60,.03],
    'cable-a':[1.40,.80,.52],'cable-b':[-1.40,.80,.52]
  });
  const props=[
    {group:cctv,anchors:cctvAnchors},
    {group:console,anchors:consoleAnchors,update(state){
      for(const {key,road}of keys)key.position.z+=(.105-(state.road===road?.065:0)-key.position.z)*.24;
      for(const {k,name}of signalKeys){const pressed=state.road&&state.activeRoad===state.road&&state.signal===name;
        k.position.set(0,pressed?-.075:0,pressed?-.030:0);}
    }},
    {group:relay,anchors:relayAnchors}
  ];
  const pole={
    x:-5.544,z:4.144,radius:.0952,bottomY:.0784,topY:22.624,
    holeRadius:1.176,holeDiameter:2.352,
    holes:[{floor:2,y:7.56,minY:7.112,maxY:7.56},{floor:3,y:15.12,minY:14.672,maxY:15.12}],
    position:new THREE.Vector3(-5.544,0,4.144),
    cameraClearance:{x:-5.094,z:4.294},
    source:'Original mat25 pole and mat17 circular slab cut-outs'
  };
  const doorway={
    x:7.84,z:3.71,baseY:15.12,width:2.94,height:5.964,
    minZ:2.24,maxZ:5.18,hinge:new THREE.Vector3(7.84,15.12,2.24),
    center:new THREE.Vector3(7.84,18.102,3.71),pivot:doorGroups[2],doors:doorGroups,
    outwardAngle:Math.PI/2
  };
  group.userData={
    footprint:{minX:-7.84,maxX:7.84,minZ:-6.72,maxZ:6.72},
    floorHeight:7.56,originalSource:source.source,characterMeshes:false,
    cityDirection:'-Z',cityCenter:[180,90,-2450],cityYaw:.34,cityScale:8,openWindowDirection:'-Z',
    staticEquipment:true,fixtureLightsOwnedByRenderer:true,enclosedSides:['south','west','east with closed doors'],wallInfill,cityFacingGlazingRetained:true
  };
  group.updateMatrixWorld(true);
  return {
    group,props,doorway,pole,floors,enclosure,screens,
    update(time=0,{power=1,entryDoorOpen=0,film=null}={}) {
      const open=Math.max(0,Math.min(1,Number(entryDoorOpen)||0));
      doorGroups[2].rotation.y=open*Math.PI/2;
      const p=typeof power==='boolean'?(power?1:0):Math.max(0,Math.min(1,Number(power)||0));
      sourceMaterials.get(16).emissiveIntensity=.22+.46*p;
      for(const i of [22,23,24])sourceMaterials.get(i).color.setScalar(.20+.80*p);
      for(const screen of screens)screen.mesh.material.color.setScalar(.20+.80*p);
      if(filmHardware.lamp){
        const lamp=filmHardware.lamp.material,original=sourceMaterials.get(8);
        lamp.color.copy(original.color);
        lamp.emissive.copy(original.emissive);
        lamp.emissiveIntensity=original.emissiveIntensity;
        if(film&&!film.powered){lamp.color.setHex(0x494d39);lamp.emissiveIntensity=0;}
      }
      if(filmHardware.power)filmHardware.power.position.x=film?.press||0;
    }
  };
}
