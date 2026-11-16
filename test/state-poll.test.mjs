import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

test('状态轮询防止重叠，失败后恢复，隐藏时暂停，无变化时保留图片节点',async()=>{
 const source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const start=source.indexOf('let statePollPending=false;');
 const end=source.indexOf('},1500);',start)+9;
 let tick,release,calls=0,writes=0,markup='first';
 const el={set innerHTML(value){writes++;}};
 const document={hidden:false};
 const context=vm.createContext({document,state:{projects:[],jobs:[{status:'running'}]},draft:{kind:'sets'},route:'sets',dirty:false,
  setInterval(fn){tick=fn},refresh(){calls++;return new Promise((resolve,reject)=>{release={resolve,reject}})},
  $(){return el},projectResultsView(){return markup},updateGenerationFeedback(){},clothingContext(){return {}},structuredClone});
 vm.runInContext(source.slice(start,end),context);
 const first=tick();await tick();assert.equal(calls,1);release.resolve();await first;assert.equal(writes,1);
 const second=tick();release.resolve();await second;assert.equal(writes,1);
 markup='changed';const third=tick();release.resolve();await third;assert.equal(writes,2);
 const failed=tick();release.reject(Error('offline'));await failed;
 const retry=tick();assert.equal(calls,5);release.resolve();await retry;
 document.hidden=true;await tick();assert.equal(calls,5);
 document.hidden=false;const resumed=tick();assert.equal(calls,6);release.resolve();await resumed;
});
