import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {join} from 'node:path';

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const day=86400000;
const version='webp-640-q85-v1:';

async function renderPreview(asset){
 const {default:sharp}=await import('sharp');
 return sharp(asset.diskPath,{limitInputPixels:64000000}).rotate()
  .resize({width:640,height:640,fit:'inside',withoutEnlargement:true})
  .webp({quality:85,effort:2}).toBuffer();
}

// Disposable, separate from studio.sqlite. Never store paths or account data.
function openDisk(dir,limit){
 const db=new DatabaseSync(join(dir,'list-thumbnails.sqlite'));
 try{
  db.exec(`PRAGMA synchronous=NORMAL;
   CREATE TABLE IF NOT EXISTS previews(
    key TEXT PRIMARY KEY, touched INTEGER NOT NULL, size INTEGER NOT NULL,
    checksum TEXT NOT NULL, data BLOB NOT NULL);
   CREATE INDEX IF NOT EXISTS preview_age ON previews(touched,size);`);
  const get=db.prepare('SELECT touched,checksum,data FROM previews WHERE key=?');
  const touch=db.prepare('UPDATE previews SET touched=? WHERE key=?');
  const remove=db.prepare('DELETE FROM previews WHERE key=?');
  const put=db.prepare('INSERT OR REPLACE INTO previews VALUES(?,?,?,?,?)');
  const total=db.prepare('SELECT sum(size) AS bytes FROM previews');
  const expire=db.prepare('DELETE FROM previews WHERE touched<?');
  const trim=db.prepare(`DELETE FROM previews WHERE rowid IN (
   SELECT id FROM (SELECT rowid AS id,sum(size) OVER (ORDER BY touched DESC,rowid DESC) AS bytes FROM previews)
   WHERE bytes>?)`);
  let lastSweep=0;
  function prune(now){
   if(now-lastSweep>=day){expire.run(now-30*day);lastSweep=now;}
   if(total.get().bytes>limit)trim.run(limit);
  }
  prune(Date.now());
  return {
   read(key){
    const row=get.get(key);
    if(!row)return;
    const now=Date.now();
    if(now-row.touched>30*day||digest(row.data)!==row.checksum){remove.run(key);return;}
    if(now-row.touched>day)touch.run(now,key);
    return Buffer.from(row.data);
   },
   write(key,bytes){
    if(bytes.length>limit)return;
    const now=Date.now();
    put.run(key,now,bytes.length,digest(bytes),bytes);
    prune(now);
   },
   remove(key){remove.run(key);},
   close(){db.close();}
  };
 }catch(error){db.close();throw error;}
}

// The server resolves ownership and deletion before every lookup.
export function createThumbnailCache(dir,{memoryLimit=24*1024*1024,diskLimit=128*1024*1024,render=renderPreview}={}){
 const memory=new Map(),pending=new Map();
 let used=0,disk,closed=false;
 function access(fn){
  if(closed||disk===null)return;
  try{disk??=openDisk(dir,diskLimit);return fn(disk);}
  catch(error){
   try{disk?.close();}catch{}
   disk=null;
   console.warn('缩略图磁盘缓存暂不可用，继续使用内存缓存。',error.code||error.name);
  }
 }
 const keyFor=asset=>/^[a-f0-9]{64}$/.test(asset.contentHash)?version+asset.contentHash:null;
 function forget(key){
  if(memory.has(key)){used-=memory.get(key).length;memory.delete(key);}
 }
 function remove(asset){
  const key=keyFor(asset);
  if(!key)return;
  forget(key);
  pending.delete(key);
  access(db=>db.remove(key));
 }
 async function load(asset){
  // Legacy records without a trustworthy content hash must not persist by path.
  const key=keyFor(asset);
  if(!key||closed)return render(asset);
  if(memory.has(key)){
   const bytes=memory.get(key);
   memory.delete(key);memory.set(key,bytes);
   return bytes;
  }
  if(pending.has(key))return pending.get(key);
  const task=Promise.resolve().then(async()=>{
   const hit=access(db=>db.read(key));
   const bytes=hit??await render(asset);
   // A delete or shutdown may have invalidated this render in flight.
   if(pending.get(key)===task){
    if(!hit)access(db=>db.write(key,bytes));
    memory.set(key,bytes);used+=bytes.length;
    while(memory.size&&used>memoryLimit)forget(memory.keys().next().value);
   }
   return bytes;
  }).finally(()=>{if(pending.get(key)===task)pending.delete(key);});
  pending.set(key,task);
  return task;
 }
 return {load,remove,close(){closed=true;pending.clear();memory.clear();disk?.close();}};
}
