import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {directions,categoryTemplates,presetPlan,galleryFields} from '../lib/gallery.mjs';
import {workspaceContext} from './helpers/workspace-context.mjs';
async function render(){
  const root=new URL('../',import.meta.url),config=JSON.parse(await readFile(new URL('config/tools.json',root),'utf8'));Object.assign(config,{directions,categoryTemplates});
  const context=await workspaceContext();
  const p={id:'project',name:'玻璃杯企划',kind:'sets',product:'紫色杯',material:'高硼硅',brief:'容量320mL',style:'紫色与暖金',market:'中国大陆',platform:'抖音电商',language:'简体中文',count:2,ratio:'1:1',quality:'auto',mode:'demo',assetIds:['product','spec'],...galleryFields({assetIds:['product','spec'],assetPurposes:{spec:'spec'},planningMode:'free',directionCounts:{poster:1,scene:1}}, {},config)};
  Object.assign(p,presetPlan(p,config));
  context.fixture={config,assets:[{id:'product',url:'/files/product',name:'原图',source:'upload',mime:'image/png'},{id:'spec',url:'/files/spec',name:'参数图',source:'upload',mime:'image/png'}],settings:{textReady:true,imageReady:false,allowed:false,textModel:'mock'},jobs:[],batches:[],projects:[p]};
  context.project=p;
  const html=vm.runInContext('state=fixture;draft=project;route="sets";workbench()',context);
  return {html,p};
}
test('上传区与材质选择保留当前商品资料',async()=>{
  const {html}=await render();
  assert.match(html,/upload-preview-grid/);
  assert.match(html,/<select data-field="material"[^>]*>[^]*?value="高硼硅" selected>高硼硅/);
  assert.match(html,/value="钠钙玻璃"/);
  assert.match(html,/id="sets-spec-upload"/);
  assert.match(html,/aria-label="参数图的图片用途"[^>]*>[^<]*(?:<option[^>]*>[^<]*<\/option>)*<option value="spec" selected>/);
});
test('组图与策略入口可用，未选购买动机时禁用视觉方向探索',async()=>{
  const {html}=await render();
  assert.match(html,/组图方式/);
  for(const action of ['open-sets-visual','generate-sets-strategy','visual-analyze']){
    const buttons=html.match(/<button\b[^>]*>/g);
    assert.ok(buttons.some(b=>b.includes('data-action="'+action+'"')&&b.includes('disabled')===(action==='visual-analyze')),action);
  }
});
test('每张卡可编辑提示词，只有商品图可选作参考',async()=>{
  const {html,p}=await render();
  assert.match(html,/独立生成提示词/);
  assert.match(html,/任务参考图/);
  for(const c of p.cards){
    assert.ok(html.includes('data-task-ref="'+c.id+'" data-id="product"'));
    assert.ok(html.includes(c.id+'" data-key="prompt"'));
  }
  assert.doesNotMatch(html,/data-task-ref="[^"]+" data-id="spec"/);
  assert.ok(!html.includes('任务图片模型'));
  assert.ok(!html.includes('data-key="model"'));
  assert.equal((html.match(/<article\b[^>]*class="[^"]*\bplan-card\b[^"]*"/g)||[]).length,2);
  assert.equal((html.match(/data-task-ref=/g)||[]).length,2);
});
test('工作台标签闭合，允许 SVG 自闭合图形',async()=>{
  const {html}=await render();
  const stack=[],voids=new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
  for(const match of html.matchAll(/<\/?([a-z][a-z0-9-]*)\b[^>]*>/g)){
    const tag=match[1];
    if(voids.has(tag)||(stack.includes('svg')&&match[0].endsWith('/>')))continue;
    if(match[0].startsWith('</'))assert.equal(stack.pop(),tag,'HTML结构闭合：'+match[0]);
    else stack.push(tag);
  }
  assert.equal(stack.length,0);
});
