import {createHash,randomUUID} from 'node:crypto';
import {watch} from 'node:fs';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {gzip} from 'node:zlib';
import {promisify} from 'node:util';

const compress=promisify(gzip);

const isPageAsset=name=>/\.(?:html|js|css|svg)$/i.test(name);

// All entry points, modulepreloads and imports must resolve to the same URL.
// Only rewrite quoted local file names in the static sources, never user data.
function versionLinks(bytes,files,revision){
  return Buffer.from(bytes.toString('utf8').replace(
    /(["'])(\.?\/)([\w-]+\.(?:js|css))(\?v=[\w.-]+)?\1/g,
    (match,quote,prefix,name,query)=>files.has(name)
      ?quote+prefix+name+(query?query+'&':'?')+'rev='+revision+quote:match
  ));
}

export async function createPageVersion(publicDir) {
  const instanceId=randomUUID();
  const clients=new Set();
  let snapshot, debounce;
  let updates=Promise.resolve();

  async function readVersion() {
    const entries=await readdir(publicDir,{withFileTypes:true});
    const names=entries.filter(entry=>entry.isFile()&&isPageAsset(entry.name)).map(entry=>entry.name).sort();
    const files=new Map();
    const hashes=await Promise.all(names.map(async name=>{
      try {
        const bytes=await readFile(join(publicDir,name));
        files.set(name,bytes);
        return [name,createHash('sha256').update(bytes).digest('hex')];
      } catch (error) {
        if(error.code==='ENOENT')return [name,'missing'];
        throw error;
      }
    }));
    // Restarting the service updates the live-page notice but keeps identical assets reusable.
    const revision=createHash('sha256').update(JSON.stringify(['links-v1',hashes])).digest('hex').slice(0,32);
    const version=createHash('sha256').update(instanceId+revision).digest('hex').slice(0,32);
    const linked=new Map();
    for(const [name,bytes] of files){
      linked.set(name,/\.(js|html)$/.test(name)?versionLinks(bytes,files,revision):bytes);
    }
    const packed=new Map();
    await Promise.all([...linked].map(async ([name,body])=>{
      if(body.length>=1024&&/\.(js|css)$/.test(name)){
        const bytes=await compress(body,{level:4});
        if(bytes.length<body.length)packed.set(name,bytes);
      }
    }));
    return {version,revision,files,linked,packed};
  }

  function sendVersion(res) {
    res.write(`event: page-version\ndata: ${snapshot.version}\n\n`);
  }

  function report(error) {
    console.warn('页面更新监测暂不可用',error.code||error.name);
  }

  snapshot=await readVersion();
  const watcher=watch(publicDir,{persistent:false},(_event,name)=>{
    if(name&&!isPageAsset(name))return;
    clearTimeout(debounce);
    debounce=setTimeout(()=>{
      updates=updates.then(async()=>{
        const next=await readVersion();
        if(next.version===snapshot.version)return;
        snapshot=next;
        for(const res of clients)sendVersion(res);
      }).catch(report);
    },200);
  });
  watcher.on('error',report);

  return {
    current:()=>snapshot.version,
    asset(name,revision){
      const html=name.endsWith('.html');
      const content=(html||revision?snapshot.linked:snapshot.files).get(name);
      if(!content)return null;
      return {content,gzip:revision?snapshot.packed.get(name):undefined,
        cacheControl:/\.(js|css)$/.test(name)&&revision===snapshot.revision
        ?'private, max-age=86400, immutable':'no-store'};
    },
    subscribe(res){
      res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','X-Accel-Buffering':'no'});
      clients.add(res);
      res.on('close',()=>clients.delete(res));
      res.write('retry: 3000\n\n');
      sendVersion(res);
    },
    close(){
      watcher.close();
      clearTimeout(debounce);
      for(const res of clients)res.end();
      clients.clear();
    },
  };
}
