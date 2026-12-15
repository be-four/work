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
 await page.goto(url);await page.waitForFunction(()=>window.Civilis?.debug().ready,{},{timeout:90000});
 const fixture=JSON.parse(await fs.readFile('tests/world-fixture.json','utf8'));await fs.mkdir('dist/visual-tests',{recursive:true});
 await page.evaluate(f=>window.Civilis.receive(f,'Orbit',0,'High'),fixture);
 await page.waitForFunction(()=>window.Civilis.debug().agents===50);
 for(const mode of ['Orbit','Aerial','Ground','Citizen']){
  await page.evaluate(m=>window.Civilis.setMode(m),mode);await page.waitForTimeout(1300);
  const s=await page.evaluate(()=>window.Civilis.debug());assert.equal(s.mode,mode);assert.equal(s.agents,50);assert.equal(s.renderErrors,0);assert.ok(s.cameraClearance>.20,JSON.stringify(s));assert.ok(s.camera.every(Number.isFinite));assert.ok(s.camera[1]>s.target[1]);assert.ok(s.drawCalls>3);assert.ok(s.terrain>100000);
  await page.screenshot({path:'dist/visual-tests/'+mode.toLowerCase()+'.png'});console.log(mode,JSON.stringify({camera:s.camera,clearance:s.cameraClearance,drawCalls:s.drawCalls,triangles:s.triangles}));
 }
 const d=await page.evaluate(()=>window.Civilis.debug());assert.equal(d.founders.length,50);assert.equal(new Set(d.founders.map(x=>JSON.stringify(x))).size,50);
 await page.evaluate(()=>window.Civilis.select(25,true));assert.equal(await page.evaluate(()=>window.selectedFromScene),25);
 await page.evaluate(f=>window.Civilis.receive({...f,citizens:f.citizens.slice(0,49)},'Aerial',0,'Low'),fixture);await page.waitForFunction(()=>window.Civilis.debug().agents===49);
 assert.deepEqual(errors,[]);console.log('Browser integration: Python state → Three.js → camera modes → selection → removal passed.');
}finally{await browser?.close();server.close()}
