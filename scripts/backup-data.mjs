import {DatabaseSync,backup} from 'node:sqlite';
import {mkdir,cp} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const data=path.resolve(process.env.STUDIO_DATA_DIR||path.join(root,'data'));
const target=path.join(root,'backups','data-'+new Date().toISOString().replace(/[:.]/g,'-'));
await mkdir(target,{recursive:true});
const db=new DatabaseSync(path.join(data,'studio.sqlite'),{readOnly:true});
try{await backup(db,path.join(target,'studio.sqlite'));}finally{db.close();}
await cp(path.join(data,'files'),path.join(target,'files'),{recursive:true});
console.log('备份完成：'+target);
