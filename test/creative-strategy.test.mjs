import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {strategySources,strategyPlanningPrompt,normalizeCreativeStrategy,strategyExecutionGuidance} from '../lib/creative-strategy.mjs';
import {setsPurchaseStrategyInput,setsPurchaseStrategyPrompt,normalizeSetsPurchaseStrategy} from '../lib/sets-purchase-strategy.mjs';
import {legacySetsStrategyKey,setsStrategyKey,selectedSetsStrategy,upgradeLegacySetsStrategy} from '../lib/sets-strategy-selection.mjs';
import {galleryFields,galleryPrompt,structuredPlan,snapshotBatch} from '../lib/gallery.mjs';
import {explorationSeed} from '../lib/exploration.mjs';
import {marketingReviewPrompt} from '../lib/marketing-review.mjs';
import {visualReviewPrompt} from '../lib/visual-review.mjs';
import {strategyFixture,purchaseStrategyFixture} from './helpers/creative-strategy.mjs';
import vm from 'node:vm';
import {purchaseAudienceGuidance} from '../lib/purchase-audience-input.mjs';
const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url)));
const input={id:'p',kind:'sets',product:'杯',brief:'1. 产品名称\n杯\n2. 核心卖点\n透明杯身\n3. 适用人群\n喜欢餐桌搭配的人\n4. 期望场景\n建议：聚会\n5. 具体参数\n高度：20cm',analysisSource:'ai',style:'空杯，不加人物',assetIds:['a','spec'],assetPurposes:{spec:'spec'},mainCount:1,detailCount:0,ratio:'1:1',quality:'auto',language:'简体中文',planningMode:'free',freeTypes:[{id:'p',typeId:'poster',count:1}]};
const p={...input,...galleryFields(input,{},config)};
const response=()=>({creativeStrategy:strategyFixture(),globalVisualDirection:'传播主题：测试主题',items:[{name:'主图',role:'让人了解配色',prompt:'空杯与简洁环境',referenceImageNumbers:[1]}]});

test('策略请求仅过滤资料副本，主次人群仅传沟通特征，主题空值不冒充指定主题',()=>{
 const brief='1. 产品名称\n淡紫杯茎杯\n\n2. 核心卖点\n透明杯身\n\n3. 适用人群\n建议：喜欢雅致餐桌搭配的家居待客人\n\n4. 期望场景\n建议：朋友小聚盛放果茶\n\n5. 具体参数\n口径：42±1MM\n高度：261±1MM\n容量：190±10ML\n重量：136±10G\n\n资料核对提醒\n材质待核对\n\n6. 目标平台及平台风格\n首屏清晰画面，淡紫色配色，居中构图，文案语气清新松弛';
 const project={...p,product:'淡紫杯茎杯',brief,platform:'抖音电商',market:'中国大陆',language:'简体中文',userRequirements:'',manualTheme:'',purchaseAudience:{primaryId:'white-collar',secondaryId:'middle-class'}};
 const before=structuredClone(project);
 const input=setsPurchaseStrategyInput(project),prompt=setsPurchaseStrategyPrompt(project,input);
 const sentBrief=JSON.parse(prompt.split('策略用商品简报（引用编号仅用于本次请求）：')[1].split('\n')[0]);
 assert.doesNotMatch(prompt,/适用人群|雅致餐桌搭配|目标平台及平台风格|首屏清晰画面|淡紫色配色|居中构图|清新松弛|主人群互斥|客单价最高|原手册口径|年龄和城市线级上可能重叠/);
 for(const literal of ['淡紫杯茎杯','透明杯身','42±1MM','261±1MM','190±10ML','136±10G','材质待核对','建议：朋友小聚盛放果茶'])assert.ok(sentBrief.includes(literal),literal);
 for(const literal of ['市场：中国大陆','平台：抖音电商','语种：简体中文','新锐白领','资深中产','25-35 岁','36-50 岁','品质生活与自我提升','长期价值'])assert.ok(prompt.includes(literal),literal);
 assert.doesNotMatch(prompt,/其他已提供规格文字：|用户要求：|已指定传播主题：/);
 assert.match(prompt,/用户未指定传播主题，可在输出中提出推荐传播主题/);
 assert.deepEqual(project,before);
 const visual=purchaseAudienceGuidance(project,'visual');
 assert.match(visual,/"visual"/);
 assert.doesNotMatch(visual,/"traits"|strategyTraits/);
 const noAudience={...project,purchaseAudience:null};
 const unselected=setsPurchaseStrategyPrompt(noAudience,setsPurchaseStrategyInput(noAudience));
 assert.doesNotMatch(unselected,/雅致餐桌搭配|"primary"|新锐白领|资深中产/);
 assert.match(unselected,/本轮不设人群约束/);
 const manualTheme='  一杯，留住好时光。  ';
 const specified=setsPurchaseStrategyPrompt({...project,manualTheme},input);
 assert.ok(specified.includes('已指定传播主题：'+JSON.stringify(manualTheme)));
 assert.doesNotMatch(specified,/用户未指定传播主题/);
 const modelShape=JSON.parse(prompt.split('只返回 JSON：')[1].replace(/。$/,''));
 assert.deepEqual(Object.keys(modelShape.creativeStrategy.directions[0]),['id','motivation','basis','occasion','tradeoff']);
});

test('简报标题格式和换行兼容，过滤后仍保留后续资料和原规格空格',()=>{
 for(const newline of ['\n','\r\n'])for(const [audience,platform] of [
  ['3. 适用人群','6. 目标平台及平台风格'],
  ['3、适用人群建议：','6．目标平台及平台风格：'],
  ['适用人群\\建议','目标平台及平台风格'],
  ['### 3. 适用人群','### 6. 目标平台及平台风格'],
 ]){
  const keep=['1. 产品名称','杯','2. 核心卖点','透明杯身'];
  const tail=['4. 期望场景','建议：聚会','5. 具体参数','口径：42 ± 1 MM','资料核对提醒','材质待核对'];
  const after=['7. 其他资料','明确提供的补充资料'];
  const brief=[...keep,audience,'人群建议干扰',...tail,platform,'平台画面干扰',...after].join(newline);
  const input=setsPurchaseStrategyInput({...p,brief});
  assert.equal(input.brief,[...keep,...tail,...after].join(newline));
 }
 const mothers=purchaseAudienceGuidance({...p,purchaseAudience:{primaryId:'mothers',secondaryId:null}},'strategy');
 assert.match(mothers,/家庭消费中的重要购买决策者/);
 assert.doesNotMatch(mothers,/主人群互斥|同一套素材的主人群/);
});
test('AI suggestions remain inspiration and stored external cases are ignored, user preferences stay explicit',()=>{
 const sources=strategySources({...p,webResearch:{scope:'commerce-images',status:'succeeded',sources:[{analysis:{takeaway:'可参考双杯'}}]}});
 assert.equal(sources.find(s=>s.text==='喜欢餐桌搭配的人').kind,'inspiration');
 assert.ok(!sources.some(s=>s.id==='case-1'||s.text==='可参考双杯'));assert.equal(sources.find(s=>s.id==='preference').kind,'explicit-preference');assert.equal(sources.find(s=>s.id==='image-2').kind,'parameter-image');
 assert.match(strategyPlanningPrompt(p),/不能只换颜色或措辞/);assert.match(galleryPrompt(p),/creativeStrategy/);
});
test('new planning requires strategy comparison, validates sources and refuses missing or duplicated choices',()=>{
 const good=response();const plan=structuredPlan(good,p,config,{requireStrategy:true});assert.equal(plan.creativeStrategy.status,'hypothesis');assert.equal(plan.creativeStrategy.directions.length,2);
 assert.throws(()=>structuredPlan({...good,creativeStrategy:undefined},p,config,{requireStrategy:true}),/未返回购买动机/);
 const failures=[
  [s=>s.evidence[0].sourceId='fake',/第 1 条商品依据引用了缺失或无效的来源编号/],
  [s=>s.evidence[0].observation=' ',/第 1 条商品依据的观察说明为空/],
  [s=>s.evidence=Array(9).fill(s.evidence[0]),/商品依据应有 1–8 项，本次返回 9 项/],
  [s=>s.directions[0].basis=['fake'],/第 1 个方向的第 1 条依据引用了无效的来源编号/],
  [s=>s.directions.pop(),/购买动机方向应有 2–3 项，本次返回 1 项/],
  [s=>s.directions[0]=null,/第 1 个方向的编号缺失或格式不正确/],
  [s=>s.directions[1].id=s.directions[0].id,/第 2 个方向的编号与前面的方向重复/],
  [s=>s.selectedId='fake',/模型推荐的方向缺失或与返回的方向不匹配/],
  [s=>s.directions[1].motivation=s.directions[0].motivation,/第 2 个方向的购买动机与前面的方向重复/],
  [s=>delete s.directions[0].checks.claimBoundary,/第 1 个方向的「宣称边界」评估缺失或格式不正确/],
  [s=>s.theme='字'.repeat(251),/传播主题超过 250 字/],
  [s=>s.uncertainties='一个待验证事项',/待验证事项格式校验失败，应返回列表/],
  [s=>s.uncertainties=[],/待验证事项数量校验失败，应至少返回 1 项，本次返回 0 项/],
  [s=>s.uncertainties=['一','二','三','四','五','六',' '],/待验证事项文本校验失败，第 7 项为空/],
 ];
 for(const [mutate,message] of failures){
  const bad=strategyFixture();mutate(bad);
  assert.throws(()=>normalizeCreativeStrategy(bad,p),{message,status:400});
 }
 const seven=strategyFixture();
 seven.uncertainties=Array.from({length:7},(_,i)=>'待核对事项 '+(i+1));
 assert.deepEqual(normalizeCreativeStrategy(seven,p).uncertainties,seven.uncertainties);
 assert.equal(normalizeCreativeStrategy(null,p),null);
 const inspirationOnly=strategyFixture();inspirationOnly.directions[0].basis=['brief-7'];assert.throws(()=>normalizeCreativeStrategy(inspirationOnly,p),/只引用了建议或偏好，缺少商品依据/);
 const mismatch=response();mismatch.globalVisualDirection='传播主题：旧主题\n\n创意概念：简洁画面';const aligned=structuredPlan(mismatch,p,config,{requireStrategy:true});assert.match(aligned.globalVisualDirection,/传播主题：测试主题/);assert.doesNotMatch(aligned.globalVisualDirection,/旧主题/);
});
test('strategy survives reviews and batch snapshots, but changed input and new exploration cannot silently reuse it',()=>{
 const plan=structuredPlan(response(),p,config,{requireStrategy:true}),project={...p,...plan};
 assert.match(marketingReviewPrompt(p,plan),/本轮已选策略/);
 const batch=snapshotBatch(project,plan.cards,{});assert.equal(batch.batch.snapshot.creativeStrategy.selectedId,'a');assert.doesNotMatch(batch.jobs[0].prompt,/表达自己的餐桌审美/);assert.ok(batch.jobs[0].prompt.includes(plan.cards[0].prompt));assert.match(visualReviewPrompt(project,batch.jobs[0]),/不强行重复相同场景/);
 assert.equal(strategyExecutionGuidance({...project,brief:'新资料'}),'');
 assert.equal(explorationSeed(project,[],'request','new','now').creativeStrategy,undefined);
 assert.ok(project.creativeStrategy);
});
test('独立策略保留商品资料并移除人群建议和平台风格，规格不得省略公差、改单位或换算',()=>{
 const project={...p,setsCopyWorkflow:true,purchaseAudience:{primaryId:'town-youth',secondaryId:'town-seniors'},
  brief:'1. 产品名称\n烟灰缸\n2. 核心卖点\n棱面折射明显\n3. 适用人群\n建议面向喜欢摆件的居家用户\n4. 期望场景\n居家桌面\n5. 具体参数\n重量：545±16G\n温度范围：0℃～80℃\n资料核对提醒\n容量读数不清\n6. 目标平台及平台风格\n简洁明了'};
 const input=setsPurchaseStrategyInput(project);
 const prompt=setsPurchaseStrategyPrompt(project,input);
 const sentBrief=JSON.parse(prompt.split('策略用商品简报（引用编号仅用于本次请求）：')[1].split('\n')[0]);
 assert.equal(sentBrief.replace(/【basis-\d+(?:、basis-\d+)*】/g,''),project.brief.replace('3. 适用人群\n建议面向喜欢摆件的居家用户\n','').replace('6. 目标平台及平台风格\n简洁明了',''));
 assert.doesNotMatch(prompt,/建议面向喜欢摆件的居家用户|简洁明了/);
 assert.match(prompt,/小镇青年.*小镇中老年/);
 assert.match(prompt,/未选时不设人群约束/);
 assert.doesNotMatch(prompt,/"visualProof"|"evidence"|"checks"/);
 assert.deepEqual(input.basis.map(row=>row.text),['棱面折射明显','重量：545±16G','温度范围：0℃～80℃']);
 const modelResult=purchaseStrategyFixture();
 modelResult.directions[1].basis=['basis-2','basis-3'];
 modelResult.directions[1].tradeoff='重量为545±16G，温度范围为0℃～80℃';
 modelResult.directions[1].visualProof='多余画面说明';
 modelResult.evidence=['不应保存的观察'];
 modelResult.uncertainties=[
  {text:'消费者是否愿意为造型支付溢价',directionIds:['a'],impact:'会改变审美购买理由'},
  {text:'日常使用者是否看重桌面陈设',directionIds:['a'],impact:'若不在意陈设，审美购买理由不适用'},
 ];
 const saved=normalizeSetsPurchaseStrategy(modelResult,project,input);
 assert.deepEqual(saved.directions[1].basis,['重量：545±16G','温度范围：0℃～80℃']);
 assert.deepEqual(saved.uncertainties,[modelResult.uncertainties[1]]);
 assert.equal(Object.hasOwn(saved,'evidence'),false);
 assert.equal(Object.hasOwn(saved.directions[1],'visualProof'),false);
 for(const value of ['重量545G','重量545±16g','重量545 ± 16G','重量0.545kg','重量为545','耐温范围0℃～79℃']){
  modelResult.directions[1].tradeoff=value;
  assert.throws(()=>normalizeSetsPurchaseStrategy(modelResult,project,input),/第 2 个方向的取舍的规格原值校验失败/);
 }
});
test('旧策略有效时升级外层键并保留选择，视觉偏好不参与策略有效性判断',()=>{
 const project={...p,setsCopyWorkflow:true};
 const input=setsPurchaseStrategyInput(project);
 const result=normalizeSetsPurchaseStrategy(purchaseStrategyFixture(),project,input);
 const old={...project,setsStrategy:{inputKey:legacySetsStrategyKey(project),result,selectedId:'b'}};
 assert.equal(selectedSetsStrategy(old).selectedId,'b');
 const upgraded=upgradeLegacySetsStrategy(old);
 assert.equal(upgraded.setsStrategy.inputKey,setsStrategyKey(upgraded));
 assert.equal(upgraded.setsStrategy.result.inputKey,result.inputKey);
 const styled={...upgraded,style:'大面积留白',styleManual:'大面积留白'};
 assert.equal(setsStrategyKey(styled),setsStrategyKey(upgraded));
 assert.equal(selectedSetsStrategy(styled).selectedId,'b');
 assert.notEqual(setsStrategyKey(styled),setsStrategyKey({...styled,assetIds:['other','spec']}));
 const stale={...old,setsStrategy:{...old.setsStrategy,needsReview:true}};
 assert.equal(upgradeLegacySetsStrategy(stale),stale);
 assert.equal(selectedSetsStrategy(stale),null);
 const mismatch={...old,setsStrategy:{...old.setsStrategy,inputKey:'invalid'}};
 assert.equal(upgradeLegacySetsStrategy(mismatch),mismatch);
 assert.equal(selectedSetsStrategy(mismatch),null);
});
test('全角规格按原文匹配，字段、公差、大小写和空格不能互借',()=>{
 const project={...p,brief:'2. 核心卖点\n杯身透明；口径117MM\n5. 具体参数\n口径：117±1MM\n底径：117MM\n重量：５４５Ｇ',setsCopyWorkflow:true};
 const input=setsPurchaseStrategyInput(project);
 const run=(text,source=project)=>{
  const raw=purchaseStrategyFixture();raw.directions[0].tradeoff=text;
  return normalizeSetsPurchaseStrategy(raw,source,setsPurchaseStrategyInput(source));
 };
 assert.equal(input.basis.some(row=>row.text==='口径117MM'),false);
 for(const text of ['口径117±1MM','底径117MM','５４５Ｇ','重量：５４５Ｇ'])assert.doesNotThrow(()=>run(text));
 for(const text of ['口径117MM','545G','重量：５４５','117 mm'])assert.throws(()=>run(text),/规格原值校验失败/);
 assert.throws(()=>run('５４５Ｇ',{...project,brief:project.brief.replace('５４５Ｇ','545±16G')}),/规格原值校验失败/);
 for(const literal of ['ＭＭ','ｍｍ','ＣＭ','ｃｍ','ＫＧ','ｋｇ','ＭＧ','ｍｇ','Ｇ','ｇ','ＭＬ','ｍｌ','Ｌ','ｌ','％']){
  const source={...project,brief:'2. 核心卖点\n透明杯身\n5. 具体参数\n规格：５４５'+literal};
  assert.doesNotThrow(()=>run('５４５'+literal,source));
  assert.throws(()=>run('545'+literal,source),/规格原值校验失败/);
 }
});
test('待验证事项丢弃格式无效项，保留空数组，价格检查包含影响说明',()=>{
 const project={...p,setsCopyWorkflow:true};
 const input=setsPurchaseStrategyInput(project),raw=purchaseStrategyFixture();
 const light={text:'不同光线下颜色会不会太深',directionIds:['a'],impact:'如果颜色太深，审美购买理由可能不适用'};
 raw.uncertainties=['旧模型字符串',null,{text:'缺少影响',directionIds:['a']},
  {text:'缺少方向',impact:'影响选择'},
  {text:'方向无效',directionIds:['missing'],impact:'影响选择'},
  {text:'目标用户是否看重造型',directionIds:['a'],impact:'取决于溢价接受程度'},light];
 assert.deepEqual(normalizeSetsPurchaseStrategy(raw,project,input).uncertainties,[light]);
 raw.uncertainties=[];
 assert.deepEqual(normalizeSetsPurchaseStrategy(raw,project,input).uncertainties,[]);
});
test('引用编号写入简报副本，原文完整保留，未匹配引用另行补充',()=>{
 const project={...p,setsCopyWorkflow:true};
 const input=setsPurchaseStrategyInput(project);
 input.basis.push({id:'basis-extra',text:'另填的独立卖点'});
 const prompt=setsPurchaseStrategyPrompt(project,input);
 const sent=JSON.parse(prompt.split('策略用商品简报（引用编号仅用于本次请求）：')[1].split('\n')[0]);
 assert.equal(sent.replace(/【basis-\d+(?:、basis-\d+)*】/g,''),input.brief);
 assert.equal(project.brief,p.brief);
 assert.match(prompt,/未写入简报的可引用原文.*basis-extra.*另填的独立卖点/);
 for(const row of input.basis)assert.ok(prompt.includes(row.id));
 assert.doesNotMatch(prompt,/可引用的卖点与规格原文：/);
 const raw=purchaseStrategyFixture();raw.directions[0].basis=['basis-extra'];
 assert.deepEqual(normalizeSetsPurchaseStrategy(raw,project,input).directions[0].basis,['另填的独立卖点']);
 assert.equal(input.brief,project.brief.replace('3. 适用人群\n喜欢餐桌搭配的人\n',''));
});
test('策略不使用联网历史，研究开关及摘要不影响策略键',()=>{
 const report={status:'succeeded',sources:[
  {analysis:{relevant:true,takeaway:'可引用案例甲'}},
  {analysis:{relevant:false,takeaway:'无关案例乙'}},
 ]};
 const enabled={...p,webResearch:report,researchEnabled:true};
 const disabled={...enabled,researchEnabled:false};
 const prompt=project=>setsPurchaseStrategyPrompt(project,setsPurchaseStrategyInput(project));
 assert.doesNotMatch(prompt(enabled),/可引用案例甲|外部案例仅供构思/);
 assert.doesNotMatch(prompt(enabled),/无关案例乙/);
 assert.equal(disabled.webResearch,report);
 assert.doesNotMatch(prompt(disabled),/可引用案例甲/);
 assert.equal(setsStrategyKey(disabled),setsStrategyKey(enabled));
 assert.equal(setsStrategyKey(disabled),setsStrategyKey({...enabled,webResearch:null}));
 const changed={...enabled,webResearch:{...report,sources:[{analysis:{relevant:true,takeaway:'可引用案例丙'}}]}};
 assert.doesNotMatch(prompt(changed),/可引用案例丙/);
 assert.equal(setsStrategyKey(changed),setsStrategyKey(enabled));
});
test('规格按短句选择唯一 SKU，包含名称以实际命中的长名称为准',()=>{
 const project={...p,setsCopyWorkflow:true,multiSku:true,
  skus:[{id:'a',name:'A 款'},{id:'b',name:'B 款'},{id:'long',name:'A 款长版'}],
  brief:'2. 核心卖点\n杯身透明\n5. 具体参数\nA 款：口径：117MM；底径：85MM\nB 款：口径：105MM；底径：95MM\nA 款长版：口径：123MM；底径：105MM'};
 const input=setsPurchaseStrategyInput(project);
 const run=text=>{
  const raw=purchaseStrategyFixture();
  raw.directions[0].tradeoff=text;
  return normalizeSetsPurchaseStrategy(raw,project,input);
 };
 for(const separator of ['，',',','、','；',';','\n']){
  assert.doesNotThrow(()=>run('A 款口径 117MM'+separator+'B 款底径 95MM'));
 }
 assert.throws(()=>run('A 款口径 105MM，B 款底径 95MM'),/规格原值校验失败.*105MM/);
 assert.throws(()=>run('A 款口径 117MM，B 款底径 85MM'),/规格原值校验失败.*85MM/);
 assert.doesNotThrow(()=>run('A 款与 B 款口径 117MM'));
 assert.throws(()=>run('A 款与 B 款口径 95MM'),/规格原值校验失败.*95MM/);
 assert.doesNotThrow(()=>run('A 款长版口径 123MM'));
 assert.throws(()=>run('A 款长版口径 117MM'),/规格原值校验失败.*117MM/);
 assert.doesNotThrow(()=>run('A 款与 A 款长版口径 117MM'));
});
test('策划说明兼容历史记录并展示转义后的原文依据，不展示画面评估与观察列表',async()=>{
 const code=await readFile(new URL('../public/app.js',import.meta.url),'utf8');
 const escape=code.match(/^const esc=.*$/m)[0];
 const fields=code.slice(code.indexOf('function strategyDirectionFacts('),code.indexOf('function setsStrategyOptions('));
 const details=code.slice(code.indexOf('function strategyDetails('),code.indexOf('function planDrawer('));
 const context=vm.createContext({});
 vm.runInContext([escape,fields,details].join('\n'),context);
 const input=setsPurchaseStrategyInput(p);
 const strategy=normalizeSetsPurchaseStrategy(purchaseStrategyFixture(),p,input);
 strategy.directions[0].basis=['<img onerror=bad>'];
 strategy.uncertainties=['历史字符串待验证事项',{text:'<疑点>',directionIds:['a'],impact:'<影响>'}];
 context.project={...p,creativeStrategy:strategy};
 const html=vm.runInContext('strategyDetails(project)',context);
 assert.match(html,/商品依据/);assert.match(html,/已选方向/);assert.match(html,/比较方向/);assert.match(html,/&lt;img/);
 assert.doesNotMatch(html,/<img onerror|画面表达|可实现性|商品观察/);
 assert.match(html,/历史字符串待验证事项/);
 assert.match(html,/&lt;疑点&gt;/);
 assert.match(html,/&lt;影响&gt;/);
 assert.match(html,/影响的购买动机/);
 context.project={...p,creativeStrategy:normalizeCreativeStrategy(strategyFixture(),p)};
 assert.match(vm.runInContext('strategyDetails(project)',context),/历史结果未保存简报原文引用/);
});
