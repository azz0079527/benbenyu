import {createHash,randomUUID} from 'node:crypto';
import {watch} from 'node:fs';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';

const isPageAsset=name=>/\.(?:html|js|css|svg)$/i.test(name);

export async function createPageVersion(publicDir) {
  const instanceId=randomUUID();
  const clients=new Set();
  let version, debounce;
  let updates=Promise.resolve();

  async function readVersion() {
    const entries=await readdir(publicDir,{withFileTypes:true});
    const names=entries.filter(entry=>entry.isFile()&&isPageAsset(entry.name)).map(entry=>entry.name).sort();
    const files=await Promise.all(names.map(async name=>{
      try {
        const bytes=await readFile(join(publicDir,name));
        return [name,createHash('sha256').update(bytes).digest('hex')];
      } catch (error) {
        if(error.code==='ENOENT')return [name,'missing'];
        throw error;
      }
    }));
    return createHash('sha256').update(JSON.stringify([instanceId,files])).digest('hex').slice(0,32);
  }

  function sendVersion(res) {
    res.write(`event: page-version\ndata: ${version}\n\n`);
  }

  function report(error) {
    console.warn('页面更新监测暂不可用',error.code||error.name);
  }

  version=await readVersion();
  const watcher=watch(publicDir,{persistent:false},(_event,name)=>{
    if(name&&!isPageAsset(name))return;
    clearTimeout(debounce);
    debounce=setTimeout(()=>{
      updates=updates.then(async()=>{
        const next=await readVersion();
        if(next===version)return;
        version=next;
        for(const res of clients)sendVersion(res);
      }).catch(report);
    },200);
  });
  watcher.on('error',report);

  return {
    current:()=>version,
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
