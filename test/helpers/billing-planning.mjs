import {purchaseStrategyFixture} from './creative-strategy.mjs';

// Complete the required planning stages against the local model fixture only.
export async function confirmReason(api,project){
 const path='/api/projects/'+project.id;
 const result=await api(path+'/strategy','POST',{updatedAt:project.updatedAt});
 return api(path+'/select-strategy','POST',{updatedAt:result.updatedAt,selectedId:'a'});
}
export function mockPlanning(raw,res){
 const prompt=JSON.parse(raw).messages.find(m=>m.role==='user').content.find(c=>c.type==='text').text;
 let result;
 if(prompt.includes('本次只生成电商套图策略文案'))result={creativeStrategy:purchaseStrategyFixture()};
 else if(prompt.includes('固定任务槽位：')){
  const slots=JSON.parse(prompt.split('固定任务槽位：')[1].split('\n')[0]);
  result={tasks:slots.map(({id,purpose})=>({id,purpose,scene:'白色背景展示杯身',props:[],lighting:'右上方柔光',camera:'杯身中部高度正面拍摄',visibleParts:'完整杯身'}))};
 }else throw Error('未知模拟请求 '+prompt.slice(0,26));
 res.setHeader('Content-Type','application/json');
 res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(result)}}]}));
}