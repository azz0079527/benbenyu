const doubao=new Set(['doubao-seed-2-1-pro-260915','doubao-seed-2-1-lite-260915']);
export function reasoningProfile(model){
 const supported=model.type==='text'&&doubao.has(model.model);
 return {supported,selected:model.reasoningEffort||'code',options:supported?['code','minimal','low','medium','high']:['code'],
  help:{appearance:model.helpReasoning?.appearance||'inherit',spec:model.helpReasoning?.spec||'inherit',options:supported?['inherit','code','minimal','low','medium','high']:['inherit']},
  description:model.type==='image'?'图片模型不使用文本思考档位':!supported?'当前接口的思考档位支持情况待确认，保留原调用方式':'跟随代码时，商品识别和参数识别可能按阶段配置；其他调用不主动指定档位',
  codeDefaults:supported?{appearance:process.env.STUDIO_SETS_BRIEF_MEDIUM_REASONING==='1'?'medium':'provider',spec:process.env.STUDIO_SETS_BRIEF_SPEC_REASONING_EFFORT??(process.env.STUDIO_SETS_BRIEF_SPEC_MEDIUM_REASONING==='1'?'medium':'provider'),other:'provider'}:{other:'provider'}};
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
export function reasoningParams(config,fallback,stage){
 const override=config.apiTool==='help'&&['appearance','spec'].includes(stage)&&reasoningProfile({type:'text',model:config.textModel}).supported?config.helpReasoning?.[stage]:undefined;
 if(override&&override!=='inherit')return override==='code'?(fallback?{reasoning_effort:fallback}:{}):{reasoning_effort:override};
 const effort=config.reasoningEffort&&config.reasoningEffort!=='code'?config.reasoningEffort:fallback;
 return effort?{reasoning_effort:effort}:{};
}
