import {test} from 'node:test';import assert from 'node:assert/strict';
import {estimateGeneration} from '../lib/generation-estimate.mjs';
test('按所选卡片数量和逐图定价预估，实际仅统计最近批次所选图片已结算积分',()=>{
 const p={id:'p',kind:'sets',mode:'live',cards:[{id:'a',imgNum:2,model:'high',selected:true},{id:'b',imgNum:1,selected:false}]};
 const quote=(_,d)=>({cost:d.model==='high'?15:10}),details=j=>({model:j.model});
 const batches=[{id:'old',projectId:'p',createdAt:'2026-01-01'},{id:'new',projectId:'p',createdAt:'2026-01-02'}];
 const jobs=[{id:'1',projectId:'p',batchId:'new',cardId:'a',status:'succeeded'},{id:'2',projectId:'p',batchId:'new',cardId:'a',status:'running'},{id:'3',projectId:'p',batchId:'old',cardId:'a'},{id:'4',projectId:'p',batchId:'new',cardId:'b'}];
 const reservations=[{reference:'jobs:1:1',cost:15,status:'consumed'},{reference:'jobs:2:1',cost:15,status:'reserved'},{reference:'jobs:3:1',cost:99,status:'consumed'},{reference:'jobs:4:1',cost:10,status:'consumed'},{reference:'jobs:1:0',cost:15,status:'refunded'}];
 const result=()=>estimateGeneration(p,{},quote,details,jobs,batches,reservations);
 assert.deepEqual([result().expected,result().actual,result().imageCount,result().pending],[30,15,2,1]);
 p.cards[1].selected=true;assert.deepEqual([result().expected,result().actual,result().imageCount],[40,25,3]);
 p.cards.forEach(c=>c.selected=false);assert.deepEqual([result().expected,result().actual,result().imageCount],[0,0,0]);
});
