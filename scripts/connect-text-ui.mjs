import {readFile,writeFile} from 'node:fs/promises';
const file=new URL('../public/app.js',import.meta.url);
let source=await readFile(file,'utf8');
function replace(from,to){if(!source.includes(from))throw Error('无法定位待修改内容：'+from.slice(0,70));source=source.replace(from,to);}
replace("function workbench(){",`function usesTextAI(p){return p.textMode==='live'||((!p.textMode||p.textMode==='auto')&&state.settings.textReady&&p.assetIds.some(k=>asset(k)?.mime!=='image/svg+xml'));}
function analysisLabel(p){if(p.analysisSource==='ai'){const stale=JSON.stringify(p.analysisAssetIds)!==JSON.stringify(p.assetIds);return stale?'商品图片已变化，请重新 AI 识图':('已通过 '+(p.analysisModel||'文本模型')+' 识图'+(p.analysisEdited?' · 内容已手动编辑':''));}return usesTextAI(p)?'点击 AI 理解商品，将使用文本识图 API；图片生成模式独立设置。':'手动资料模式保留现有内容，可自行填写商品卖点。';}
function workbench(){`);
replace("state.settings.allowed?'模型请求已启用':'演示模式 · 无模型消费'","state.settings.textReady?(state.settings.imageReady?'AI 识图与图片生成可用':'AI 识图已启用 · 图片演示'):'本地资料与演示排版'");
replace("p.mode==='demo'?'演示':'真实模型'","p.mode==='demo'?(p.analysisSource==='ai'||p.planSource==='ai'?'AI 文本 · 图片演示':'演示排版'):'真实图片模型'");
replace("${btn('analyze',p.mode==='demo'?'整理简报':'AI 理解商品','text-button')}","${btn('analyze',usesTextAI(p)?(p.analysisSource==='ai'?'重新 AI 识图':'AI 理解商品'):'保留手动资料','text-button')}");
replace('<small>演示模式只整理手填信息，不执行 AI 识图。</small>','<small>${esc(analysisLabel(p))}</small>');
replace("${field('执行模式',", "${field('商品识图与方案策划',`<select data-field=\"textMode\"><option value=\"auto\" ${(!p.textMode||p.textMode==='auto')?'selected':''}>自动 · ${state.settings.textReady?'真实商品图使用 AI':'文本 API 尚未就绪'}</option><option value=\"live\" ${p.textMode==='live'?'selected':''} ${!state.settings.textReady?'disabled':''}>AI 识图与策划 · ${esc(state.settings.textModel||'未配置')}</option><option value=\"demo\" ${p.textMode==='demo'?'selected':''}>手动资料与本地规则策划</option></select>`)}${field('图片生成模式',");
replace("!state.settings.allowed?'disabled':''","!state.settings.imageReady?'disabled':''");
replace("!state.settings.allowed?'· 尚未启用':''","!state.settings.imageReady?'· 尚未配置或启用':''");
replace("✧ 演示结果为原图排版，不会抠图、换景或重绘。方案由本地规则整理。","✧ 图片结果为原图演示排版，不执行抠图、换景或重绘。${usesTextAI(p)?'识图和方案策划会使用已配置的文本 API。':'方案使用本地规则整理。'}");
replace("${p.planSource==='ai'?'AI 策划':'本地策划'}","${p.planSource==='ai'?'AI 策划 · '+esc(p.planModel||'文本模型'):'本地策划'}");
replace("['mode','ratio'].includes(k)","['mode','ratio','textMode'].includes(k)");
replace("draft.brief=v.brief;draft.style=v.style;markDirty();await save();render();toast(v.source==='demo'?'已整理资料，请补充待确认信息':'商品分析已完成');","if(v.source==='ai'){draft=v.project;dirty=false;await refresh();}render();toast(v.source==='ai'?'真实 AI 识图完成，分析已保存':v.message);");
replace("${s.allowed?'请求已启用':'外部请求已关闭'}","${s.textReady?'文本 AI 已就绪':'文本 AI 待配置'} / ${s.imageReady?'图片 AI 已就绪':'图片演示'}");
replace("当前${s.allowed?'允许真实模型请求。切换真实模式会使用你的模型额度。':'仅体验演示流程。获得费用授权后，在项目 .env 中设置 ALLOW_MODEL_REQUESTS=1 并重启，才可选择真实模型。'}","文本识图与图片生成分别配置。${s.textAllowed?'文本请求已启用，点击 AI 理解商品或策划方案会调用你的文本 API。':'文本请求未启用，需要 ALLOW_TEXT_REQUESTS=1。'}${s.allowed?'真实图片请求已启用。':'图片生成保持演示模式。'}");
await writeFile(file,source);
