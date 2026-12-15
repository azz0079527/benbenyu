import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import vm from 'node:vm';
import {openStore} from '../lib/store.mjs';
import {ownedStore} from '../lib/ownership.mjs';
import {workspaceContext} from './helpers/workspace-context.mjs';
import {projectSummary} from '../lib/workspace-view.mjs';

test('仅获取本人最近批次和已结算生图记录，支持无批次旧任务',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'sg-charge-'));
 const raw=openStore(dir);
 t.after(async()=>{raw.close();await rm(dir,{recursive:true,force:true})});
 const store=ownedStore(raw,{getStore:()=>({req:{actor:{id:'me',role:'user'}}})});
 store.put('projects',{id:'p'});
 assert.equal(store.projectActivity('p',true),false);
 store.put('jobs',{id:'legacy',projectId:'p'});
 assert.equal(store.projectActivity('p').jobs[0].id,'legacy');
 for(const id of ['a','b']){
  store.put('batches',{id,projectId:'p',createdAt:id});
  store.put('jobs',{id,projectId:'p',batchId:id,status:'succeeded',cardId:'card'});
 }
 raw.put('batches',{id:'c',userId:'other',projectId:'p',createdAt:'z'});
 for(const [id,reference,status] of [['a','jobs:a:1','consumed'],['b','jobs:b:1','consumed'],['b2','jobs:b:2','consumed'],['b3','jobs:b:3','refunded'],['c','jobs:bc:1','consumed']]){
  raw.put('pointReservations',{id,reference,status,cost:5});
 }
 const data=store.projectActivity('p');
 assert.deepEqual(data.jobs.map(j=>j.id),['b']);
 assert.deepEqual(data.reservations.map(r=>r.id).sort(),['b','b2']);
 assert.equal(store.projectActivity('p',true),true);
});

test('连续重绘合并估算，变更数量、价格、结算和失败重试时重新获取',async()=>{
 const draft={id:'p',cards:[{selected:true,imgNum:1}]},events={},calls=[];
 let timer,observer,release,fail=false,retry;
 const box={classList:{contains:()=>true},isConnected:true,textContent:''};
 const root={querySelectorAll:()=>[],querySelector:()=>({previousElementSibling:box}),addEventListener:(k,fn)=>events[k]=fn};
 const c=vm.createContext({
  window:{addEventListener:(k,fn)=>events[k]=fn},document:{querySelector:()=>root},
  MutationObserver:class{constructor(fn){observer=fn}observe(){}},
  clearTimeout(){},setTimeout(fn,ms){if(ms===180)timer=fn;else retry=fn;},
  fetch:async(url,opts)=>{calls.push(JSON.parse(opts.body));if(fail)throw Error('offline');return new Promise(resolve=>{release=()=>resolve({ok:true,json:async()=>({taskCount:1,imageCount:calls.at(-1).cards[0].imgNum,actual:7,expected:10,scope:'生图'})})})}
 });
 vm.runInContext((await readFile(new URL('../public/plan-cost.js',import.meta.url),'utf8')).replace('export function','function'),c);
 c.connectPlanCosts(()=>draft);
 const drain=()=>new Promise(r=>setImmediate(r));
 timer();
 for(let i=0;i<25;i++)timer();
 assert.equal(calls.length,1);
 draft.cards[0].imgNum=2;events.input();timer();
 assert.equal(calls.length,1);release();await drain();timer();release();await drain();
 assert.match(box.textContent,/2 张图片/);
 box.textContent='';timer();assert.match(box.textContent,/实际消耗 7/);
 assert.equal(calls.length,2);
 for(const k of ['shelfie-prices-updated','shelfie-generation-updated']){
  events[k]();timer();release();await drain();
 }
 assert.equal(calls.length,4);
 fail=true;events.focus();timer();await drain();assert.match(box.textContent,/offline/);
 fail=false;retry();timer();release();await drain();assert.match(box.textContent,/2 张图片/);
 assert.equal(calls.length,6);
 timer=null;observer([{target:{closest:q=>q.includes('visual-monitor')},addedNodes:[{}],removedNodes:[]}]);assert.equal(timer,null);
});

test('摘要保留导航顺序，打开旧方案前拉取完整数据',async()=>{
 const full={id:'p',kind:'sets',workspaceClosed:true,cards:[{id:'a'}],brief:'完整内容',updatedAt:'2026',assetIds:['pic']};
 const c=await workspaceContext({full,summary:projectSummary(full),location:{hash:'#sets/p'}});
 const run=code=>vm.runInContext(code,c);
 run("state={projects:[summary],jobs:[],batches:[]};save=async()=>{};refresh=async()=>{};api=async path=>path==='/api/projects/p'?full:null;render=()=>{};historyReplace=()=>{};");
 assert.equal(run("recentGeneratedProject('sets').id"),'p');
 await run('navigate()');
 assert.equal(run('draft.brief'),'完整内容');
 assert.equal(run('draft.cards[0].id'),'a');
});
