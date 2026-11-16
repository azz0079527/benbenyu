import {test} from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFile} from 'node:fs/promises';
test('replica UI keeps input roles separate, clamps quantities, prevents destructive mode switching and submits through its own route',async()=>{
 const events={},calls=[];let paints=0,changed=0;
 const document={addEventListener:(name,fn)=>events[name]=fn,querySelector:()=>null,querySelectorAll:()=>[]};
 const sandbox={document,console,crypto:{randomUUID:()=> 'ui-test-request-12345'},Image:class{},FileReader:class{}};vm.createContext(sandbox);vm.runInContext(await readFile(new URL('../public/replica.js',import.meta.url),'utf8'),sandbox);
 const ctx={draft:{id:'p1',kind:'replica',name:'未命名商品企划',assetIds:[],updatedAt:'v1'},state:{settings:{imageReady:true,imageModel:'configured-image'},config:{imageModels:['configured-image']},assets:[],jobs:[],projects:[],batches:[]},imageModelLabel:v=>v,markDirty:()=>changed++,render:()=>paints++,save:async()=>{},refresh:async()=>{},withBusy:async fn=>fn(),api:async(...v)=>calls.push(v),toast:v=>calls.push(['toast',v])};
 const ui=sandbox.ShelfieReplica;ui.bind(ctx);const html=ui.workbench(ctx);assert.match(html,/data-replica-upload="reference"/);assert.match(html,/data-replica-upload="product"/);assert.match(html,/最多 2000 字/);assert.match(html,/configured-image/);assert.doesNotMatch(html,/Gpt-image-2/);
 const click=async dataset=>events.click({target:{closest:()=>({dataset,hasAttribute:k=>k==='data-replica-generate'&&dataset.generate})}});
 await click({replicaMode:'batch'});assert.equal(ctx.draft.replica.uploadMode,'batch');
 await events.change({target:{dataset:{replicaField:'quantity'},value:'999',hasAttribute:()=>false}});assert.equal(ctx.draft.replica.quantity,4);
 ctx.draft.assetIds=['product-1','product-2'];ctx.draft.replica.referenceIds=['ref-1','ref-2','ref-3'];
 await click({replicaMode:'single'});assert.equal(ctx.draft.replica.uploadMode,'batch');assert.equal(ctx.draft.assetIds.length,2);assert.ok(calls.some(c=>c[0]==='toast'&&c[1].includes('移除')));
 ctx.draft.name='<img src=x onerror=alert(1)>';const filled=ui.workbench(ctx);assert.match(filled,/共 <b data-replica-total>24/);assert.ok(filled.includes('&lt;img'));assert.ok(!filled.includes('<img src=x'));
 await click({generate:true});const submit=calls.find(c=>c[0]==='/api/projects/p1/replicate');assert.equal(submit[1],'POST');assert.equal(submit[2].updatedAt,'v1');assert.ok(submit[2].requestId);assert.ok(changed>=2&&paints>=3);
});

test('prompt drawer keeps tabs and drafts, applies templates, and requires confirmation before replacing polished text',async()=>{
 const events={},notices=[],requests=[];let modal='',closed=0;
 const document={addEventListener:(k,fn)=>events[k]=fn,querySelector:q=>q==='#dialog'?{close:()=>closed++}:q==='[data-replica-polished]'?{value:'确认后的柔和侧光'}:q==='.replica-system-list'?{scrollTop:0}:q==='[data-rt-system-preview]'?{textContent:''}:null,querySelectorAll:()=>[]};
 const sandbox={document,console,localStorage:{getItem:()=>null},crypto:{randomUUID:()=> 'test-uuid'}};vm.createContext(sandbox);vm.runInContext(await readFile(new URL('../public/replica.js',import.meta.url),'utf8'),sandbox);
 const ctx={draft:{id:'prompt-p1',kind:'replica',name:'测试',assetIds:[],replica:{prompt:'暖光',referenceIds:[]}},state:{settings:{textReady:true},assets:[],jobs:[],config:{imageModels:[]}},modal:html=>modal=html,render:()=>{},markDirty:()=>{},withBusy:fn=>fn(),toast:v=>notices.push(v),api:async(...args)=>{requests.push(args);return {prompt:'柔和侧光'};}};
 const ui=sandbox.ShelfieReplica;ui.bind(ctx);
 const click=async(dataset,attr)=>events.click({target:{closest:()=>({dataset,hasAttribute:k=>k===attr})}});
 await click({},'data-replica-prompt-tools');for(const text of ['AI生成','图片反推','视频反推','我的模板','系统模板'])assert.ok(modal.includes(text));assert.match(modal,/最多 6 张图片/);
 await click({rtTab:'system'});assert.equal((modal.match(/data-rt-system="/g)||[]).length,32);assert.equal((modal.match(/<section><h3>/g)||[]).length,8);assert.match(modal,/情人节礼赠氛围/);
 await click({rtSystem:'0'});await events.input({target:{dataset:{rtSystemField:'0'},value:'玻璃杯'}});assert.equal(ctx.draft.replica.prompt,'暖光');await click({rtSystemApply:''},'data-rt-system-apply');assert.match(ctx.draft.replica.prompt,/主体：玻璃杯；场景：纯白背景/);assert.equal(closed,1);
 ctx.draft.replica.prompt='暖光';await click({},'data-replica-polish');assert.equal(ctx.draft.replica.prompt,'暖光');assert.match(modal,/AI润色结果/);assert.equal(requests[0][0],'/api/replica/polish');
 await click({},'data-replica-apply-polish');assert.equal(ctx.draft.replica.prompt,'确认后的柔和侧光');assert.equal(closed,2);
});

