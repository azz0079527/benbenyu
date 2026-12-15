export const API_TOOLS=[['help','AI 帮写 · 商品识别'],['visual','视觉风格 / 方向分析'],['strategy','生成策略文案'],['plan','AI 策划 · 逐图方案'],['polish','提示词生成与润色'],['sku','SKU 推荐与重写'],['research','商品案例分析'],['review','成图检查']].map(([id,label])=>({id,label}));
export function toolForPath(path=''){
 if(/settings\/models\/test/.test(path))return 'model_test';
 if(/recommend-skus|rewrite-sku/.test(path))return 'sku';
 if(/polish|draft/.test(path))return 'polish';
 if(/visual|direction/.test(path))return 'visual';
 if(/analyze$/.test(path))return 'help';
 if(/strategy/.test(path))return 'strategy';
 if(/research/.test(path))return 'research';
 return 'plan';
}
export function toolSettings(c,tool){
 const configured=c.toolModels?.[tool]||(tool==='strategy'?c.toolModels?.plan:null);if(!configured)return {...c,apiTool:tool};
 const selected=c.modelEntries?.find(m=>m.type==='text'&&m.enabled&&(configured.modelId?m.id===configured.modelId:m.model===configured.model));
 return {...c,apiTool:tool,textOutputTokens:configured.maxOutputTokens??null,...(selected?{textModel:selected.model,setsReasoning:selected.setsReasoning,helpReasoning:selected.helpReasoning,reasoningEffort:selected.reasoningEffort||'code',textModelId:selected.id,baseUrl:selected.baseUrl||c.sharedBaseUrl||c.baseUrl,apiKey:selected.apiKey||c.sharedApiKey||c.apiKey}:{})};
}
export function saveToolModels(input,models){
 if(!input||typeof input!=='object'||Array.isArray(input))throw Object.assign(Error('请提供工具配置。'),{status:400});
 const values={};for(const {id} of API_TOOLS){const v=input[id];if(!v||typeof v.model!=='string'||(v.modelId||v.model)&&!models.some(m=>m.type==='text'&&m.enabled&&(v.modelId?m.id===v.modelId:m.model===v.model))||v.maxOutputTokens!==null&&(!Number.isSafeInteger(v.maxOutputTokens)||v.maxOutputTokens<1||v.maxOutputTokens>1000000))throw Object.assign(Error('请选择已开启文本模型，输出上限填写 1–1000000 整数或留空。'),{status:400});const chosen=models.find(m=>m.type==='text'&&(v.modelId?m.id===v.modelId:m.model===v.model));values[id]={model:chosen?.model||v.model,...(v.modelId?{modelId:chosen.id}:{}),maxOutputTokens:v.maxOutputTokens};}return values;
}
export function toolReport(store,filters={}){
 const query=filters instanceof URL?Object.fromEntries(filters.searchParams):filters;
 const all=store.list('modelCosts').map(r=>({...r,module:callModule(store,r),tool:r.tool||(r.resolution!=='text'?'image_generation':null)})).filter(r=>(!query.module||r.module===query.module)&&(!query.tool||(query.tool==='unknown'?!r.tool:r.tool===query.tool)));
 const row=r=>({id:r.id,recognitionStage:r.recognitionStage??null,tool:r.tool||null,module:r.module,projectId:r.projectId||null,path:r.path||null,feature:r.feature,resolution:r.resolution,model:r.model,status:r.outcome,createdAt:r.createdAt,inputTokens:r.usage?.inputTokens??null,outputTokens:r.usage?.outputTokens??null,cachedTokens:r.usage?.cachedTokens??null});
 return {modules:API_MODULES,filter:{module:query.module||'',tool:query.tool||''},total:all.length,summary:API_TOOLS.map(t=>{const records=all.filter(r=>r.tool===t.id),known=records.filter(r=>r.usage?.inputTokens!=null&&r.usage?.outputTokens!=null);return {...t,calls:records.length,reportedCalls:known.length,missingCalls:records.length-known.length,inputTokens:known.reduce((s,r)=>s+r.usage.inputTokens,0),outputTokens:known.reduce((s,r)=>s+r.usage.outputTokens,0)};}),recent:all.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,50).map(row)};
}

export const API_MODULES=[['sets','电商套图'],['setsLab','策略实验版'],['clothing','服装套图'],['aplus','A+ 详情'],['single','AI商品图'],['smart','智能创作'],['replica','图像复刻'],['anyedit','万能改图'],['aiediting','AI 改图'],['retouch','产品精修'],['highlights','一键卖点图'],['closeup','一键细节特写图'],['whitebg','一键白底图'],['talent','AI 模特'],['video','视频创作'],['model_test','后台模型测试'],['unknown','历史 / 未识别模块']].map(([id,label])=>({id,label}));
export function callModule(store,r){
 if(r.module)return r.module;
 if(String(r.reference||'').startsWith('admin-model-test:'))return 'model_test';
 let projectId=r.projectId;
 const reservation=store.get('pointReservations',r.reference);
 if(!projectId)projectId=reservation?.projectId;
 const linked=String(reservation?.reference||r.reference||'').match(/^(jobs|talentJobs):([^:]+):/);
 const job=(r.taskId?store.get('jobs',r.taskId)||store.get('talentJobs',r.taskId):null)||(linked?store.get(linked[1],linked[2]):null);
 if(!projectId)projectId=job?.projectId;
 if(projectId){const p=store.get('projects',projectId);if(p?.kind)return p.kind;}
 if(r.feature==='image_talent')return 'talent';
 if(r.feature?.startsWith('image_'))return r.feature.slice(6);
 return 'unknown';
}
