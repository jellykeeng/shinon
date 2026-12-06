/* SHINON civic AI. A static game asset in the city, never in the remote station. */
export const CITY_SCALE=16;
export const CITY_AI_POSITION=[-25.6,.12,25.6];

export function batchAsset(THREE,root){
  root.updateMatrixWorld(true);const inverse=new THREE.Matrix4().copy(root.matrixWorld).invert(),buckets=new Map(),old=[];
  root.traverse(o=>{
    if(!o.isMesh)return;const m=o.material,key=[m.color?.getHex(),m.map?.uuid||'',m.transparent,m.opacity,m.side,m.type].join(':');
    if(!buckets.has(key))buckets.set(key,{material:m,p:[],n:[],uv:[]});const b=buckets.get(key),g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse,o.matrixWorld));const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv;
    for(let i=0;i<p.count;i++){b.p.push(p.getX(i),p.getY(i),p.getZ(i));b.n.push(n?.getX(i)||0,n?.getY(i)||0,n?.getZ(i)||0);b.uv.push(uv?.getX(i)||0,uv?.getY(i)||0);}g.dispose();old.push(o);
  });
  for(const o of old)o.removeFromParent();
  for(const b of buckets.values()){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(b.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(b.n,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(b.uv,2));g.computeBoundingSphere();const o=new THREE.Mesh(g,b.material);o.castShadow=o.receiveShadow=true;root.add(o);}
  return root;
}

export function createCityAIRobot(THREE){
  const root=new THREE.Group();root.name='CITY AI / inactive civic traffic controller';root.userData={location:'city',state:'offline',role:'traffic-network AI',style:'PS1 faceted painted machinery'};
  const texture=(base)=>{const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle=base;x.fillRect(0,0,128,128);x.fillStyle='#182b2720';for(const [a,b,w]of [[7,13,62],[48,37,36],[17,91,48],[83,118,29]])x.fillRect(a,b,w,1);x.fillStyle='#d1cfb243';x.fillRect(1,1,126,2);x.fillRect(1,3,2,115);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.magFilter=t.minFilter=THREE.NearestFilter;t.generateMipmaps=false;return t;};
  const mat=(color,map=null)=>new THREE.MeshLambertMaterial({color,map,flatShading:true});
  const shell=mat('#e2e1d8',texture('#aeb4ae')),teal=mat('#9ba8a5',texture('#748786')),olive=mat('#a5aba5',texture('#828b83'));
  const dark=mat('#283732'),rubber=mat('#182521'),steel=mat('#9ca7a5'),brass=mat('#a6996e'),red=mat('#9d5a45'),glass=mat('#26383d'),pale=mat('#c1c3a4');
  const geo=new Map();
  function box(parent,w,h,d,m,x=0,y=0,z=0,b=.03){
    const key=[w,h,d,b].join(':');let g=geo.get(key);
    if(!g){b=Math.min(b,w*.22,h*.22,d*.22);const s=new THREE.Shape();s.moveTo(-w/2+b,-h/2+b);s.lineTo(w/2-b,-h/2+b);s.lineTo(w/2-b,h/2-b);s.lineTo(-w/2+b,h/2-b);s.closePath();g=new THREE.ExtrudeGeometry(s,{depth:d-2*b,bevelEnabled:true,bevelSize:b,bevelThickness:b,bevelSegments:1,steps:1,curveSegments:1});g.translate(0,0,-d/2+b);geo.set(key,g);}
    const o=new THREE.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o;
  }
  function plate(parent,points,depth,m,x=0,y=0,z=0,b=.03){const s=new THREE.Shape();points.forEach(([a,c],i)=>i?s.lineTo(a,c):s.moveTo(a,c));s.closePath();const g=new THREE.ExtrudeGeometry(s,{depth:depth-2*b,bevelEnabled:true,bevelSize:b,bevelThickness:b,bevelSegments:1,steps:1,curveSegments:1});g.translate(0,0,-depth/2+b);const o=new THREE.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o;}
  function cyl(parent,r,h,m,x,y,z,n=10,axis='y',rTop=r){const o=new THREE.Mesh(new THREE.CylinderGeometry(rTop,r,h,n,1),m);o.position.set(x,y,z);if(axis==='z')o.rotation.x=Math.PI/2;if(axis==='x')o.rotation.z=Math.PI/2;parent.add(o);return o;}
  function rod(parent,a,b,r,m,n=8){const v=new THREE.Vector3(...a),w=new THREE.Vector3(...b),d=w.clone().sub(v),o=new THREE.Mesh(new THREE.CylinderGeometry(r,r,d.length(),n),m);o.position.copy(v.add(w).multiplyScalar(.5));o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());parent.add(o);return o;}
  function tube(parent,points,r,m){const c=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)),false,'centripetal');const o=new THREE.Mesh(new THREE.TubeGeometry(c,points.length*5,r,6,false),m);parent.add(o);return o;}
  function ring(parent,r,t,m,x,y,z,n=12){const o=new THREE.Mesh(new THREE.TorusGeometry(r,t,4,n),m);o.position.set(x,y,z);parent.add(o);return o;}
  function screws(parent,pts){for(const [x,y,z]of pts){cyl(parent,.035,.022,steel,x,y,z,6,'z');box(parent,.037,.007,.006,dark,x,y,z+.015,.001);}}
  function label(parent,text,x,y,z,w,h,background='#b8b99a'){
    const c=document.createElement('canvas');c.width=256;c.height=64;const a=c.getContext('2d');a.fillStyle=background;a.fillRect(0,0,256,64);a.fillStyle='#29382d';a.font='bold 34px Courier New,monospace';a.textAlign='center';a.textBaseline='middle';a.fillText(text,128,34,242);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.magFilter=t.minFilter=THREE.NearestFilter;const o=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:t,toneMapped:false}));o.position.set(x,y,z);parent.add(o);
  }
  // Planted feet and independently bent knees keep a collapsed pose grounded.
  function segment(parent,a,b,w,d,m){const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),o=box(parent,w,A.distanceTo(B),d,m,...A.clone().add(B).multiplyScalar(.5).toArray(),.045);o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),B.sub(A).normalize());return o;}
  const legs=new THREE.Group();legs.name='Planted feet / bent knees';root.add(legs);
  for(const side of [-1,1]){
    const x=side*.46,hip=[x,2.46,-.13],knee=[x+side*.035,1.40,.41+(side<0?.05:0)],ankle=[x+side*.045,.32,-.06];
    cyl(legs,.23,.38,dark,...hip,10,'x');
    segment(legs,[hip[0],2.27,-.08],[knee[0],1.61,.40],.45,.48,shell);
    rod(legs,[x-side*.15,2.27,-.30],[knee[0]-side*.15,1.49,.20],.055,steel);
    cyl(legs,.21,.52,rubber,...knee,10,'x');cyl(legs,.13,.045,steel,knee[0]+side*.28,knee[1],knee[2],8,'x');
    plate(legs,[[-.20,.13],[.20,.13],[.24,-.06],[.10,-.24],[-.13,-.22]],.13,teal,knee[0],1.44,knee[2]+.24,.025);
    segment(legs,[knee[0],1.18,.32],[ankle[0],.49,-.04],.34,.36,shell);
    rod(legs,[ankle[0],.43,.14],[knee[0],1.18,.34],.055,steel);cyl(legs,.085,.34,dark,ankle[0],.78,.23,8);
    tube(legs,[[knee[0]+side*.19,1.20,.08],[x+side*.22,.88,-.18],[ankle[0]+side*.12,.39,-.16]],.036,rubber);
    cyl(legs,.15,.39,dark,...ankle,10,'x');
    box(legs,.50,.14,.87,rubber,ankle[0],.07,.17,.022);
    plate(legs,[[-.22,.12],[.18,.12],[.25,-.03],[.20,-.13],[-.23,-.13]],.79,steel,ankle[0],.22,.19,.025);
    box(legs,.44,.10,.24,shell,ankle[0],.30,.43,.022);
    for(const toe of [-1,1])box(legs,.17,.085,.29,teal,ankle[0]+toe*.115,.20,.54,.014);
    screws(legs,[[knee[0]-.13,1.45,knee[2]+.32],[knee[0]+.13,1.45,knee[2]+.32]]);
  }
  const hips=new THREE.Group();hips.name='Lowered pelvis / slack waist';hips.position.y=-.16;root.add(hips);
  plate(hips,[[-.66,.17],[.61,.17],[.70,-.13],[.42,-.38],[-.45,-.36],[-.70,-.07]],.66,teal,0,2.65,-.12,.04);
  box(hips,1.19,.13,.62,dark,0,2.87,-.10,.02);cyl(hips,.27,.22,steel,0,2.96,-.07,10);
  const spine=new THREE.Group();spine.name='Unpowered upper chassis / forward slump';spine.position.set(0,2.82,-.07);spine.rotation.set(.26,-.045,-.042);root.add(spine);
  for(const x of [-.31,.31]){rod(spine,[x,0,-.02],[x*.85,.57,-.08],.065,steel);cyl(spine,.10,.23,rubber,x,.28,-.07,8);}
  const chest=new THREE.Group();chest.name='Tapered ribcage / integrated battery';spine.add(chest);
  box(chest,.62,.94,.42,dark,0,.97,-.10,.04);
  plate(chest,[[-.70,.63],[.67,.63],[.80,.36],[.56,-.49],[.28,-.61],[-.36,-.61],[-.72,-.33]],.70,shell,0,1.02,-.06,.055);
  plate(chest,[[-.57,.37],[.53,.37],[.61,.17],[.38,-.23],[-.41,-.24],[-.61,.12]],.09,teal,0,1.23,.32,.026);
  box(chest,.51,.53,.09,olive,0,.77,.34,.022);
  for(let i=0;i<4;i++)box(chest,.34,.029,.026,dark,0,.61+i*.10,.40,.002);
  label(chest,'CITY / 07',.24,1.47,.384,.40,.10,'#c5c6be');
  for(const x of [-.51,.51])box(chest,.067,.52,.09,steel,x,.74,.24,.015);
  screws(chest,[[-.52,1.50,.36],[.51,1.50,.36],[-.40,.60,.31],[.39,.60,.31]]);
  tube(chest,[[-.48,1.08,-.35],[-.66,.73,-.37],[-.49,.21,-.23],[-.23,.05,-.12]],.043,rubber);
  // Asymmetric hanging shoulders, open elbows and loose wrists carry no weight.
  for(const side of [-1,1]){
    const arm=new THREE.Group();arm.name=side<0?'Left hanging arm':'Right hanging arm / lower shoulder';arm.position.set(side*.88,side<0?1.39:1.28,-.03);arm.rotation.set(side<0?.07:-.04,side*.09,side*.075);spine.add(arm);
    cyl(arm,.25,.40,dark,0,0,0,10,'x');cyl(arm,.19,.08,steel,side*.25,0,0,10,'x');
    plate(arm,[[-.24,.17],[.23,.17],[.31,.01],[.21,-.22],[-.23,-.20],[-.29,-.02]],.52,shell,side*.015,-.015,.01,.035);
    segment(arm,[side*.055,-.22,0],[side*.08,-.88,.03],.29,.32,teal);
    rod(arm,[-side*.08,-.25,.18],[-side*.06,-.86,.20],.039,steel);
    const elbow=new THREE.Group();elbow.name='Slack elbow';elbow.position.set(side*.08,-1.02,.035);elbow.rotation.x=side<0?-.13:-.05;arm.add(elbow);
    cyl(elbow,.17,.41,dark,0,0,0,10,'x');cyl(elbow,.10,.045,steel,side*.23,0,0,8,'x');
    plate(elbow,[[-.19,.30],[.17,.30],[.23,.10],[.15,-.34],[-.13,-.37],[-.22,-.12]],.38,shell,0,-.47,.05,.035);
    rod(elbow,[side*.19,-.13,.15],[side*.20,-.73,.16],.035,steel);cyl(elbow,.059,.28,dark,side*.195,-.31,.15,8);
    tube(arm,[[-side*.10,-.12,-.23],[-side*.20,-.66,-.28],[-side*.19,-1.13,-.13]],.034,rubber);
    const hand=new THREE.Group();hand.name='Unpowered wrist / relaxed fingers';hand.position.set(0,-.96,.04);hand.rotation.set(.34,side*.10,-side*.12);elbow.add(hand);
    cyl(hand,.12,.17,dark,0,0,0,8);box(hand,.30,.25,.25,teal,0,-.19,0,.025);
    for(const f of [-1,0,1]){box(hand,.068,.23,.095,steel,f*.09,-.40,.015,.01);const tip=box(hand,.068,.15,.09,dark,f*.09,-.57,.065,.009);tip.rotation.x=-.30;}
    const thumb=box(hand,.085,.22,.10,steel,-side*.18,-.28,.045,.012);thumb.rotation.z=-side*.22;
  }
  // Compact humanoid helmet: a recessed visor replaces the photographic lens.
  const neck=new THREE.Group();neck.name='Collapsed neck / short gimbal';spine.add(neck);
  cyl(neck,.17,.12,dark,0,1.73,-.04,10);cyl(neck,.105,.24,steel,0,1.85,-.03,8);cyl(neck,.18,.20,dark,0,1.98,-.01,10,'x');
  tube(neck,[[.19,1.64,-.22],[.25,1.87,-.27],[.15,2.05,-.17]],.046,rubber);
  const head=new THREE.Group();head.name='Small civic helmet / chin dropped';head.position.set(0,2.17,.015);head.rotation.set(.53,-.08,.045);spine.add(head);
  plate(head,[[-.34,.40],[.31,.40],[.45,.23],[.43,-.20],[.22,-.38],[-.24,-.38],[-.44,-.18],[-.45,.22]],.66,shell,0,0,-.035,.035);
  plate(head,[[-.34,.20],[.33,.20],[.36,.08],[.29,-.15],[-.29,-.15],[-.36,.08]],.055,dark,0,.025,.324,.012);
  box(head,.53,.18,.020,glass,0,.07,.364,.008);
  for(const x of [-.15,.15])box(head,.065,.045,.008,rubber,x,.07,.380,.003);
  box(head,.055,.012,.004,steel,-.19,.13,.385,.001);
  plate(head,[[-.25,.055],[.23,.055],[.27,-.045],[.13,-.13],[-.14,-.13]],.12,teal,0,-.25,.29,.016);
  for(const x of [-.12,0,.12])box(head,.04,.055,.025,dark,x,-.28,.362,.003);
  for(const side of [-1,1]){cyl(head,.14,.08,dark,side*.465,-.01,-.04,8,'x');cyl(head,.105,.065,steel,side*.52,-.01,-.04,8,'x');box(head,.045,.20,.12,olive,side*.45,.11,-.18,.01);}
  screws(head,[[-.29,.28,.34],[.29,.28,.34],[-.26,-.20,.33],[.26,-.20,.33]]);
  root.userData.pose={headPitch:0.79,spinePitch:0.26,headWidth:1.13,shoulderWidth:2.35,feetPlanted:true};
  // The unpowered pose is static, so material batching keeps the intro responsive.
  batchAsset(THREE,root);
  root.userData.triangles=0;root.traverse(o=>{if(o.isMesh)root.userData.triangles+=(o.geometry.index?.count||o.geometry.attributes.position.count)/3;});
  return root;
}
