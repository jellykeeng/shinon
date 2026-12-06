// A city is a field of unequal neighbourhoods, not a line of cloned towers.
// Native units are multiplied by the station's distant-city scale of seven.
export function createRemoteDistricts(){
  let seed=27931;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const buildings=[];
  const add=(type,x,z,h,w,d,landmark=false)=>{
    const b={type,x,z,h,w,d,landmark,material:Math.floor(random()*3)};
    buildings.push(b);return b;
  };
  // Deliberate gaps and unequal distances give each major crown its own mass.
  for(const [x,z,h,w,d] of [
    [-230,-165,112,52,42],[210,-260,185,68,54],[395,-85,136,58,47],
    [-350,-370,171,64,50],[-110,-470,242,76,62],[270,-630,168,63,50],
    [565,-350,218,75,60],[-360,-720,211,70,57],[-540,-300,145,50,43],
    [40,-930,300,90,74],[602,-645,238,78,62],[-628,-671,141,50,41]
  ])add('crown',x,z,h,w,d,true);
  const districts=[
    // The uneven low fringe leaves the field and the first viaduct readable.
    {x:-285,z:-44,rx:100,rz:43,n:8,lo:10,hi:23},
    {x:283,z:-86,rx:110,rz:50,n:9,lo:12,hi:29},
    {x:-196,z:-173,rx:170,rz:100,n:40,lo:24,hi:101},
    {x:218,z:-176,rx:170,rz:100,n:40,lo:22,hi:114},
    {x:-428,z:-310,rx:157,rz:112,n:37,lo:28,hi:122},
    {x:-89,z:-343,rx:173,rz:109,n:45,lo:30,hi:149},
    {x:371,z:-349,rx:177,rz:122,n:44,lo:24,hi:129},
    {x:-321,z:-536,rx:177,rz:121,n:44,lo:26,hi:154},
    {x:121,z:-572,rx:210,rz:133,n:51,lo:29,hi:168},
    {x:545,z:-610,rx:166,rz:112,n:40,lo:28,hi:144},
    {x:-591,z:-620,rx:151,rz:118,n:35,lo:26,hi:138},
    // Many small, separate silhouettes carry the metropolis into the horizon.
    {x:-120,z:-792,rx:620,rz:88,n:72,lo:42,hi:164},
    {x:65,z:-1080,rx:645,rz:140,n:65,lo:65,hi:218}
  ];
  const wPadding=z=>Math.max(0,55+z*.09);
  const footprint=b=>[b.w*1.08,b.d*1.08];
  function occupied(b){
    const [w,d]=footprint(b);
    return buildings.some(a=>{const [aw,ad]=footprint(a);return Math.abs(a.x-b.x)<(w+aw)*.5+1.8&&Math.abs(a.z-b.z)<(d+ad)*.5+1.8;});
  }
  for(let district=0;district<districts.length;district++){
    const c=districts[district];let placed=0;
    for(let attempt=0;placed<c.n&&attempt<c.n*80;attempt++){
      const angle=random()*Math.PI*2,r=Math.sqrt(random());
      const x=c.x+Math.cos(angle)*c.rx*r,z=c.z+Math.sin(angle)*c.rz*r;
      if(z>9||z< -1220||Math.abs(x)>735)continue;
      // A view into the city, with an irregular edge rather than another wall.
      if(z> -680 && Math.abs(x-(40-z*.04))<95+wPadding(z))continue;
      const pick=random(),type=pick<.15?'crown':pick<.70?'spire':'terrace';
      let h=c.lo+(c.hi-c.lo)*Math.pow(random(),1.7);
      let w,d;
      if(type==='crown'){w=10+random()*16+h*.11;d=w*(.64+random()*.35);h=Math.max(h,w*.65+10);}
      else if(type==='terrace'){h*=.58;w=15+random()*24;d=9+random()*19;}
      else{w=7+random()*12+h*.035;d=6+random()*12;}
      if(type!=='crown'&&z> -270&&x>150&&x<410)h=Math.min(h,25+random()*12);
      if(type!=='crown'&&z> -370&&x< -140&&x> -420)h=Math.min(h,40+random()*17);
      const b={type,x,z,h,w,d};if(occupied(b))continue;
      const building=add(type,x,z,h,w,d);building.district=district;placed++;
    }
  }
  return {buildings,metadata:{
    layout:'Unequal clustered districts / open low fringe / staggered landmark crowns',
    districtCount:districts.length,landmarks:12,count:buildings.length,
    depth:1229,frontViewCorridor:true,regularRows:false,
    heights:[Math.min(...buildings.map(b=>b.h)),Math.max(...buildings.map(b=>b.h))],
    widths:[Math.min(...buildings.map(b=>b.w)),Math.max(...buildings.map(b=>b.w))]
  }};
}
