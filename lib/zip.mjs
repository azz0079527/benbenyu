import {randomInt} from 'node:crypto';
// Uncompressed ZIP writer for portable project exports, UTF-8 filenames.
const table=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc(b){let c=0xffffffff;for(const x of b)c=table[(c^x)&255]^(c>>>8);return(c^0xffffffff)>>>0;}
export function zip(files){const parts=[],central=[];let offset=0;for(const f of files){const name=Buffer.from(f.name);const b=Buffer.from(f.data);const sum=crc(b);const h=Buffer.alloc(30);h.writeUInt32LE(0x04034b50);h.writeUInt16LE(20,4);h.writeUInt16LE(0x800,6);h.writeUInt32LE(sum,14);h.writeUInt32LE(b.length,18);h.writeUInt32LE(b.length,22);h.writeUInt16LE(name.length,26);parts.push(h,name,b);const c=Buffer.alloc(46);c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(0x800,8);c.writeUInt32LE(sum,16);c.writeUInt32LE(b.length,20);c.writeUInt32LE(b.length,24);c.writeUInt16LE(name.length,28);c.writeUInt32LE(offset,42);central.push(c,name);offset+=h.length+name.length+b.length;}const cb=Buffer.concat(central),e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50);e.writeUInt16LE(files.length,8);e.writeUInt16LE(files.length,10);e.writeUInt32LE(cb.length,12);e.writeUInt32LE(offset,16);return Buffer.concat([...parts,cb,e]);}

// Download names use the batch snapshot and the current Beijing time.
export function batchExportFilename(batch,project,at=new Date()){
 const product=batch.snapshot?.product||batch.snapshot?.name||batch.projectName||project?.product||project?.name||'未命名商品';
 const name=String(product).replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g,'_').trim().replace(/[. ]+$/g,'').slice(0,80)||'未命名商品';
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(at).map(p=>[p.type,p.value]));
 const stamp=['year','month','day','hour','minute','second'].map(k=>parts[k]).join('');
 return name+stamp+randomInt(1000,10000)+'.zip';
}
