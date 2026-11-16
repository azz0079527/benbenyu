import {readFile,writeFile} from 'node:fs/promises';
const base='http://127.0.0.1:4339';
async function api(path,method='GET',body,status=200){const r=await fetch(base+path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});const out=await r.json();if(r.status!==status)throw Error(JSON.stringify(out));return out;}
const data='data:image/png;base64,'+(await readFile('C:/Users/Administrator/Downloads/TZ4302_父白底_TZ4302-3A_800x800.png')).toString('base64');
const a=await api('/api/assets','POST',{name:'透明款原图.png',data},201);
const b=await api('/api/assets','POST',{name:'第二规格测试参考.png',data:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aNeoAAAAASUVORK5CYII='},201);
let p=await api('/api/projects','POST',{kind:'sets',product:'树皮纹带把手杯',name:'多SKU功能验证',assetIds:[a.id,b.id],multiSku:true,skus:[{id:'clear',name:'透明款500ml',assetIds:[a.id],specs:'容量500ml；高度158.5±1mm'},{id:'test',name:'第二规格测试款',assetIds:[b.id],specs:'容量350ml'}],brief:'共用树皮纹。各款参数见SKU资料。',mainCount:1,detailCount:3,executionMode:'confirm',textMode:'demo',mode:'demo'},201);
if(!p.multiSku||p.skus.length!==2)throw Error('SKU未保存');
p=await api(`/api/projects/${p.id}/plan`,'POST',{});
if(p.cards[1].referenceAssetIds[0]!==a.id||p.cards[2].referenceAssetIds[0]!==b.id)throw Error('引用未按SKU分配');
p.cards[1].skuIds=['test'];p=await api(`/api/projects/${p.id}`,'PUT',p);
if(p.cards[1].referenceAssetIds[0]!==b.id)throw Error('修改SKU后参考图未更新');
const queued=await api(`/api/projects/${p.id}/generate`,'POST',{cardIds:[p.cards[1].id]},202);
if(queued.jobs[0].assetIds.length!==1||queued.jobs[0].assetIds[0]!==b.id)throw Error('生图使用错误参考');
const snapshot=(await api('/api/state')).batches.find(v=>v.id===queued.batchId).snapshot;
if(snapshot.skus[1].specs!=='容量350ml')throw Error('快照丢失独立参数');
await writeFile('output/sku-qa-project.json',JSON.stringify({projectId:p.id,url:base+'/#sets/'+p.id}));
console.log('已验证：SKU保存、策划、逐图改选、生成参考与历史快照。',base+'/#sets/'+p.id);
