import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import vm from 'node:vm';
import {openStore} from '../lib/store.mjs';
import {ownedStore} from '../lib/ownership.mjs';
import {setsRequest,setsRows} from '../lib/sets-page.mjs';
import {workspaceContext} from './helpers/workspace-context.mjs';

test('套图按批分页，区分项目、演示、实验室、无批次任务和账号，保留页外进度',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'sets-pages-')),raw=openStore(dir);
 t.after(async()=>{raw.close();await rm(dir,{recursive:true,force:true});});
 const actor={id:'me',role:'user'},store=ownedStore(raw,{getStore:()=>({req:{actor}})});
 const page=params=>store.setsPage(setsRequest(new URLSearchParams(params)));
 const add=(kind,id,fields)=>raw.put(kind,{id,userId:'me',...fields});
 for(let i=0;i<19;i++){
  const projectId='p'+i,batchId='b'+i,createdAt=new Date(1700000000000-i*1000).toISOString();
  const userId=i===18?'other':'me',kind=i===17?'setsLab':i===16?'aplus':'sets';
  add('projects',projectId,{userId,kind,projectSpaceId:i===15?'space':'else'});
  add('batches',batchId,{userId,projectId,createdAt,snapshot:{kind}});
  for(let n=0;n<3;n++)add('jobs',i+'-'+n,{userId,projectId,batchId,createdAt,cardId:'c',mode:'live',
   status:i===15&&n===0?'running':'succeeded',task:{referenceAssetIds:['photo'],prompt:'omit'}});
 }
 const first=page({setsPage:1}),second=page({setsPage:2});
 assert.equal(first.setsPage.count,16);
 assert.equal(first.jobs.length,45);
 assert.equal(first.batches.length,15);
 assert.equal(first.setsPage.active,true);
 assert.equal(first.setsPage.feedback.some(f=>f.projectId==='p18'),false);
 const {jobs,batches}=setsRows(store,second);
 assert.equal(jobs.length,3);assert.deepEqual(jobs[0].task.referenceAssetIds,['photo']);assert.equal(jobs[0].task.prompt,undefined);
 assert.equal(batches[0].counts.running,1);
 assert.deepEqual(page({setsSpace:'space'}).jobs,second.jobs);
 const ctx=await workspaceContext({first});
 vm.runInContext("draft={kind:'sets',id:'p15'};state={...first,projects:[draft]}",ctx);
 assert.equal(vm.runInContext("generationFeedback('c').pending",ctx),true);
 assert.match(vm.runInContext('generationFeedback().label',ctx),/2\/3/);
 assert.equal(vm.runInContext("recentGeneratedProject('sets').id",ctx),'p15');
 for(const id of second.jobs)raw.remove('jobs',id);
 assert.equal(page({setsPage:2}).setsPage.page,1);
 for(const id of ['x','y'])add('jobs',id,{projectId:'p0',batchId:'gone'});
 add('jobs','demo',{projectId:'p0',mode:'demo'});
 add('batches','detached',{projectId:'gone',snapshot:{kind:'sets'}});
 add('jobs','old',{projectId:'gone',batchId:'detached'});
 assert.equal(page({}).setsPage.count,18);
 assert.deepEqual(page({setsExamples:1}).jobs,['demo']);
 assert.equal(page({setsPage:-1}).setsPage.page,1);
 actor.role='admin';assert.equal(page({}).setsPage.count,19);
});

test('翻页增量只换结果，旧请求不覆盖最新筛选，离开套图恢复完整工作区',async()=>{
 const calls=[],pending=[],gallery={},panel={},events=[];
 const ctx=await workspaceContext({
  Event,window:{addEventListener(){},dispatchEvent:e=>events.push(e.type)},
  document:{querySelector:q=>q==='[data-gallery-content]'?gallery:q==='#project-results'?panel:null},
  fetch:(url,{headers})=>new Promise(resolve=>{
   calls.push({url,headers});pending.push(json=>resolve({ok:true,json:async()=>json}));
  })
 });
 const run=code=>vm.runInContext(code,ctx);
 const meta=(page,space='')=>({page,space,count:32,examples:false,size:15,feedback:[],activity:[]});
 const base={projects:[{id:'p',kind:'sets',projectSpaceId:'s'}],projectSpaces:[{id:'s'}],assets:[],config:{},jobs:[],batches:[]};
 const start=run("route='sets';draft={id:'p',kind:'sets'};refresh({navigation:true})");
 pending.shift()({...base,revision:'initial',setsPage:meta(1)});await start;
 const older=run('setsPage=2;loadSetsPage(setsQuery())');
 assert.match(calls[1].url,/setsPage=2/);assert.equal(calls[1].headers['X-State-Revision'],'initial');
 const newer=run("galleryGrouping='project';loadSetsPage(setsQuery())");
 assert.match(calls[2].url,/setsSpace=s/);
 pending[1]({revision:'new',setsPage:meta(1,'s'),delta:{},jobs:[],batches:[]});await newer;
 pending[0]({revision:'old',setsPage:meta(2),delta:{},jobs:[],batches:[]});await older;
 assert.deepEqual(events,['shelfie-generation-updated']);
 assert.equal(run('state.revision'),'new');assert.equal(run('state.projects[0].id'),'p');
 const away=run("route='aplus';draft=null;refresh({navigation:true})");
 assert.equal(calls[3].url,'/api/state');assert.equal(calls[3].headers['X-State-Revision'],undefined);
 pending[2]({...base,revision:'workspace'});await away;
 assert.equal(run('state.setsPage'),undefined);
});
