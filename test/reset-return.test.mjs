import { authenticatedFetch as fetch } from './helpers/authenticated-fetch.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
test('重置企划离开和服务重启后仍保留，普通未提交草稿仍关闭',async()=>{
 const root=path.dirname(path.dirname(fileURLToPath(import.meta.url))),dir=await mkdtemp(path.join(tmpdir(),'reset-return-'));let child,base;
 async function start(){child=spawn(process.execPath,['server.mjs'],{cwd:root,env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_MODEL_REQUESTS:'0'},stdio:['ignore','pipe','pipe'],windowsHide:true});base=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('启动超时')),10000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.on('error',reject);});}
 async function stop(){const exited=new Promise(r=>child.once('exit',r));child.kill();await exited;child=null;}
 async function api(url,method='GET',body){const r=await fetch(base+url,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});assert.ok(r.ok);return r.json();}
 try{
  await start();let p=await api('/api/projects','POST',{kind:'aplus',product:'',brief:'',style:'',assetIds:[],cards:[]});
  p=await api('/api/projects/'+p.id,'PUT',{...p,workspaceReset:true});assert.equal(p.workspaceReset,true);
  const unchanged=await api('/api/projects/'+p.id+'/refresh-completed-sets','POST',{});assert.equal(unchanged.id,p.id);
  const sets=await api('/api/projects','POST',{kind:'sets',product:'未完成商品',assetIds:[]});const retained=await api('/api/projects/'+sets.id+'/refresh-completed-sets','POST',{});assert.equal(retained.id,sets.id);assert.equal(retained.product,'未完成商品');
  await api('/api/projects/'+p.id+'/leave','POST',{});
  assert.ok(!(await api('/api/projects/'+p.id)).workspaceClosed);
  const normal=await api('/api/projects','POST',{kind:'aplus'});await api('/api/projects/'+normal.id+'/leave','POST',{});assert.equal((await api('/api/projects/'+normal.id)).workspaceClosed,true);
  await stop();await start();const saved=await api('/api/projects/'+p.id);assert.equal(saved.workspaceReset,true);assert.ok(!saved.workspaceClosed);assert.equal(saved.product,'');assert.equal(saved.style,'');
 }finally{if(child)await stop();await rm(dir,{recursive:true,force:true});}
});
