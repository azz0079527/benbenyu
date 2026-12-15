// Content-addressed previews only. Access checks happen before this function.
const cache=new Map(),pending=new Map();
let used=0;
const limit=24*1024*1024;
export async function listThumbnail(asset){
 const key=asset.contentHash||asset.diskPath;
 if(cache.has(key)){
  const bytes=cache.get(key);
  cache.delete(key);cache.set(key,bytes);
  return bytes;
 }
 if(pending.has(key))return pending.get(key);
 const render=async()=>{
  const {default:sharp}=await import('sharp');
  const bytes=await sharp(asset.diskPath,{limitInputPixels:64000000}).rotate()
   .resize({width:640,height:640,fit:'inside',withoutEnlargement:true})
   .webp({quality:85,effort:2}).toBuffer();
  cache.set(key,bytes);used+=bytes.length;
  while(used>limit){
   const first=cache.keys().next().value;
   used-=cache.get(first).length;cache.delete(first);
  }
  return bytes;
 };
 const task=render().finally(()=>pending.delete(key));
 pending.set(key,task);
 return task;
}
