// CIVILIS 1.1 original procedural Three.js asset pipeline. Node 22, no network at runtime.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import fs from 'node:fs/promises';
import path from 'node:path';
globalThis.FileReader=class {
 readAsArrayBuffer(blob){blob.arrayBuffer().then(x=>{this.result=x;this.onloadend?.()})}
 readAsDataURL(blob){blob.arrayBuffer().then(x=>{this.result='data:'+blob.type+';base64,'+Buffer.from(x).toString('base64');this.onloadend?.()})}
};
const output=process.argv[2]||'app/src/main/assets/world';
await fs.mkdir(output,{recursive:true});
function random(seed){return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}}
const rng=random(142), mix=(a,b,t)=>a+(b-a)*t, clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const islands=[[33,39,28,34],[77,24,14,18],[73,73,18,15],[22,79,12,10]];
const rx=z=>32+4*Math.sin(z*.14)+2*Math.sin(z*.31);
function elevation(x,z){if(x<0||x>=96||z<0||z>=96)return -1;let h=Math.max(...islands.map(([a,b,w,d])=>1-Math.hypot((x-a)/w,(z-b)/d)));h+=.065*Math.sin(x*.31)*Math.cos(z*.26)+.035*Math.sin((x+z)*.63);if(z>8&&z<72&&Math.abs(x-rx(z))<2&&x<47)h=Math.min(h,.035);return h}
const height=(x,z)=>elevation(x,z)>0?elevation(x,z)*7:-.25;
const inRiver=(x,z)=>z>8&&z<72&&Math.abs(x-rx(z))<1.5;
const scene=new T.Scene();
const mat=(name,color,roughness=.85,metalness=0)=>new T.MeshStandardMaterial({name,color,roughness,metalness});
const groundMat=new T.MeshStandardMaterial({name:'Terrain / biome gradients',vertexColors:true,roughness:.94});
const terrain=new T.PlaneGeometry(96,96,288,288);terrain.rotateX(-Math.PI/2);
const pos=terrain.attributes.position;const colors=[];
const sand=new T.Color('#c1a579'), grass=new T.Color('#59724a'), forest=new T.Color('#304e32'), rock=new T.Color('#77766a'), mud=new T.Color('#665b3d');
for(let i=0;i<pos.count;i++){
 let x=pos.getX(i)+48,z=pos.getZ(i)+48,h=elevation(x,z);
 pos.setY(i,height(x,z));
 let c=sand.clone().lerp(grass,clamp((h-.045)/.20)).lerp(forest,clamp((h-.22)/.6)*.65).lerp(rock,clamp((h-.68)/.24));
 if(inRiver(x,z))c.lerp(mud,.45);
 let n=.90+.09*Math.sin(x*3.6+z*1.4)*Math.cos(z*2.8)+rng()*.09;c.multiplyScalar(n);
 colors.push(c.r,c.g,c.b);
}
terrain.setAttribute('color',new T.Float32BufferAttribute(colors,3));terrain.computeVertexNormals();scene.add(new T.Mesh(terrain,groundMat));
function geom(g){const a=g.clone();if(!a.index)a.setIndex(Array.from({length:a.attributes.position.count},(_,i)=>i));return a}
function part(bucket,g,center,scale=[1,1,1],rotation=[0,0,0]){const a=geom(g);a.applyMatrix4(new T.Matrix4().compose(new T.Vector3(...center),new T.Quaternion().setFromEuler(new T.Euler(...rotation)),new T.Vector3(...scale)));bucket.push(a)}
function joined(bucket,material){const g=mergeGeometries(bucket,false);if(!g)throw Error('merge failed');for(const p of bucket)p.dispose();return new T.Mesh(g,material)}
const sphere=new T.SphereGeometry(1,14,10), fineSphere=new T.SphereGeometry(1,16,12), cone=new T.ConeGeometry(1,1,12), cyl=new T.CylinderGeometry(1,1,1,10), box=new T.BoxGeometry(1,1,1);
function limb(bucket,a,b,r1,r2,segments=12){let A=new T.Vector3(...a),B=new T.Vector3(...b);let v=B.clone().sub(A);let g=new T.CylinderGeometry(r2,r1,v.length(),segments,1);let q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());let mesh=geom(g);mesh.applyMatrix4(new T.Matrix4().compose(A.add(B).multiplyScalar(.5),q,new T.Vector3(1,1,1)));bucket.push(mesh)}
// Coast and river: terrain stays at exactly the simulation coordinates.
const ocean=new T.PlaneGeometry(220,220,100,100);ocean.rotateX(-Math.PI/2);const oc=[];
for(let i=0;i<ocean.attributes.position.count;i++){let x=ocean.attributes.position.getX(i),z=ocean.attributes.position.getZ(i),h=elevation(x+48,z+48);const c=new T.Color('#103e54').lerp(new T.Color('#479b99'),clamp((h+.23)/.23));c.multiplyScalar(.94+.06*Math.sin(x*1.5+z*.9));oc.push(c.r,c.g,c.b)}
ocean.setAttribute('color',new T.Float32BufferAttribute(oc,3));
const sea=new T.Mesh(ocean,new T.MeshStandardMaterial({name:'Ocean / coastal shallows',vertexColors:true,roughness:.22,metalness:.08}));sea.position.y=-.10;scene.add(sea);
const rv=[],ri=[],rc=[];
for(let i=0;i<=240;i++){const z=8+i*64/240,x=rx(z),w=1.2+.17*Math.sin(z*.61);for(const s of [-1,1]){rv.push(x-48+s*w,.285,z-48);const c=new T.Color(s<0?'#467d72':'#619d8e');rc.push(c.r,c.g,c.b)}if(i<240){let a=2*i;ri.push(a,a+2,a+1,a+1,a+2,a+3)}}
const river=new T.BufferGeometry();river.setAttribute('position',new T.Float32BufferAttribute(rv,3));river.setAttribute('color',new T.Float32BufferAttribute(rc,3));river.setIndex(ri);river.computeVertexNormals();scene.add(new T.Mesh(river,new T.MeshStandardMaterial({vertexColors:true,roughness:.24,side:T.DoubleSide})));
const trunks=[],leaf=[[],[],[]],rocks=[],grassBlades=[];
for(let i=0;i<6500;i++){
 let x=rng()*95,z=rng()*95,h=elevation(x,z),y=height(x,z),X=x-48,Z=z-48;
 if(h<.15||inRiver(x,z)||h>.82)continue;
 if(i<2100&&rng()<.56){const H=.9+rng()*2.2,R=H*(.20+rng()*.12);limb(trunks,[X,y,Z],[X+.06,y+H*.8,Z],H*.055,H*.024,7);
  for(let j=0;j<4;j++){let a=j*2.4+rng(),d=R*.55;let p=[X+Math.cos(a)*d,y+H*(.60+j*.085),Z+Math.sin(a)*d];if(j<3)limb(trunks,[X,y+H*.42,Z],p,H*.025,H*.009,6);part(leaf[j%3],sphere,p,[R*.85,R*.69,R*.82],[0,a,0])}
 }else if(i<3400&&rng()<.18){let r=.10+rng()*.38;part(rocks,new T.IcosahedronGeometry(1,1),[X,y+r*.2,Z],[r,r*.64,r*.8],[rng(),rng()*6,rng()])}
 else if(i>=3400){let r=.06+rng()*.09;part(grassBlades,cone,[X,y+r*.9,Z],[r*.24,r*2,r*.24],[.15,rng()*6,.15])}
}
scene.add(joined(trunks,mat('Bark','#564537')));['#365d35','#4b7040','#647c43'].forEach((c,i)=>scene.add(joined(leaf[i],mat('Canopy '+i,c))));
scene.add(joined(rocks,mat('Weathered rock','#777669')));scene.add(joined(grassBlades,mat('Meadow','#708549')));
// 50 identity-specific citizens: shaped anatomy, face, hair, layered woven clothes, jewelry.
const catalog=[];
const skinColors=['#9b6749','#b77e58','#d49c73','#80523c','#c48e65','#694633','#e0ad83'];
const fabricColors=['#76614b','#9c754b','#5a6150','#4b6362','#8a4c3d','#b39a73','#51483e','#837a55'];
const hairColors=['#28201d','#39291e','#473326','#211d1b','#694a2c'];
const eyeMat=mat('Eye white','#e4dace',.35), pupilMat=mat('Eyes','#302a23',.22), leather=mat('Leather','#493327'), ivory=mat('Bone beads','#d6c49d',.57);
function makePerson(id){
 const r=random(2027+id*8791),female=id>=25, H=.94+r()*.13, width=(female?.91:1.05)*(.92+r()*.15);
 const skin=skinColors[Math.floor(r()*skinColors.length)], fabric=fabricColors[id%fabricColors.length], hair=hairColors[Math.floor(r()*hairColors.length)];
 const group=new T.Group();const body=[],cloth=[],hairG=[],eyes=[],pupils=[],trim=[],orn=[];
 const e=(b,p,s,rot=[0,0,0])=>part(b,fineSphere,p,s,rot);
 // feet, calves, knees, thighs
 for(const sign of [-1,1]){
  let X=sign*.105*width;
  e(body,[X,.065,.045],[.068,.048,.125]);limb(body,[X,.11,0],[X,.42,0],.048,.065);
  e(body,[X,.43,0],[.064,.08,.063]);limb(body,[X,.43,0],[X*.86,.79,0],.064,.10);
  e(trim,[X,.045,.035],[.075,.026,.13]);
 }
 e(body,[0,.80,0],[.19*width,.15,.116]);e(body,[0,1.02,0],[.18*width,.26,.117]);e(body,[0,1.21,0],[.22*width,.18,.121]);
 limb(body,[0,1.26,0],[0,1.40,0],.075,.065);
 const waist=.17*width;
 if(female){part(cloth,new T.CylinderGeometry(waist,.25*width,.43,24,4,true),[0,.72,0]);e(cloth,[0,1.10,.012],[.203*width,.20,.133]);}
 else{part(cloth,new T.CylinderGeometry(waist,.22*width,.32,24,4,true),[0,.76,0]);part(cloth,new T.BoxGeometry(.14,.28,.025),[.02,.74,.137],[1,1,1],[.08,0,-.12]);}
 part(trim,new T.CylinderGeometry(waist*1.06,waist*1.06,.055,24,1,true),[0,.91,0]);
 for(let j=0;j<12;j++){let a=j*Math.PI/6;let x=Math.sin(a)*waist*1.08,z=Math.cos(a)*waist*.69; e(orn,[x,.91,z],[.013,.016,.013])}
 for(const s of [-1,1]){
  const shoulder=[s*.214*width,1.22,0],elbow=[s*.285*width,.99,.013],wrist=[s*.30*width,.76,.04];
  e(body,shoulder,[.074,.084,.072]);limb(body,shoulder,elbow,.073,.047);e(body,elbow,[.05,.053,.049]);limb(body,elbow,wrist,.047,.029);e(body,[wrist[0],.708,.045],[.043,.071,.028]);
  for(let f=0;f<4;f++)e(body,[wrist[0]+(f-1.5)*.014,.665+(f===3?.014:0),.052],[.009,.030,.010]);
  if(id%3===0)part(trim,new T.CylinderGeometry(.042,.042,.028,12,1,true),[wrist[0],.79,.037]);
 }
 const headW=.105*(.94+r()*.12),headY=1.51; e(body,[0,headY,0],[headW,.145,.101]);
 e(body,[0,1.443,.024],[headW*.78,.067,.076]);
 e(body,[0,1.49,.098],[.020,.035,.032]);e(body,[0,1.47,.109],[.027,.013,.025]);
 for(const s of [-1,1]){
  e(body,[s*headW,1.51,.002],[.026,.042,.017]);e(body,[s*.050,1.531,.085],[.034,.018,.019]);e(eyes,[s*.047,1.535,.103],[.025,.011,.009]);e(pupils,[s*.047,1.535,.111],[.011,.011,.004]);
  e(hairG,[s*.047,1.557,.095],[.033,.006,.007],[0,0,s*.10]);
  if(id%4===0)e(orn,[s*headW,1.48,.012],[.013,.018,.013]);
 }
 e(trim,[0,1.441,.091],[.035,.005,.008]);
 // Hair cap and individual locks. Each identity has different length and style.
 e(hairG,[0,1.598,-.015],[headW*1.05,.080,.105]);
 for(let j=0;j<15;j++){let a=j*Math.PI*2/15;let side=Math.abs(Math.sin(a));let y=1.57-(female?.08:.025)*side;let x=Math.sin(a)*headW*.91,z=Math.cos(a)*.08-.022;if(z>.045)continue;e(hairG,[x,y,z],[.033,female?.10:.049,.034],[.10,0,-x*2])}
 if(!female&&id%3===0){e(hairG,[0,1.438,.063],[.075,.035,.045]);}
 if(female&&id%2===0)e(hairG,[0,1.57,-.105],[.068,.13,.067]);
 if(id%2===0){for(let j=0;j<11;j++){let a=(j/10-.5)*Math.PI; e(orn,[Math.sin(a)*.09,1.29-.035*Math.cos(a),Math.cos(a)*.105],[.011,.013,.010])}}
 // Merge by material, not by disconnected draw calls.
 for(const [b,m] of [[body,mat('Skin '+id,skin,.72)],[cloth,mat('Woven fiber '+id,fabric,.93)],[hairG,mat('Hair '+id,hair,.91)],[eyes,eyeMat],[pupils,pupilMat],[trim,leather],[orn,ivory]])if(b.length)group.add(joined(b,m));
 group.children.forEach(m=>{m.geometry.scale(H,H,H)});catalog.push({id,sex:female?'F':'M',height:H*1.7,skin,fabric,hair});return group;
}
const prototypes=Array.from({length:50},(_,i)=>makePerson(i));
for(let i=0;i<500;i++){const g=prototypes[i%50].clone(true);g.name='citizen_'+i;g.position.set(0,-1000,0);g.scale.setScalar(.001);scene.add(g)}
// Timber and reed huts: real roof rafters, walls, entrance and ground platform.
const hut=new T.Group(), logs=[],reeds=[],floor=[];
part(floor,box,[0,.035,0],[1.7,.07,1.7]);
for(let i=0;i<15;i++){let x=-.76+i*.108;limb(logs,[x,.06,-.76],[x,1.01,-.76],.065,.055,7);for(const s of [-1,1])limb(logs,[s*.76,.06,x],[s*.76,1.01,x],.065,.055,7);if(Math.abs(x)>.30)limb(logs,[x,.06,.76],[x,1.01,.76],.065,.055,7)}
for(let i=0;i<25;i++){let a=i*2*Math.PI/25;limb(logs,[Math.cos(a)*1.12,.95,Math.sin(a)*1.12],[0,1.90,0],.04,.025,6)}
part(reeds,new T.ConeGeometry(1.18,1.07,36,5,true),[0,1.47,0]);
hut.add(joined(logs,mat('Timber','#69503a')),joined(reeds,mat('Thatch','#a18954')),joined(floor,mat('Floor','#514a39')));
for(let i=0;i<500;i++){const g=hut.clone(true);g.name='house_'+i;g.position.set(0,-1000,0);g.scale.setScalar(.001);scene.add(g)}
const exporter=new GLTFExporter();
async function exportGlb(obj,file){const data=await exporter.parseAsync(obj,{binary:true,trs:true,onlyVisible:false});await fs.writeFile(file,Buffer.from(data))}
await exportGlb(scene,path.join(output,'civilis-world.glb'));
await fs.writeFile(path.join(output,'citizens.json'),JSON.stringify(catalog,null,2));
if(process.env.EXPORT_CITIZENS==='1'){const dir=path.join(output,'citizens');await fs.mkdir(dir,{recursive:true});for(let i=0;i<50;i++){const g=prototypes[i];g.name='founder_'+i;await exportGlb(g,path.join(dir,'founder-'+String(i+1).padStart(2,'0')+'.glb'))}}
console.log('Generated native world and '+catalog.length+' unique founder designs');
