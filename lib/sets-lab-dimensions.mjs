// Read encoded raster dimensions without modifying or re-encoding image bytes.
export function imageDimensions(bytes){
 const b=Buffer.from(bytes);
 if(b.length>=24&&b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))&&b.toString('ascii',12,16)==='IHDR')return dimensions(b.readUInt32BE(16),b.readUInt32BE(20));
 if(b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'){
  for(let p=12;p+8<=b.length;){
   const type=b.toString('ascii',p,p+4),n=b.readUInt32LE(p+4),s=p+8;
   if(s+n>b.length)break;
   if(type==='VP8X'&&n>=10)return dimensions(1+b.readUIntLE(s+4,3),1+b.readUIntLE(s+7,3));
   if(type==='VP8L'&&n>=5&&b[s]===0x2f){const v=b.readUInt32LE(s+1);return dimensions(1+(v&0x3fff),1+((v>>>14)&0x3fff));}
   if(type==='VP8 '&&n>=10&&b.subarray(s+3,s+6).equals(Buffer.from([0x9d,1,0x2a])))return dimensions(b.readUInt16LE(s+6)&0x3fff,b.readUInt16LE(s+8)&0x3fff);
   p=s+n+(n&1);
  }
 }
 if(b.length>=4&&b[0]===0xff&&b[1]===0xd8){
  let p=2;
  while(p<b.length){
   if(b[p++]!==0xff)break;
   while(b[p]===0xff)p++;
   const marker=b[p++];
   if(marker===0xda||marker===0xd9)break;
   if(marker===1||marker>=0xd0&&marker<=0xd7)continue;
   if(p+2>b.length)break;
   const n=b.readUInt16BE(p);
   if(n<2||p+n>b.length)break;
   if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&n>=8)return dimensions(b.readUInt16BE(p+5),b.readUInt16BE(p+3));
   p+=n;
  }
 }
 throw Error('无法读取图片实际像素');
}
function dimensions(width,height){if(!width||!height)throw Error('图片像素无效');return {width,height};}
export function assessLabDimensions(bytes,job,card=job.task){
 const requestSize=job.size,cardSize=card?.size;
 const expected=/^(\d+)x(\d+)$/.exec(cardSize||'');
 const check={requestSize,cardSize,status:'unreadable'};
 try{
  Object.assign(check,imageDimensions(bytes));
  check.status=expected&&requestSize===cardSize&&check.width===Number(expected[1])&&check.height===Number(expected[2])?'passed':'mismatch';
 }catch{/* Unknown dimensions cannot pass, but are not an API failure. */}
 return check;
}
