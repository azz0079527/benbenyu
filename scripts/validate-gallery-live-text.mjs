import {writeFile} from 'node:fs/promises';
const base='http://127.0.0.1:4318';
async function api(p,method='GET',body){const r=await fetch(base+p,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const v=await r.json();if(!r.ok)throw Error(v.error);return v;}
const original=await api('/api/projects/60b24af6-0b7e-4421-848c-9de3d4482942');
// This exact uploaded image was inspected: it contains only user-provided specifications.
const specId='03dc0d86-d8a9-43b6-a8a0-d5aabf2fabe5';
original.assetPurposes={...(original.assetPurposes||{}),[specId]:'spec'};
for(const c of original.cards)c.referenceAssetIds=(c.referenceAssetIds||original.assetIds).filter(k=>k!==specId);
await api('/api/projects/'+original.id,'PUT',original);
const project=await api('/api/projects','POST',{...original,name:'香槟杯 · 五任务策划验证',assetPurposes:original.assetPurposes,cards:[],count:5,planningMode:'free',executionMode:'confirm',directionCounts:{poster:1,benefit:1,scene:1,hand:1,angles:1},mode:'demo',textMode:'live'});
console.log(JSON.stringify({stage:'planning',projectId:project.id,mode:'text-api-only',imageGeneration:'disabled'}));
const started=Date.now();
const planned=await api(`/api/projects/${project.id}/plan`,'POST',{});
if(planned.planSource!=='ai'||planned.cards.length!==5||!planned.globalVisualDirection)throw Error('结构化策划不完整');
if(planned.cards.some(c=>c.referenceAssetIds.includes(specId)))throw Error('参数图误入生成参考');
const report={testedAt:new Date().toISOString(),projectId:planned.id,durationMs:Date.now()-started,source:planned.planSource,globalVisualDirection:planned.globalVisualDirection,tasks:planned.cards.map(c=>({name:c.title,role:c.role,ratio:c.imgRatio,count:c.imgNum,referenceAssetIds:c.referenceAssetIds,promptLength:c.prompt.length})),url:base+'/#sets/'+planned.id};
await writeFile(new URL('../data/gallery-text-validation.json',import.meta.url),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
