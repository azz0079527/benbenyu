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

test('support constraints supplement execution without rewriting the card or requiring new props',()=>{
 const card={...c,prompt:'一支普通香烟架在朝向前方的烟槽上，接触稳定自然。标题“闲叙从容”。'};
 const before=structuredClone({p,card});
 const out=compileImageExecution(p,card);
 assert.ok(out.prompt.includes(card.prompt));
 for(const requirement of ['烟身须平直、呈圆柱','滤嘴不扭转、不变形、不与烟身错位','结构分界清楚','不与玻璃或其他承托面融成一块','不得为了构图、透视或装饰','写进提示词不等于成图已经合格'])assert.ok(out.prompt.includes(requirement));
 const noProps=compileImageExecution(p,c).prompt;
 assert.match(noProps,/仅适用于本卡已有的物体和动作，不新增道具或使用动作/);
 assert.match(noProps,/默认不画香烟/);
 assert.doesNotMatch(noProps,/烟灰缸|滤嘴|烟槽/);
 assert.deepEqual({p,card},before);
});

test('execution defaults to no tobacco props and does not treat AI card requests as user authorization',()=>{
 const project={...p,platform:'抖音电商'};const before=structuredClone(project);
 const out=compileImageExecution(project,{...c,prompt:'烟槽上加一支烟，烟雾升起。'}).prompt;
 for(const text of ['默认不画香烟、烟头','不等于用户明确要求','用户要求不出现','本图职责不允许出现','不是实时合规认证','目标平台：抖音电商','没有可辨认的本项目用户明确要求时，按默认不画执行'])assert.ok(out.includes(text));
 assert.deepEqual(project,before);
});
