import {workspaceContext} from './helpers/workspace-context.mjs';
import { authenticatedFetch as fetch } from './helpers/authenticated-fetch.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {spawn} from 'node:child_process';
import {openStore} from '../lib/store.mjs';
import {deleteTask} from '../lib/task-delete.mjs';
test('删除任务原子移除批次及结果，保留其他任务、输入和复用图片，重启仍有效',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'shelfie-delete-'));let store=openStore(dir);
 try{
  store.put('projects',{id:'p',assetIds:['input'],cards:[{id:'card'}]});
  store.put('projects',{id:'other',assetIds:['shared']});
  for(const id of ['input','result','shared'])store.put('assets',{id,source:id==='input'?'upload':'ai',deleted:false});
  store.put('batches',{id:'b',projectId:'p'});store.put('batches',{id:'other-b'});
  store.put('jobs',{id:'j1',batchId:'b',resultId:'result',status:'succeeded'});
  store.put('jobs',{id:'j2',batchId:'b',resultId:'shared',status:'failed'});
  store.put('jobs',{id:'other-j',batchId:'other-b',status:'succeeded'});
  const original=store.get('projects','p');
  assert.deepEqual(deleteTask(store,'batches','b'),{deleted:2});
  assert.equal(store.get('batches','b'),null);assert.equal(store.get('jobs','j1'),null);assert.equal(store.get('jobs','j2'),null);
  assert.equal(store.get('assets','result').deleted,true);assert.equal(store.get('assets','shared').deleted,false);assert.equal(store.get('assets','input').deleted,false);
  assert.deepEqual(store.get('projects','p'),original);assert.ok(store.get('jobs','other-j'));assert.ok(store.get('batches','other-b'));
  store.close();store=openStore(dir);assert.equal(store.get('batches','b'),null);
  for(const status of ['queued','running']){store.put('jobs',{id:'active',batchId:'other-b',status});assert.throws(()=>deleteTask(store,'batches','other-b'),e=>e.status===409);assert.ok(store.get('jobs','other-j'));}
  assert.throws(()=>deleteTask(store,'batches','missing'),e=>e.status===404);
  store.put('jobs',{id:'legacy',status:'failed'});deleteTask(store,'jobs','legacy');assert.equal(store.get('jobs','legacy'),null);
 }finally{store.close();assert.equal(path.dirname(dir),tmpdir());await rm(dir,{recursive:true,force:true});}
});
test('所有模块共享删除确认，取消不请求接口、今天不再提示只在删除成功后保存',async()=>{
 const calls=[],memory=new Map(),dialog={innerHTML:'',showModal(){this.open=true;},close(){this.open=false;}};
 const clicks=[];
 const context=await workspaceContext({
  document:{addEventListener(type,fn){if(type==='click')clicks.push(fn);},querySelector(s){return s==='#dialog'?dialog:null;}},
  localStorage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)}
 });
 vm.runInContext(`state={batches:[{id:'b',projectId:'p',createdAt:'2026-11-11',counts:{failed:0}}],jobs:[],projects:[{id:'p',kind:'sets'}]};`,context);
 for(const kind of ['sets','clothing','aplus','replica','single','video']){const html=vm.runInContext(`draft={kind:'${kind}'};batchPanels()`,context);assert.match(html,/request-task-delete/);}
 vm.runInContext(`openTaskDelete('batches','b')`,context);
 assert.match(dialog.innerHTML,/删除任务会删除原任务及生成结果/);assert.match(dialog.innerHTML,/今天不再提示/);assert.match(dialog.innerHTML,/data-action="close-dialog">取消/);assert.equal(memory.size,0);
 context.call=(...args)=>calls.push(args);
 vm.runInContext('api=async(...args)=>call(...args)',context);
 const cancel={dataset:{action:'close-dialog'},closest(selector){return selector==='[data-action]'?this:null;}};
 for(const click of clicks)await click({target:cancel});
 assert.equal(dialog.open,false);
 assert.equal(calls.length,0);
 assert.equal(memory.size,0);
 vm.runInContext("openTaskDelete('batches','b')",context);
 const panel={isConnected:true,querySelectorAll(){return [];},querySelector(s){return s==='#task-delete-skip-today'?{checked:true}:{textContent:''};}};
 context.panel=panel;
 vm.runInContext(`api=async(...args)=>{call(...args);throw Error('正在生成');};`,context);
 await vm.runInContext(`performTaskDelete('batches','b',panel)`,context);assert.equal(memory.size,0);
 vm.runInContext(`api=async(...args)=>{call(...args);return {};};refresh=async()=>{};render=()=>{};toast=()=>{};`,context);
 await vm.runInContext(`performTaskDelete('batches','b',panel)`,context);assert.equal(memory.size,1);assert.equal(calls[1][1],'DELETE');assert.equal(dialog.open,false);
});
test('删除接口移除任务和素材，禁止跨站删除并保留来源企划',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'shelfie-delete-http-'));let child;
 const store=openStore(dir);
 store.put('projects',{id:'p',kind:'sets',name:'测试',updatedAt:new Date().toISOString()});
 store.put('assets',{id:'output',source:'ai',deleted:false});
 store.put('batches',{id:'b',projectId:'p'});store.put('jobs',{id:'j',projectId:'p',batchId:'b',status:'succeeded',resultId:'output'});store.close();
 try{
  child=spawn(process.execPath,['server.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,PORT:'0',STUDIO_DATA_DIR:dir,ALLOW_MODEL_REQUESTS:'0'},stdio:['ignore','pipe','pipe'],windowsHide:true});
  const base=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('启动超时')),10000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});child.on('error',reject);});
  assert.equal((await fetch(base+'/api/batches/b',{method:'DELETE',headers:{Origin:'https://example.com'}})).status,403);
  assert.equal((await fetch(base+'/api/batches/b',{method:'DELETE'})).status,200);
  const state=await (await fetch(base+'/api/state')).json();assert.equal(state.jobs.length,0);assert.equal(state.batches.length,0);assert.ok(state.projects.some(p=>p.id==='p'));assert.ok(!state.assets.some(a=>a.id==='output'));
  assert.equal((await fetch(base+'/files/output')).status,404);assert.equal((await fetch(base+'/api/batches/b',{method:'DELETE'})).status,404);
 }finally{
  if(child&&child.exitCode===null){const done=new Promise(r=>child.once('exit',r));child.kill();await done;}
  assert.equal(path.dirname(dir),tmpdir());await rm(dir,{recursive:true,force:true});
 }
});
