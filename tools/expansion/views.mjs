import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';

// Match the port's four fixed 45-degree views. glTF space is X, -Y, -Z.
async function loadScene(bytes){
  if(bytes.byteLength>64*1024*1024||new DataView(bytes).getUint32(0,true)!==0x46546c67)
    throw Error('Choose a self-contained GLB under 64 MB.');
  const manager=new T.LoadingManager();
  manager.setURLModifier(url=>{
    if(!/^(blob:|data:)/.test(url))throw Error('Embed all textures and buffers in the GLB.');
    return url;
  });
  const {scene}=await new GLTFLoader(manager).parseAsync(bytes,'');
  return scene;
}
export async function terrain(bytes,points,x,z,yaw){
  const scene=await loadScene(bytes);
  scene.updateMatrixWorld(true);
  const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),a=yaw*Math.PI/180;
  return points.map(p=>{
    const origin=new T.Vector3(x+p.x*Math.cos(a)+p.z*Math.sin(a),1001,-z+p.x*Math.sin(a)-p.z*Math.cos(a));
    ray.set(origin,down);
    const hit=ray.intersectObject(scene,true).find(h=>Math.abs(h.point.y)<=1000);
    if(!hit)throw Error('A foot missed the surface. Check position and facing.');
    return Math.round(hit.point.y);
  });
}
export async function roomViews(bytes,lens,depth){
  const scene=await loadScene(bytes);
  const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  try{
    renderer.setSize(960,672);
    renderer.setClearColor(0x111821);
    renderer.shadowMap.enabled=true;
    renderer.shadowMap.type=T.PCFSoftShadowMap;
    scene.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true});
    const sun=new T.DirectionalLight(0xffebcc,2.3);
    sun.position.set(-1200,3600,1500);sun.castShadow=true;
    Object.assign(sun.shadow.camera,{left:-3200,right:3200,top:3200,bottom:-3200,near:10,far:8500});
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=2;
    scene.add(sun,new T.HemisphereLight(0xcadfff,0x79717b,1.45));
    const camera=new T.PerspectiveCamera(360*Math.atan(112/lens)/Math.PI,320/224,1,depth*10);
    const views=[];
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2,h=depth*Math.SQRT1_2;
      camera.position.set(h*Math.sin(a),h,h*Math.cos(a));camera.lookAt(0,0,0);
      renderer.render(scene,camera);
      views.push(renderer.domElement.toDataURL('image/jpeg',.96));
    }
    return views;
  }finally{
    scene.traverse(o=>{
      o.geometry?.dispose();o.shadow?.dispose();
      for(const m of [].concat(o.material||[])){
        for(const item of Object.values(m))if(item?.isTexture)item.dispose();
        m.dispose();
      }
    });
    renderer.dispose();renderer.forceContextLoss();
  }
}
