import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {openStore} from '../lib/store.mjs';
import {ownedStore} from '../lib/ownership.mjs';
import {workspaceContext} from './helpers/workspace-context.mjs';
import {authenticatedFetch} from './helpers/authenticated-fetch.mjs';

test('A+ 仅列出账号可见的企划及其可见任务和批次',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'aplus-')),raw=openStore(dir);
 t.after(async()=>{raw.close();await rm(dir,{recursive:true,force:true});});
 const actor={id:'me',role:'user'},store=ownedStore(raw,{getStore:()=>({req:{actor}})});
 for(const userId of ['me','other']){
  raw.put('projects',{id:userId,userId,kind:'aplus'});
  for(const projectId of ['me','other'])for(const k of ['jobs','batches']){
   raw.put(k,{id:userId+projectId,projectId,userId});
  }
 }
 for(const ids of Object.values(store.aplusIds()))assert.deepEqual([...ids],['meme']);
 actor.role='admin';
 assert.equal(store.aplusIds().jobs.size,4);
});

test('A+ 与普通工作区切换时分别校验缓存版本',async()=>{
 const calls=[];
 const ctx=await workspaceContext({fetch:async(url,{headers})=>{
  calls.push(headers);
  return {ok:true,json:async()=>({revision:headers['X-Workspace-Kind']||'all',projects:[],assets:[],jobs:[],batches:[],config:{}})};
 }});
 for(const route of ['aplus','smart','aplus'])await vm.runInContext("route='"+route+"';refresh({navigation:true})",ctx);
 assert.deepEqual(calls.map(h=>h['X-Workspace-Kind']),['aplus',undefined,'aplus']);
 assert.equal(calls[1]['X-State-Revision'],undefined);
});

test('A+ 保留旧任务、批次、活动企划，恢复后可增量轮询且不污染普通工作区',{timeout:20000},async t=>{
 const dir=await mkdtemp(join(tmpdir(),'aplus-http-'));
 const child=fork(new URL('../server.mjs',import.meta.url),[],{env:{...process.env,PORT:'0',STUDIO_LISTEN_HOST:'127.0.0.1',STUDIO_DATA_DIR:dir,ALLOW_MODEL_REQUESTS:'0',ALLOW_TEXT_REQUESTS:'0'},silent:true,windowsHide:true});
 t.after(async()=>{
  if(child.exitCode===null){const done=once(child,'exit');child.kill();await done;}
  await rm(dir,{recursive:true,force:true,maxRetries:4});
 });
 let base;
 for(let i=0;i<120&&!base;i++){
  base=child.stdout.read()?.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  if(!base)await new Promise(resolve=>setTimeout(resolve,50));
 }
 assert.ok(base);
 const request=async(path,options)=>{
  const r=await authenticatedFetch(base+'/api/'+path,options);
  const data=await r.json();
  assert.ok(r.ok,JSON.stringify(data));return data;
 };
 const post=(path,data)=>request(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const p=await post('projects',{kind:'aplus',name:'历史商品',product:'杯子',assetIds:[],cards:[]});
 const other=await post('projects',{kind:'sets',name:'套图',assetIds:[],cards:[]});
 const db=openStore(dir);
 try{
  for(const project of [p,other]){
   const projectId=project.id,batchId='b'+projectId;
   db.put('batches',{id:batchId,projectId,snapshot:project,projectName:project.name,jobIds:[projectId]});
   db.put('jobs',{id:projectId,projectId,batchId,status:'succeeded',resultId:'img'});
  }
  db.put('jobs',{id:'legacy',projectId:p.id,status:'failed'});
 }finally{db.close();}
 const headers={'X-State-View':'workspace','X-Project-View':'summary','X-Workspace-Kind':'aplus','X-Active-Project':p.id};
 const first=await request('state',{headers});
 assert.deepEqual(first.jobs.map(j=>j.id),['legacy',p.id]);
 assert.deepEqual(first.batches.map(b=>b.total),[1]);
 assert.equal(first.projects.find(x=>x.id===p.id).product,'杯子');
 assert.ok(Array.isArray(first.projects.find(x=>x.id===p.id).cards));
 const poll={...headers,'X-State-Revision':first.revision,'X-State-Delta':'1'};
 assert.deepEqual(await request('state',{headers:poll}),{unchanged:true});
 const copy=await post('batches/b'+p.id+'/restore',{});
 assert.equal(copy.kind,'aplus');assert.equal(copy.product,'杯子');assert.notEqual(copy.id,p.id);
 const changed=await request('state',{headers:poll});
 assert.ok(changed.delta.projects.created.includes(copy.id));
 const full=await request('state',{headers:{...poll,'X-Workspace-Kind':'all'}});
 assert.equal(full.jobs.length,3);
});
test('新建跨模块草稿时按草稿类型请求，地址更新前不串用 A+ 范围',async()=>{
 const kinds=[];
 const ctx=await workspaceContext({fetch:async(url,{headers})=>{
  kinds.push(headers['X-Workspace-Kind']);
  return {ok:true,json:async()=>({projects:[],assets:[],jobs:[],batches:[],config:{}})};
 }});
 await vm.runInContext("route='smart';draft={kind:'aplus'};refresh()",ctx);
 await vm.runInContext("route='aplus';draft={kind:'smart'};refresh()",ctx);
 assert.deepEqual(kinds,['aplus',undefined]);
});
