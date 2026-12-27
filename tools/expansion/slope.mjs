import * as T from 'three';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import fs from 'node:fs';
globalThis.FileReader=class{async readAsArrayBuffer(b){this.result=await b.arrayBuffer();this.onloadend()}};
const floor=new T.Mesh(new T.PlaneGeometry(5000,5000),new T.MeshStandardMaterial());
floor.rotation.x=-Math.PI/2;
floor.rotation.order='ZXY';floor.rotation.z=.065;
fs.writeFileSync('/workspace/Station-Slope.glb',Buffer.from(await new GLTFExporter().parseAsync(floor,{binary:true})));
