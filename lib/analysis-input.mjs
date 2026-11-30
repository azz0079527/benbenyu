import {createHash} from 'node:crypto';
export function analysisInputKey(p,{visual=false}={}){
 const input={kind:p.kind,product:p.product||'',brief:p.brief||'',material:p.material||'',temperatureRange:p.temperatureRange||'',market:p.market,platform:p.platform,language:p.language,
  images:(p.assetIds||[]).map(id=>({id,purpose:p.assetPurposes?.[id]||'product'})),multiSku:!!p.multiSku,
  skus:p.multiSku?(p.skus||[]).map(s=>({id:s.id,name:s.name,assetIds:s.assetIds,specs:s.specs,material:s.material,temperatureRange:s.temperatureRange})):[],
  ...(!visual&&p.kind==='sets'?{confirmedSpecs:p.confirmedSpecs||[]}:{}),
  ...(visual?{style:p.style||'',selectedStyleDirectionId:p.selectedStyleDirectionId}:{}),closed:!!p.workspaceClosed,reset:!!p.workspaceReset};
 return createHash('sha256').update(JSON.stringify(input)).digest('hex');
}
