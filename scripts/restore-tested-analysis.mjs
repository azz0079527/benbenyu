import {DatabaseSync} from 'node:sqlite';
import {readFile,writeFile} from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const report=JSON.parse(await readFile(new URL('data/text-api-test.json',root),'utf8'));
const db=new DatabaseSync(new URL('data/studio.sqlite',root));
try{
  const row=db.prepare('SELECT body FROM records WHERE kind=? AND id=?').get('projects',report.projectId);
  if(!row)throw Error('原企划不存在');
  const p=JSON.parse(row.body);
  if(p.analysisSource==='ai'){console.log('已有带来源的识图记录，无需恢复');}
  else{
    await writeFile(new URL('data/project-before-text-repair.json',root),JSON.stringify(p,null,2));
    const isOldTemplate=p.brief.startsWith('【本地整理 · 未进行 AI 识图】');
    if(isOldTemplate||p.brief.includes(report.brief)){
      p.brief=report.brief;p.product=p.product||report.product;p.style=report.style;
      p.analysisSource='ai';p.analysisModel=report.model;p.analysisAt=report.testedAt;p.analysisAssetIds=p.assetIds;p.analysisEdited=false;p.textMode='auto';p.updatedAt=new Date().toISOString();
      db.prepare('UPDATE records SET body=? WHERE kind=? AND id=?').run(JSON.stringify(p),'projects',p.id);console.log('已恢复成功识图结果，旧资料另存备份。');
    }else console.log('当前内容含独立修改，保留原资料，请在页面重新 AI 识图。');
  }
}finally{db.close();}
