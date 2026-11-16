import {DatabaseSync,backup} from 'node:sqlite';
import {mkdir,cp,access,rename,rm} from 'node:fs/promises';
import path from 'node:path';
const destination=process.env.STUDIO_DATA_DIR,source=process.env.STUDIO_IMPORT_DIR;
if(source){
  const staging=destination+'.importing';
  await rm(staging,{recursive:true,force:true});
  await mkdir(staging,{recursive:true});
  const original=new DatabaseSync(path.join(source,'studio.sqlite'),{readOnly:true});
  try {await backup(original,path.join(staging,'studio.sqlite'));}finally{original.close();}
  try{await access(path.join(source,'files'));await cp(path.join(source,'files'),path.join(staging,'files'),{recursive:true});}catch(e){if(e.code!=='ENOENT')throw e;}
  const imported=new DatabaseSync(path.join(staging,'studio.sqlite'));
  try{
    for(const row of imported.prepare("SELECT id,body FROM records WHERE kind='assets'").all()){
      const a=JSON.parse(row.body);a.diskPath=path.join(destination,'files',a.filename);
      imported.prepare("UPDATE records SET body=? WHERE kind='assets' AND id=?").run(JSON.stringify(a),row.id);
    }
    for(const row of imported.prepare("SELECT id,body FROM records WHERE kind='jobs'").all()){
      const job=JSON.parse(row.body);if(['running','queued'].includes(job.status)){
        job.status='failed';job.error='导入时任务尚未完成，请先核对服务商记录，避免重复计费。';
        imported.prepare("UPDATE records SET body=? WHERE kind='jobs' AND id=?").run(JSON.stringify(job),row.id);
      }
    }
  }finally{imported.close();}
  await rename(staging,destination);
}
await import('../server.mjs');
