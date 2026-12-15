import * as T from './vendor/three.module.js';
import {elevation,height,surface,river,riverX,clamp,rng} from './geography.js';
const r=rng(142);
function texture(kind,size=256){
 const data=new Uint8Array(size*size*4), rand=rng(kind==='ground'?12:25);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){let i=(y*size+x)*4;let n=rand(),v=kind==='ground'?Math.round(175+48*n+21*Math.sin(x*.43)*Math.sin(y*.41)):Math.round(130+75*n+23*Math.sin(x*2.1));data[i]=data[i+1]=data[i+2]=clamp(v,0,255);data[i+3]=255}
 const t=new T.DataTexture(data,size,size);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(kind==='ground'?60:3,kind==='ground'?60:3);t.colorSpace=T.SRGBColorSpace;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
}
const groundTex=texture('ground'),barkTex=texture('bark');
const material=(color,roughness=.91,extra={})=>new T.MeshStandardMaterial({color,roughness,...extra});
export function makeEnvironment(scene){
 scene.background=new T.Color('#a2c5ce');scene.fog=new T.FogExp2('#a2c5ce',.0055);
 const hemi=new T.HemisphereLight('#dbedf5','#494e38',2.1);scene.add(hemi);
 const sun=new T.DirectionalLight('#fff0d5',3.1);sun.position.set(-32,58,34);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-55;sun.shadow.camera.right=55;sun.shadow.camera.top=55;sun.shadow.camera.bottom=-55;sun.shadow.camera.near=1;sun.shadow.camera.far=150;sun.shadow.normalBias=.045;sun.shadow.bias=-.00015;scene.add(sun,sun.target);
 const ground=new T.PlaneGeometry(96,96,384,384);ground.rotateX(-Math.PI/2);
 const a=ground.attributes.position,colors=[];const beach=new T.Color('#c4ae83'),meadow=new T.Color('#7a9259'),woods=new T.Color('#3e6743'),cliff=new T.Color('#817f6c'),silt=new T.Color('#817557');
 for(let i=0;i<a.count;i++){let x=a.getX(i)+48,z=a.getZ(i)+48,h=elevation(x,z);a.setY(i,height(x,z));let c=beach.clone().lerp(meadow,clamp((h-.035)/.19)).lerp(woods,clamp((h-.19)/.51)*.70).lerp(cliff,clamp((h-.69)/.21));if(river(x,z))c.lerp(silt,.58);c.multiplyScalar(.91+.07*Math.sin(x*1.24)*Math.cos(z*.95)+.065*Math.sin((x+z)*3.2));colors.push(c.r,c.g,c.b)}
 ground.setAttribute('color',new T.Float32BufferAttribute(colors,3));ground.computeVertexNormals();
 const terrain=new T.Mesh(ground,new T.MeshStandardMaterial({vertexColors:true,map:groundTex,roughness:.98,side:T.DoubleSide}));terrain.name='terrain';terrain.receiveShadow=true;scene.add(terrain);
 // Water surface with world-space ripple normals, coastal color gradients and moving glints.
 const uniforms={time:{value:0},rain:{value:0},isRiver:{value:0}};
 const waterMaterial=new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexShader:`
 varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}
 `,fragmentShader:`
 precision highp float;uniform float time;uniform float rain;uniform float isRiver;varying vec3 w;
 float island(vec2 p,vec2 c,vec2 s){return 1.-length((p-c)/s);}
 float coast(vec2 p){return max(max(island(p,vec2(33.,39.),vec2(28.,34.)),island(p,vec2(77.,24.),vec2(14.,18.))),max(island(p,vec2(73.,73.),vec2(18.,15.)),island(p,vec2(22.,79.),vec2(12.,10.))))+.065*sin(p.x*.31)*cos(p.y*.26)+.035*sin((p.x+p.y)*.63);}
 void main(){vec2 p=w.xz;float h=coast(p+48.);float shallow=smoothstep(-.24,.03,h);float a=sin(p.x*2.4+p.y*.78+time*1.3),b=cos(p.y*3.3-p.x*.66-time*.9);float c=sin((p.x+p.y)*5.9+time*2.);vec3 normal=normalize(vec3(a*.12+c*.035,1.,b*.13));vec3 eye=normalize(cameraPosition-w);float f=pow(1.-max(dot(normal,eye),0.),3.);vec3 color=mix(vec3(.035,.20,.27),vec3(.13,.46,.42),shallow);color=mix(color,vec3(.18,.43,.38),isRiver);float spec=pow(max(dot(reflect(-normalize(vec3(-.4,.8,.45)),normal),eye),0.),45.);float foam=(1.-smoothstep(.015,.065,abs(h+.012)))*smoothstep(.25,.85,a*.5+b*.5+.3);color=mix(color,vec3(.54,.74,.77),f*.48);color+=spec*.48+foam*.16*(1.-isRiver);color+=.018*a*b; color=mix(color,color*.70,rain*.55);float fog=1.-exp(-length(cameraPosition-w)*.005);color=mix(color,vec3(.45,.62,.66),fog*.45);gl_FragColor=vec4(color,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`});
 const ocean=new T.Mesh(new T.PlaneGeometry(360,360),waterMaterial);ocean.rotation.x=-Math.PI/2;ocean.position.y=-.08;scene.add(ocean);
 const rv=[],ri=[];for(let i=0;i<=384;i++){let z=8+i*64/384,x=riverX(z),w=1.28+.13*Math.sin(z*.61);rv.push(x-48-w,.30,z-48,x-48+w,.30,z-48);if(i<384){let k=i*2;ri.push(k,k+2,k+1,k+1,k+2,k+3)}}
 const rg=new T.BufferGeometry();rg.setAttribute('position',new T.Float32BufferAttribute(rv,3));rg.setIndex(ri);rg.computeVertexNormals();let rm=waterMaterial.clone();rm.uniforms.isRiver.value=1;const stream=new T.Mesh(rg,rm);scene.add(stream);
 // Instanced vegetation: irregular crowns, branch taper, bark grain, ground cover.
 const dummy=new T.Object3D(),q=new T.Quaternion(),axis=new T.Vector3(0,1,0);
 const instances={trunks:[],branches:[],leaves:[],stones:[],grass:[]};
 function place(list,p,s,rot=[0,0,0],color=null){list.push({p,s,rot,color})}
 const palette=['#395d37','#517341','#65804a','#48693f','#779053'];
 for(let i=0;i<8500;i++){let x=r()*95,z=r()*95,h=elevation(x,z),y=height(x,z);if(h<.14||h>.81||river(x,z))continue;let X=x-48,Z=z-48;
  if(i<2000&&r()<.60){let H=1.0+r()*2.2,R=H*(.20+r()*.11);place(instances.trunks,[X,y+H*.37,Z],[H*.062,H*.74,H*.062],[0,r()*6,0]);
   for(let j=0;j<5;j++){let a=j*2.399+r(),dx=Math.cos(a)*R*.62,dz=Math.sin(a)*R*.62;place(instances.leaves,[X+dx,y+H*(.65+j*.073),Z+dz],[R*(.70+r()*.22),R*(.57+r()*.20),R*(.68+r()*.22)],[r()*.4,a,r()*.25],palette[(i+j)%palette.length]);if(j<3){let A=new T.Vector3(X,y+H*.39,Z),B=new T.Vector3(X+dx,y+H*.74,Z+dz),v=B.clone().sub(A);q.setFromUnitVectors(axis,v.clone().normalize());instances.branches.push({p:A.add(B).multiplyScalar(.5).toArray(),s:[H*.028,v.length(),H*.028],q:q.clone()})}}
  }else if(i<3600&&r()<.22){let d=.09+r()*.37;place(instances.stones,[X,y+d*.17,Z],[d,d*.65,d*.83],[r(),r()*6,r()],['#777969','#8a8574','#686d63'][i%3])}
  else if(i>=3600){let d=.07+r()*.14;for(let k=0;k<3;k++)place(instances.grass,[X+(k-1)*.055,y+d*.45,Z],[.025,d,.025],[r()*.6,r()*6,r()*.5],palette[i%5])}
 }
 const bark=material('#6d5840',.95,{map:barkTex}),leaf=material('#ffffff',.96),stone=material('#ffffff',.94),blade=material('#ffffff',.95);
 function batch(name,geometry,mat,list,shadow=true){const obj=new T.InstancedMesh(geometry,mat,list.length);obj.name=name;list.forEach((d,i)=>{dummy.position.set(...d.p);dummy.scale.set(...d.s);if(d.q)dummy.quaternion.copy(d.q);else dummy.rotation.set(...d.rot);dummy.updateMatrix();obj.setMatrixAt(i,dummy.matrix);if(d.color)obj.setColorAt(i,new T.Color(d.color))});obj.castShadow=shadow;obj.receiveShadow=true;scene.add(obj);return obj}
 batch('trunks',new T.CylinderGeometry(.52,1,1,10),bark,instances.trunks);batch('branches',new T.CylinderGeometry(.45,1,1,7),bark,instances.branches);
 batch('canopy',new T.IcosahedronGeometry(1,2),leaf,instances.leaves);batch('rocks',new T.IcosahedronGeometry(1,1),stone,instances.stones);const grass=batch('meadow',new T.ConeGeometry(1,1,4),blade,instances.grass,false);
 const huts=new Map();
 function hut(id){const g=new T.Group();g.name='shelter_'+id;const wood=material('#795b3c',.97,{map:barkTex}),reed=material('#a98b50');const roof=new T.Mesh(new T.ConeGeometry(1.15,1.1,28,3),reed);roof.position.y=1.45;roof.castShadow=true;roof.receiveShadow=true;g.add(roof);for(let i=0;i<12;i++){let a=i*Math.PI/6;if(i===0||i===1)continue;let log=new T.Mesh(new T.CylinderGeometry(.063,.08,1.05,8),wood);log.position.set(Math.sin(a)*.76,.53,Math.cos(a)*.76);log.castShadow=true;g.add(log)}let floor=new T.Mesh(new T.CylinderGeometry(.85,.87,.08,24),wood);floor.position.y=.035;floor.receiveShadow=true;g.add(floor);return g}
 function updateBuildings(buildings){let ids=new Set();for(const b of buildings){ids.add(b.id);let g=huts.get(b.id);if(!g){g=hut(b.id);huts.set(b.id,g);scene.add(g)}g.position.set(b.x-48,surface(b.x,b.z),b.z-48)}for(const [id,g] of huts)if(!ids.has(id)){scene.remove(g);huts.delete(id)}}
 function update(t,weather,quality){const wet=weather==='rain'||weather==='storm';uniforms.time.value=t;uniforms.rain.value=wet?1:0;rm.uniforms.time.value=t;rm.uniforms.rain.value=wet?1:0;sun.intensity=wet?1.6:3.1;hemi.intensity=wet?1.7:2.1;scene.fog.density=weather==='storm'?.014:wet?.009:.0055;grass.visible=quality!=='Low';sun.castShadow=quality!=='Low'}
 return {terrain,sun,update,updateBuildings};
}
