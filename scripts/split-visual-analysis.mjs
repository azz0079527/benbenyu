import {readFile,writeFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const file=n=>new URL(n,root);
let s=await readFile(file('lib/product-brief.mjs'),'utf8');
const visual=s.slice(s.indexOf('视觉风格的任务'),s.indexOf('\n产品名称基于'));
s=s.replace(/用户选择或填写的视觉风格：.*\n/,'').replace(/按六个方面识别和整理：[^\n]+/,'只整理五项：1.产品名称；2.核心卖点；3.适用人群；4.期望场景；5.具体参数。此次不生成视觉风格或风格方向。').replace(visual+'\n','');
s=s.replace(/只返回 JSON，前五项[^\n]+/, '只返回 JSON，所有字段必须为非空字符串：{"product":"简短产品名称","sellingPoints":"核心卖点","audience":"适用人群建议","scenarios":"期望场景建议","specs":"具体参数与待确认项"}。`;');
s=s.replace('完整的六项商品资料','完整的五项商品资料');
const start=s.indexOf("  const fields=['title'");
const directions=s.slice(start,s.indexOf('  const styles=',start));
s=s.slice(0,start)+`  return {product:value('product'),brief:\`1. 产品名称\\n\${value('product')}\\n\\n2. 核心卖点\\n\${value('sellingPoints')}\\n\\n3. 适用人群\\n\${value('audience')}\\n\\n4. 期望场景\\n\${value('scenarios')}\\n\\n5. 具体参数\\n\${value('specs')}\`};
}
export function visualStylePrompt(project){return \`仅生成可探索的视觉方向，不重新输出商品简报。商品：\${project.product}；已确认或待确认的资料：\${project.brief.split(/\\n\\n6\\. 视觉风格/)[0]}；市场：\${project.market}；平台：\${project.platform}；风格偏好参考：\${project.style}。
${visual}
只返回JSON：{"styleDirections":[{"title":"方向名称","reason":"推荐理由","palette":"配色","lighting":"光线","scene":"背景与场景","composition":"构图"}]}，恰好三个完整方向。\`;}
export function formatStyleDirections(out){
${directions}  return styleDirections;
}
`;
await writeFile(file('lib/product-brief.mjs'),s);
s=await readFile(file('server.mjs'),'utf8');
s=s.replace('productBriefPrompt, formatProductBrief','productBriefPrompt, formatProductBrief, visualStylePrompt, formatStyleDirections');
s=s.replace('(plan|analyze|generate|export)','(plan|analyze|visual|generate|export)').replace("['plan','analyze'].includes(action)","['plan','analyze','visual'].includes(action)").replace("if(action==='analyze'){","if(action==='analyze'||action==='visual'){\n          const visual=action==='visual',timingKey=visual?'visualTiming':'analysisTiming';");
s=s.replace('out=formatProductBrief(await textPlan(cfg(),productBriefPrompt(project),refs))',"out=visual?formatStyleDirections(await textPlan(cfg(),visualStylePrompt(project),refs)):formatProductBrief(await textPlan(cfg(),productBriefPrompt(project),refs))");
s=s.replace('...latest,analysisTiming:{','...latest,[timingKey]:{');
s=s.replace("const saved=store.put('projects',{...project,product:","if(visual){const saved=store.put('projects',{...project,styleDirections:out,selectedStyleDirectionId:null,visualTiming:analysisTiming,visualAssetIds:project.assetIds,visualSource:'ai',updatedAt:now()});return json(res,200,{source:'ai',project:saved});}\n          const saved=store.put('projects',{...project,product:");
s=s.replace('styleDirections:out.styleDirections,selectedStyleDirectionId:null,','');
await writeFile(file('server.mjs'),s);
s=await readFile(file('public/app.js'),'utf8');
s=s.replace('名称、卖点、人群、场景、参数和视觉风格','名称、卖点、人群、场景和参数').replace('&#10;6. 视觉风格','');
s=s.replace("function styleExploration(p){if(!p.styleDirections?.length)return '';return", "function styleExploration(p){const controls=`<div class=\"row spread\"><h3 class=\"small-title\">视觉探索</h3><div class=\"row\">${btn('visual-analyze','AI帮写','text-button')}${btn('visual-monitor','耗时监控','text-button')}</div></div><p class=\"muted\">需要时点击，结合商品图片与上方资料探索三个风格方向。</p>`;if(!p.styleDirections?.length)return controls;return controls+");
s=s.replace("function monitorData(){return draft?analysisRuns.get(draft.id)||draft.analysisTiming:null;}","let monitorKind='analyze';\nfunction monitorData(){return draft?analysisRuns.get(draft.id+':'+monitorKind)||draft[monitorKind==='visual'?'visualTiming':'analysisTiming']:null;}");
const ustart=s.indexOf('function updateMonitor(){'),uend=s.indexOf('\nsetInterval(updateMonitor',ustart);
s=s.slice(0,ustart)+`function updateMonitor(){for(const kind of ['analyze','visual']){const b=document.querySelector('[data-action="'+(kind==='visual'?'visual-monitor':'analysis-monitor')+'"]');const t=draft?(analysisRuns.get(draft.id+':'+kind)||draft[kind==='visual'?'visualTiming':'analysisTiming']):null;if(b)b.textContent=t?.status==='running'?'耗时 '+seconds(performance.now()-t.clockStart):t?'耗时 '+seconds(t.totalMs??t.durationMs):'耗时监控';}const panel=$('#analysis-monitor-content');if(panel)panel.innerHTML=monitorContent();}`+s.slice(uend);
s=s.replace("else if(a==='analysis-monitor'){modal('<h2>AI帮写 · 耗时监控", "else if(a==='analysis-monitor'||a==='visual-monitor'){monitorKind=a==='visual-monitor'?'visual':'analyze';modal('<h2>AI帮写 · 耗时监控");
s=s.replace("else if(a==='analyze')await withBusy", "else if(a==='analyze'||a==='visual-analyze')await withBusy");
s=s.replace("const projectId=draft.id;const run=", "const kind=a==='visual-analyze'?'visual':'analyze';monitorKind=kind;const projectId=draft.id;const run=");
s=s.replace('analysisRuns.set(projectId,run)','analysisRuns.set(projectId+\':\'+kind,run)').replace('`/api/projects/${projectId}/analyze`','`/api/projects/${projectId}/${kind}`').replace('v.project.analysisTiming?.durationMs',"v.project[kind==='visual'?'visualTiming':'analysisTiming']?.durationMs").replace('latest?.analysisTiming?.durationMs',"latest?.[kind==='visual'?'visualTiming':'analysisTiming']?.durationMs");
s=s.replace("+'，请选择视觉方向'", "+(kind==='visual'?'，请选择视觉方向':'，五项商品资料已保存')");
await writeFile(file('public/app.js'),s);
