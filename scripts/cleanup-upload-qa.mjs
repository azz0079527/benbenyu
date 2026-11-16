import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
const {id}=JSON.parse(fs.readFileSync(new URL('../output/planning-preview/upload-fixture.json',import.meta.url),'utf8'));
const db=new DatabaseSync(new URL('../data/studio.sqlite',import.meta.url));
const row=db.prepare("SELECT body FROM records WHERE kind='projects' AND id=?").get(id);
if(row&&JSON.parse(row.body).name==='重复图片与三列预览验证（测试）'){
  console.log({references:JSON.parse(row.body).assetIds.length});
  db.prepare("DELETE FROM records WHERE kind='projects' AND id=?").run(id);
  console.log('Removed isolated upload test project');
}
db.close();
