import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';

const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
const packagePath=resolve(root,'package.json');
const lockPath=resolve(root,'package-lock.json');
const packageData=JSON.parse(await readFile(packagePath,'utf8'));
const lockData=JSON.parse(await readFile(lockPath,'utf8'));
const current=packageData.version;
const match=/^(\d+)\.(\d+)\.(\d+)$/.exec(current??'');
if(!match)throw new Error('package.json 必须使用 X.Y.Z 版本号');
if(lockData.version!==current||lockData.packages?.['']?.version!==current) {
  throw new Error('package.json 与 package-lock.json 版本不一致，未自动递增');
}
const next=match[1]+'.'+match[2]+'.'+(Number(match[3])+1);
if(process.argv.includes('--check')) {
  console.log(current+' -> '+next);
} else {
  packageData.version=next;
  lockData.version=next;
  lockData.packages[''].version=next;
  await writeFile(packagePath,JSON.stringify(packageData,null,2)+'\n');
  await writeFile(lockPath,JSON.stringify(lockData,null,2)+'\n');
  execFileSync('git',['add','--','package.json','package-lock.json'],{cwd:root,stdio:'inherit'});
  console.log('版本号已自动递增至 '+next);
}