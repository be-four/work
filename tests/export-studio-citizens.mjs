import * as T from '../app/src/main/assets/studio/vendor/three.module.js';
import {createCitizen} from '../app/src/main/assets/studio/citizens.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import fs from 'node:fs/promises';import assert from 'node:assert/strict';import crypto from 'node:crypto';
globalThis.FileReader=class{readAsArrayBuffer(blob){blob.arrayBuffer().then(x=>{this.result=x;this.onloadend?.()})}readAsDataURL(blob){blob.arrayBuffer().then(x=>{this.result='data:'+blob.type+';base64,'+Buffer.from(x).toString('base64');this.onloadend?.()})}};
const out='assets/studio-citizens';await fs.mkdir(out,{recursive:true});
const catalog=[],hashes=new Set(),exporter=new GLTFExporter();
for(let id=0;id<50;id++){
 const model=createCitizen(id,id<25?'M':'F');const root=model.root;root.updateMatrixWorld(true);
 const size=new T.Box3().setFromObject(root).getSize(new T.Vector3());assert.ok(size.y>1.4&&size.y<2.1);assert.ok(size.x>.4&&size.x<1.2);assert.ok(size.z>.15&&size.z<.9);
 let meshes=0,vertices=0;root.traverse(o=>{if(o.isMesh){meshes++;vertices+=o.geometry.attributes.position.count;assert.ok(o.geometry.attributes.position.array.every(Number.isFinite))}});assert.ok(meshes>45);assert.ok(vertices>5000);assert.equal(model.legs.length,2);assert.equal(model.arms.length,2);
 const bytes=Buffer.from(await exporter.parseAsync(root,{binary:true,trs:true}));assert.equal(bytes.toString('utf8',0,4),'glTF');assert.equal(bytes.readUInt32LE(8),bytes.length);const hash=crypto.createHash('sha256').update(bytes).digest('hex');hashes.add(hash);
 const file='founder-'+String(id+1).padStart(2,'0')+'.glb';await fs.writeFile(out+'/'+file,bytes);catalog.push({...model.design,file,sha256:hash,meshes,vertices,bounds:size.toArray()});
}
assert.equal(hashes.size,50);await fs.writeFile(out+'/catalog.json',JSON.stringify(catalog,null,2));console.log('Verified and exported 50 distinct articulated citizen assets.');
