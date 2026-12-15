import * as T from './vendor/three.module.js';
import {rng} from './geography.js';
// Original parameterized character sculpt. All founder IDs have persistent independent design seeds.
const skinPalette=['#a16e4d','#bb855e','#d1a078','#85583c','#c39069','#704a36','#deb08b','#ae7755'];
const clothPalette=['#72634a','#9b7850','#55614d','#4b6260','#8b5944','#b39c72','#5a4940','#827855'];
const hairPalette=['#211b17','#352820','#433326','#251d19','#574030'];
const sphere=new T.SphereGeometry(1,20,16), smallSphere=new T.SphereGeometry(1,12,10);
const materialCache=new Map();
function mat(c,rough=.86,metal=0){const k=c+rough+metal;if(!materialCache.has(k))materialCache.set(k,new T.MeshStandardMaterial({color:c,roughness:rough,metalness:metal}));return materialCache.get(k)}
function ell(parent,m,p,s,small=false){const o=new T.Mesh(small?smallSphere:sphere,m);o.position.set(...p);o.scale.set(...s);o.castShadow=true;parent.add(o);return o}
function tube(parent,m,a,b,r1,r2){const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A);const o=new T.Mesh(new T.CylinderGeometry(r2,r1,v.length(),14,1),m);o.position.copy(A.add(B).multiplyScalar(.5));o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());o.castShadow=true;parent.add(o);return o}
function group(parent,x,y,z){const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g}
function cloth(parent,m,profile,depth=1){const geo=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),32);const o=new T.Mesh(geo,m);o.scale.z=depth;o.castShadow=true;parent.add(o);return o}
const eye=mat('#e3d7c2',.43),iris=mat('#352920',.25),lip=mat('#704735',.8),leather=mat('#483628'),bone=mat('#d4c09b',.62);
export function design(id,sex){const r=rng(18091+id*9721);return {id,sex,height:.93+r()*.15,build:(sex==='F'?.90:1.04)*(.91+r()*.17),skin:skinPalette[Math.floor(r()*skinPalette.length)],fabric:clothPalette[id%clothPalette.length],hair:hairPalette[Math.floor(r()*hairPalette.length)],style:id%7,face:.94+r()*.13}}
export function createCitizen(id,sex){const d=design(id,sex),root=new T.Group();root.name='citizen_'+id;root.userData.citizenId=id;
 const body=group(root,0,0,0),skin=mat(d.skin,.72),fabric=mat(d.fabric,.97),hair=mat(d.hair,.92),w=d.build;
 // Anatomical silhouette, sculpted neck and facial volumes.
 ell(body,skin,[0,.82,0],[.18*w,.145,.12]);ell(body,skin,[0,1.045,0],[.17*w,.25,.115]);ell(body,skin,[0,1.22,0],[.225*w,.15,.125]);
 tube(body,skin,[0,1.26,0],[0,1.42,0],.072,.066);
 cloth(body,fabric,[[.23*w,.57],[.22*w,.67],[.19*w,.83],[.17*w,.92]],.72);
 if(sex==='F')cloth(body,fabric,[[.17*w,.91],[.18*w,1.06],[.20*w,1.19],[.17*w,1.27]],.68);
 else {let sash=ell(body,fabric,[-.08,1.12,.10],[.055,.235,.037]);sash.rotation.z=-.49}
 cloth(body,leather,[[.181*w,.88],[.181*w,.93]],.77);
 for(let i=0;i<9;i++){let a=(i/8-.5)*2.5;ell(body,bone,[Math.sin(a)*.17*w,.905,Math.cos(a)*.132],[.012,.014,.010],true)}
 const head=group(body,0,1.50,0),fw=.104*d.face;
 ell(head,skin,[0,.025,0],[fw,.143,.104]);ell(head,skin,[0,-.063,.025],[fw*.78,.064,.075]);
 ell(head,skin,[0,-.010,.104],[.019,.034,.030]);ell(head,skin,[0,-.035,.111],[.027,.012,.018]);
 ell(head,lip,[0,-.062,.094],[.035,.008,.007],true);
 for(const s of [-1,1]){ell(head,skin,[s*fw,.009,0],[.024,.040,.020]);ell(head,skin,[s*.047,.038,.086],[.033,.017,.018]);ell(head,eye,[s*.047,.038,.102],[.023,.010,.007],true);ell(head,iris,[s*.047,.038,.108],[.010,.010,.004],true);ell(head,hair,[s*.047,.059,.094],[.031,.006,.007],true).rotation.z=s*.10;if(id%3===0)ell(head,bone,[s*fw,-.023,.004],[.013,.019,.013],true)}
 ell(head,hair,[0,.103,-.019],[fw*1.05,.079,.106]);for(let j=0;j<13;j++){let a=j*Math.PI*2/13;let z=Math.cos(a)*.08-.023;if(z>.047)continue;let x=Math.sin(a)*fw*.88;ell(head,hair,[x,.072-(sex==='F'?.04:.01),z],[.030,sex==='F'?.105:.050,.034],true)}
 if(sex==='F'&&d.style%2===0)ell(head,hair,[0,.035,-.105],[.062,.137,.065]);
 if(sex==='M'&&d.style%3===0)ell(head,hair,[0,-.067,.052],[.075,.032,.042]);
 const arms=[],legs=[];
 for(const s of [-1,1]){
  const arm=group(body,s*.22*w,1.23,0);arms.push(arm);ell(arm,skin,[0,-.018,0],[.073,.083,.072]);tube(arm,skin,[0,-.02,0],[s*.05,-.235,0],.072,.047);const fore=group(arm,s*.05,-.235,0);ell(fore,skin,[0,0,0],[.048,.050,.047]);tube(fore,skin,[0,0,0],[s*.015,-.215,.015],.047,.029);ell(fore,skin,[s*.015,-.26,.019],[.038,.067,.027]);for(let f=0;f<4;f++)ell(fore,skin,[s*.015+(f-1.5)*.014,-.30,.024],[.009,.028,.010],true);if(id%3===1)cloth(fore,leather,[[.042,-.19],[.042,-.16]]);arm.rotation.z=s*.12;
  const leg=group(body,s*.105*w,.79,0);legs.push(leg);tube(leg,skin,[0,0,0],[0,-.35,0],.097,.061);ell(leg,skin,[0,-.35,0],[.063,.078,.060]);const calf=group(leg,0,-.35,0);tube(calf,skin,[0,0,0],[0,-.35,0],.061,.040);ell(calf,skin,[0,-.365,.040],[.065,.048,.116]);ell(calf,leather,[0,-.405,.036],[.071,.018,.12],true);
 }
 if(id%2===0){for(let j=0;j<10;j++){let a=(j/9-.5)*Math.PI;ell(body,bone,[Math.sin(a)*.095,1.29-.032*Math.cos(a),Math.cos(a)*.105],[.010,.014,.010],true)}}
 root.scale.setScalar(d.height);return {root,body,head,arms,legs,design:d};
}
export function animateCitizen(rig,action,moving,t,age){const gait=moving?Math.sin(t*8+rig.design.id*.8):0;rig.body.position.y=moving?Math.abs(gait)*.035:Math.sin(t*1.8+rig.design.id)*.006;rig.root.scale.setScalar(rig.design.height*(age<12?.62+Math.max(0,age)*.028:1));
 rig.body.rotation.x=action==='gather'||action==='farm'?.22:action==='rest'?.06:0;rig.head.rotation.y=(action==='socialize'||action==='speak')?Math.sin(t*2)*.20:0;
 for(let i=0;i<2;i++){let s=i===0?-1:1;rig.legs[i].rotation.x=gait*s*.49;rig.arms[i].rotation.x=-gait*s*.40+(action==='gather'||action==='build'||action==='farm'?-.44+Math.sin(t*5+i)*.22:action==='eat'||action==='drink'?-.65:0)}
}
