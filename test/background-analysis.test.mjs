import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
async function setup(){
 const source=(await readFile(new URL('../public/app.js',import.meta.url),'utf8')).replace('await refresh();await navigate();','');
 const c=vm.createContext({document:{addEventListener(){}},window:{addEventListener(){}},setInterval(){},setTimeout(){},clearTimeout(){},performance,structuredClone,crypto:globalThis.crypto});
 vm.runInContext(source,c);
 vm.runInContext(`
  state={settings:{textReady:true},assets:[{id:'image',source:'upload'}],projects:[],jobs:[],batches:[]};
  draft={id:'source',kind:'sets',product:'夜灯',assetIds:['image'],cards:[]};state.projects.push(draft);route='sets';
  globalThis.calls=[];globalThis.messages=[];globalThis.renderCount=0;
  updateBadges=()=>{};markDirty=()=>{dirty=true};save=async()=>{dirty=false};refresh=async()=>{};render=()=>{renderCount++};toast=m=>messages.push(m);
  globalThis.release=null;api=async(url)=>{calls.push(url);return new Promise(resolve=>release=resolve)};
 `,c);
 return c;
}
test('切走后分析继续，源企划保留，结果不覆盖其他模块草稿，返回能找回',async()=>{
 const c=await setup();
 const pending=vm.runInContext("runProductAnalysis('analyze')",c);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(vm.runInContext('busy',c),false);
 await vm.runInContext('leaveWorkspace()',c);
 assert.equal(vm.runInContext('calls.length',c),1,'切走不关闭仍在分析的源项目');
 vm.runInContext("draft={id:'other',kind:'single',brief:'正在编辑'};dirty=true;route='single';release({source:'ai',project:{id:'source',kind:'sets',brief:'AI结果',analysisTiming:{durationMs:23}}})",c);
 await pending;
 assert.equal(vm.runInContext('draft.brief',c),'正在编辑');
 assert.equal(vm.runInContext('dirty',c),true);
 assert.equal(vm.runInContext('renderCount',c),0);
 assert.equal(vm.runInContext("analysisRuns.get('source:analyze').status",c),'succeeded');
 assert.equal(vm.runInContext("analysisReturnProject('sets').id",c),'source');
});
test('同一商品防重复提交，返回原企划后正常回填，失败也解除运行状态',async()=>{
 const c=await setup();
 const pending=vm.runInContext("runProductAnalysis('visual')",c);
 await new Promise(resolve=>setImmediate(resolve));
 await vm.runInContext("runProductAnalysis('analyze')",c);
 assert.equal(vm.runInContext('calls.length',c),1);
 vm.runInContext("release({source:'ai',project:{id:'source',kind:'sets',styleDirections:['新方向'],visualTiming:{durationMs:15}}})",c);
 await pending;
 assert.equal(vm.runInContext('draft.styleDirections[0]',c),'新方向');
 assert.equal(vm.runInContext("projectAnalysisRunning('source')",c),false);
 vm.runInContext("draft.assetIds=['image'];api=async()=>{throw Error('模拟失败')}",c);
 await vm.runInContext("runProductAnalysis('analyze')",c);
 assert.equal(vm.runInContext("analysisRuns.get('source:analyze').status",c),'failed');
});
