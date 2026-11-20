import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {assessLabDimensions,imageDimensions} from '../lib/sets-lab-dimensions.mjs';
import {png} from './helpers/raster.mjs';

test('全部已配置比例与分辨率按卡片精确核对，不限于1024',async()=>{
 const config=JSON.parse(await readFile(new URL('../config/tools.json',import.meta.url)));
 for(const size of new Set(Object.values(config.sizes))){
  const [width,height]=size.split('x').map(Number),bytes=png(width,height);
  assert.deepEqual(assessLabDimensions(bytes,{size,task:{size}}),{requestSize:size,cardSize:size,width,height,status:'passed'});
 }
});
test('1254原字节保留，错传及不可读取不能判合格',()=>{
 const bytes=png(1254,1254),copy=Buffer.from(bytes),job={size:'1024x1024',task:{size:'1024x1024'}};
 assert.equal(assessLabDimensions(bytes,job).status,'mismatch');assert.deepEqual(bytes,copy);
 assert.equal(assessLabDimensions(png(1254,1254),{...job,size:'1254x1254'}).status,'mismatch');
 assert.equal(assessLabDimensions(Buffer.from('not an image'),job).status,'unreadable');
});
test('JPEG和WebP三种尺寸头均可读取，截断安全拒绝',()=>{
 const jpg=Buffer.from([255,216,255,192,0,11,8,4,0,3,0,1,1,17,0,255,217]);
 assert.deepEqual(imageDimensions(jpg),{width:768,height:1024});
 for(const type of ['VP8X','VP8L','VP8 ']){
  const body=Buffer.alloc(10),file=Buffer.alloc(30);file.write('RIFF');file.writeUInt32LE(22,4);file.write('WEBP',8);file.write(type,12);file.writeUInt32LE(10,16);
  if(type==='VP8X'){body.writeUIntLE(767,4,3);body.writeUIntLE(1023,7,3);}
  if(type==='VP8L'){body[0]=0x2f;body.writeUInt32LE(767|(1023<<14),1);}
  if(type==='VP8 '){Buffer.from([0x9d,1,0x2a]).copy(body,3);body.writeUInt16LE(768,6);body.writeUInt16LE(1024,8);}
  body.copy(file,20);assert.deepEqual(imageDimensions(file),{width:768,height:1024});
  assert.throws(()=>imageDimensions(file.subarray(0,23)));
 }
});
