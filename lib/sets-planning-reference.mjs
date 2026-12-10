import {directionPlanningInput} from '../public/visual-directions.js';

export function planningBriefWithoutDuplicateName(project){
 const product=String(project.product||'').trim();
 const brief=String(project.brief||'');
 if(!product)return brief;
 const lines=brief.split(/(?<=\n)/);
 const title=line=>line.trim().replace(/^#{1,6}\s*/,'').replace(/\*\*/g,'').replace(/^\d+[.、．]\s*/,'');
 const section=line=>/^(?:产品名称|核心卖点|适用人群(?:[ \t\\/]*建议)?|期望场景|具体参数|资料核对提醒|目标平台及平台风格|视觉风格)\s*[:：]?\s*$/.test(title(line))||/^(?:#{1,6}\s*)?\d+[.、．]\s*\S/.test(line.trim());
 const kept=[];
 for(let i=0;i<lines.length;){
  if(!/^产品名称\s*[:：]?\s*$/.test(title(lines[i]))){kept.push(lines[i++]);continue;}
  let end=i+1;
  while(end<lines.length&&!section(lines[end]))end++;
  const name=lines.slice(i+1,end).join('').trim();
  if(name!==product)kept.push(...lines.slice(i,end));
  i=end;
 }
 return kept.join('');
}

export function planningVisualInput(project){
 const input=directionPlanningInput(project);
 const copy={...input};
 if(typeof copy.styleManual!=='string'||!copy.styleManual.trim())delete copy.styleManual;
 if(copy.selectedStyleDirection){
  copy.selectedStyleDirection=Object.fromEntries(Object.entries(copy.selectedStyleDirection)
   .filter(([key,value])=>key==='theme'||typeof value!=='string'||value.trim()));
 }
 return copy;
}
