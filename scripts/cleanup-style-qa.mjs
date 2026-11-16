import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
const {id}=JSON.parse(fs.readFileSync('output/planning-preview/style-fixture.json','utf8'));
const db=new DatabaseSync('data/studio.sqlite');const row=db.prepare("SELECT body FROM records WHERE kind='projects' AND id=?").get(id);
if(row&&JSON.parse(row.body).name==='简短视觉方向验证（测试）')db.prepare("DELETE FROM records WHERE kind='projects' AND id=?").run(id);
db.close();console.log('Removed isolated style test project');
