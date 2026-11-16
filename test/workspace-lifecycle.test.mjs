import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
test('切换功能关闭未生图工作区，返回恢复已提交企划；历史只包含已提交记录',async()=>{
 let source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');source=source.replace('await refresh();await navigate();','');
 const c=vm.createContext({document:{addEventListener(){}},window:{addEventListener(){}},setInterval(){},clearTimeout(){},setTimeout(){},console,performance,structuredClone,crypto:globalThis.crypto});vm.runInContext(source,c);
 await vm.runInContext(`(async()=>{
  globalThis.calls=[];globalThis.location={hash:'#home'};
  state={projects:[{id:'old',kind:'sets'},{id:'generated',kind:'sets'}],jobs:[{projectId:'generated',status:'failed'}],batches:[]};
  draft=state.projects[0];route='sets';dirty=false;
  save=async()=>{};refresh=async()=>{};render=()=>{};historyReplace=()=>{};
  api=async(url,method)=>{calls.push([url,method]);return {generated:false};};
  await navigate();
  if(draft!==null)throw Error('切换后草稿未清空');
  if(generatedProjects().map(p=>p.id).join()!=='generated')throw Error('历史含未生图企划');
  newProject=async kind=>calls.push(['new',kind]);
  location.hash='#sets';await navigate();if(draft.id!=='generated')throw Error('未恢复已提交企划');
 })()`,c);
 assert.deepEqual(JSON.parse(JSON.stringify(c.calls)),[['/api/projects/old/leave','POST']]);
});
test('套图重置保存标记，切换模块回来优先恢复空白任务，历史作品保留',async()=>{
 let source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');source=source.replace('await refresh();await navigate();','');
 const c=vm.createContext({document:{addEventListener(){}},window:{addEventListener(){}},setInterval(){},clearTimeout(){},setTimeout(){},console,performance,structuredClone,crypto:globalThis.crypto});vm.runInContext(source,c);
 await vm.runInContext(`(async()=>{
  globalThis.location={hash:'#sets'};
  const old={id:'old',kind:'sets',product:'旧商品',createdAt:'2026-11-08T00:00:00Z'};
  state={projects:[old],jobs:[{projectId:'old',status:'succeeded',createdAt:'2026-11-08T01:00:00Z'}],batches:[]};
  route='sets';draft=old;
  withBusy=async fn=>fn();render=()=>{};markDirty=()=>{dirty=true;};toast=()=>{};refresh=async()=>{};historyReplace=()=>{};
  newProject=async kind=>{draft={id:'reset',kind,product:'',brief:'',assetIds:[],cards:[],createdAt:'2026-11-09T00:00:00Z'};};
  save=async()=>{if(draft){state.projects=state.projects.filter(p=>p.id!==draft.id).concat(structuredClone(draft));dirty=false;}};
  await applySetsReset();
  if(!state.projects.find(p=>p.id==='reset').workspaceReset)throw Error('重置标记未保存');
  api=async()=>({generated:false});
  location.hash='#home';await navigate();location.hash='#sets';await navigate();
  if(draft.id!=='reset'||draft.product||draft.assetIds.length)throw Error('切换后旧内容恢复');
  if(generatedProjects().map(p=>p.id).join()!=='old')throw Error('历史作品丢失');
 })()`,c);
});
