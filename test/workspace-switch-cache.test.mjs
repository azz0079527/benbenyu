import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {workspaceContext} from './helpers/workspace-context.mjs';

const page={page:1,size:15,count:1,feedback:[],activity:[],space:'',examples:false};
const project=kind=>({kind,id:kind,updatedAt:'v1',cards:[{title:kind}]});
function response(kind){
 return {revision:kind,config:{},assets:[],projects:['sets','aplus'].map(id=>({id,kind:id,summaryOnly:true,updatedAt:'v1',cardCount:1})),
  jobs:[{id:kind,projectId:kind,status:'running'}],batches:[],...(kind==='sets'?{setsPage:page}:{})};
}
async function fixture(){
 const requests=[],queue=[];
 const ctx=await workspaceContext({fetch:async(url,{headers})=>{
  const ok=json=>({ok:true,json:async()=>structuredClone(json)});
  if(url.endsWith('/leave'))return ok({generated:true});
  requests.push([url,headers['X-State-Revision']]);
  if(url.startsWith('/api/projects/'))return ok(project(url.split('/').at(-1)));
  if(!queue.length)throw Error('Unexpected state request');
  return ok(await queue.shift());
 }});
 const run=src=>vm.runInContext(src,ctx);
 run("render=()=>{};historyReplace=()=>{}");
 const visit=async(kind,reply)=>{
  queue.push(reply);
  await run("location.hash='#"+kind+"';navigate()");
 };
 await visit('sets',response('sets'));await visit('aplus',response('aplus'));
 return {run,visit,requests,queue};
}

test('返回已验证的工作区时恢复对应页面和完整企划，不复用可编辑草稿',async()=>{
 const {run,visit,requests}=await fixture();
 run("draft.cards[0].title='unsaved';state.projects[1].cards[0].title='mutated'");
 await visit('sets',{unchanged:true});
 assert.equal(run('state.setsPage.page'),1);
 assert.equal(run('state.jobs[0].id'),'sets');
 await visit('aplus',{unchanged:true});
 assert.equal(run('state.setsPage'),undefined);
 assert.equal(run('draft.cards[0].title'),'aplus');
 assert.equal(run('state.jobs[0].id'),'aplus');
 assert.deepEqual(requests.slice(-2).map(r=>r[1]),['sets','aplus']);
 assert.equal(requests.filter(([url])=>url.startsWith('/api/projects/')).length,2);
});

test('切回套图时以套图版本合并页外变动、已完成任务及更新后的企划',async()=>{
 const {run,visit,requests}=await fixture();
 const rows=row=>({created:[],removed:[],rows:[row]});
 await visit('sets',{revision:'s2',setsPage:{...page,count:20},delta:{
  projects:rows({...project('sets'),updatedAt:'v2',cards:[{title:'updated'}]}),
  jobs:rows({id:'sets',projectId:'sets',status:'succeeded'})
 }});
 assert.equal(requests.at(-1)[1],'sets');
 assert.equal(run('draft.cards[0].title'),'updated');
 assert.equal(run('state.jobs.length'),1);
 assert.equal(run('state.jobs[0].status'),'succeeded');
 assert.equal(run('state.setsPage.count'),20);
 await visit('aplus',{unchanged:true});
 await visit('sets',{unchanged:true});
 assert.equal(requests.at(-1)[1],'s2');
 assert.equal(run('draft.cards[0].title'),'updated');
});

test('旧版本失效时接受整份新响应，请求失败时不展示缓存的另一页',async()=>{
 const {run,visit}=await fixture();
 await assert.rejects(visit('sets',Promise.reject(Error('offline'))),/offline/);
 assert.equal(run('state.revision'),'aplus');
 const fresh=response('sets');
 fresh.revision='new-user';
 fresh.projects=[{...project('sets'),product:'new'}];
 fresh.jobs=[];
 await visit('sets',fresh);
 assert.equal(run('draft.product'),'new');
 assert.equal(run('state.jobs.length'),0);
});

test('较早的切换请求迟到，不能覆盖当前页面',async()=>{
 const {run,queue}=await fixture();
 const slow=Promise.withResolvers();
 queue.push(slow.promise,{unchanged:true});
 const first=run("draft=null;route='sets';location.hash='#sets';refresh({navigation:true})");
 await run("route='aplus';location.hash='#aplus';refresh({navigation:true})");
 slow.resolve(response('sets'));assert.equal(await first,false);
 assert.equal(run('state.revision'),'aplus');
});

test('翻页后再返回套图，使用服务器回传的新页内容且不混入 A+ 任务',async()=>{
 const {run,visit,requests,queue}=await fixture();
 await visit('sets',{unchanged:true});
 queue.push({revision:'page2',delta:{},setsPage:{...page,page:2,count:20},jobs:[{id:'second'}],batches:[]});
 await run('setsPage=2;refresh({gallery:true})');
 assert.equal(run('state.jobs[0].id'),'second');
 await visit('aplus',{unchanged:true});
 await visit('sets',{revision:'page1',delta:{},setsPage:{...page,count:20},jobs:[{id:'first'}],batches:[]});
 const stateCall=requests.filter(([url])=>url.startsWith('/api/state')).at(-1);
 assert.match(stateCall[0],/setsPage=1/);
 assert.equal(stateCall[1],'page2');
 assert.equal(run('state.jobs[0].id'),'first');
 assert.equal(run('setsPage'),1);
});

test('跨模块导航等待期间不重复轮询，打开后恢复任务更新',async()=>{
 const {run,queue,requests}=await fixture();
 const slow=Promise.withResolvers();
 queue.push(slow.promise);
 const visit=run("draft=null;route='sets';location.hash='#sets';refresh({navigation:true})");
 const count=requests.length;
 assert.equal(await run('refresh({poll:true})'),false);
 assert.equal(requests.length,count);
 slow.resolve({unchanged:true});await visit;
 queue.push({revision:'finished',setsPage:page,delta:{jobs:{created:[],removed:[],rows:[{id:'sets',status:'succeeded'}]}}});
 await run("draft={id:'sets',kind:'sets'};refresh({poll:true})");
 assert.equal(run('state.jobs[0].status'),'succeeded');
});
