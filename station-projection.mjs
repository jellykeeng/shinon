// Map a flat element onto its four projected corners, in clockwise order.
export function pinSurface(element,corners,width,height) {
  const [a,b,c,d]=corners;
  const dx1=b.x-c.x,dx2=d.x-c.x,dx3=a.x-b.x+c.x-d.x;
  const dy1=b.y-c.y,dy2=d.y-c.y,dy3=a.y-b.y+c.y-d.y;
  const det=dx1*dy2-dx2*dy1;
  if(Math.abs(det)<.001)return;
  const g=(dx3*dy2-dx2*dy3)/det,j=(dx1*dy3-dx3*dy1)/det;
  element.style.transform='matrix3d('+[
    (b.x-a.x+g*b.x)/width,(b.y-a.y+g*b.y)/width,0,g/width,
    (d.x-a.x+j*d.x)/height,(d.y-a.y+j*d.y)/height,0,j/height,
    0,0,1,0,a.x,a.y,0,1
  ].join(',')+')';
}

export function coverFrame({width,height},viewportWidth=innerWidth,viewportHeight=innerHeight){
  const scale=Math.max(viewportWidth/width,viewportHeight/height);
  const left=(viewportWidth-width*scale)/2,top=(viewportHeight-height*scale)/2;
  return point=>({...point,x:left+point.x*scale,y:top+point.y*scale});
}
