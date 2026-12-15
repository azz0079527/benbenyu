import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import {openStore} from '../lib/store.mjs';
import {ownedStore} from '../lib/ownership.mjs';
import {historyRequest,historyState} from '../lib/history-page.mjs';
import {workspaceContext} from './helpers/workspace-context.mjs';

test('历史页按账号、状态和批次分页，保留关联预览，删除后回退',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'studio-history-'));
 const raw=openStore(dir);
 t.after(async()=>{raw.close();await rm(dir,{recursive:true,force:true});});
 const actor={id:'me',role:'user'};
 const store=ownedStore(raw,{getStore:()=>({req:{actor}})});
 const query=params=>historyState(store,historyRequest(new URLSearchParams(params)),a=>({id:a.id,url:'/files/'+a.id}));
 raw.transaction(()=>{
  for(let i=0;i<29;i++){
   const userId=i===28?'other':'me',projectId='p'+i,batchId='b'+i,createdAt=new Date(i*1000).toISOString();
   raw.put('projects',{id:projectId,userId,kind:i===27?'setsLab':'sets',cards:[{id:'card'}],assetIds:[],updatedAt:createdAt,name:projectId});
   raw.put('batches',{id:batchId,projectId,userId,createdAt,snapshot:{kind:'sets'}});
   raw.put('assets',{id:'a'+i,userId});
   raw.put('jobs',{id:'j'+i,userId,projectId,batchId,resultId:'a'+i,status:i===0?'running':i%2?'failed':'succeeded',createdAt});
  }
  raw.put('jobs',{id:'extra',userId:'me',projectId:'p0',batchId:'b0',status:'succeeded'});
  raw.put('projects',{id:'plan',userId:'me',kind:'sets',cards:[{}],retainedForExploration:true,updatedAt:'2026'});
 });
 const first=query(''),next=query('jobs=1&projects=1&batches=1');
 assert.equal(first.history.projects.count,27);
 assert.equal(first.history.projects.ids.length,12);
 assert.equal(first.history.batches.ids.length,5);
 assert.equal(first.history.jobs.ids.length,24);
 assert.equal(first.history.jobs.count,28);
 assert.deepEqual(first.history.plans.ids,['plan']);
 assert.equal(first.history.active,true);
 assert.equal(next.history.jobs.ids.length,4);
 assert.ok(!next.history.jobs.ids.some(id=>first.history.jobs.ids.includes(id)));
 assert.equal(first.batches.find(b=>b.id==='b0').total,2);
 assert.ok(first.assets.some(a=>a.id==='a0'));
 assert.ok(!first.projects.some(p=>['p27','p28'].includes(p.id)));
 assert.equal(query('status=failed').history.jobs.count,13);
 assert.equal(query('jobs=99999').history.jobs.page,1);
 const context=await workspaceContext({URLSearchParams,fetch:async(url,{headers})=>{
  assert.equal(headers['X-State-View'],'history');
  return {ok:true,json:async()=>({...query(url.split('?')[1]),config:{},revision:'v1'})};
 }});
 const run=code=>vm.runInContext(code,context);
 await run("route='history';refresh({navigation:true})");
 assert.match(run('history()'),/第 1 \/ 2 页 · 共 28 条/);
 await run('historyPages.jobs=1;refresh()');
 const html=run('history()');
 assert.match(html,/第 2 \/ 2 页 · 共 28 条/);
 assert.match(html,/a0\?download/);
 assert.match(html,/restore-batch/);
 assert.equal(html.split('class="history-grid"')[1].match(/class="result-card"/g).length,4);
 for(let i=0;i<4;i++)raw.remove('jobs','j'+i);
 assert.equal(query('jobs=1').history.jobs.page,0);
 actor.role='admin';
 assert.equal(query('').history.jobs.count,25);
});
