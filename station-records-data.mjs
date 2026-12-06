const asset = name => new URL('./assets/records/' + name + '.webp', import.meta.url).href;
const standX=2.76,standZ=1.82,floorY=15.12,deckY=17.23,yaw=-.86;
const deck={
  label:'Manual reading stand / tray',
  position:[standX,deckY,standZ],rotation:[-Math.PI/2+.46,yaw],
  size:[1.34,1.26],depth:.10,edge:0x586257
};

export const manualStand=[
  {
    label:'Manual reading stand / base',
    position:[standX,floorY+.105,standZ],rotation:[-Math.PI/2,yaw],
    size:[.86,.78],depth:.10,edge:0x414d45
  },
  {
    label:'Manual reading stand / post',
    position:recordPoint({position:[standX,(floorY+deckY)/2,standZ],rotation:[0,yaw]},0,0,.12),
    rotation:[0,yaw],size:[.22,deckY-floorY-.16],depth:.24,edge:0x48534b
  },
  deck,
  {
    label:'Manual reading stand / paper stop',
    position:recordPoint(deck,0,-.55,.063),rotation:deck.rotation,
    size:[1.22,.057],depth:.062,edge:0x797e64
  }
];

// All positions are in the station's Y-up units.
export const operatorManual = {
  id:'manual', floor:1, label:'Operator manual',
  position:recordPoint(deck,0,-.02,.09), rotation:deck.rotation, size:[.72,.96],
  depth:.088, edge:0xb7aa85, artwork:asset('operator-manual')
};

function recordPoint(record,u,v,w=0) {
  const [x,y,z] = record.position, [pitch,yaw] = record.rotation;
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
  return [x+cy*u+sy*(sp*v+cp*w),y+cp*v-sp*w,z-sy*u+cy*(sp*v+cp*w)];
}

export function recordSurface(record,depth=0) {
  const [w,h] = record.size.map(size => size/2);
  return [[-w,h],[w,h],[w,-h],[-w,-h]].map(([u,v])=>recordPoint(record,u,v,depth));
}
