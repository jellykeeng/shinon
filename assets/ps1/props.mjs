/* SHINON equipment. Authored meshes and small, nearest-sampled printed labels. */
export function createProps(THREE, screenTexture) {
  const {Group, Object3D, Mesh, MeshLambertMaterial, MeshBasicMaterial, BufferGeometry,
    Float32BufferAttribute, BoxGeometry, CylinderGeometry, TorusGeometry, CircleGeometry,
    PlaneGeometry, InstancedMesh, Matrix4, Vector3, Quaternion, Box3, CanvasTexture,
    CatmullRomCurve3, TubeGeometry} = THREE;
  const geoCache = new Map();
  let seed = 1979;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const canvas = (w, h = w) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  };
  const texture = c => {
    const t = new CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t;
  };
  function painted(base, chip) {
    const c = canvas(256), x = c.getContext('2d'); x.fillStyle = base; x.fillRect(0, 0, 256, 256);
    x.globalAlpha = .075; x.fillStyle = '#090d0c';
    for (let i = 0; i < 17; i++) x.fillRect(Math.floor(rand()*256), Math.floor(rand()*256), 12+Math.floor(rand()*48), 1+Math.floor(rand()*3));
    x.globalAlpha = .28; x.fillStyle = chip;
    for (let i = 0; i < 24; i++) {
      const y = Math.floor(rand()*256), side = rand() > .5;
      x.fillRect(side ? 252-Math.floor(rand()*5) : Math.floor(rand()*5), y, 1+Math.floor(rand()*4), 2+Math.floor(rand()*6));
    }
    x.globalAlpha = 1; return texture(c);
  }
  const mat = (color, extra={}) => new MeshLambertMaterial({color, flatShading:true, ...extra});
  const olive = mat('#78806a', {map:painted('#b2b59a','#454b43')});
  const teal = mat('#6d8b82', {map:painted('#a6b9ac','#343c39')});
  const cream = mat('#eeeadd', {map:painted('#f7f4e9','#74756a')});
  const edge = mat('#3e4943');
  const black = mat('#141d1d');
  const rubber = mat('#202626');
  const iron = mat('#8f9384');
  const brass = mat('#a89a6d');
  const darkInk = mat('#18201d');
  const red = mat('#b75c48');
  const amber = mat('#c6a04d');
  const green = mat('#71977a');

  // Twenty-six planar faces: six plates, twelve edge bevels, eight corner cuts.
  function bevelGeometry(w,h,d,b=.06) {
    const key = [w,h,d,b].join(':'); if (geoCache.has(key)) return geoCache.get(key);
    const hs=[w/2,h/2,d/2], ins=hs.map(n=>Math.max(.001,n-b)), positions=[], uvs=[];
    const face = pts => {
      const a=new Vector3(...pts[0]), n=new Vector3().subVectors(new Vector3(...pts[1]),a)
        .cross(new Vector3().subVectors(new Vector3(...pts[2]),a));
      const centroid=pts.reduce((v,p)=>v.add(new Vector3(...p)),new Vector3()).multiplyScalar(1/pts.length);
      if(n.dot(centroid)<0) pts=pts.slice().reverse();
      const normal=new Vector3().subVectors(new Vector3(...pts[1]),new Vector3(...pts[0]))
        .cross(new Vector3().subVectors(new Vector3(...pts[2]),new Vector3(...pts[0]))).normalize();
      const na=[Math.abs(normal.x),Math.abs(normal.y),Math.abs(normal.z)], axis=na.indexOf(Math.max(...na));
      const uvAxes=axis===0?[2,1]:axis===1?[0,2]:[0,1];
      for(let i=1;i<pts.length-1;i++) for(const p of [pts[0],pts[i],pts[i+1]]) {
        positions.push(...p); uvs.push(p[uvAxes[0]]/(hs[uvAxes[0]]*2)+.5,p[uvAxes[1]]/(hs[uvAxes[1]]*2)+.5);
      }
    };
    for(let axis=0;axis<3;axis++) for(const sign of [-1,1]) {
      const other=[0,1,2].filter(v=>v!==axis);
      face([[-1,-1],[1,-1],[1,1],[-1,1]].map(s=>{
        const p=[0,0,0]; p[axis]=hs[axis]*sign; p[other[0]]=ins[other[0]]*s[0];p[other[1]]=ins[other[1]]*s[1];return p;
      }));
    }
    for(let a=0;a<3;a++) for(let bAxis=a+1;bAxis<3;bAxis++) {
      const c=[0,1,2].find(v=>v!==a&&v!==bAxis);
      for(const sa of [-1,1]) for(const sb of [-1,1]) {
        const p=(outer,end)=>{const v=[0,0,0];v[a]=sa*(outer?hs[a]:ins[a]);v[bAxis]=sb*(outer?ins[bAxis]:hs[bAxis]);v[c]=end*ins[c];return v;};
        face([p(true,-1),p(false,-1),p(false,1),p(true,1)]);
      }
    }
    for(const sx of [-1,1]) for(const sy of [-1,1]) for(const sz of [-1,1]) {
      const signs=[sx,sy,sz]; face([0,1,2].map(axis=>hs.map((v,k)=>signs[k]*(axis===k?v:ins[k]))));
    }
    const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new Float32BufferAttribute(uvs,2));g.computeVertexNormals();geoCache.set(key,g);return g;
  }
  function addMesh(parent,g,m,x=0,y=0,z=0) {
    const o=new Mesh(g,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;parent.add(o);return o;
  }
  const box = (p,w,h,d,m,x=0,y=0,z=0,b=.05)=>addMesh(p,bevelGeometry(w,h,d,b),m,x,y,z);
  function cyl(p,r,h,m,x,y,z,segments=16,rTop=r) {
    const g=new CylinderGeometry(rTop,r,h,segments,1,false),o=addMesh(p,g,m,x,y,z);o.rotation.x=Math.PI/2;return o;
  }
  function ring(p,r,t,m,x,y,z,segments=24) {return addMesh(p,new TorusGeometry(r,t,4,segments),m,x,y,z);}
  function anchor(p,x,y,z) {const a=new Object3D();a.position.set(x,y,z);p.add(a);return a;}
  function printed(p,text,x,y,z,w=.8,h=.17,ink='#202723',paper=null,size=256) {
    const c=canvas(size,Math.max(64,Math.round(size*h/w))),ctx=c.getContext('2d');
    ctx.clearRect(0,0,c.width,c.height); if(paper){ctx.fillStyle=paper;ctx.fillRect(0,0,c.width,c.height);}
    ctx.fillStyle=ink;ctx.font=`bold ${Math.round(c.height*.63)}px Courier New, monospace`;
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,c.width/2,c.height/2+1,c.width*.95);
    const m=new MeshBasicMaterial({map:texture(c),transparent:!paper,alphaTest:.15,depthWrite:false,toneMapped:false});
    const o=addMesh(p,new PlaneGeometry(w,h),m,x,y,z);o.castShadow=false;return o;
  }
  function instance(p,g,m,entries) {
    const inst=new InstancedMesh(g,m,entries.length), dummy=new Object3D();
    entries.forEach((e,i)=>{dummy.position.set(e[0],e[1],e[2]);dummy.rotation.set(e[3]||0,e[4]||0,e[5]||0);dummy.scale.set(e[6]||1,e[7]||1,e[8]||1);dummy.updateMatrix();inst.setMatrixAt(i,dummy.matrix);});
    inst.castShadow=inst.receiveShadow=true;p.add(inst);return inst;
  }
  function bolts(p,points) {
    instance(p,new CylinderGeometry(.046,.046,.028,6),iron,points.map(q=>[...q,Math.PI/2]));
    instance(p,new BoxGeometry(.052,.009,.005),darkInk,points.map((q,i)=>[q[0],q[1],q[2]+.016,0,0,(i%3-1)*.52]));
  }
  function vents(p,points,w=.29,h=.035) {return instance(p,new BoxGeometry(w,h,.025),black,points);}
  function feet(p,x,y,z) {
    for(const sx of [-1,1]) for(const sz of [-1,1]) box(p,.5,.24,.47,rubber,sx*x,y,sz*z,.035);
  }
  function finish(core,name,anchors,update) {
    const b=new Box3().setFromObject(core),center=b.getCenter(new Vector3());core.position.sub(center);
    const group=new Group();group.name=name;group.add(core);group.updateMatrixWorld(true);
    const bounds=new Box3().setFromObject(group),size=bounds.getSize(new Vector3());
    group.userData={model:name,extent:size.toArray(),artDirection:'painted PS1 equipment'};
    return {group,anchors,update};
  }
  const ease=(o,target,rate=.23)=>{o.position.z+=(target-o.position.z)*rate;};

  function makeCCTV() {
    const c=new Group();c.name='CCTV cabinet';
    box(c,5.6,3.65,1.95,olive,0,.08,.025,.18);
    box(c,5.7,3.69,.25,teal,0,.08,.98,.11);
    box(c,4.27,3.12,.13,edge,-.48,.13,1.125,.10);
    // A sloped inner bezel surrounds the true, subtly bowed CRT surface.
    box(c,4.08,.21,.24,black,-.48,1.53,1.16,.045);
    box(c,4.08,.21,.24,black,-.48,-1.27,1.16,.045);
    box(c,.22,2.76,.24,black,-2.42,.13,1.16,.045);
    box(c,.22,2.76,.24,black,1.46,.13,1.16,.045);
    const sw=3.72,sh=2.48,cols=24,rows=18,pos=[],uv=[],idx=[];
    for(let j=0;j<=rows;j++) for(let i=0;i<=cols;i++) {
      const u=i/cols,v=j/rows;pos.push((u-.5)*sw-.48,(v-.5)*sh+.13,1.19+.135*(1-Math.pow(u*2-1,2))*(1-Math.pow(v*2-1,2)));uv.push(u,v);
    }
    for(let j=0;j<rows;j++) for(let i=0;i<cols;i++){const k=j*(cols+1)+i;idx.push(k,k+1,k+cols+2,k,k+cols+2,k+cols+1);}
    const sg=new BufferGeometry();sg.setAttribute('position',new Float32BufferAttribute(pos,3));sg.setAttribute('uv',new Float32BufferAttribute(uv,2));sg.setIndex(idx);sg.computeVertexNormals();
    const sm=new MeshBasicMaterial({map:screenTexture||null,color:screenTexture?'#ffffff':'#142625',toneMapped:false});
    const screen=addMesh(c,sg,sm);screen.name='convex CRT phosphor';screen.castShadow=false;
    printed(c,'SHINON',-.55,-1.54,1.12,.8,.13,'#dedbc5');
    printed(c,'REMOTE MONITOR / C-03',-.45,1.79,1.12,2.1,.105,'#d1d3bc');
    box(c,.91,3.11,.075,olive,2.17,.13,1.14,.045);
    const dials=[];
    for(const [i,y] of [.90,-.02].entries()) {
      cyl(c,.335,.09,black,2.15,y,1.225,24);ring(c,.302,.022,iron,2.15,y,1.28,24);
      // Twelve-sided caps and raised pointer line remain readable at low resolution.
      const knob=new Group();knob.position.set(2.15,y,1.31);c.add(knob);
      cyl(knob,.248,.21,edge,0,0,0,12,.225);cyl(knob,.185,.012,olive,0,0,.11,12);
      box(knob,.026,.13,.018,cream,0,.10,.129,.004);dials.push(knob);
      const ticks=[];for(let n=0;n<11;n++){const a=(n/10*1.5+.75)*Math.PI;ticks.push([2.15+Math.cos(a)*.39,y+Math.sin(a)*.39,1.24,0,0,a-Math.PI/2]);}
      instance(c,new BoxGeometry(.012,.046,.009),cream,ticks);
      printed(c,i?'VERT. HOLD':'CHANNEL',2.15,y-.48,1.205,.66,.10,'#d9d8be');
    }
    cyl(c,.105,.075,black,1.92,-.98,1.25,12);box(c,.036,.15,.045,iron,1.92,-.96,1.30,.006);
    const powerMat=new MeshBasicMaterial({color:'#8fbe88',toneMapped:false});cyl(c,.038,.025,powerMat,2.4,-1.03,1.255,8);
    printed(c,'POWER',2.15,-1.24,1.205,.6,.09,'#d9d8be');
    vents(c,Array.from({length:13},(_,i)=>[-1.76+i*.23,-1.69,1.118]),.14,.024);
    const sideVents=[];for(let row=0;row<3;row++)for(let col=0;col<9;col++)sideVents.push([2.806,.95-row*.19,-.77+col*.15,0,Math.PI/2,0]);
    vents(c,sideVents,.10,.07);
    bolts(c,[[-2.67,1.72,1.12],[2.67,1.72,1.12],[-2.67,-1.58,1.12],[2.67,-1.58,1.12],[1.64,1.5,1.23],[2.61,1.5,1.23],[1.64,-1.34,1.23],[2.61,-1.34,1.23]]);
    feet(c,2.02,-1.83,.65);
    box(c,3.5,2.55,.10,edge,0,.18,-.975,.045);
    const rearVents=[];for(let y=0;y<6;y++)for(let x=0;x<12;x++)rearVents.push([-1.49+x*.27,1.12-y*.23,-1.032]);vents(c,rearVents,.17,.055);
    const cableCurve=new CatmullRomCurve3([new Vector3(1.7,-.85,-.97),new Vector3(2.15,-1.33,-.98),new Vector3(1.8,-1.78,-.99),new Vector3(.7,-1.82,-.99),new Vector3(.35,-1.66,-.97)]);
    addMesh(c,new TubeGeometry(cableCurve,30,.055,6,false),rubber);
    const anchors={call:anchor(c,-.48,.13,1.34)};
    return finish(c,'cctv',anchors,(state={},time=0)=>{
      const startup=Math.max(0,Math.min(1,((state.entrance??1)-.24)/.6)),boot=startup*startup*(3-2*startup);
      sm.color.setScalar(.12+.88*boot);screen.scale.y=.025+.975*boot;
      const watched=!!(state.watch||state.watched||state.observed||state.call||state.sent);
      dials[0].rotation.z+=( (watched?-.26:.24)-dials[0].rotation.z)*.07;
      dials[1].rotation.z=-.19;
      powerMat.color.set(state.fault?'#9b5b45':watched?'#a2c58e':'#62765e');
    });
  }

  function makeConsole() {
    const c=new Group();c.name='signal console';
    box(c,5.82,4.02,1.64,olive,0,0,-.1,.17);
    box(c,5.6,3.83,.18,teal,0,.025,.76,.07);
    box(c,5.25,2.77,.06,edge,0,.47,.88,.045);
    box(c,5.10,2.61,.035,olive,0,.47,.929,.025);
    // All 32 legends share a single native-text atlas; keys and legends move together.
    const atlas=canvas(512,256),ctx=atlas.getContext('2d');ctx.clearRect(0,0,512,256);
    ctx.fillStyle='#1c2a25';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 25px Courier New, monospace';
    for(let row=0;row<4;row++)for(let col=0;col<8;col++)ctx.fillText(`${row+1}-${col+1}`,col*64+32,row*64+33,60);
    const labelMat=new MeshBasicMaterial({map:texture(atlas),transparent:true,alphaTest:.15,depthWrite:false,toneMapped:false});
    const keyGroups=[],keyZ=1.055,anchors={},recess=[];
    for(let row=0;row<4;row++)for(let col=0;col<8;col++) {
      const x=-2.24+col*.64,y=1.39-row*.64;
      recess.push([x,y,.967]);const k=new Group();k.name=`road ${row+1}-${col+1}`;k.position.set(x,y,keyZ);c.add(k);
      box(k,.535,.458,.18,cream,0,0,0,.042);
      const pg=new PlaneGeometry(.43,.31),a=pg.attributes.uv;
      for(let n=0;n<a.count;n++)a.setXY(n,(col+a.getX(n))/8,1-(row+1-a.getY(n))/4);
      const l=addMesh(k,pg,labelMat,0,0,.097);l.castShadow=false;
      keyGroups.push({group:k,road:`${row+1}-${col+1}`});
      anchors[`road-${row+1}-${col+1}`]=anchor(k,0,0,.108);
      if(row===2&&col===1)anchors.road=anchors[`road-${row+1}-${col+1}`];
    }
    instance(c,bevelGeometry(.597,.524,.045,.025),black,recess);
    printed(c,'ROAD ADDRESS',-1.55,1.785,.96,1.14,.10,'#d2d5bd');
    printed(c,'SELECT / SEND',1.66,1.785,.96,1.3,.10,'#d2d5bd');
    box(c,4.3,.83,.035,edge,0,-1.40,.876,.04);
    const buttonGroups={};
    for(const [i,name] of ['red','amber','green'].entries()) {
      const x=(i-1)*1.08,y=-1.38;
      cyl(c,.36,.065,black,x,y,.943,24);ring(c,.315,.025,iron,x,y,.987,24);
      const b=new Group();b.name=name+' signal key';b.position.set(x,y,1.052);c.add(b);
      cyl(b,.267,.19,[red,amber,green][i],0,0,0,16,.25);ring(b,.20,.006,[red,amber,green][i],0,0,.098,20);
      anchors[name]=anchor(b,0,0,.105);buttonGroups[name]=b;
      printed(c,name.toUpperCase(),x,-1.77,.97,.57,.10,'#dddcc5');
    }
    printed(c,'SHINON',-2.18,-1.36,.975,.68,.12,'#d7d7bc');
    printed(c,'S-32',2.22,-1.36,.975,.56,.16,'#d7d7bc');
    const ledMaterial=new MeshBasicMaterial({color:'#688573',toneMapped:false});
    cyl(c,.036,.024,ledMaterial,2.23,-1.64,.985,8);printed(c,'LINK',2.23,-1.82,.975,.42,.08,'#d2d5bd');
    bolts(c,[[-2.66,1.74,.91],[2.66,1.74,.91],[-2.66,-1.77,.91],[2.66,-1.77,.91],[-2.51,1.60,.968],[2.51,1.60,.968],[-2.51,-.67,.968],[2.51,-.67,.968]]);
    const vp=[];for(let col=0;col<10;col++)for(let row=0;row<3;row++)vp.push([-1.37+col*.30,-1.89+row*.09,-.934,0,0,0]);vents(c,vp,.19,.025);
    feet(c,2.08,-2.02,.51);
    return finish(c,'console',anchors,(state={},time=0)=>{
      const selected=state.road===true?'3-2':state.road;
      for(const key of keyGroups)ease(key.group,keyZ-(key.road===selected ? .088 : 0));
      const applied=selected&&state.activeRoad===selected;
      for(const name of ['red','amber','green'])ease(buttonGroups[name],1.052-(applied&&state.signal===name ? .083 : 0));
      ledMaterial.color.set(state.fault?'#b77852':state.sent?'#b1c69b':selected?'#a99e68':'#53675a');
    });
  }

  function makeRelay() {
    const c=new Group();c.name='mechanical relay cabinet';
    box(c,5.64,4.10,1.73,olive,0,0,-.12,.17);
    box(c,5.42,3.9,.17,teal,0,0,.795,.08);
    // A real inset door with narrow reveals and asymmetric hinges.
    box(c,5.05,3.54,.07,edge,.015,.01,.91,.05);
    box(c,4.94,3.43,.045,teal,.015,.01,.966,.035);
    for(const y of [-1.10,1.10]){box(c,.13,.57,.15,iron,-2.60,y,.89,.02);cyl(c,.042,.62,edge,-2.60,y,.98,8).rotation.set(0,0,0);}
    box(c,1.24,1.36,.19,black,-1.74,.62,1.04,.065);
    box(c,1.09,1.21,.03,iron,-1.74,.62,1.153,.035);
    const mc=canvas(256),mx=mc.getContext('2d');mx.fillStyle='#d9d3ad';mx.fillRect(0,0,256,256);
    mx.strokeStyle='#25312b';mx.lineWidth=3;mx.beginPath();mx.arc(128,181,103,Math.PI*1.11,Math.PI*1.89);mx.stroke();
    mx.textAlign='center';mx.textBaseline='middle';mx.fillStyle='#263129';mx.font='bold 18px Courier New, monospace';
    for(let i=0;i<=30;i++) {
      const a=Math.PI*(1.11+.78*i/30),major=i%5===0,r=major?86:94;
      mx.lineWidth=major?3:2;mx.beginPath();mx.moveTo(128+Math.cos(a)*r,181+Math.sin(a)*r);mx.lineTo(128+Math.cos(a)*103,181+Math.sin(a)*103);mx.stroke();
      if(major)mx.fillText(String(i),128+Math.cos(a)*68,181+Math.sin(a)*68);
    }
    mx.font='bold 30px Courier New, monospace';mx.fillText('V',128,150);
    mx.font='14px Courier New, monospace';mx.fillText('DC / 30',128,222);
    const meterFace=addMesh(c,new PlaneGeometry(.96,1.08),new MeshBasicMaterial({map:texture(mc),toneMapped:false}),-1.74,.62,1.177);meterFace.castShadow=false;
    const needlePivot=new Group();needlePivot.position.set(-1.74,.395,1.19);c.add(needlePivot);
    const ng=new BufferGeometry();ng.setAttribute('position',new Float32BufferAttribute([-.016,0,0,.016,0,0,0,.435,0],3));ng.computeVertexNormals();
    addMesh(needlePivot,ng,red);cyl(c,.047,.025,black,-1.74,.395,1.202,12);
    printed(c,'SYSTEM VOLTAGE',-1.74,1.48,1.015,1.2,.11,'#d8dac0');
    const anchors={},leds=[];
    for(const [i,key] of ['a','b'].entries()) {
      const x=i?.99:-.40,y=.42;
      cyl(c,.535,.08,edge,x,y,1.03,16);cyl(c,.468,.07,iron,x,y,1.10,16);
      // Dark well, open collar and individual brass contacts; no plug or cable attached here.
      cyl(c,.365,.045,black,x,y,1.15,24);ring(c,.382,.057,edge,x,y,1.195,24);ring(c,.403,.018,brass,x,y,1.233,24);
      addMesh(c,new CircleGeometry(.32,24),black,x,y,1.178);
      for(const [dx,dy] of [[-.105,.07],[.105,.07],[0,-.12]])cyl(c,.033,.034,brass,x+dx,y+dy,1.207,8);
      box(c,.085,.08,.05,iron,x,y+.35,1.24,.007);
      const screw=[];for(let n=0;n<4;n++){const a=Math.PI*.25+n*Math.PI/2;screw.push([x+Math.cos(a)*.438,y+Math.sin(a)*.438,1.147]);}bolts(c,screw);
      printed(c,key==='a'?'COMMS / A':'SIGNAL / B',x,1.20,1.015,1.2,.12,'#e1ddc4');
      printed(c,'PUSH TO SEAT',x,-.26,1.015,.95,.09,'#bdc6b0');
      anchors['plug-'+key]=anchor(c,x,y,1.252);
      const led=new MeshBasicMaterial({color:'#665b45',toneMapped:false});leds.push(led);cyl(c,.040,.018,led,x,-.49,1.025,8);
    }
    // Permanent strain-relief exits only. Parent owns dynamic leads and loose plugs.
    for(const [i,key] of ['a','b'].entries()) {
      const x=i?2.0:-2.0,y=-1.39;
      cyl(c,.135,.09,rubber,x,y,1.02,12);ring(c,.10,.023,iron,x,y,1.078,16);
      anchors['root-'+key]=anchor(c,x,y,1.09);
      anchors['cable-'+key]=anchor(c,i?2.11:-2.11,-2.1,1.43);
      printed(c,key.toUpperCase(),x,y-.23,1.018,.25,.10,'#e1ddc4');
    }
    box(c,.72,.76,.13,edge,-1.74,-.85,1.02,.045);
    box(c,.45,.36,.14,black,-1.74,-.83,1.13,.028);
    box(c,.30,.22,.08,cream,-1.74,-.82,1.23,.018);
    printed(c,'RESET',-1.74,-1.28,1.02,.56,.09,'#d9d9c0');
    printed(c,'SHINON / RELAY UNIT R-02',.34,1.61,1.015,2.9,.10,'#d7dac4');
    printed(c,'ISOLATE BEFORE SERVICE',.52,-1.49,1.018,2.1,.10,'#ced1b9');
    const lowerVents=[];for(let row=0;row<5;row++)for(let col=0;col<9;col++)lowerVents.push([-.50+col*.29,-.79-row*.11,1.011]);vents(c,lowerVents,.18,.035);
    // Door screws, a pull handle and a pair of offset reinforcing rails.
    bolts(c,[[-2.35,1.57,1.015],[2.35,1.57,1.015],[-2.35,-1.57,1.015],[2.35,-1.57,1.015],[-2.18,1.13,1.185],[-1.3,1.13,1.185],[-2.18,.12,1.185],[-1.3,.12,1.185]]);
    box(c,.13,.69,.15,black,2.29,-.10,1.04,.035);box(c,.09,.45,.12,iron,2.29,-.10,1.15,.024);
    box(c,.12,3.25,.13,edge,-2.64,0,-.55,.02);box(c,.12,3.25,.13,edge,2.64,0,-.55,.02);
    const side=[];for(let row=0;row<3;row++)for(let col=0;col<8;col++)side.push([2.827,.94-row*.18,-.80+col*.15,0,Math.PI/2,0]);vents(c,side,.10,.065);
    feet(c,2.08,-2.08,.51);
    const connected=(plugs,key,i)=>{
      if(!plugs)return false;if(plugs instanceof Set)return plugs.has(key)||plugs.has('plug-'+key);
      if(Array.isArray(plugs))return typeof plugs[i]==='boolean'?plugs[i]:plugs.includes(key)||plugs.includes('plug-'+key);
      return !!(plugs[key]??plugs['plug-'+key]??plugs[i]);
    };
    return finish(c,'relay',anchors,(state={},time=0)=>{
      const a=connected(state.plugs,'a',0),b=connected(state.plugs,'b',1),ready=!!state.repaired;
      leds[0].color.set(ready||a?'#afbd86':'#74563c');leds[1].color.set(ready||b?'#afbd86':'#74563c');
      const target=ready?-.89:a&&b?-.65:a||b?.10:1.04;
      needlePivot.rotation.z+=(target-needlePivot.rotation.z)*.13;
    });
  }
  return [makeCCTV(),makeConsole(),makeRelay()];
}
