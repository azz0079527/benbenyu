import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
test('AI模特表单、重复提交保护与人工选定基准模特',async()=>{
 const listeners={};let html='',closed=false,requests=0,saves=0;const dialog={classList:{add(){},remove(){}},close(){closed=true}};
 const document={addEventListener(k,fn){(listeners[k]||=[]).push(fn)},querySelector(q){return q==='#dialog'?dialog:null}};
 const c=vm.createContext({document,crypto:globalThis.crypto});vm.runInContext(await readFile(new URL('../public/talent.js',import.meta.url),'utf8'),c);
 let release;const gate=new Promise(r=>release=r);let payload;
 const ctx={draft:{id:'p',assetIds:['garment'],cards:[{id:'scene'}],modelAssetId:'old',globalImageModel:''},state:{settings:{imageReady:true,imageModel:'configured-image'},assets:[{id:'new-model',url:'/files/new-model',name:'新模特'}],talentJobs:[]},esc:v=>String(v??''),btn:(a,t)=>'<button data-action="'+a+'">'+t+'</button>',modal(v){html=v},save:async()=>{saves++},markDirty(){},render(){},toast(){},api:async(url,method,b)=>{requests++;payload=b;await gate;return {}},refresh:async()=>{ctx.state.talentJobs=[{id:'j',name:'新模特',projectId:'p',status:'succeeded',resultId:'new-model',config:{gender:'女',age:'青年',appearance:'亚洲人',body:'标准'}}]}};
 c.ctx=ctx;vm.runInContext('ShelfieTalents.open(ctx)',c);assert.match(html,/AI 定制模特/);for(const name of ['gender','age','appearance','body','details'])assert.ok(html.includes('name="'+name+'"'));assert.match(html,/maxlength="300"/);assert.equal(ctx.draft.modelAssetId,'old');
 listeners.input[0]({target:{closest(){return true},name:'details',value:'黑色短发'}});
 const event={target:{id:'talent-form'},preventDefault(){}};const pending=listeners.submit[0](event);await Promise.resolve();await Promise.resolve();await listeners.submit[0](event);assert.equal(requests,1);assert.equal(payload.config.details,'黑色短发');release();await pending;assert.equal(ctx.draft.modelAssetId,'old');
 await listeners.click[0]({target:{closest(){return {dataset:{talentAction:'choose',id:'new-model'}}}}});assert.equal(ctx.draft.modelAssetId,'new-model');assert.equal(ctx.draft.clothingStale,true);assert.equal(closed,true);assert.equal(saves,2);
});
