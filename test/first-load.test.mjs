import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../lib/store.mjs';
import {ownedStore} from '../lib/ownership.mjs';
import {projectSummary} from '../lib/workspace-view.mjs';
import {completedSetsWorkspace} from '../lib/completed-sets-workspace.mjs';
import {workspaceContext} from './helpers/workspace-context.mjs';

test('首屏企划摘要与原投影一致，保留布尔值、空值、素材和顺序，按账号隔离',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'first-load-')),raw=openStore(dir);
 t.after(async()=>{raw.close();await rm(dir,{recursive:true,force:true});});
 const actor={id:'me',role:'user'},store=ownedStore(raw,{getStore:()=>({req:{actor}})});
 for(const [i,userId] of ['me','other','me'].entries()){
  raw.put('projects',{id:'p'+i,userId,kind:'sets',name:'收纳袋 "A"',assetIds:['a','b'],updatedAt:'2026',workspaceClosed:false,workspaceReset:true,
   projectSpaceId:null,cards:i?[{id:'card',prompt:'detail'}]:[]});
 }
 const expected=()=>JSON.parse(JSON.stringify(store.list('projects').map(projectSummary)));
 assert.deepEqual(store.projectSummaries(),expected());
 assert.equal(store.projectSummaries().length,2);
 assert.throws(()=>store.completionInputs('p1'),{status:404});
 actor.role='admin';
 assert.deepEqual(store.projectSummaries(),expected());
 assert.equal(store.projectSummaries().length,3);
});

test('刷新完成套图时保留当前企划的全部历史状态，只取本人最新批次快照',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'completion-')),raw=openStore(dir);
 t.after(async()=>{raw.close();await rm(dir,{recursive:true,force:true});});
 const store=ownedStore(raw,{getStore:()=>({req:{actor:{id:'me',role:'user'}}})});
 const project=store.put('projects',{id:'p',kind:'sets',product:'杯',cards:[{id:'c',prompt:'正面',imgNum:2}]});
 for(let n=0;n<3;n++){
  const id='b'+n,userId=n===2?'other':'me';
  raw.put('batches',{id,userId,projectId:'p',createdAt:'2026',snapshot:n===1?project:{product:'旧版'}});
  raw.put('jobs',{id:'j'+n,userId,projectId:'p',batchId:id,cardId:'c',status:n===2?'failed':'succeeded'});
 }
 const check=expected=>{
  const {jobs,batches}=store.completionInputs('p');
  assert.equal(jobs.length,2);assert.deepEqual(batches.map(b=>b.id),['b1']);
  assert.equal(completedSetsWorkspace(project,jobs,batches),expected);
  assert.equal(completedSetsWorkspace(project,store.list('jobs'),store.list('batches')),expected);
 };
 check(true);
 store.put('jobs',{...store.get('jobs','j0'),status:'failed'});check(false);
});

test('套图优先加载前八个可见位置，保留后续懒加载、完整下载链接和轮询时的图片顺序',async()=>{
 const ctx=await workspaceContext();
 const run=source=>vm.runInContext(source,ctx);
 run(`draft={kind:'sets',id:'p'};
 state={projects:[draft],assets:[],jobs:[],batches:[]};
 for(let b=0;b<3;b++){
  const batchId='b'+b;
  state.batches.push({id:batchId,createdAt:'2026-01-01',projectId:'p',counts:{failed:0}});
  for(let n=0;n<5;n++){
   const id=batchId+'-'+n;
   state.assets.push({id,url:'/files/'+id});
   state.jobs.push({id,batchId,projectId:'p',cardIndex:n,resultId:id,status:'succeeded'});
  }
 }
 collapsedBatchImages.add('b0');`);
 const html=run('compactBatchPanels(state.batches,state.jobs)');
 assert.equal(html.match(/loading="eager"/g).length,8);
 assert.equal(html.match(/loading="lazy"/g).length,7);
 assert.match(html,/b0-0\?thumb"[^>]*loading="lazy"/);
 assert.match(html,/b1-0\?thumb"[^>]*loading="eager"/);
 assert.match(html,/b2-3\?thumb"[^>]*loading="lazy"/);
 assert.match(html,/b1-0\?download"/);
 assert.equal(html.match(/--batch-rows:2"/g).length,3);
 assert.match(run('galleryColumns=2;compactBatchPanels(state.batches,state.jobs)'),/--batch-rows:3"/);
 assert.match(run('galleryColumns=5;compactBatchPanels(state.batches,state.jobs)'),/--batch-rows:1"/);
 assert.doesNotMatch(run("galleryView='list';compactBatchPanels(state.batches,state.jobs)"),/sets-grid-batch/);
 assert.doesNotMatch(run("galleryView='grid';draft.kind='aplus';compactBatchPanels(state.batches,state.jobs)"),/sets-grid-batch/);
 run("draft.kind='sets';galleryColumns=4");
 const pending=run("state.jobs[5].resultId=null;compactBatchPanels(state.batches,state.jobs)");
 assert.equal(pending.match(/loading="eager"/g).length,7);
 assert.match(pending,/b2-3\?thumb"[^>]*loading="lazy"/);
});
