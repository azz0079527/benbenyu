import test from 'node:test';
import assert from 'node:assert/strict';
import {analysisInputKey} from '../lib/analysis-input.mjs';
const p={kind:'sets',product:'杯',brief:'容量500ml',material:'玻璃',assetIds:['a','b'],assetPurposes:{b:'spec'},language:'简体中文',multiSku:true,skus:[{id:'one',assetIds:['a'],specs:'容量500ml'}]};
test('unrelated autosaves and output settings do not invalidate product analysis',()=>{
 assert.equal(analysisInputKey(p),analysisInputKey({...p,updatedAt:'new',name:'新企划名',mainCount:3,ratio:'3:4',cards:[],style:'新视觉方向',analysisTiming:{status:'succeeded'}}));
});
test('actual product input changes still invalidate stale results',()=>{
 for(const patch of [{product:'瓶'},{brief:'新资料'},{material:'陶瓷'},{assetIds:['b','a']},{assetPurposes:{}},{skus:[{id:'one',specs:'容量600ml'}]},{workspaceClosed:true},{language:'English'}])assert.notEqual(analysisInputKey(p),analysisInputKey({...p,...patch}));
 assert.notEqual(analysisInputKey(p,{visual:true}),analysisInputKey({...p,style:'新方向'},{visual:true}));
});
