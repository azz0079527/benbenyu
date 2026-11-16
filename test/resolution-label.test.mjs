import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
test('按配置标注分辨率档位，横竖比例切换保持1K、2K、4K',async()=>{
 let source=await readFile(new URL('../public/app.js',import.meta.url),'utf8');source=source.replace('await refresh();await navigate();','');
 const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
 const c=vm.createContext({document:{addEventListener(){}},window:{addEventListener(){}},setInterval(){},clearTimeout(){},setTimeout(){},console,performance,crypto:globalThis.crypto});vm.runInContext(source,c);c.fixture=config;vm.runInContext('state={config:fixture}',c);
 for(const [key,size] of Object.entries(config.sizes)){
  const tier=key.match(/-(2K|4K)$/)?.[1]||'1K';c.size=size;
  assert.equal(vm.runInContext("optionLabel('size',size)",c),tier);
  for(const ratio of config.ratios){c.ratio=ratio;assert.equal(vm.runInContext('resizedTaskSize(size,ratio)',c),config.sizes[ratio+(tier==='1K'?'':'-'+tier)]);}
 }
});
