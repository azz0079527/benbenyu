import {purchaseAudienceGuidance,audienceOutputGuidance} from './purchase-audience-input.mjs';

// Filter only the planning request copy; keep the stored brief and its parameters intact.
export function planningBriefWithoutAudience(brief){
 const lines=String(brief||'').split(/(\r?\n)/);
 let excluding=false;
 const kept=[];
 for(let i=0;i<lines.length;i+=2){
  const line=lines[i];
  const heading=line.trim().replace(/^#{1,6}\s*/,'').replace(/\*\*/g,'').replace(/^(?:\d+[.、．]|[一二三四五六七八九十]+[、．.])\s*/,'');
  if(/^适用人群(?:[ \t\\/]*建议)?\s*[:：]?\s*$/.test(heading))excluding=true;
  else if(/^(?:产品名称|核心卖点|期望场景|具体参数|资料核对提醒|目标平台及平台风格|视觉风格)\s*[:：]?\s*$/.test(heading))excluding=false;
  if(!excluding)kept.push(line,lines[i+1]||'');
 }
 return kept.join('');
}

export function planningAudienceGuidance(project){
 return purchaseAudienceGuidance(project,'planning')||
  '用户未选购买人群，本轮不设人群约束，不从简报或其他资料推导、补充购买人群。'+audienceOutputGuidance;
}
