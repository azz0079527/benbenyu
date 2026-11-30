export async function validateSetsProductImages(project,previous,findAsset,compare){
 if(project.kind!=='sets')return;
 const productIds=p=>(p?.assetIds||[]).filter(id=>p.assetPurposes?.[id]!=='spec');
 const current=productIds(project),before=new Set(productIds(previous));
 if(current.length<2||!current.some(id=>!before.has(id)))return;
 const assets=current.map(findAsset);
 if(assets.some(a=>a.mime==='image/svg+xml'))throw Object.assign(new Error('示例素材请单独使用，不能与其他商品图混用。'),{status:400});
 const prompt='校验常规电商套图收到的商品原图是否都是同一商品的不同角度。只比较实际商品主体的品类、外形及可比的结构。可接受同商品的局部特写、拍摄角度、背景、光线和摆位变化；不同主体品类或明显不同结构不通过。忽略商品本体之外的文字、人物、背景和道具。一张合照若含无法区分哪个是待售主体的多个不同商品，则无法确认。不生成商品说明。只输出JSON {"verdict":"same|different|uncertain","imageNumbers":[2]}，imageNumbers 填有问题的图片序号，从1开始。无法确认是否同商品则返回 uncertain。';
 const result=await compare(prompt,assets);
 if(result?.verdict==='same')return;
 const numbers=Array.isArray(result?.imageNumbers)?[...new Set(result.imageNumbers.filter(n=>Number.isInteger(n)&&n>0&&n<=assets.length))]:[];
 const where=numbers.length?'（商品图 '+numbers.join('、')+'）':'';
 const message=result?.verdict==='different'?'这些图片包含不同商品'+where+'，请只添加同一商品的多角度图。':'暂无法确认这些图片是同一商品'+where+'，请换用主体更清楚的商品图。';
 throw Object.assign(new Error(message),{status:400});
}
