import {test} from 'node:test';import assert from 'node:assert/strict';import http from 'node:http';import {spawn} from 'node:child_process';import {mkdtemp,rm,writeFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import path from 'node:path';import {FEATURES} from '../lib/management.mjs';
test('文字编辑非零报价、改价快照、失败退款、重试、余额不足与重复提交',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'shelfie-text-billing-'));let child,base,calls=0,failNext=false;const pending=[];const evidence=[];
 const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII=';
 const mock=http.createServer(async(req,res)=>{let raw='';for await(const b of req)raw+=b;calls++;const failed=failNext;failNext=false;if(raw.includes('局部文字编辑任务'))await new Promise(r=>pending.push(r));res.writeHead(failed?503:200,{'Content-Type':'application/json'});res.end(JSON.stringify(failed?{}:{data:[{b64_json:png}]}));});
 try{
 await new Promise(r=>mock.listen(0,'127.0.0.1',r));
 child=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_MODEL_REQUESTS:'1',AI_BASE_URL:`http://127.0.0.1:${mock.address().port}/v1`,AI_API_KEY:'local',AI_IMAGE_MODEL:'mock-image',AI_IMAGE_BASE_URL:'',AI_IMAGE_API_KEY:''},stdio:['ignore','pipe','pipe'],windowsHide:true});
 base=await new Promise((resolve,reject)=>{let log='';child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127\.0\.0\.1:\d+/);if(m)resolve(m[0]);});child.on('error',reject);});
 async function call(p,method='GET',body,cookie,status=200){const r=await fetch(base+p,{method,headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:body?JSON.stringify(body):undefined});const d=await r.json();assert.equal(r.status,status,JSON.stringify(d));return {d,cookie:r.headers.get('set-cookie')?.split(';')[0]};}
 const a=await call('/api/auth/setup','POST',{username:'admin',password:'Test-textedit-938!'},null,201),ac=a.cookie;
 const m=await call('/api/auth/users','POST',{username:'member',password:'Test-textedit-938!'},ac,201),uid=m.d.user.id;
 const login=await call('/api/auth/login','POST',{username:'member',password:'Test-textedit-938!'}),mc=login.cookie;
 const api=async(p,method,body,status)=>(await call(p,method,body,mc,status)).d;
 const wallet=async()=>(await api('/api/account/summary')).wallet;
 const prices=cost=>call('/api/admin/prices','POST',{prices:Object.fromEntries(FEATURES.map(f=>[f.key,f.key==='image_textedit'?cost:0])),rules:[]},ac);
 const credit=amount=>call(`/api/admin/users/${uid}/points`,'POST',{amount,reason:'独立验收',requestId:crypto.randomUUID()},ac);
 const state=()=>api('/api/state');
 const note=async name=>evidence.push({name,wallet:await wallet(),jobs:(await state()).jobs.map(j=>({id:j.id,status:j.status,resultId:j.resultId,attempts:j.attempts}))});
 async function settled(id){for(let i=0;i<100;i++){const j=(await state()).jobs.find(j=>j.id===id);if(['succeeded','failed'].includes(j.status))return j;await new Promise(r=>setTimeout(r,20));}throw Error('未结算');}
 async function release(){for(let i=0;i<100&&!pending.length;i++)await new Promise(r=>setTimeout(r,10));assert.ok(pending.length);pending.shift()();}
 await prices(15);await credit(100);
 const asset=await api('/api/assets','POST',{name:'cup.png',data:'data:image/png;base64,'+png},201);
 // Sets lock their copy. Use an editable single image for the text-edit billing flow.
 let p=await api('/api/projects','POST',{kind:'single',product:'啤酒杯',assetIds:[asset.id],planningMode:'free',freeTypes:[{typeId:'white',count:1}],executionMode:'confirm',textMode:'demo',mode:'live'},201);
 p=await api(`/api/projects/${p.id}/plan`,'POST',{});const b=await api(`/api/projects/${p.id}/generate`,'POST',{},202),source=await settled(b.jobs[0].id);
 const route=`/api/jobs/${source.id}/edit-text`,estimate=()=>api(route+'/estimate');
 const q=await estimate(),startCalls=calls,before=await state();assert.equal(q.cost,15);assert.equal(q.balance,100);assert.equal(calls,startCalls);assert.equal((await state()).jobs.length,before.jobs.length);
 const body={original:'原标题',replacement:'新标题',quotedCost:q.cost,quotedModel:q.model,quotedResolution:q.resolution};
 await api(route,'POST',{...body,original:''},400);assert.equal((await wallet()).balance,100);
 const edit=await api(route,'POST',body,202);await note('15积分预扣');assert.equal((await wallet()).balance,85);assert.equal((await wallet()).reserved,15);
 await api(route,'POST',body,409);await prices(20);await release();await settled(edit.jobs[0].id);assert.equal((await wallet()).totalSpent,15);assert.equal((await wallet()).reserved,0);await note('改价后旧任务仍结算15');
 const oldCount=(await state()).jobs.length;const stale=await api(route,'POST',body,409);assert.match(stale.error,/价格或模型已更新/);assert.equal((await state()).jobs.length,oldCount);
 let quote=await estimate();assert.equal(quote.cost,20);failNext=true;const failed=await api(route,'POST',{...body,quotedCost:20},202);assert.equal((await wallet()).balance,65);assert.equal((await wallet()).reserved,20);await note('新提交按20预扣');await release();assert.equal((await settled(failed.jobs[0].id)).status,'failed');assert.equal((await wallet()).balance,85);assert.equal((await wallet()).totalSpent,15);await note('失败退回20');
 await prices(25);failNext=true;await api(`/api/jobs/${failed.jobs[0].id}/retry`,'POST',{},202);assert.equal((await wallet()).balance,60);assert.equal((await wallet()).reserved,25);await note('改价后重试按25预扣');await release();await settled(failed.jobs[0].id);assert.equal((await wallet()).balance,85);assert.equal((await wallet()).reserved,0);await note('重试失败退回25');
 await api(`/api/jobs/${failed.jobs[0].id}/retry`,'POST',{},202);await release();await settled(failed.jobs[0].id);assert.equal((await wallet()).balance,60);assert.equal((await wallet()).totalSpent,40);await note('重试成功结算25');
 assert.deepEqual((await state()).jobs.find(j=>j.id===source.id),source);
 await credit(-55);const count=(await state()).jobs.length;const shortage=await api(route,'POST',{...body,quotedCost:25},402);assert.equal(shortage.error,'积分不足：本次需要 25 积分，可用 5 积分，还差 20 积分。');assert.equal((await state()).jobs.length,count);assert.equal((await wallet()).reserved,0);await note('余额不足不创建不扣费');
 if(process.env.TEXT_EDIT_EVIDENCE_PATH)await writeFile(process.env.TEXT_EDIT_EVIDENCE_PATH,JSON.stringify({evidence,calls,quote:await estimate(),shortage},null,2));
 }finally{pending.splice(0).forEach(r=>r());if(child?.exitCode===null)await new Promise(r=>{child.once('exit',r);child.kill();});mock.closeAllConnections();await new Promise(r=>mock.close(r));assert.equal(path.dirname(path.resolve(dir)),path.resolve(tmpdir()));assert.ok(path.basename(dir).startsWith('shelfie-text-billing-'));await rm(dir,{recursive:true,force:true});}
});
