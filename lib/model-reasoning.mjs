const doubao=new Set(['doubao-seed-2-1-pro-260915','doubao-seed-2-1-lite-260915']);
export function cardsDefault(model){
 return model==='doubao-seed-2-1-pro-260915'?'low':undefined;
}
export function reasoningProfile(model){
 const supported=model.type==='text'&&doubao.has(model.model);
 return {supported,selected:model.reasoningEffort||'code',options:supported?['code','minimal','low','medium','high']:['code'],
  sets:{strategy:model.setsReasoning?.strategy??'inherit',cards:model.setsReasoning?.cards??'inherit',marketing:model.setsReasoning?.marketing??'inherit',options:supported?['inherit','code','minimal','low','medium','high']:['inherit']},
  help:{appearance:model.helpReasoning?.appearance||'inherit',spec:model.helpReasoning?.spec||'inherit',options:supported?['inherit','code','minimal','low','medium','high']:['inherit']},
  description:model.type==='image'?'图片模型不使用文本思考档位':!supported?'当前接口的思考档位支持情况待确认，保留原调用方式':'跟随代码时，商品识别和参数识别按阶段配置，豆包 2.1 Pro 的常规套图逐图策划默认使用低档',
  codeDefaults:supported?{cards:cardsDefault(model.model)||'provider',appearance:process.env.STUDIO_SETS_BRIEF_MEDIUM_REASONING==='1'?'medium':'provider',spec:process.env.STUDIO_SETS_BRIEF_SPEC_REASONING_EFFORT??(process.env.STUDIO_SETS_BRIEF_SPEC_MEDIUM_REASONING==='1'?'medium':'provider'),other:'provider'}:{other:'provider'}};
}
export function validateReasoning(model){
 const value=model.reasoningEffort??'code';if(!reasoningProfile(model).options.includes(value))throw Object.assign(Error('该模型不支持所选思考档位。'),{status:400});return value;
}
export function validateHelpReasoning(model){
 const value=model.helpReasoning??{};
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['appearance','spec'].includes(k)))throw Object.assign(Error('AI 帮写思考档位配置无效。'),{status:400});
 const options=reasoningProfile(model).help.options;
 const result={appearance:value.appearance??'inherit',spec:value.spec??'inherit'};
 if(Object.values(result).some(v=>!options.includes(v)))throw Object.assign(Error('该模型不支持所选 AI 帮写思考档位。'),{status:400});
 return result;
}
export function validateSetsReasoning(model){
 const value=model.setsReasoning===undefined?{}:model.setsReasoning;
 if(!value||typeof value!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(value))||Object.keys(value).some(k=>!['strategy','cards','marketing'].includes(k)))throw Object.assign(Error('电商套图思考档位须为配置对象，且仅包含 strategy、cards、marketing。'),{status:400});
 const options=reasoningProfile(model).sets.options;
 const result=Object.fromEntries(['strategy','cards','marketing'].map(k=>[k,Object.hasOwn(value,k)?value[k]:'inherit']));
 if(Object.values(result).some(v=>!options.includes(v)))throw Object.assign(Error('该模型不支持所选电商套图思考档位，请将三个阶段重置为“使用上方默认档位”后再更换模型。'),{status:400});
 return result;
}
export function reasoningParams(config,fallback,stage){
 if(stage==='cards')fallback??=cardsDefault(config.textModel);
 const setsOverride=['strategy','cards','marketing'].includes(stage)&&reasoningProfile({type:'text',model:config.textModel}).supported?config.setsReasoning?.[stage]:undefined;
 if(setsOverride&&setsOverride!=='inherit'){
  if(!['code','minimal','low','medium','high'].includes(setsOverride))throw Object.assign(new Error('电商套图思考档位配置无效。'),{status:400});
  return setsOverride==='code'?(fallback?{reasoning_effort:fallback}:{}):{reasoning_effort:setsOverride};
 }
 const override=config.apiTool==='help'&&['appearance','spec'].includes(stage)&&reasoningProfile({type:'text',model:config.textModel}).supported?config.helpReasoning?.[stage]:undefined;
 if(override&&override!=='inherit')return override==='code'?(fallback?{reasoning_effort:fallback}:{}):{reasoning_effort:override};
 const effort=config.reasoningEffort&&config.reasoningEffort!=='code'?config.reasoningEffort:fallback;
 return effort?{reasoning_effort:effort}:{};
}
