import {test} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import vm from 'node:vm';
test('策划进度按真实运行状态展示，完成或失败收起，时间实时更新并转义资料',async()=>{
 const source=(await readFile(new URL('../public/app.js',import.meta.url),'utf8')).replace('await refresh();await navigate();','');let clock={};
 const c=vm.createContext({document:{addEventListener(){},querySelector(){return clock;}},window:{addEventListener(){}},setInterval(){},setTimeout(){},clearTimeout(){},performance,crypto:globalThis.crypto});vm.runInContext(source,c);
 vm.runInContext("draft={id:'p',planningStatus:'running',planningStartedAt:new Date(Date.now()-5000).toISOString(),product:'<script>',platform:'Amazon',language:'无文案',count:5,style:'自然',cards:[]}",c);
 let html=vm.runInContext('planningProgress(draft)',c);assert.match(html,/等待方案返回/);assert.match(html,/5 张/);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);
 vm.runInContext('updatePlanningProgress()',c);assert.match(clock.textContent,/已用 5/);
 vm.runInContext("draft.planningStatus='ready'",c);assert.equal(vm.runInContext('planningProgress(draft)',c),'');
 vm.runInContext("draft.planningStatus='failed'",c);assert.equal(vm.runInContext('planningProgress(draft)',c),'');
 vm.runInContext("planningProjects.add('p')",c);assert.match(vm.runInContext('planningProgress(draft)',c),/正在策划方案/);
});
