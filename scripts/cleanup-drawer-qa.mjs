import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
const {id}=JSON.parse(fs.readFileSync(new URL('../output/planning-preview/drawer-fixture.json',import.meta.url),'utf8'));
const db=new DatabaseSync(new URL('../data/studio.sqlite',import.meta.url));
const get=(kind)=>db.prepare('SELECT body FROM records WHERE kind=?').all(kind).map(r=>JSON.parse(r.body));
const project=get('projects').find(p=>p.id===id);
if(project?.name!=='策划侧栏交互验证（测试）')throw Error('Test project guard failed');
const jobs=get('jobs').filter(j=>j.projectId===id);
if(jobs.some(j=>['running','queued'].includes(j.status)))throw Error('Test jobs still running');
const assets=get('assets').filter(a=>jobs.some(j=>j.resultId===a.id));
const root=path.resolve('data/files');
for(const a of assets){if(a.source!=='demo'||!path.resolve(a.diskPath).startsWith(root+path.sep))throw Error('Test asset guard failed');}
db.exec('BEGIN IMMEDIATE');
for(const kind of ['jobs','batches'])for(const row of get(kind).filter(r=>r.projectId===id))db.prepare('DELETE FROM records WHERE kind=? AND id=?').run(kind,row.id);
for(const a of assets)db.prepare("DELETE FROM records WHERE kind='assets' AND id=?").run(a.id);
db.prepare("DELETE FROM records WHERE kind='projects' AND id=?").run(id);db.exec('COMMIT');db.close();
for(const a of assets)fs.unlinkSync(a.diskPath);
console.log({removedTestProject:id,jobs:jobs.length,assets:assets.length});
