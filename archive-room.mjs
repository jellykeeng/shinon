const glazing={left:-5.46,right:5.46,sill:1.06,head:6.32,z:-6.59};
const glassPosts=[-4.47,4.47];
export const archiveRoomBounds={left:-6.34,right:6.34,back:-6.33,front:6.52};
export const archiveDeskOrigin=[-.34,.012,-2.79];
export const archiveAperture=[
  [glassPosts[0]+.11,glazing.head-.10,glazing.z+.10],
  [glassPosts[1]-.11,glazing.head-.10,glazing.z+.10],
  [glassPosts[1]-.11,glazing.sill+.12,glazing.z+.10],
  [glassPosts[0]+.11,glazing.sill+.12,glazing.z+.10]
];

export async function createArchiveRoom(THREE,{anisotropy,street}){
  const room=new THREE.Group();
  room.name='SHINON / upper-city broadcast control room';

  const loader=new THREE.TextureLoader(),url=name=>new URL('./assets/station/finish-'+name+'.webp',import.meta.url).href;
  const maps=['concrete','enamel','floor','hardware'].map(async name=>{
    const map=await loader.loadAsync(url(name));
    map.colorSpace=THREE.SRGBColorSpace;
    map.wrapS=map.wrapT=THREE.RepeatWrapping;
    map.anisotropy=anisotropy;
    return map;
  });
  const [[concrete,enamel,floorFinish,hardware],city]=await Promise.all([Promise.all(maps),street]);
  const material=(color,map=null)=>new THREE.MeshLambertMaterial({color,map,flatShading:true});
  const wall=material(0xaeb9b0,concrete);
  const worn=material(0x869794,concrete);
  const skirting=material(0x526e66,enamel);
  const floor=material(0x8c9591,floorFinish);
  const framework=material(0x424e48,hardware);
  const edge=material(0x6d7a6d,hardware);
  const inset=material(0x242e2a);
  const cabinet=material(0x666d5e,enamel);
  const rack=material(0x4e655c,enamel);
  const ivory=material(0xbab69d,hardware);
  const brass=material(0xb1a277,hardware);
  const rubber=material(0x303a32);
  const green=new THREE.MeshBasicMaterial({color:0xb3c895,toneMapped:false});
  const amber=new THREE.MeshBasicMaterial({color:0xc69f67,toneMapped:false});
  const geometries=new Map();
  function box(w,h,d,x,y,z,finish,parent=room,tile=.40){
    const key=[w,h,d,tile].join();
    let geometry=geometries.get(key);
    if(!geometry){
      geometry=new THREE.BoxGeometry(w,h,d);
      const pos=geometry.attributes.position,n=geometry.attributes.normal,uv=geometry.attributes.uv;
      for(let i=0;i<uv.count;i++){
        const a=Math.abs(n.getX(i))>.9?pos.getZ(i):pos.getX(i);
        const b=Math.abs(n.getY(i))>.9?pos.getZ(i):pos.getY(i);
        uv.setXY(i,a*tile+.17,b*tile+.28);
      }
      geometries.set(key,geometry);
    }
    const mesh=new THREE.Mesh(geometry,finish);
    mesh.position.set(x,y,z);parent.add(mesh);
    return mesh;
  }
  const beam=(w,h,d,x,y,z)=>box(w,h,d,x,y,z,framework);
  const walls=[-1,1];
  box(13.18,.35,13.90,0,-.18,0,floor,room,.28);
  box(13.18,.38,13.63,0,6.78,-.10,worn);
  box(13.18,6.80,.35,0,3.39,6.70,wall);
  for(const side of walls){
    box(.31,6.72,13.25,side*6.52,3.36,0,wall);
    box(.036,1.11,12.7,side*6.346,.56,0,skirting);
    beam(.046,.125,12.7,side*6.32,.067,0);
  }
  box(13.12,glazing.sill,.26,0,glazing.sill/2,glazing.z,skirting);
  box(13.12,.44,.37,0,6.56,glazing.z,wall);
  for(const side of walls){
    const cheek=6.52-glazing.right;
    box(cheek,glazing.head-glazing.sill+.12,.29,side*(glazing.right+cheek/2),(glazing.sill+glazing.head)/2,glazing.z,wall);
    beam(.23,glazing.head-glazing.sill+.27,.50,side*glazing.right,(glazing.sill+glazing.head)/2,glazing.z);
  }
  for(const x of glassPosts)beam(.155,glazing.head-glazing.sill,.23,x,(glazing.sill+glazing.head)/2,glazing.z+.055);
  beam(11.29,.25,.46,0,glazing.sill,glazing.z+.036);
  beam(11.29,.23,.50,0,glazing.head,glazing.z+.05);
  box(11.40,.09,.37,0,glazing.sill+.117,glazing.z+.068,edge);
  beam(12.98,.24,.24,0,6.64,-4.87);
  beam(12.98,.22,.22,0,6.65,1.55);

  function tube(points,r,finish,parent=room){
    const curve=new THREE.CatmullRomCurve3(points.map(point=>new THREE.Vector3(...point)));
    const item=new THREE.Mesh(new THREE.TubeGeometry(curve,Math.max(12,points.length*5),r,6,false),finish);
    parent.add(item);
  }
  function screw(parent,x,y,z){
    const item=new THREE.Mesh(new THREE.CylinderGeometry(.036,.038,.014,7),ivory);
    item.rotation.x=Math.PI/2;item.position.set(x,y,z);parent.add(item);
  }

  // The left practical lights the window and the sloped console.
  const diffuser=new THREE.MeshBasicMaterial({color:0xf2d7aa,toneMapped:false});
  beam(.38,.21,2.41,-6.075,5.91,-3.17);
  box(.208,.044,2.05,-6.052,5.798,-3.17,diffuser);
  tube([[-6.34,6.05,-5.88],[-6.34,6.05,-4.46],[-6.12,5.97,-4.32]],.033,framework);
  const practical=new THREE.PointLight(0xffd6a7,45,17,2);
  practical.position.set(-6.02,5.57,-3.21);room.add(practical);

  // Archive storage and communications electronics are specific to this room.
  const files=new THREE.Group();
  files.name='Archive shelves against the rear wall';
  files.position.set(-2.35,0,5.56);
  files.rotation.y=Math.PI;
  room.add(files);
  box(2.91,3.34,1.49,0,1.68,0,cabinet,files);
  box(3.02,.13,1.58,0,3.36,.016,edge,files);
  box(2.80,.19,1.50,0,.12,.02,framework,files);
  box(2.68,1.08,.05,0,2.72,.756,inset,files);
  for(const y of [.62,1.18,1.73]){
    box(2.67,.47,.17,0,y,.81,rack,files);
    box(.59,.077,.087,-.05,y+.063,.93,edge,files);
    box(.27,.102,.022,.90,y+.07,.915,ivory,files);
  }
  const reelColors=[material(0x5b6555),material(0x736a55),material(0x4b5754)];
  for(let i=0;i<7;i++){
    const x=-1.07+i*.33,h=.53+.08*(i%3),z=.91+(i%2)*.013;
    box(.278,h,.29,x,2.40+h/2,z,reelColors[i%3],files);
    box(.175,.103,.022,x,2.53,z+.156,ivory,files);
  }
  for(const x of [-1.28,1.28])box(.069,.98,.37,x,2.75,.88,edge,files);

  const uplink=new THREE.Group();uplink.name='City transmitter rack';uplink.position.set(4.74,0,-4.82);uplink.rotation.y=-.31;room.add(uplink);
  box(2.20,3.34,1.35,0,1.69,0,framework,uplink);
  box(2.33,.14,1.42,0,3.40,.015,edge,uplink);
  box(2.05,.89,.08,0,2.79,.71,inset,uplink);
  box(2.00,.59,.12,0,1.91,.75,rack,uplink);
  box(2.00,1.28,.13,0,.82,.75,cabinet,uplink);
  for(let i=0;i<5;i++)box(.46,.036,.03,-.59,2.58+i*.093,.773,edge,uplink);
  for(const [x,finish] of [[.17,green],[.42,green],[.67,amber]]){
    box(.117,.102,.046,x,2.92,.772,finish,uplink);
  }
  for(let i=0;i<4;i++){
    const x=-.66+i*.44;
    box(.24,.177,.075,x,1.91,.834,inset,uplink);
    box(.091,.071,.076,x,1.90,.880,brass,uplink);
  }
  for(const x of [-.87,.87]){
    screw(uplink,x,3.13,.771);screw(uplink,x,2.42,.773);
    screw(uplink,x,2.14,.832);screw(uplink,x,1.67,.832);
  }
  for(let i=0;i<4;i++)box(1.61,.043,.04,0,.50+i*.153,.847,framework,uplink);
  const [deskX,,deskZ]=archiveDeskOrigin;
  tube([[5.33,.28,-4.16],[5.29,.056,-4.50],[4.79,.045,-5.24],[3.12,.042,-5.78],[deskX+.74,.16,deskZ-3.31]],.045,rubber);

  const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=64;
  const ctx=shadowCanvas.getContext('2d'),soft=ctx.createRadialGradient(32,32,8,32,32,31);
  soft.addColorStop(0,'#12201c80');soft.addColorStop(1,'#12201c00');ctx.fillStyle=soft;ctx.fillRect(0,0,64,64);
  const contact=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  for(const [x,z,w,d] of [[deskX,deskZ-2.69,6.36,2.59],[files.position.x,files.position.z,4.13,2.63],[4.72,-4.82,3.5,2.82]]){
    const shade=new THREE.Mesh(new THREE.PlaneGeometry(w,d),contact);
    shade.position.set(x,.003,z);shade.rotation.x=-Math.PI/2;room.add(shade);
  }

  const outside=new THREE.Group();
  outside.name='City blocks and elevated roads below the broadcast office';
  city.position.set(-3.8,-49.5,-59);
  city.rotation.y=.052;
  city.scale.setScalar(2.55);
  outside.add(city);
  box(1020,.42,1100,0,-77.70,-425,material(0x7e8b91,concrete),outside,.032);
  room.add(outside);
  return {room,obstacles:[files,uplink]};
}
