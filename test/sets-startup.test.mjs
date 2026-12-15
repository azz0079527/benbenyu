import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {workspaceContext} from './helpers/workspace-context.mjs';

const boot=await readFile(new URL('../public/boot.js',import.meta.url),'utf8');
async function startup(hash,fail=false){
 const requests=[],status={},button={addEventListener(k,f){this[k]=f}};
 const context=vm.createContext({
  location:{hash,reload(){status.reloaded=true}},window:{addEventListener(){}},
  document:{body:{dataset:{}},querySelector:q=>q==='#app > .loading'?{append(_,b){status.retry=b},set textContent(t){status.message=t}}:null,createElement:()=>button},
  requireLogin:async()=>{status.logged=true},currentAccount:()=>({role:'user'}),
  fetch:async(url,{headers})=>{assert.ok(status.logged);requests.push({url,headers});return {ok:true}},
  load:async path=>{if(path==='/shop.js'&&fail)throw Error('missing shop.js');return {}},
  console:{info(){},error(){}}
 });
 const code=boot.slice(boot.indexOf('function startupFailed'),boot.indexOf('const labRoute=')).replaceAll('import(','load(');
 await vm.runInContext(code+'}\nstart().catch(startupFailed)',context);
 return {context,requests,status};
}

test('登录后只为套图普通第一页预读，企划与版本必须匹配',async()=>{
 for(const hash of ['#home','#sets-lab','#aplus','#sets/invalid/other'])assert.equal((await startup(hash)).requests.length,0);
 const {context,requests}=await startup('#sets/p');
 assert.equal(requests.length,1);
 const [{url,headers}]=requests;
 assert.equal(headers['X-Active-Project'],'p');
 const take=context.ShelfieInitialSets;
 assert.equal(take(url+'2',headers),null);
 assert.equal(take(url,{...headers,'X-Active-Project':'other'}),null);
 assert.equal(take(url,{...headers,'X-State-Revision':'changed'}),null);
 assert.ok((await take(url,headers)).ok);
 context.location.hash='#home';
 assert.equal(take(url,headers),null);
});

test('启动依赖缺失时退出等待，提供手动重试且清除预读',async()=>{
 const {context,status}=await startup('#sets',true);
 assert.match(status.message,/加载失败/);
 assert.equal(context.ShelfieInitialSets,undefined);
 assert.equal(status.retry.textContent,'重新加载');
 status.retry.click();assert.equal(status.reloaded,true);
});

test('首屏复用一次状态请求，完成检查直接提供编辑详情，失败才补读',async()=>{
 for(const fail of [false,true]){
  const calls=[],project={kind:'sets',id:'p',product:'杯子',cards:[],updatedAt:'v1'};
  const snapshot={revision:'1',projects:[{id:'p',kind:'sets',summaryOnly:true,workspaceReset:true,updatedAt:'v1'}],assets:[],jobs:[],batches:[],config:{},setsPage:{page:1,activity:[]}};
  const ok=data=>({ok:true,json:async()=>structuredClone(data)});
  const {context}=await startup('#sets');
  const ctx=await workspaceContext({location:{hash:'#sets'},console:{error(){}},
   ShelfieInitialSets:async(url,h)=>{assert.ok(await context.ShelfieInitialSets(url,h));return ok(snapshot)},
   fetch:async(url,options)=>{
    calls.push([url,options.method]);
    if(fail&&options.method==='POST')throw Error('offline');
    return ok(project);
   }});
  const run=code=>vm.runInContext(code,ctx);
  await run('render=()=>{};historyReplace=()=>{};startWorkspace()');
  assert.equal(run('draft.product'),'杯子');
  assert.equal(run('state.projects[0].product'),'杯子');
  assert.equal(run('globalThis.ShelfieInitialSets'),undefined);
  assert.deepEqual(calls,[['/api/projects/p/refresh-completed-sets','POST'],...(fail?[['/api/projects/p','GET']]:[])]);
  await run("refreshCompletedSetsProject(draft)");
  assert.equal(calls.length,fail?2:1);
 }
});

test('已有企划建立摘要索引后，编辑、转移与删除即时反映到各账号',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const {createSummaryReader}=await import('../lib/workspace-view.mjs');
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('CREATE TABLE records(kind TEXT,id TEXT,body TEXT,PRIMARY KEY(kind,id))');
  const save=db.prepare("INSERT OR REPLACE INTO records VALUES('projects','p',?)");
  save.run(JSON.stringify({id:'p',userId:'a',kind:'sets',workspaceClosed:false,cards:[]}));
  const read=createSummaryReader(db);
  assert.equal(read('a')[0].workspaceClosed,false);
  assert.equal(read('a')[0].cardCount,0);
  save.run(JSON.stringify({id:'p',userId:'b',kind:'sets',cards:[{prompt:'detail'}],assetIds:['a'],projectSpaceId:null}));
  assert.deepEqual(read('a'),[]);
  assert.deepEqual(read('b'),[{id:'p',kind:'sets',assetIds:['a'],projectSpaceId:null,summaryOnly:true,cardCount:1}]);
  assert.deepEqual(read(null),read('b'));
  db.exec('DELETE FROM records');
  assert.deepEqual(read(null),[]);
 }finally{db.close();}
});

test('套图启动跳过工具包，共享依赖只加载一次，服装与复刻只绑定一次',async()=>{
 const {context:c}=await startup('#sets');
 const imports=[],binds=[];
 c.load=async path=>imports.push(path);
 c.ShelfieClothing={bind:ctx=>binds.push(ctx)};
 c.ShelfieReplica={bind:ctx=>binds.push(ctx)};
 const open=kind=>c.ShelfieLoadWorkspace(kind,()=>kind);
 await Promise.all(['home','sets','aplus'].map(open));
 assert.deepEqual(imports,[]);
 await Promise.all(['clothing','clothing','replica','replica','closeup','highlights','whitebg'].map(open));
 assert.deepEqual(imports,['/talent.js','/clothing.js','/replica.js','/whitebg.js']);
 assert.deepEqual(binds.sort(),['clothing','replica']);
});

test('工具加载失败或过期时保留当前草稿，不触发离开或保存',async()=>{
 const {context:c}=await startup('#sets');
 c.load=async()=>{throw Error('missing highlights.js')};
 const ctx=await workspaceContext({ShelfieLoadWorkspace:c.ShelfieLoadWorkspace,location:{hash:'#closeup'}});
 const run=code=>vm.runInContext(code,ctx);
 run("state={};route='sets';draft={kind:'sets',id:'p',brief:'未保存'};dirty=true;planDrawerOpen=true;historyReplace=h=>location.hash=h;leaveWorkspace=save=()=>{throw Error('unexpected save')}");
 await assert.rejects(run('navigate()'),/加载失败/);
 assert.equal(ctx.location.hash,'#sets/p');
 c.load=async()=>{ctx.location.hash='#home'};
 await run("location.hash='#highlights';navigate()");
 assert.equal(run("route==='sets'&&dirty&&planDrawerOpen&&draft.brief==='未保存'"),true);
});
