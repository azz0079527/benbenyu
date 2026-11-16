import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
test('重新策划期间隐藏旧内容和执行按钮，完成或失败后可恢复',async()=>{
 const source=(await readFile(new URL('../public/app.js',import.meta.url),'utf8')).replace('await refresh();await navigate();','');
 const c=vm.createContext({document:{addEventListener(){}},window:{addEventListener(){}},setInterval(){},setTimeout(){},clearTimeout(){},performance,crypto:globalThis.crypto});
 vm.runInContext(source,c);
 vm.runInContext("draft={id:'p',kind:'sets',product:'杯子',count:1,cards:[{id:'old'}],globalVisualDirection:'旧视觉指导',planningStatus:'running'};planningPending=true;card=()=>'<article>旧任务</article>';isSampleProject=()=>false",c);
 let html=vm.runInContext('planDrawer()',c);
 assert.ok(!html.includes('旧视觉指导'));
 assert.ok(!html.includes('旧任务'));
 assert.ok(!html.includes('data-action="generate"'));
 assert.ok(!html.includes('data-action="export"'));
 assert.match(html,/正在策划方案/);
 vm.runInContext("planningPending=false;draft.planningStatus='failed'",c);
 html=vm.runInContext('planDrawer()',c);
 assert.match(html,/旧视觉指导/);assert.match(html,/旧任务/);
});
