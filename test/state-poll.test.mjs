import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

test('状态轮询防止重叠，失败后恢复，隐藏时暂停，无变化时保留图片节点',async()=>{
 const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const start=source.indexOf('let statePollPending=false;');
 const end=source.indexOf('},1500);',start)+9;
 let tick,release,calls=0,writes=0,markup='first';
 const el={set innerHTML(value){writes++;}};
 const document={hidden:false};
 const context=vm.createContext({document,workspaceSuspended:false,location:{hash:'#sets'},
  preparingServerContent:()=>false,currentDraftTicket:()=>null,acceptsDraftReply:()=>true,
  planningEditVersion:()=>0,unconfirmedPlanningInput:()=>false,state:{projects:[],jobs:[{status:'running'}]},draft:{kind:'sets'},route:'sets',dirty:false,
  setInterval(fn){tick=fn},refresh(){calls++;return new Promise((resolve,reject)=>{release={resolve,reject}})},
  $(){return el},projectResultsView(){return markup},updateGenerationFeedback(){},clothingContext(){return {}},structuredClone});
 vm.runInContext(source.slice(start,end),context);
 const first=tick();await tick();assert.equal(calls,1);release.resolve();await first;assert.equal(writes,1);
 const second=tick();release.resolve();await second;assert.equal(writes,1);
 markup='changed';const third=tick();release.resolve();await third;assert.equal(writes,2);
 const failed=tick();release.reject(Error('offline'));await failed;
 const retry=tick();assert.equal(calls,5);release.resolve();await retry;
 markup='unchanged';const unchanged=tick();release.resolve(false);await unchanged;assert.equal(writes,2);
 document.hidden=true;await tick();assert.equal(calls,6);
 document.hidden=false;const resumed=tick();assert.equal(calls,7);release.resolve();await resumed;
});

test('合并轮询保留顺序、移除隐藏素材，历史翻页可回退',async()=>{
 const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const ctx=vm.createContext({btn:()=>''});
 vm.runInContext(source.slice(source.indexOf('function mergeStateDelta'),source.indexOf('async function refresh({poll'))+source.slice(source.indexOf('const historyPages='),source.indexOf('function history(){')),ctx);
 const base={jobs:[{id:'a'},{id:'b'}],assets:[{id:'x'}]};
 const next=ctx.mergeStateDelta(base,{revision:'v',delta:{jobs:{rows:[{id:'b',status:'done'},{id:'c'},{id:'d'}],created:['c','d'],removed:[]},assets:{rows:[],created:[],removed:['x']}}});
 assert.equal(next.jobs.map(j=>j.id).join(),'d,c,a,b');
 assert.equal(next.jobs[3].status,'done');
 assert.equal(next.assets.length,0);
 assert.equal(base.assets.length,1);
 vm.runInContext('historyPages.jobs=2',ctx);
 assert.match(ctx.historyPage('jobs',[1,2,3,4,5],2,a=>a.join()),/>5</);
 assert.equal(ctx.historyPage('jobs',[1],2,a=>a.join()),'1');
});
test('批次索引按用户隔离，外部连接写入和回滚后回退全量',async t=>{
 const {openStore}=await import('../lib/store.mjs'),{ownedStore}=await import('../lib/ownership.mjs');
 const {mkdtemp,rm}=await import('node:fs/promises'),{tmpdir}=await import('node:os'),{join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'state-index-')),raw=openStore(dir),other=openStore(dir);
 t.after(async()=>{other.close();raw.close();await rm(dir,{recursive:true,force:true});});
 const store=ownedStore(raw,{getStore:()=>({req:{actor:{id:'me'}}})});
 const before=raw.stateVersion();
 for(const userId of ['me','someone'])raw.put('jobs',{id:userId,batchId:'b',userId});
 assert.deepEqual(store.batchJobs('b').map(j=>j.id),['me']);
 assert.equal(raw.stateChanges(before,raw.stateVersion()).length,2);
 other.put('jobs',{id:'external'});
 assert.equal(raw.stateChanges(before,raw.stateVersion()),null);
 const start=raw.stateVersion();
 assert.throws(()=>raw.transaction(()=>{raw.put('assets',{id:'x'});throw Error('rollback');}));
 assert.equal(raw.stateChanges(start,raw.stateVersion()),null);
});

test('首页摘要不能作为编辑企划，工作台再次切换复用版本',async()=>{
 const {workspaceContext}=await import('./helpers/workspace-context.mjs');
 const calls=[];
 const c=await workspaceContext({fetch:async(url,{headers})=>{
  calls.push(headers);
  const view=headers['X-State-View'];
  return {ok:true,json:async()=>headers['X-State-Revision']?{unchanged:true}:{
   revision:view,projects:[{id:'a',kind:'sets',...(view==='workspace'?{cards:[{id:'complete'}]}:{})}],
   batches:[],jobs:[],assets:[],config:{}
  }};
 }});
 const run=code=>vm.runInContext(code,c);
 await run("route='home';refresh({navigation:true})");
 assert.equal(run("state.projects[0].cards"),undefined);
 await run("route='sets';refresh({navigation:true})");
 assert.equal(run("state.projects[0].cards[0].id"),'complete');
 await run("route='assets';refresh({navigation:true})");
 assert.equal(calls[1]['X-State-Revision'],undefined);
 assert.equal(calls[2]['X-State-Revision'],'workspace');
 assert.equal(calls[2]['X-State-Delta'],'1');
});
