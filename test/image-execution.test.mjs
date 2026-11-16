import test from 'node:test';
import assert from 'node:assert/strict';
import {compileImageExecution} from '../lib/image-execution.mjs';
const p={kind:'sets',language:'简体中文',material:'玻璃',assetIds:['a','b'],brief:'5. 具体参数\n高度：20cm\n容量：190ml',globalVisualDirection:'其他图片：双杯碰杯与红色背景',productUnderstanding:{recognition:{visual_features:{color:'过期紫色'}}},commercialVisual:{visualSystem:{构图规范:'全套旧布局'}}};
const c={typeId:'poster',cateName:'营销主图',imgRatio:'3:4',referenceAssetIds:['a'],prompt:'单杯侧放于米白桌面，左侧柔光。右上标题准确为“日常的一抹色彩”，下方留白，空杯不加道具。'};
test('final execution preserves the entire card and excludes unrelated reports and parameters',()=>{
 const before=structuredClone({p,c});const {prompt,execution}=compileImageExecution(p,c);
 assert.ok(prompt.includes(c.prompt));assert.match(prompt,/3:4/);assert.match(prompt,/玻璃/);
 for(const text of ['双杯碰杯','全套旧布局','过期紫色','190ml','20cm'])assert.ok(!prompt.includes(text));
 assert.equal(execution.includesSharedPlan,false);assert.deepEqual({p,c},before);
});
test('specifications retain original values and measurement note; no-copy excludes extra parameter data',()=>{
 const spec={...c,typeId:'specs',prompt:'完整商品居中，左侧高度线准确为20cm，容量190ml置于下方。'};
 const normal=compileImageExecution(p,spec).prompt;assert.match(normal,/尺寸为手工测量，以实物为准/);assert.match(normal,/20cm/);assert.match(normal,/190ml/);
 const silent=compileImageExecution({...p,language:'无文案'},{...spec,prompt:'完整空杯，不添加文字'}).prompt;
 assert.doesNotMatch(silent,/20cm|190ml|尺寸为手工测量/);assert.match(silent,/覆盖方案中残留的加字要求/);
});
test('multi-SKU execution only contains selected product mapping and its parameters',()=>{
 const project={...p,multiSku:true,skus:[{id:'one',name:'内部款式甲',assetIds:['a'],specs:'容量：190ml',material:'玻璃'},{id:'two',name:'内部款式乙',assetIds:['b'],specs:'容量：350ml',material:'陶瓷'}]};
 const out=compileImageExecution(project,{...c,typeId:'specs',skuIds:['two'],referenceAssetIds:['b'],prompt:'展示本款完整商品及已知规格'}).prompt;
 assert.match(out,/350ml/);assert.match(out,/陶瓷/);assert.doesNotMatch(out,/190ml|内部款式甲|内部款式乙/);assert.match(out,/referenceImages":\[1\]/);
});
