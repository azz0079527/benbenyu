import{test}from'node:test';import assert from'node:assert/strict';import vm from'node:vm';import{readFile}from'node:fs/promises';
const source=await readFile(new URL('../public/sets-lab.js',import.meta.url),'utf8');
const pure=await import('data:text/javascript;base64,'+Buffer.from(source.split('// End pure output settings helpers.')[0]).toString('base64'));
function fixture(){
 const writes=[],ctx=vm.createContext({writes,structuredClone,briefConfirmationView:pure.briefConfirmationView});
 const helpers=source.slice(source.indexOf('function factDraft(){'),source.indexOf('function panel(step){'));
 vm.runInContext(`let draft={id:'fixture',material:'',temperatureRange:'',materialRecommendations:[{name:'钠钙玻璃',reason:'建议'}],temperatureRecommendations:[{name:'0-80度',reason:'建议'}]},state={projects:[structuredClone(draft)]},materialReview={projectId:null,value:null,custom:false},temperatureReview={projectId:null,value:null,custom:false},busy=false,notice='',factsReview={projectId:null,text:''};const esc=String,capture=()=>{},render=()=>{},endpoint=()=>'/api/sets-lab/projects/'+draft.id;let rejectSave=false;const api=async(url,method,data)=>{if(rejectSave)throw Error('保存失败');writes.push({url,method,data:structuredClone(data)});return structuredClone(data)};const run=async fn=>{busy=true;try{await fn();state.projects=[structuredClone(draft)];}catch(error){draft=structuredClone(state.projects[0]);throw error;}finally{busy=false;}};${helpers}
 globalThis.choose=selectConfirmedFact;globalThis.saveFacts=saveFacts;globalThis.failNext=()=>{rejectSave=true};globalThis.read=()=>({draft:structuredClone(draft),material:materialControl(),temperature:temperatureControl(),review:briefConfirmationView('5. 具体参数\\n未提供',state.projects[0]),notice});`,ctx);
 return ctx;
}
test('材质和温度候选不自动确认，选择不写数据，显式保存才确认',async()=>{
 const c=fixture();assert.equal(c.writes.length,0);assert.doesNotMatch(c.read().review,/已确认/);assert.match(c.read().material,/保存后确认/);
 await c.choose('material','钠钙玻璃');assert.equal(c.writes.length,0);assert.equal(c.read().draft.material,'');await c.saveFacts();assert.equal(c.writes.length,1);assert.equal(c.writes[0].method,'PUT');assert.equal(c.writes[0].url,'/api/sets-lab/projects/fixture');assert.equal(c.writes[0].data.material,'钠钙玻璃');assert.match(c.read().review,/材质：钠钙玻璃/);assert.equal(c.read().draft.temperatureRange,'');
 await c.choose('temperatureRange','0-80度');assert.equal(c.writes.length,1);await c.saveFacts();assert.equal(c.writes.length,2);assert.equal(c.writes[1].data.temperatureRange,'0-80度');assert.match(c.read().review,/温度范围：0-80度/);assert.doesNotMatch(c.read().review,/data-action="confirm-/);
});
test('选择自定义仅展开，填完保存；清空选项清除对应事实',async()=>{
 const c=fixture();await c.choose('material','__custom__');assert.equal(c.writes.length,0);assert.match(c.read().material,/data-material-custom/);
 await c.choose('material','不锈钢',true);assert.equal(c.writes.length,0);await c.saveFacts();assert.equal(c.writes[0].data.material,'不锈钢');await c.choose('material','');await c.saveFacts();assert.equal(c.writes[1].data.material,'');assert.doesNotMatch(c.read().review,/材质：/);
});
test('保存失败不将选择展示为已确认',async()=>{
 const c=fixture();c.failNext();await c.choose('material','钠钙玻璃');await assert.rejects(c.saveFacts(),/保存失败/);assert.equal(c.writes.length,0);assert.equal(c.read().draft.material,'');assert.doesNotMatch(c.read().review,/材质：/);
});
test('仅带参数图的识别结果加入确认栏，去前缀和去重，推荐不进入事实',()=>{
 const p={assetIds:['spec'],assetPurposes:{spec:'spec'},setsConfirmation:'确认\n口径：42±1mm',specs:'图片清晰可读参数（待确认，需用户核对并保存）：\n参数图待确认：口径：42±1mm\n容量：190±10ml\n未提供',materialRecommendations:[{name:'高硼硅'}],temperatureRecommendations:[{name:'0-100度'}]};
 const result=pure.recognizedParameterConfirmation(p);assert.deepEqual(result.added,['容量：190±10ml']);assert.equal(result.text,'确认\n口径：42±1mm\n容量：190±10ml');assert.doesNotMatch(result.text,/高硼硅|100度|待确认/);assert.equal(p.setsConfirmation,'确认\n口径：42±1mm');
 assert.deepEqual(pure.recognizedParameterConfirmation({...p,assetPurposes:{spec:'product'}}).added,[]);assert.deepEqual(pure.recognizedParameterConfirmation({...p,specs:'未提供'}).added,[]);
});
test('AI帮写回包仅POST，候选留在本地不PUT确认栏',async()=>{
 const start=source.indexOf(" if(['analyze','visual','plan'].includes(a)){draft=await api"),end=source.indexOf("\n if(['mains','details']",start),code=source.slice(start,end);
 for(const [purpose,existing,expected] of [['spec','确认',1],['spec','确认\n容量：190ml',1],['product','确认',1]]){
  const calls=[],p={id:'fixture',assetIds:['image'],assetPurposes:{image:purpose},setsConfirmation:existing,specs:'参数图待确认：容量：190ml'};
  const c=vm.createContext({draft:{id:'fixture'},a:'analyze',notice:'',factsReview:{projectId:null,text:''},recognizedParameterConfirmation:pure.recognizedParameterConfirmation,endpoint:()=>'/api/sets-lab/projects/fixture',api:async(url,method,data)=>{calls.push({url,method,data});return method==='POST'?structuredClone(p):structuredClone(data);}});
  await vm.runInContext(`(async()=>{${code}})()`,c);assert.equal(calls.length,expected);if(expected===2){assert.equal(calls[1].method,'PUT');assert.equal(calls[1].data.setsConfirmation,'确认\n容量：190ml');}
 }
});
test('商品理解未帮写或参数缺失时仍展示已保存事实，展示不改数据、不重复',()=>{
 const p={setsConfirmation:'确认\n容量：190±10ml\n口径：42±1mm',material:'钠钙玻璃',temperatureRange:'0-80度'},before=JSON.stringify(p);
 for(const text of ['', '1. 产品名称\n杯', '5. 具体参数\n未提供']){
  const view=pure.briefConfirmationView(text,p);assert.match(view,/容量：190±10ml/);assert.match(view,/口径：42±1mm/);assert.match(view,/材质：钠钙玻璃/);assert.match(view,/温度范围：0-80度/);assert.doesNotMatch(view,/已确认|待确认|未提供/);assert.equal(pure.briefConfirmationView(view,p),view);
 }
 const legacy='5. 具体参数\n已确认：口径：132±1mm（参数图待确认）\n待确认：高度：48.5±1mm（参数图待确认）\n重量：440±26g（参数图待确认）';
 const cleaned=pure.briefConfirmationView(legacy,p);assert.doesNotMatch(cleaned,/已确认|待确认/);assert.match(cleaned,/口径：132±1mm/);assert.match(cleaned,/高度：48.5±1mm/);assert.match(cleaned,/重量：440±26g/);
 assert.equal(JSON.stringify(p),before);assert.match(source,/<section class="lab-facts"/);assert.match(source,/data-action="save-facts"/);
});
