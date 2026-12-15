import * as T from './vendor/three.module.js';
import {makeEnvironment} from './environment.js';
import {createCitizen,animateCitizen,design} from './citizens.js';
import {height,surface,clamp,land} from './geography.js';
const $=id=>document.getElementById(id), canvas=$('world');
const bridge=window.NativeWorld;
function report(message){$('error').hidden=false;$('error').textContent=String(message).slice(0,200);bridge?.status?.(String(message).slice(0,200))}
window.addEventListener('error',e=>report(e.message));window.addEventListener('unhandledrejection',e=>report(e.reason));
// Android WebView compatibility presentation: render offscreen and copy actual pixels
// to a visible Canvas2D surface, bypassing direct WebGL layer composition.
let presentation=bridge?'Compatible':'Direct',renderer,display2d=null;
const glCanvas=document.createElement('canvas'),outputCanvas=document.createElement('canvas');
outputCanvas.id='compatible-output';outputCanvas.setAttribute('aria-hidden','true');canvas.before(outputCanvas);
let pixelData=null,rgba=null,lastPresent=0,visiblePixels=0,probeColors=0,probeReady=false;
try{
 renderer=new T.WebGLRenderer({canvas:glCanvas,antialias:false,powerPreference:'high-performance',alpha:false,preserveDrawingBuffer:true});
 display2d=outputCanvas.getContext('2d',{alpha:false,willReadFrequently:true});
 // A single presentation surface is always visible. The input canvas is separate.
 if(!display2d)throw Error('Canvas2D unavailable');
}catch(e){report('3D graphics unavailable: '+e.message);throw e}
const gl=renderer.getContext();
function present(now,force=false){
 if(!force&&now-lastPresent<(presentation==='Compatible'?83:33))return false;
 lastPresent=now;
 const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
 if(w<2||h<2)return false;
 if(outputCanvas.width!==w||outputCanvas.height!==h){outputCanvas.width=w;outputCanvas.height=h;pixelData=null}
 // Read actual framebuffer pixels in compatibility mode, not an empty composited WebGL element.
 if(presentation==='Compatible'||!probeReady||force){
  if(!rgba||rgba.length!==w*h*4){rgba=new Uint8Array(w*h*4);pixelData=display2d.createImageData(w,h)}
  if(!pixelData)pixelData=display2d.createImageData(w,h);
  gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
  const colors=new Set();let opaque=0;
  for(let yy=0;yy<h;yy+=Math.max(1,Math.floor(h/16)))for(let xx=0;xx<w;xx+=Math.max(1,Math.floor(w/16))){
   const i=(yy*w+xx)*4;colors.add((rgba[i]>>4)*256+(rgba[i+1]>>4)*16+(rgba[i+2]>>4));if(rgba[i+3]>200)opaque++;
  }
  probeColors=colors.size;visiblePixels=opaque;probeReady=colors.size>=4&&opaque>=20;
  if(presentation==='Compatible'){
   for(let y=0;y<h;y++)pixelData.data.set(rgba.subarray((h-1-y)*w*4,(h-y)*w*4),y*w*4);
   display2d.putImageData(pixelData,0,0);
  }else display2d.drawImage(glCanvas,0,0,w,h);
 }else display2d.drawImage(glCanvas,0,0,w,h);
 return true;
}
function setPresentation(p){if(!['Compatible','Direct'].includes(p))return;presentation=p;renderer.shadowMap.enabled=quality!=='Low'&&presentation!=='Compatible';probeReady=false;resize();$('display-mode').textContent=p;lastPresent=0}

renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.03;renderer.shadowMap.enabled=!bridge;renderer.shadowMap.type=T.PCFSoftShadowMap;
const scene=new T.Scene(),env=makeEnvironment(scene);
const camera=new T.PerspectiveCamera(46,1,.045,600),target=new T.Vector3(-7,1,-5);
const agents=new Map(),state={day:0,weather:'clear',citizens:[],buildings:[]};
let mode='Orbit',quality='High',selected=-1,angle=.6,tilt=.91,distance=115,ready=false,paused=false,frames=0,fps=0,lastFps=performance.now(),last=performance.now(),renderErrors=0;
const proxyBody=new T.CapsuleGeometry(.15,.72,3,8),proxyHead=new T.SphereGeometry(.13,10,8),proxySkin=new T.MeshStandardMaterial({color:'#b58b67',roughness:.85});
const proxyMats=new Map();
const circle=new T.Mesh(new T.RingGeometry(.45,.52,40),new T.MeshBasicMaterial({color:'#e5eea9',side:T.DoubleSide,transparent:true,opacity:.9,depthWrite:false}));circle.rotation.x=-Math.PI/2;circle.visible=false;scene.add(circle);
function add(p){
 const d=design(p.id,p.sex),root=new T.Group(),proxy=new T.Group();root.name='entity_'+p.id;root.userData.citizenId=p.id;
 let m=proxyMats.get(d.fabric);if(!m){m=new T.MeshStandardMaterial({color:d.fabric,roughness:.92});proxyMats.set(d.fabric,m)}
 let b=new T.Mesh(proxyBody,m);b.position.y=.63;proxy.add(b);let h=new T.Mesh(proxyHead,proxySkin);h.position.y=1.22;proxy.add(h);proxy.scale.setScalar(p.age<12?.65:1);root.add(proxy);
 root.position.set(p.x-48,surface(p.x,p.z),p.z-48);scene.add(root);
 const label=document.createElement('div');label.className='tag';$('labels').append(label);
 const obj={root,proxy,rig:null,p,label,goal:root.position.clone(),moving:false,heading:0};agents.set(p.id,obj);return obj;
}
function remove(id,a){scene.remove(a.root);a.label.remove();if(a.rig){a.rig.root.traverse(o=>{if(o.isMesh&&o.geometry&&o.geometry!==proxyBody&&o.geometry!==proxyHead&&o.geometry.type!=='SphereGeometry')o.geometry.dispose()})}agents.delete(id)}
function choose(id,notify=false){if(!agents.has(id))return;selected=id;if(notify)bridge?.selected?.(id);refreshSelection()}
function refreshSelection(){let a=agents.get(selected);$('selection').hidden=!a;circle.visible=!!a;if(!a)return;const p=a.p;$('name').textContent=p.name+' · #'+String(p.id+1).padStart(3,'0');$('action').textContent=(p.activity?.status||p.action||'observe')+' · '+(p.activity?.source||'Awaiting AI');$('position').textContent='Grid '+p.x+', '+p.z+' · Health '+Math.round(p.health)+'%';}
function receive(data,cameraMode='Orbit',selectedId=-1,level='High'){
 if(!data||!Array.isArray(data.citizens))return;
 state.day=data.day||0;state.weather=data.weather||'clear';state.citizens=data.citizens;state.buildings=data.buildings||[];
 const ids=new Set();for(const p of state.citizens){if(!Number.isInteger(p.id)||!land(p.x,p.z))continue;ids.add(p.id);let a=agents.get(p.id)||add(p);a.p=p;const x=p.x-48+(p.id%5-2)*.12,z=p.z-48+(Math.floor(p.id/5)%5-2)*.12;
  if(Math.abs(a.goal.x-x)+Math.abs(a.goal.z-z)>.03){a.heading=Math.atan2(x-a.goal.x,z-a.goal.z)}
  a.goal.set(x,surface(x+48,z+48),z);
 }
 for(const [id,a] of agents)if(!ids.has(id))remove(id,a);
 if(agents.has(selectedId))selected=selectedId;else if(!agents.has(selected))selected=agents.keys().next().value??-1;
 env.updateBuildings(state.buildings);
 if(cameraMode!==mode)setMode(cameraMode);
 if(quality!==level){quality=level;resize();renderer.shadowMap.enabled=quality!=='Low'&&presentation!=='Compatible';env.sun.shadow.mapSize.set(quality==='Ultra'?2048:1024,quality==='Ultra'?2048:1024);env.sun.shadow.map?.dispose();env.sun.shadow.map=null}
 refreshSelection();
}
function setMode(m){if(!['Orbit','Aerial','Ground','Citizen'].includes(m))return;mode=m;$('mode').textContent=m.toUpperCase();distance=m==='Aerial'?130:m==='Ground'?7:m==='Citizen'?3.5:115;tilt=m==='Aerial'?1.44:m==='Ground'?.27:m==='Citizen'?.35:.91;if(m==='Orbit'||m==='Aerial')target.set(0,1,0);else{const a=agents.get(selected);if(a)target.copy(a.root.position).add(new T.Vector3(0,1,0))}}
function resize(){const b=document.getElementById('viewport').getBoundingClientRect();const w=Math.max(1,Math.round(b.width)),h=Math.max(1,Math.round(b.height));const cap=presentation==='Compatible'?Math.min(1,540/w,850/h):Math.min(1.5,window.devicePixelRatio||1);renderer.setPixelRatio(Math.min(cap,quality==='Low'?.8:quality==='Ultra'?1.5:1.25));renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();probeReady=false}
new ResizeObserver(resize).observe(document.getElementById('viewport'));window.addEventListener('resize',resize);resize();$('display-mode').textContent=presentation;$('display-mode').addEventListener('click',()=>setPresentation(presentation==='Compatible'?'Direct':'Compatible'));
function safeCamera(dt){
 const a=agents.get(selected);
 if((mode==='Citizen'||mode==='Ground')&&a){const p=a.root.position.clone();p.y+=mode==='Citizen'?1.02:.83;target.lerp(p,1-Math.exp(-dt*9))}
 const x=target.x+distance*Math.cos(tilt)*Math.sin(angle),z=target.z+distance*Math.cos(tilt)*Math.cos(angle);
 let y=target.y+distance*Math.sin(tilt);
 // Sample along the complete viewing segment. Never place the eye below land or sea.
 for(let i=1;i<=32;i++){let f=i/32,gx=target.x+(x-target.x)*f,gz=target.z+(z-target.z)*f;let floor=surface(gx+48,gz+48)+.24;y=Math.max(y,target.y+(floor-target.y)/f)}
 camera.position.set(x,y,z);camera.lookAt(target);camera.updateMatrixWorld();
}
const p2=new T.Vector3(),ray=new T.Raycaster(),pointer=new T.Vector2();
const touches=new Map();let moved=false,lastPinch=0,down=null;
function pinch(){const a=[...touches.values()];return a.length===2?Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y):0}
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(touches.size===1){down={x:e.clientX,y:e.clientY};moved=false}lastPinch=pinch()});
canvas.addEventListener('pointermove',e=>{const p=touches.get(e.pointerId);if(!p)return;let dx=e.clientX-p.x,dy=e.clientY-p.y;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(touches.size===2){let d=pinch();if(lastPinch>0&&d>0)distance=clamp(distance*lastPinch/d,2.4,220);lastPinch=d;moved=true}else{if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>5)moved=true;angle-=dx*.006;tilt=clamp(tilt+dy*.005,.22,1.49)}});
function pick(e){const b=canvas.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;let best=null,dist=34;for(const [id,a] of agents){p2.copy(a.root.position);p2.y+=.9;p2.project(camera);if(p2.z<-1||p2.z>1)continue;const d=Math.hypot((p2.x*.5+.5)*b.width-x,(-p2.y*.5+.5)*b.height-y);if(d<dist){dist=d;best=id}}if(best!==null)choose(best,true)}
canvas.addEventListener('pointerup',e=>{if(!moved&&touches.size===1)pick(e);touches.delete(e.pointerId);lastPinch=pinch()});canvas.addEventListener('pointercancel',e=>touches.delete(e.pointerId));canvas.addEventListener('wheel',e=>{e.preventDefault();distance=clamp(distance*Math.exp(e.deltaY*.001),2.4,220)},{passive:false});
function frame(now){
 requestAnimationFrame(frame);if(paused)return;if(presentation==='Compatible'&&ready&&now-lastPresent<83)return;
 const dt=Math.min(.08,Math.max(.001,(now-last)/1000));last=now;const t=now/1000;
 safeCamera(dt);env.update(t,state.weather,presentation==='Compatible'?'Low':quality);
 // Limit costly articulated meshes to the nearest visible citizens. All others retain real positions and IDs.
 const close=[...agents.values()].map(a=>[a,a.root.position.distanceToSquared(camera.position)]).sort((a,b)=>a[1]-b[1]);const limit=quality==='Low'?3:quality==='Ultra'?14:8;const detailed=new Set(close.filter(([a,d])=>d<190||a.p.id===selected&&mode==='Citizen').slice(0,limit).map(([a])=>a));
 if(mode==='Citizen'&&agents.has(selected))detailed.add(agents.get(selected));
 for(const [id,a] of agents){const delta=a.goal.clone().sub(a.root.position);a.moving=delta.lengthSq()>.003;a.root.position.lerp(a.goal,1-Math.exp(-dt*6));a.root.position.y=surface(a.root.position.x+48,a.root.position.z+48);let turn=Math.atan2(Math.sin(a.heading-a.root.rotation.y),Math.cos(a.heading-a.root.rotation.y));a.root.rotation.y+=turn*Math.min(1,dt*10);
  const detail=detailed.has(a);
  if(detail&&!a.rig){a.rig=createCitizen(id,a.p.sex);a.root.add(a.rig.root)}
  if(a.rig){a.rig.root.visible=detail;if(detail)animateCitizen(a.rig,a.p.action,a.moving,t,a.p.age)}
  a.proxy.visible=!detail;a.proxy.scale.setScalar(a.p.age<12?.65:1);
  const show=(id===selected||mode==='Ground'&&a.root.position.distanceToSquared(camera.position)<90);
  a.label.hidden=!show;if(show){p2.copy(a.root.position);p2.y+=a.p.age<12?1.3:1.9;p2.project(camera);a.label.hidden=p2.z>1||p2.z<-1||Math.abs(p2.x)>1.05||Math.abs(p2.y)>1.05;a.label.style.left=((p2.x*.5+.5)*canvas.clientWidth)+'px';a.label.style.top=((-p2.y*.5+.5)*canvas.clientHeight)+'px';a.label.textContent=a.p.name+' · '+a.p.action;a.label.classList.toggle('selected',id===selected)}
 }
 const focused=agents.get(selected);if(focused){circle.position.copy(focused.root.position);circle.position.y+=.06}
 try{renderer.render(scene,camera);present(now,!ready)}catch(e){renderErrors++;report('Rendering failure: '+e.message);paused=true;return}
 if(!ready&&probeReady){ready=true;$('loading').hidden=true;bridge?.status?.('Three.js renderer ready')}else if(!ready&&now>15000){$('loading').textContent='Graphics buffer is blank. Try the display switch or reopen World.'}
 frames++;if(now-lastFps>1000){fps=Math.round(frames*1000/(now-lastFps));frames=0;lastFps=now;$('fps').textContent=fps+' FPS'}
}
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();paused=true;report('Graphics context lost. Reopen the world tab.')});
window.Civilis={receive,select:choose,setMode,pause(v){paused=v;last=performance.now()},setPresentation,debug(){return {ready,mode,selected,agents:agents.size,renderErrors,fps,presentation,probeReady,probeColors,visiblePixels,buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],camera:camera.position.toArray(),cameraClearance:camera.position.y-surface(camera.position.x+48,camera.position.z+48),target:target.toArray(),terrain:env.terrain.geometry.attributes.position.count,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,founders:Array.from({length:50},(_,i)=>design(i,i<25?'M':'F'))}}};
if(window.pendingCivilis){receive(...window.pendingCivilis);delete window.pendingCivilis}
requestAnimationFrame(frame);
