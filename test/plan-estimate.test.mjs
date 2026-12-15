import test from 'node:test';
import assert from 'node:assert/strict';
import {estimatePlan} from '../lib/plan-estimate.mjs';
test('planning estimate includes model tier, counts, planning calls and deferred generation',()=>{
 const settings={imageModel:'image-flare',textModel:'text',textReady:true};
 const quote=(feature,details)=>({cost:feature==='text_plan'?5:details.model==='image-sunburst'?{ '1K':10,'2K':20,'4K':40}[details.resolution]:2});
 const project={kind:'sets',mainCount:1,detailCount:3,resolution:'2K',executionMode:'auto',globalImageModel:'image-sunburst'};
 const assets=[{mime:'image/png'}];
 const estimate=estimatePlan(project,settings,assets,quote);
 assert.equal(estimatePlan(project,settings,[],quote).total,0);
 assert.equal(estimatePlan(project,settings,[],quote).immediate,0);
 assert.equal(estimate.total,90);assert.equal(estimate.imageCount,4);assert.equal(estimate.imageUnit,20);// Regular sets require explicit confirmation even for older auto-mode drafts.
 assert.equal(estimate.direct,false);
 assert.equal(estimate.immediate,10);
 assert.equal(estimate.imageCost,80);
 const direct=estimatePlan({...project,kind:'clothing',sceneCount:4},settings,assets,quote);
 assert.equal(direct.direct,true);
 assert.equal(direct.immediate,direct.total);
 assert.equal(estimatePlan({...project,executionMode:'confirm'},settings,assets,quote).immediate,10);
 assert.equal(estimatePlan({...project,globalImageModel:'image-flare'},settings,assets,quote).total,18);
 assert.equal(estimatePlan({...project,resolution:'4K'},settings,assets,quote).total,170);
 assert.equal(estimatePlan({...project,explorationPending:true},settings,assets,quote).textCost,15);
 assert.equal(estimatePlan({...project,executionMode:'quick'},settings,assets,quote).textCost,0);
 assert.equal(estimatePlan(project,settings,[{mime:'image/svg+xml'}],quote).total,0);
 assert.equal(estimatePlan({...project,planningMode:'free',freeTypes:[{typeId:'custom',name:'自选',outputKind:'main',count:7}]},settings,assets,quote).imageCount,7);
 assert.equal(estimatePlan({...project,planningMode:'free',freeTypes:[{typeId:'specs',count:1}]},settings,assets,quote).textCalls,1);
});
