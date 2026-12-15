import {chromium} from 'playwright';
import http from 'node:http';import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';
const root=path.resolve('app/src/main/assets/studio');
const server=http.createServer(async(req,res)=>{try{let p=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!p.startsWith(root+path.sep))throw Error('invalid');let body=await fs.readFile(p);res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.html')?'text/html':'application/octet-stream');res.end(body)}catch(e){res.statusCode=404;res.end('Not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/index.html';
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-sandbox']});
 const page=await browser.newPage({viewport:{width:420,height:680},deviceScaleFactor:1});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))errors.push(m.text())});
 await page.addInitScript(()=>{window.NativeWorld={selected:id=>{window.selectedFromScene=id},status:message=>{window.lastNativeStatus=message}}});
 // Poll via DevTools evaluate, without Playwright's in-page eval. Keep app CSP unchanged.
 async function until(predicate,timeout=90000){
  const end=Date.now()+timeout;
  while(Date.now()<end){
   if(await page.evaluate(predicate))return;
   await new Promise(r=>setTimeout(r,250));
  }
  throw new Error('Timed out waiting for scene: '+JSON.stringify(await page.evaluate(()=>window.Civilis?.debug()||null)));
 }
 await page.goto(url);await until(()=>window.Civilis?.debug().ready);
 const fixture=JSON.parse(await fs.readFile('tests/world-fixture.json','utf8'));await fs.mkdir('dist/visual-tests',{recursive:true});
 await page.evaluate(f=>window.Civilis.receive(f,'Orbit',0,'High'),fixture);
 await until(()=>window.Civilis.debug().agents===50);
 assert.equal(fixture.day,0);assert.equal(fixture.citizens.length,50);
 async function assertPixels(){
   await until(()=>window.Civilis.debug().probeReady,30000);
   const sample=await page.evaluate(()=>{const c=document.getElementById('compatible-output'),ctx=c.getContext('2d'),d=ctx.getImageData(0,0,c.width,c.height).data,colors=new Set();for(let i=0;i<d.length;i+=Math.max(4,Math.floor(d.length/4000/4)*4))colors.add((d[i]>>4)*256+(d[i+1]>>4)*16+(d[i+2]>>4));const b=c.getBoundingClientRect(),v=document.getElementById('viewport').getBoundingClientRect();return {colors:colors.size,w:b.width,h:b.height,vw:v.width,vh:v.height}});
   assert.ok(sample.colors>=4,JSON.stringify(sample));assert.ok(Math.abs(sample.w-sample.vw)<1&&Math.abs(sample.h-sample.vh)<1,JSON.stringify(sample));
 }
 await assertPixels();
 async function verifyScreenshot(file){
   const png=await page.screenshot({path:file});
   const stats=await page.evaluate(async(base64)=>{const img=new Image();img.src='data:image/png;base64,'+base64;await img.decode();const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);const d=ctx.getImageData(Math.floor(c.width*.15),Math.floor(c.height*.15),Math.floor(c.width*.7),Math.floor(c.height*.55)).data;const colors=new Set();for(let i=0;i<d.length;i+=64)colors.add((d[i]>>4)*256+(d[i+1]>>4)*16+(d[i+2]>>4));return colors.size},png.toString('base64'));
   assert.ok(stats>=5,'Visible screenshot is blank: '+file+' colors='+stats);
 }
 for(const mode of ['Orbit','Aerial','Ground','Citizen']){
  await page.evaluate(m=>window.Civilis.setMode(m),mode);await page.waitForTimeout(1300);
  await assertPixels();const s=await page.evaluate(()=>window.Civilis.debug());assert.equal(s.mode,mode);assert.equal(s.agents,50);assert.equal(s.renderErrors,0);assert.ok(s.cameraClearance>.20,JSON.stringify(s));assert.ok(s.camera.every(Number.isFinite));assert.ok(s.camera[1]>s.target[1]);assert.ok(s.drawCalls>3);assert.ok(s.terrain>100000);
  await verifyScreenshot('dist/visual-tests/'+mode.toLowerCase()+'.png');console.log(mode,JSON.stringify({camera:s.camera,clearance:s.cameraClearance,drawCalls:s.drawCalls,triangles:s.triangles}));
 }
 await page.setViewportSize({width:393,height:420});await assertPixels();await page.evaluate(()=>window.Civilis.setPresentation('Direct'));await assertPixels();await verifyScreenshot('dist/visual-tests/direct.png');await page.evaluate(()=>window.Civilis.setPresentation('Compatible'));await assertPixels();const d=await page.evaluate(()=>window.Civilis.debug());assert.equal(d.founders.length,50);assert.equal(new Set(d.founders.map(x=>JSON.stringify(x))).size,50);
 await page.evaluate(()=>window.Civilis.select(25,true));assert.equal(await page.evaluate(()=>window.selectedFromScene),25);
 await page.evaluate(f=>window.Civilis.receive({...f,citizens:f.citizens.slice(0,49)},'Aerial',0,'Low'),fixture);await until(()=>window.Civilis.debug().agents===49);
 assert.deepEqual(errors,[]);console.log('Browser integration: Python state → Three.js → camera modes → selection → removal passed.');
}finally{await browser?.close();server.close()}
