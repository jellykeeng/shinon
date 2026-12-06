import {pinSurface} from './station-projection.mjs?v=40';

const controls=[
  {id:'power',label:'POWER',x:-1.49,y:.33,w:.58,h:.31,kind:'rocker'},
  {id:'index',label:'INDEX',x:.735,y:.33,w:.50,h:.28,kind:'index'},
  {id:'view',label:'VIEW',x:1.54,y:.33,w:.53,h:.28,kind:'view'},
  {id:'images',label:'IMAGES',x:-1.49,y:-.30,w:.56,h:.38},
  {id:'shorts',label:'SHORTS',x:-.84,y:-.30,w:.61,h:.38},
  {id:'gif',label:'GIF',x:-.22,y:-.30,w:.46,h:.38},
  {id:'prev',label:'PREV',x:.34,y:-.30,w:.46,h:.38},
  {id:'next',label:'NEXT',x:.87,y:-.30,w:.46,h:.38},
  {id:'send',label:'SEND',x:1.51,y:-.30,w:.65,h:.38,kind:'send'}
];
const width=3.94,height=1.30;
const position=[0,1.46,-2.19];
const switchReach=8.35;

export function buildBillboardConsole(THREE,concrete,buttons,invalidate){
  const root=new THREE.Group();
  root.name='Archive transmitter / fixed to the catwalk';
  const field=new THREE.Group();
  field.name='Sloped transmitter face';
  field.position.set(...position);
  field.rotation.x=-Math.PI*.239;
  root.add(field);
  const matte=(color,map=null)=>new THREE.MeshLambertMaterial({color,map,flatShading:true});
  const enclosure=matte(0x545f52,concrete), panel=matte(0x777e6a,concrete);
  const edge=matte(0x899481,concrete), black=matte(0x26312b), fastener=matte(0xa3a69a);
  const rubber=matte(0x35443a), ivory=0xd2cfb2, darkGreen=0x667266, brass=0xc3a477;
  const keyDepth=.075,keyRest=.130;
  const textureDraws=[];
  const place=(parent,geometry,material,x,y,z)=>{
    const object=new THREE.Mesh(geometry,material);
    object.position.set(x,y,z);parent.add(object);
    return object;
  };
  const box=(parent,w,h,d,material,x,y,z)=>place(parent,new THREE.BoxGeometry(w,h,d),material,x,y,z);
  const vectors=corners=>corners.map(([x,y,z])=>new THREE.Vector3(x,y,z));

  function caseShape(w,h,depth,bevel){
    const s=new THREE.Shape(),a=w/2-bevel,b=h/2-bevel,corner=bevel*.56;
    s.moveTo(-a+corner,-b);s.lineTo(a-corner,-b);s.lineTo(a,-b+corner);s.lineTo(a,b-corner);
    s.lineTo(a-corner,b);s.lineTo(-a+corner,b);s.lineTo(-a,b-corner);s.lineTo(-a,-b+corner);s.closePath();
    const geometry=new THREE.ExtrudeGeometry(s,{depth:depth-2*bevel,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1,steps:1,curveSegments:1});
    geometry.translate(0,0,-depth+bevel);
    const uv=geometry.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*.36+.21,uv.getY(i)*.36+.33);
    return geometry;
  }
  function faceTexture(w,h,canvasWidth,canvasHeight,x,y,z,painter,parent=field){
    const canvas=document.createElement('canvas');
    canvas.width=canvasWidth;canvas.height=canvasHeight;
    const ctx=canvas.getContext('2d');
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    map.minFilter=THREE.LinearFilter;
    map.magFilter=THREE.LinearFilter;
    map.generateMipmaps=false;
    const plane=place(parent,new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}),x,y,z);
    const redraw=state=>{
      ctx.clearRect(0,0,canvasWidth,canvasHeight);
      painter(ctx,canvasWidth,canvasHeight,state);
      map.needsUpdate=true;
    };
    redraw();
    textureDraws.push(redraw);
    return {plane,redraw};
  }
  const font=(size)=>'600 '+size+'px "Barlow Condensed","Arial Narrow",sans-serif';
  function label(parent,text,w,h,x,y,z,color,size=45){
    return faceTexture(w,h,256,96,x,y,z,(ctx,sw,sh)=>{
      ctx.font=font(size);ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle=color;ctx.fillText(text,sw*.5,sh*.51,sw*.94);
    },parent);
  }
  const visibleFace=place(field,caseShape(width,height,.192,.025),panel,0,0,.025);
  visibleFace.name='Cast metal keypad face';
  place(field,caseShape(width+.18,height+.15,.33,.044),enclosure,0,0,-.035);
  box(field,width-.22,.049,.072,edge,0,-.715,-.024);
  // Keep the cabinet crown below the low end of the keycaps, even when pressed.
  box(root,2.74,.995,1.05,enclosure,0,.5525,-2.33);
  box(root,2.80,.13,1.20,black,0,.065,-2.33);
  box(root,2.51,.55,.05,edge,0,.57,-1.78);
  box(root,2.46,.48,.065,panel,0,.57,-1.74);
  for(const x of [-.91,.91])box(root,.478,.075,.064,black,x,.655,-1.68);
  for(const side of [-1,1])
    for(let i=0;i<4;i++)box(root,.034,.032,.60,black,side*1.373,.32+i*.085,-2.28);

  for(const x of [-1.865,1.865])
    for(const y of [-.55,.55]){
      const screw=place(field,new THREE.CylinderGeometry(.031,.036,.017,7),fastener,x,y,.045);
      screw.rotation.x=Math.PI/2;
      const slot=box(field,.039,.006,.003,black,x,y,.055);
      slot.rotation.z=x*y<0?.63:-.67;
    }

  const lens=place(field,caseShape(1.405,.295,.041,.010),black,-.30,.342,.085);
  lens.name='Recessed record display';
  const readout=faceTexture(1.310,.242,493,91,-.30,.343,.087,(ctx,w,h,state)=>{
    ctx.fillStyle=state?.powered?'#223229':'#1f2823';
    ctx.fillRect(0,0,w,h);
    ctx.fillStyle='#ffffff06';
    for(let y=3;y<h;y+=4)ctx.fillRect(0,y,w,1);
    if(!state)return;
    ctx.font=font(43);
    ctx.textBaseline='middle';
    ctx.fillStyle=state.powered?'#d4dac0':'#939d90';
    ctx.textAlign='left';
    const title=state.title.toUpperCase();
    ctx.fillText(title,20,h*.51,w-155);
    ctx.fillStyle='#a5b29a';
    ctx.font=font(32);
    ctx.textAlign='right';
    ctx.fillText(state.count,w-18,h*.52);
  });
  const powerLens=new THREE.MeshBasicMaterial({color:0xb2c38a,toneMapped:false});
  const txLens=new THREE.MeshBasicMaterial({color:0x716546,toneMapped:false});
  box(field,.122,.096,.067,rubber,-1.085,.347,.058);
  box(field,.083,.061,.032,powerLens,-1.085,.347,.103);
  box(field,.093,.079,.065,rubber,1.122,.347,.056);
  box(field,.057,.044,.032,txLens,1.122,.347,.102);
  let state,hovered='',txUntil=0;
  const keys=new Map();

  for(const spec of controls){
    const {id,x,y,w,h,kind}=spec;
    const surround=place(field,caseShape(w+.059,h+.056,.048,.008),black,x,y,.061);
    surround.name=spec.label+' / recessed switch well';
    const assembly=new THREE.Group();
    assembly.position.set(x,y,keyRest);
    field.add(assembly);
    const material=matte(kind==='send'?brass:kind?darkGreen:ivory,concrete);
    const cap=place(assembly,caseShape(w,h,keyDepth,.018),material,0,0,0);
    cap.name=spec.label+' / moving keycap';
    cap.userData.consoleKey=id;
    label(assembly,spec.label,w*.94,h*.72,0,0,.002,kind&&kind!=='send'?'#ede9d1':'#26342a',kind==='send'?63:53);

    if(kind==='rocker'){
      const rail=matte(0x717765);
      for(const side of [-1,1])box(field,.034,h+.045,.105,rail,x+side*(w/2+.046),y,.092);
    }
    const top=y+h/2+.021,bottom=y-h/2-.021,left=x-w/2-.022,right=x+w/2+.022;
    const hit=vectors([[left,top,keyRest],[right,top,keyRest],[right,bottom,keyRest],[left,bottom,keyRest]]);
    keys.set(id,{spec,assembly,cap,material,hit,held:false,until:0,down:0,button:buttons.get(id)});
  }

  function sync(next){
    state=next;
    readout.redraw(state);
    for(const key of keys.values()){
      const {spec,material}=key;
      if(spec.kind)continue;
      const enabled=!key.button?.disabled;
      material.color.setHex(!enabled?0x85877a:spec.id===state.bank?0xd9dbbb:ivory);
    }
    invalidate();
  }
  function tick(now,reduced){
    let animating=now<txUntil;
    for(const [id,key] of keys){
      const pressed=key.held||now<key.until;
      const goal=pressed?1:0;
      key.down+=(goal-key.down)*(reduced ? 1 : pressed ? .68 : .31);
      const latched=state?.bank===id ? .019 : 0;
      key.assembly.position.z=keyRest-latched-key.down*.046;
      key.assembly.rotation.x=id==='power'?(state?.powered?-.155:.155)+key.down*.075:0;
      key.material.emissive.setHex(hovered===id&&!key.button?.disabled?0x454834:0x000000);
      if(Math.abs(key.down-goal)>.008||now<key.until)animating=true;
    }
    powerLens.color.setHex(state?.powered?0xb9d392:0x5c5d4f);
    txLens.color.setHex(now<txUntil?0xf0d88e:state?.pending?0x9e8151:0x5c5847);
    root.updateMatrixWorld(true);
    return animating;
  }
  const keycaps=Array.from(keys.values(),key=>key.cap);
  const handPoint=new THREE.Vector3();
  function canReach(id,eye){
    const key=keys.get(id);
    if(!key||key.button?.disabled)return false;
    key.assembly.getWorldPosition(handPoint);
    return eye.z>handPoint.z+.37&&Math.hypot(eye.x-handPoint.x,eye.y-.72-handPoint.y,eye.z-handPoint.z)<switchReach;
  }
  function aim(raycaster,eye){
    const closest=raycaster.intersectObjects(keycaps,false)[0];
    const name=closest?.object.userData.consoleKey;
    return name&&canReach(name,eye)?name:'';
  }
  function project(worldToStage,touchLayout){
    for(const {spec,hit,button} of keys.values()){
      if(!button)continue;
      const points=hit.map(point=>worldToStage(field.localToWorld(point.clone())));
      button.style.visibility=points.some(point=>!point)?'hidden':'';
      if(button.style.visibility)continue;
      if(touchLayout){
        const height=(points[2].y+points[3].y-points[0].y-points[1].y)/2;
        const extra=Math.max(0,44-height);
        const expandUp=spec.y>0 ? .85 : .18;
        for(let i=0;i<4;i++){
          points[i].y+=i<2?-extra*expandUp:extra*(1-expandUp);
        }
      }
      pinSurface(button,points,144,90);
    }
  }
  const recolor=()=>{
    for(const draw of textureDraws)draw(state);
    invalidate();
  };
  document.fonts?.load(font(42)).then(recolor,()=>{});
  return {
    root, sync, tick, project, canReach, aim,
    focus(id){hovered=id;invalidate();},
    hold(id,held){
      const key=keys.get(id);
      if(key){key.held=held;invalidate();}
    },
    press(id,now){
      const key=keys.get(id);
      if(!key)return;
      key.until=now+(id==='power'?145:105);
      if(id==='send')txUntil=now+265;
      invalidate();
    },
    clear(){
      for(const button of buttons.values()){
        button.style.transform='';
        button.style.visibility='';
      }
    }
  };
}
