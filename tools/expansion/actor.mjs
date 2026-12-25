import * as T from "three";

// The game draws indexed triangles with a single RGB colour per face.
// Sample the embedded base colour at the UV centroid, including vertex tint.
function palette(material, geo) {
  const map=material?.map, uv=geo.attributes.uv, colors=geo.attributes.color;
  let pixels,w,h;
  if(map && uv){
    const canvas=document.createElement("canvas");
    canvas.width=w=Math.min(2048,map.image.width);
    canvas.height=h=Math.min(2048,map.image.height);
    const ctx=canvas.getContext("2d");
    ctx.drawImage(map.image,0,0,w,h);
    pixels=ctx.getImageData(0,0,w,h).data;
    map.updateMatrix();
  }
  return ids=>{
    const col=material?.color?.clone() || new T.Color(0xffffff);
    if(colors){
      const tint=new T.Color(0,0,0);
      for(const i of ids) tint.add(new T.Color().fromBufferAttribute(colors,i));
      col.multiply(tint.multiplyScalar(1/3));
    }
    if(pixels){
      const q=new T.Vector2();
      for(const i of ids) q.add(new T.Vector2().fromBufferAttribute(uv,i));
      map.transformUv(q.multiplyScalar(1/3));
      const x=T.MathUtils.clamp(Math.floor(q.x*w),0,w-1);
      const y=T.MathUtils.clamp(Math.floor(q.y*h),0,h-1);
      const offset=4*(y*w+x);
      col.multiply(new T.Color().fromArray(pixels,offset).multiplyScalar(1/255).convertSRGBToLinear());
    }
    return col.convertLinearToSRGB().toArray().map(x=>Math.round(T.MathUtils.clamp(x,0,1)*255));
  };
}

export async function bakeActor(asset,npc,load){
  const {root,clips}=await load(asset);
  try {
    const clip=clips[npc.npcClip??0];
    if(clips.length && !clip) throw Error("Choose an available animation clip.");
    if(clip && (!(clip.duration>0) || clip.duration>60)) throw Error("Use an animation up to 60 seconds.");
    const ticks=clip?Math.max(1,Math.round(clip.duration*30)):1;
    const meshes=[];
    let vertices=0,faces=0;
    root.traverseVisible(m=>{
      if(!m.isMesh) return;
      if(m.isInstancedMesh) throw Error("Convert instances into regular meshes first.");
      const geo=m.geometry, count=geo.attributes.position.count;
      const indices=geo.index?.count??count;
      if(indices%3) throw Error("Triangulate the mesh first.");
      meshes.push({m,geo,indices,start:vertices});
      vertices+=count;
      faces+=indices/3;
    });
    if(!faces || !vertices || faces>20000 || vertices>20000)
      throw Error("Use a model with 1–20,000 triangles and up to 20,000 vertices.");
    const header=12+10*faces;
    const frames=Math.min(ticks,600,Math.floor((8388608-header)/(vertices*6)));
    if(clip && frames*6<ticks) throw Error("Shorten the clip or reduce the vertex count.");
    const bytes=new Uint8Array(header+frames*vertices*6), data=new DataView(bytes.buffer);
    bytes.set([83,78,77,49]);
    let at=4;
    function word(n){data.setUint16(at,n,true);at+=2;}
    for(const n of [vertices,faces,frames,ticks])word(n);
    for(const {m,geo,indices,start} of meshes){
      const palettes=[m.material].flat().map(mat=>palette(mat,geo));
      for(let i=0;i<indices;i+=3){
        const ids=[i,i+1,i+2].map(j=>geo.index?geo.index.getX(j):j);
        for(const id of ids){
          if(!Number.isInteger(id)||id<0||id>=geo.attributes.position.count)throw Error("Invalid triangle.");
          word(start+id);
        }
        const group=palettes.length>1?geo.groups.find(g=>i>=g.start && i<g.start+g.count):null;
        const sample=palettes[group?.materialIndex??0];
        bytes.set(sample(ids),at);
        at+=4;
      }
    }
    const mixer=new T.AnimationMixer(root);
    if(clip)mixer.clipAction(clip).play();
    const v=new T.Vector3(),bounds=new T.Box3(),positions=new Float32Array(vertices*3);
    const height=npc.nativeHeight??420;
    if(!Number.isInteger(height)||height<50||height>2000)throw Error("Set height between 50 and 2000.");
    let scale,center;
    const angle=(asset.yaw||0)*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
    for(let frame=0;frame<frames;frame++){
      mixer.setTime(frame*(clip?.duration||0)/frames);
      root.updateMatrixWorld(true);
      for(const {m,geo,start} of meshes){
        for(let i=0;i<geo.attributes.position.count;i++){
          m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);
          v.toArray(positions,(start+i)*3);
          if(!frame)bounds.expandByPoint(v);
        }
      }
      if(!frame){
        center=bounds.getCenter(new T.Vector3());
        scale=height/(bounds.max.y-bounds.min.y);
      }
      for(let i=0;i<positions.length;i+=3){
        const x=positions[i]-center.x,z=positions[i+2]-center.z;
        for(const n of [x*c+z*s,bounds.min.y-positions[i+1],z*c-x*s]){
          const unit=Math.round(n*scale);
          if(!Number.isFinite(unit)||Math.abs(unit)>4096)
            throw Error("Model exceeds the field scale. Use an in-place animation.");
          word(unit);
        }
      }
      if(frame%8===7)await new Promise(resolve=>setTimeout(resolve,0));
    }
    return bytes;
  } finally {
    root.traverse(m=>{
      m.geometry?.dispose();
      for(const mat of [m.material].flat()){mat?.map?.dispose();mat?.dispose();}
    });
  }
}
