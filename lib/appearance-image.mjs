export const appearanceImageMaxEdge=2048;

// Operates on the outgoing copy only. Small images retain their original bytes.
export async function prepareAppearanceImage(bytes,mime,{maxEdge=appearanceImageMaxEdge}={}){
 const started=performance.now();
 const metrics={inputBytes:bytes.length,outputBytes:bytes.length};
 try{
  // Loading the native decoder is part of preparation and can also fall back.
  const {default:sharp}=await import('sharp');
  const metadata=await sharp(bytes).metadata();
  Object.assign(metrics,{
   inputWidth:metadata.width,inputHeight:metadata.height,
   outputWidth:metadata.width,outputHeight:metadata.height
  });
  if(!metadata.width||!metadata.height)throw new Error('Missing image dimensions');
  if(Math.max(metadata.width,metadata.height)<=maxEdge){
   return {bytes,mime,metrics:{...metrics,durationMs:Math.round(performance.now()-started)}};
  }
  const result=await sharp(bytes).rotate()
   .resize({width:maxEdge,height:maxEdge,fit:'inside',withoutEnlargement:true})
   .withIccProfile('srgb').webp({quality:90,effort:4,smartSubsample:true})
   .toBuffer({resolveWithObject:true});
  return {
   bytes:result.data,mime:'image/webp',
   metrics:{...metrics,outputWidth:result.info.width,outputHeight:result.info.height,
    outputBytes:result.data.length,durationMs:Math.round(performance.now()-started)}
  };
 }catch{
  // Decoder errors can include source details, so emit only a fixed error code.
  return {
   bytes,mime,
   metrics:{...metrics,durationMs:Math.round(performance.now()-started),errorCode:'IMAGE_PREPARE_FAILED'}
  };
 }
}
