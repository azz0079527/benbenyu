import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {directions,categoryTemplates,presetPlan,galleryFields} from '../lib/gallery.mjs';
test('现有工作台模板保留上传区、材质并展示逐张任务和参数图用途',async()=>{
  const root=new URL('../',import.meta.url),config=JSON.parse(await readFile(new URL('config/tools.json',root),'utf8'));Object.assign(config,{directions,categoryTemplates});
  let source=await readFile(new URL('public/app.js',root),'utf8');source=source.replace('await refresh();await navigate();','');
  const context=vm.createContext({document:{addEventListener(){}},window:{addEventListener(){}},setInterval(){},clearTimeout(){},setTimeout(){},console,performance,structuredClone,crypto:globalThis.crypto});vm.runInContext(source,context);
  const p={id:'project',name:'玻璃杯企划',kind:'sets',product:'紫色杯',material:'高硼硅',brief:'容量320mL',style:'紫色与暖金',market:'中国大陆',platform:'抖音电商',language:'简体中文',count:2,ratio:'1:1',quality:'auto',mode:'demo',assetIds:['product','spec'],...galleryFields({assetIds:['product','spec'],assetPurposes:{spec:'spec'},planningMode:'free',directionCounts:{poster:1,scene:1}}, {},config)};Object.assign(p,presetPlan(p,config));
  context.fixture={config,assets:[{id:'product',url:'/files/product',name:'原图',source:'upload',mime:'image/png'},{id:'spec',url:'/files/spec',name:'参数图',source:'upload',mime:'image/png'}],settings:{textReady:true,imageReady:false,allowed:false,textModel:'mock'},jobs:[],batches:[],projects:[p]};context.project=p;
  const html=vm.runInContext('state=fixture;draft=project;route="sets";workbench()',context);
  for(const label of ['upload-preview-grid','材质（可选填）','高硼硅','纳钙玻璃','参数图 · 仅提取资料','组图方式','执行方式','整套统一视觉指导','独立生成提示词','任务参考图'])assert.ok(html.includes(label),label);
  assert.ok(!html.includes('任务图片模型'));assert.ok(!html.includes('data-key="model"'));
  assert.equal((html.match(/<article\b[^>]*class="[^"]*\bplan-card\b[^"]*"/g)||[]).length,2);assert.equal((html.match(/data-task-ref=/g)||[]).length,2);
  const stack=[],voids=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
  for(const match of html.matchAll(/<\/?([a-z][a-z0-9-]*)\b[^>]*>/g)){const tag=match[1];if(voids.has(tag))continue;if(match[0].startsWith('</'))assert.equal(stack.pop(),tag,'HTML结构闭合：'+match[0]);else stack.push(tag);}assert.equal(stack.length,0);
});

