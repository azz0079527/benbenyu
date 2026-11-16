import fs from 'node:fs';
import assert from 'node:assert/strict';
const source=fs.readFileSync('D:/电商/APP/chatGPT/shiguang-studio/public/app.js','utf8');
const helpers=source.split('\n').filter(l=>l.startsWith('function showAiWritingProgress(')||l.startsWith('async function withBusy(')).join('\n');
const task=await takeOverTaskSpace(2),page=await task.newPage();
try{
 await page.goto('http://127.0.0.1:4318/');
 const result=await page.evaluate(`(async()=>{let busy=false;const updateBadges=()=>{};${helpers};let resolve;const pending=withBusy(()=>new Promise(r=>resolve=r),'AI 正在分析商品与核心卖点，请稍候…');const visible=document.querySelector('#ai-writing-progress')?.textContent;document.querySelector('#content').innerHTML='<p>模拟页面更新</p>';const survives=!!document.querySelector('#ai-writing-progress');await withBusy(async()=>{},'重复点击');const count=document.querySelectorAll('#ai-writing-progress').length;resolve();await pending;const removedOnSuccess=!document.querySelector('#ai-writing-progress');let errorSeen=false;try{await withBusy(async()=>{throw Error('模拟错误')},'AI 正在分析视觉方向，请稍候…');}catch{errorSeen=true;}return {visible,survives,count,removedOnSuccess,errorSeen,removedOnFailure:!document.querySelector('#ai-writing-progress'),busy};})()`);
 assert.match(result.visible,/核心卖点/);assert.equal(result.survives,true);assert.equal(result.count,1);assert.equal(result.removedOnSuccess,true);assert.equal(result.removedOnFailure,true);assert.equal(result.errorSeen,true);assert.equal(result.busy,false);console.log(result);
}finally{await page.close();await task.handOff();}
