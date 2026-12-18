import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createSetsPhotography,photographyBasis,photographyImages,parsePhotographyTasks,parsePhotographyPrinciples,photographyExecutionFor} from '../lib/sets-photography.mjs';
import {setsStrategyKey} from '../lib/sets-strategy-selection.mjs';
import {purchaseStrategyFixture} from './helpers/creative-strategy.mjs';
import {galleryPrompt,structuredPlan,requestedDirections} from '../lib/gallery.mjs';
import {visualStylePromptV2} from '../lib/visual-directions.mjs';
import {copyReviewState,confirmCopyReview} from '../lib/copy-provenance.mjs';
import {compileImageExecution} from '../lib/image-execution.mjs';

const principles={purpose:'展示确认的外形与使用价值',scenes:'按任务采用无装饰的商品展示空间；只有使用任务采用有依据的实际环境',props:'没有任务需要则不用道具',lighting:'从相机右侧斜上方照入，保留真实层次，不默认窗边光',camera:'相机接近商品中部高度，轻微俯角，不夸张透视',visibleParts:'完整轮廓与已确认的连接部位'};
function fixture({cards=[],free=false}={}){
 const p={id:'p',kind:'sets',product:'透明杯',material:'玻璃',brief:'2. 核心卖点\n透明杯身',evidenceSellingPoints:'透明直身杯，杯脚连接可见',userRequirements:'商品为主体',confirmedSpecs:[],assetIds:['a'],assetPurposes:{},planningMode:free?'free':'smart',mainCount:1,detailCount:1,mainRatio:'1:1',detailRatio:'1:1',resolution:'1K',count:2,ratio:'1:1',market:'中国大陆',platform:'淘宝',language:'简体中文',setsCopyWorkflow:true,cards,updatedAt:'unchanged',
  selectedStyleDirectionId:'old-direction',styleDirections:[{id:'old-direction',schemaVersion:2,title:'旧方向',theme:'旧主题',lighting:'不应读取的旧窗光',sceneComposition:'不应读取的旧白花布景'}],selectedStyleDirection:{needsReview:false},globalVisualDirection:'不应读取的旧木桌全套指导',
  ...(free?{freeTypes:[{id:'free1',typeId:'scene',count:1,outputKind:'main'},{id:'free2',typeId:'specs',count:1,outputKind:'detail'}]}:{})};
 p.setsStrategy={inputKey:setsStrategyKey(p),selectedId:'a',result:purchaseStrategyFixture()};
 const records=new Map([['projects:p',structuredClone(p)]]);
 const store={get:(k,id)=>structuredClone(records.get(k+':'+id)),put:(k,v)=>{records.set(k+':'+v.id,structuredClone(v));return structuredClone(v);}};
 let failTasks=false,hold=null,transform=(key,out)=>out;const calls=[];
 const steps={text:async(req,p,key,prompt,assets,parse)=>{
  calls.push({key,prompt,assets});if(hold)await hold;
  if(failTasks&&key==='photographyTasks')throw Error('fixture interruption');
  const current=store.get('projects','p');
  const slots=current.setsPhotography?.assignment?.tasks||[];
  const out=key==='photographyPrinciples'?{principles}: {tasks:slots.map((s,i)=>({id:s.id,purpose:s.purpose||'展示参考商品的可见信息'+(i+1),scene:'无装饰的商品展示空间',props:[],lighting:'光线从相机右侧斜上方照入',camera:'商品中部高度，轻微俯角',visibleParts:'完整杯型和杯脚衔接'}))};
  const result=parse(transform(key,structuredClone(out))),id='reservation-'+calls.length;
  store.put('pointReservations',{id,status:'consumed'});
  store.put('projects',{...current,planningSteps:{...current.planningSteps,[key]:{status:'succeeded',reservationId:id,result}}});return result;
 }};
 const assets=[{id:'a',mime:'image/png',contentHash:'content-1'}];
 const service=createSetsPhotography({store,steps,find:(k,id)=>store.get(k,id),getAssets:()=>assets,requestedDirections});
 return {p,store,service,calls,assets,req:{actor:{id:'fixture'}},get:()=>store.get('projects','p'),update(fn){const current=store.get('projects','p');const next=fn(current);next.setsStrategy.inputKey=setsStrategyKey(next);store.put('projects',next);},set transform(v){transform=v;},set failTasks(v){failTasks=v;},set hold(v){hold=v;}};
}
const oldCard=(id='old-1',purpose='完整识别商品')=>({id,title:'旧任务',goal:purpose,role:purpose,cateName:'独立主图',outputKind:'main',typeId:'',skuIds:[],referenceAssetIds:['a'],prompt:'保留酒液与气泡，一人手持；旧白花木桌与窗光，原画面保持。',description:'原构图说明',lockedCopy:{headline:'原主标题',subheadline:'原副标题',paramText:''},copyLocked:true,imgNum:1,imgRatio:'1:1',size:'1024x1024',quality:'high'});

test('visual proposes a shared scene and planning consumes the selected direction once',async()=>{
 const h=fixture();
 const visual=visualStylePromptV2({...h.p,setsPhotography:{principles}});
 assert.ok(!visual.includes(JSON.stringify(principles)));
 assert.match(visual,/同一个拍摄场景/);
 assert.match(visual,/sceneComposition[^\n]*机位/);
 const p=await h.service.ensureTasks(h.req,h.p,{mode:'plan'});
 assert.deepEqual(h.calls.map(c=>c.key),['photographyTasks']);
 assert.equal(p.setsPhotography.tasks.length,2);
 assert.ok(h.calls[0].prompt.includes('不应读取的旧白花布景'));
 h.update(p=>({...p,styleDirections:p.styleDirections.map(d=>({...d,sceneComposition:'选择后的生活场合'}))}));
 await h.service.ensureTasks(h.req,h.get(),{mode:'plan'});
 assert.equal(h.calls.length,2);
 assert.ok(h.calls[1].prompt.includes('选择后的生活场合'));
});

test('same tasks and notes pass to planning/execution; saved drafts and visual direction remain unchanged',async()=>{
 const cards=[oldCard(),{...oldCard('old-2','看清连接部位'),outputKind:'detail',cateName:'独立详情页图'}];
 const h=fixture({cards});const p=await h.service.ensureTasks(h.req,h.p);
 assert.deepEqual(p.setsPhotography.tasks.map(t=>t.id),cards.map(c=>c.id));
 assert.deepEqual(p.cards,h.p.cards);assert.deepEqual(p.styleDirections,h.p.styleDirections);assert.equal(p.globalVisualDirection,h.p.globalVisualDirection);
 const prompt=galleryPrompt(p);assert.match(prompt,/原样沿用固定任务id/);assert.ok(prompt.includes(JSON.stringify(p.setsPhotography.tasks)));
 assert.doesNotMatch(prompt,/AI 自行分配内容方向，保证任务互补/);
 const before=structuredClone(p);
 assert.throws(()=>compileImageExecution(p,cards[0]),{code:'SETS_COPY_NOT_READY'});
 const state=copyReviewState(p);
 const reviewed=confirmCopyReview(p,{...state.cards[0],updatedAt:state.updatedAt,confirmed:true},'fixture-reviewer');
 const out=compileImageExecution(reviewed,reviewed.cards[0]);
 assert.ok(out.prompt.includes(cards[0].prompt));assert.match(out.prompt,/本图固定拍摄说明/);assert.match(out.prompt,/光线从相机右侧斜上方照入/);
 assert.match(out.prompt,/道具与配饰":\[\]/);assert.match(out.prompt,/覆盖旧单图提示词、旧整套指导及视觉方向/);
 assert.equal(out.prompt.split('本图固定拍摄说明').length-1,1);assert.ok(out.prompt.endsWith(JSON.stringify(cards[0].lockedCopy)));
 assert.match(out.prompt,/保留酒液与气泡，一人手持/);assert.match(out.prompt,/默认不画香烟/);assert.doesNotMatch(out.prompt,/烟身须平直|烟灰缸/);assert.match(out.prompt,/玻璃用光、本色与局部结构的执行优先级/);
 assert.equal(out.execution.photographyKey,photographyExecutionFor(p,cards[0]).key);assert.deepEqual(p,before);
 await h.service.ensureTasks(h.req,p);await h.service.ensureTasks(h.req,h.get(),{mode:'plan'});
 assert.equal(h.calls.length,1,'existing and replan must reuse the same paid result');
});

test('full planning must return stable ids; repeated planning does not reallocate or regenerate notes',async()=>{
 const h=fixture();let p=await h.service.ensureTasks(h.req,h.p,{mode:'plan'});
 const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url),'utf8'));
 const items=p.setsPhotography.tasks.map(t=>({taskId:t.id,name:'具体图'+t.id,cateName:t.cateName,role:t.purpose,goal:t.purpose,prompt:'展示完整商品，右侧上方来光，无装饰道具',referenceImageNumbers:[1],lockedCopy:{headline:'简短标题',subheadline:'',paramText:''}}));
 const out={globalVisualDirection:'传播主题：商品主题',items};
 const plan=structuredPlan(out,p,config);assert.deepEqual(plan.cards.map(c=>c.id),p.setsPhotography.tasks.map(t=>t.id));
 assert.throws(()=>structuredPlan({...out,items:items.map(c=>({...c,taskId:'changed'}))},p,config),/固定任务标识/);
 h.update(current=>({...current,cards:plan.cards}));
 const again=await h.service.ensureTasks(h.req,h.get(),{mode:'plan'});assert.equal(h.calls.length,1);
 assert.deepEqual(again.setsPhotography.tasks,p.setsPhotography.tasks);
 await h.service.ensureTasks(h.req,again);assert.equal(h.calls.length,1,'first execution must reuse planning notes');
});

test('copy/style edits do not invalidate notes; task, facts, reason, count and image content edits do',async()=>{
 const h=fixture({cards:[oldCard()]});await h.service.ensureTasks(h.req,h.p);
 h.update(p=>({...p,cards:p.cards.map(c=>({...c,prompt:c.prompt+' 用户改词',description:'新构图说明',lockedCopy:{...c.lockedCopy,headline:'改文案'}})),globalVisualDirection:'新的旧稿'}));
 await h.service.ensureTasks(h.req,h.get());assert.equal(h.calls.length,1);
 h.update(p=>({...p,cards:p.cards.map(c=>({...c,goal:'新任务目的'}))}));await h.service.ensureTasks(h.req,h.get());assert.equal(h.calls.length,2);
 h.update(p=>({...p,evidenceSellingPoints:p.evidenceSellingPoints+'，已确认杯沿形状'}));await h.service.ensureTasks(h.req,h.get());assert.equal(h.calls.length,3);
 h.assets[0].contentHash='content-2';await h.service.ensureTasks(h.req,h.get());assert.equal(h.calls.length,4);
 h.update(p=>({...p,setsStrategy:{...p.setsStrategy,selectedId:'b'}}));await h.service.ensureTasks(h.req,h.get());assert.equal(h.calls.length,5);
 h.update(p=>({...p,mainCount:2}));await h.service.ensureTasks(h.req,h.get());assert.equal(h.calls.length,6);
});

test('interrupted combined call retains preallocated ids; invalid output is rejected and decorative props need no source',async()=>{
 const h=fixture();h.failTasks=true;await assert.rejects(h.service.ensureTasks(h.req,h.p,{mode:'plan'}),/fixture interruption/);
 const slots=h.get().setsPhotography.assignment.tasks;assert.equal(slots.length,2);
 h.failTasks=false;await h.service.ensureTasks(h.req,h.get(),{mode:'plan'});assert.deepEqual(h.get().setsPhotography.tasks.map(t=>t.id),slots.map(t=>t.id));
 const row={id:'one',purpose:'固定目的',scene:'展示空间',props:[],lighting:'右上方',camera:'平视',visibleParts:'完整商品'};
 const skeleton=[{id:'one',purpose:'固定目的'}];
 const decorations=[{name:'白花',basis:[]},{name:'墙面雕塑'}];
 assert.deepEqual(parsePhotographyTasks({tasks:[{...row,props:decorations}]},skeleton,{})[0].props,[{name:'白花',basis:[]},{name:'墙面雕塑',basis:[]}]);
 assert.throws(()=>parsePhotographyTasks({tasks:[{...row,purpose:'换任务'}]},skeleton,{}),/重新分配/);
 assert.throws(()=>parsePhotographyTasks({tasks:[{...row,id:'other'}]},skeleton,{}),/稳定任务标识/);
 assert.deepEqual(parsePhotographyTasks({tasks:[row]},skeleton,{}).at(0).props,[]);
});

test('free combination keeps requested tasks and reuses ids',async()=>{
 const h=fixture({free:true});const expected=requestedDirections(h.p);let p=await h.service.ensureTasks(h.req,h.p,{mode:'plan'});
 assert.deepEqual(p.setsPhotography.tasks.map(t=>t.purpose),expected.map(t=>t.goal));
 const ids=p.setsPhotography.tasks.map(t=>t.id);p=await h.service.ensureTasks(h.req,p,{mode:'plan'});assert.deepEqual(p.setsPhotography.tasks.map(t=>t.id),ids);assert.equal(h.calls.length,1);
});

test('basis excludes visual directions, saved prompts and copy; same project blocks concurrent preparation',async()=>{
 const h=fixture({cards:[oldCard()]});const images=await photographyImages(h.p,h.assets),basis=JSON.stringify(photographyBasis(h.p,images));
 for(const forbidden of ['旧窗光','旧白花布景','旧木桌全套指导','原主标题','旧白花木桌与窗光'])assert.ok(!basis.includes(forbidden));
 let release;h.hold=new Promise(r=>release=r);const pending=h.service.ensureTasks(h.req,h.p);
 await assert.rejects(h.service.ensureTasks(h.req,h.p),/正在生成/);release();await pending;
 const other={...h.p,kind:'clothing'};assert.equal(await h.service.ensureTasks(h.req,other),other);
});

test('inputs changing during generation do not overwrite current drafts or enable stale notes',async()=>{
 const h=fixture({cards:[oldCard()]});let release;h.hold=new Promise(r=>release=r);const pending=h.service.ensureTasks(h.req,h.p);
 h.update(p=>({...p,userRequirements:'用户改为只看杯口'}));release();
 await assert.rejects(pending,/已变化/);assert.equal(h.get().setsPhotography?.tasks,undefined);assert.equal(h.get().userRequirements,'用户改为只看杯口');
});

test('prose is not classified by keywords; legal light, camera and support descriptions pass',()=>{
 const base={id:'one',purpose:'展示商品',scene:'杯底置于平整承托面',props:[],lighting:'侧前方主光，搭配辅光弱化阴影',camera:'平视机位，搭配中焦镜头',visibleParts:'完整商品'};
 const parsed=parsePhotographyTasks({tasks:[base]},[{id:'one',purpose:base.purpose}],{});
 assert.deepEqual(parsed[0],base);
 for(const value of ['右侧自然散射光','按任务采用人工光','自然光与人工光按任务选择','搭配辅光','搭配中焦镜头','背景无额外装饰']){
  for(const field of ['scene','lighting','camera','visibleParts'])assert.equal(parsePhotographyTasks({tasks:[{...base,[field]:value}]},[{id:'one',purpose:base.purpose}],{})[0][field],value);
 }
 // Semantic boundaries remain in the generation prompt, never a keyword gate.
 for(const value of ['保留酒液与气泡','一人手持','原文案与香烟规则不变'])assert.equal(parsePhotographyPrinciples({principles:{...principles,purpose:value}}).purpose,value);
});

test('structured rejection includes exact field and fragment; props only checks source ids',()=>{
 const base={id:'one',purpose:'固定目的',scene:'展示空间',props:[],lighting:'搭配辅光',camera:'搭配中焦',visibleParts:'完整商品'};
 const skeleton=[{id:'one',purpose:'固定目的'}];
 const cases=[
  [{...base,pose:'托底座'},'tasks[0].pose','托底座'],
  [{...base,purpose:'固定目的 '},'tasks[0].purpose','固定目的 '],
  [{...base,props:{}},'tasks[0].props','{}'],
  [{...base,props:[{name:'餐盘',basis:'known'}]},'tasks[0].props[0].basis','known'],
  [{...base,props:[{name:'餐盘',basis:['missing']}]},'tasks[0].props[0].basis[0]','missing'],
  [{...base,props:[{name:'餐盘',basis:['known'],action:'新增动作'}]},'tasks[0].props[0].action','新增动作']
 ];
 for(const [row,field,fragment]of cases)assert.throws(()=>parsePhotographyTasks({tasks:[row]},skeleton,{known:'资料依据'}),e=>e.code==='PHOTOGRAPHY_STRUCTURE_INVALID'&&e.validation.field===field&&e.validation.fragment===fragment);
 assert.equal(parsePhotographyTasks({tasks:[{...base,props:[{name:'素色餐盘',basis:['known']}]}]},skeleton,{known:'资料依据'})[0].props[0].basis[0],'known');
 const sources={'brief-scene':'朋友小聚时作为个人分饮杯盛放软饮，搭配分享类餐食'};
 const cited=ref=>parsePhotographyTasks({tasks:[{...base,props:[{name:'软饮',basis:[ref]}]}]},skeleton,sources);
 assert.deepEqual(cited('briefReference：朋友小聚时作为个人分饮杯盛放软饮')[0].props[0].basis,['brief-scene']);
 assert.throws(()=>cited('briefReference：配红酒'),/材料依据/);
 assert.throws(()=>cited('briefReference：'),/材料依据/);
 assert.throws(()=>parsePhotographyPrinciples({principles:{...principles,drink:'空杯'}}),e=>e.validation.field==='principles.drink'&&e.validation.fragment==='空杯');
});

test('unknown task fields never reach cache and valid retry keeps task ids and original cards',async()=>{
 const h=fixture({cards:[oldCard()]});
 h.transform=(key,out)=>{if(key==='photographyTasks')out.tasks[0].pose='越权字段';return out;};
 await assert.rejects(h.service.ensureTasks(h.req,h.p),e=>e.validation.field==='tasks[0].pose');
 assert.equal(h.get().setsPhotography.tasks,undefined);assert.equal(h.get().planningSteps?.photographyTasks,undefined);
 const principle=structuredClone(h.get().setsPhotography.principles),ids=h.get().setsPhotography.assignment.tasks.map(t=>t.id);
 h.transform=(key,out)=>out;await h.service.ensureTasks(h.req,h.get());
 assert.deepEqual(h.get().setsPhotography.principles,principle);assert.deepEqual(h.get().setsPhotography.tasks.map(t=>t.id),ids);assert.deepEqual(h.get().cards,h.p.cards);
});
