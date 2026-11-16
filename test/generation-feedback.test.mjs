import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

async function fixture(){
 const button={dataset:{action:'generate'},textContent:'开始逐图生成 →',setAttribute(k,v){this[k]=v;}};
 const source=(await readFile(new URL('../public/app.js',import.meta.url),'utf8')).replace('await refresh();await navigate();','');
 const ctx=vm.createContext({document:{addEventListener(){},querySelectorAll(){return [button];}},window:{addEventListener(){}},setInterval(){},setTimeout(){},clearTimeout(){},console,performance,crypto:globalThis.crypto});
 vm.runInContext(source,ctx);vm.runInContext("draft={id:'p',kind:'aplus'};state={jobs:[]};",ctx);
 return {ctx,button,run:s=>vm.runInContext(s,ctx)};
}
test('提交、排队、部分完成及失败均在生成按钮显示，并隔离其他企划',async()=>{
 const {run,button}=await fixture();run("generationSubmitting='p';updateGenerationFeedback()");assert.equal(button.textContent,'正在提交生成任务…');assert.equal(button.disabled,true);
 run("generationSubmitting=null;state.jobs=[{projectId:'other',status:'running'},{projectId:'p',cardId:'a',batchId:'b',status:'succeeded',createdAt:'2026-11-09'},{projectId:'p',cardId:'b',batchId:'b',status:'queued',createdAt:'2026-11-09'}];updateGenerationFeedback()");
 assert.match(button.textContent,/生成中 · 1\/2/);assert.equal(button.disabled,true);
 run("state.jobs[2].status='failed';updateGenerationFeedback()");assert.match(button.textContent,/1 张失败/);assert.equal(button.disabled,false);assert.equal(button['aria-busy'],'false');
 run("state.jobs[2].status='succeeded';updateGenerationFeedback()");assert.equal(button.textContent,'生成完成 · 再次生成');
});
test('请求等待时立即反馈，阻止重复提交，失败后恢复按钮',async()=>{
 const {ctx,run,button}=await fixture();let reject;const waiting=new Promise((_,r)=>reject=r);ctx.waiting=waiting;
 run("prepareModelAction=()=>{};save=async()=>{};api=()=>waiting;toast=()=>{};");
 const pending=run('generate()');assert.equal(button.textContent,'正在提交生成任务…');assert.equal(button.disabled,true);
 await run('generate()');reject(new Error('网络连接失败'));await assert.rejects(pending,/网络连接失败/);
 assert.equal(button.textContent,'开始逐图生成 →');assert.equal(button.disabled,false);
});
