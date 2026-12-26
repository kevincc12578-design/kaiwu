export type Camera = {
  x:number; y:number; distance:number; focal:number; yaw:number; pitch:number;
  focus:number; aperture:number;
};

export function lens(width:number, height:number, read:(key:string,base:number)=>number):Camera {
  const size=Math.max(width,height);
  const camera={
    x:read('camera.x',0), y:read('camera.y',0),
    distance:read('camera.distance',size), focal:read('camera.focal',size),
    yaw:read('camera.yaw',0), pitch:read('camera.pitch',0),
    focus:read('camera.focus',0), aperture:read('camera.aperture',0),
  };
  if (!Object.values(camera).every(Number.isFinite) || camera.distance<=0 || camera.focal<=0 ||
    camera.aperture<0 || Math.abs(camera.yaw)>=90 || Math.abs(camera.pitch)>=90)
    throw Error('INVALID_CAMERA');
  return camera;
}

// Board units, +Z toward the viewer. Rotate the camera around the board centre.
// Preserve homogeneous W for perspective-correct texture interpolation.
export function projector(camera:Camera,width:number,height:number) {
  const yaw=camera.yaw*Math.PI/180, pitch=camera.pitch*Math.PI/180;
  const cy=Math.cos(yaw), sy=Math.sin(yaw), cp=Math.cos(pitch), sp=Math.sin(pitch);
  return (x:number,y:number,z:number)=>{
    x-=width/2+camera.x;
    y-=height/2+camera.y;
    const depth=sy*x+cy*z;
    const w=camera.distance-(sp*y+cp*depth);
    const vertex=[(cy*x-sy*z)*2*camera.focal/width,
      -(cp*y-sp*depth)*2*camera.focal/height,w];
    if (w<=0 || !vertex.every(v=>Number.isFinite(Math.fround(v)))) throw Error('INVALID_PROJECTION');
    return vertex;
  };
}
