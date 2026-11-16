import fs from 'node:fs';import {DatabaseSync} from 'node:sqlite';
const {id,spaceId}=JSON.parse(fs.readFileSync('output/planning-preview/project-space-fixture.json','utf8'));const db=new DatabaseSync('data/studio.sqlite');
const row=db.prepare("SELECT body FROM records WHERE kind='projects' AND id=?").get(id);
if(!row||JSON.parse(row.body).name!=='项目空间窗口验证（测试）'||JSON.parse(row.body).projectSpaceId!==spaceId)throw Error('Test project guard failed');
const jobs=db.prepare("SELECT body FROM records WHERE kind='jobs'").all().map(r=>JSON.parse(r.body));if(jobs.some(j=>j.projectId===id))throw Error('Unexpected generated jobs');
const space=db.prepare("SELECT body FROM records WHERE kind='projectSpaces' AND id=?").get(spaceId);if(!space||JSON.parse(space.body).name!=='项目窗口自定义验证')throw Error('Test space guard failed');
db.prepare("DELETE FROM records WHERE kind='projects' AND id=?").run(id);db.prepare("DELETE FROM records WHERE kind='projectSpaces' AND id=?").run(spaceId);db.close();console.log('Removed isolated test project and space');
