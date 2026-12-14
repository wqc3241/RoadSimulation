// Pixel coordinates refer to a virtual 1920 x 1080 image. The projection
// matrices preserve these proportions at every render resolution.
export const sightline={width:1920,height:1080,x:695,roadY:462,cabinY:435,scale:.78,seatX:-.376};

export function driverProjection(camera,cabin=false){
  const {width,height,x,roadY,cabinY,scale}=sightline;
  const k=cabin?scale:1, y=cabin?cabinY:roadY;
  camera.setViewOffset(width,height,width/2-x/k,height/2-y/k,width/k,height/k);
  return camera;
}
