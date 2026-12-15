import {createSummaryReader,createHomeReader} from './workspace-view.mjs';
import {createSetsReader,createAplusReader} from './sets-page.mjs';
import {createHistoryReader} from './history-page.mjs';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
export function openStore(root) {
  const encodedKey=process.env.STUDIO_STORAGE_KEY?.trim();
  if(encodedKey&&!/^[A-Za-z0-9+/]{43}=?$/.test(encodedKey))throw new Error('STUDIO_STORAGE_KEY 必须为 32 字节的 Base64 编码。');
  const key=encodedKey?Buffer.from(encodedKey,'base64'):null;
  mkdirSync(root, { recursive: true });
  const db = new DatabaseSync(path.join(root, 'studio.sqlite'));
  db.exec('PRAGMA busy_timeout=5000;');
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS records (kind TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(kind,id));');
  // Keep identities after result deletion; allocation is part of the record's transaction.
  db.exec(`
    BEGIN IMMEDIATE;
    CREATE TABLE IF NOT EXISTS batch_numbers (
      batch_id TEXT PRIMARY KEY, project_id TEXT NOT NULL, batch_number INTEGER NOT NULL,
      UNIQUE(project_id,batch_number)
    );
    INSERT INTO batch_numbers(batch_id,project_id,batch_number)
    SELECT r.id,json_extract(r.body,'$.projectId'),
      COALESCE((SELECT MAX(n.batch_number) FROM batch_numbers n WHERE n.project_id=json_extract(r.body,'$.projectId')),0)
      + ROW_NUMBER() OVER(PARTITION BY json_extract(r.body,'$.projectId') ORDER BY json_extract(r.body,'$.createdAt'),r.id)
    FROM records r WHERE r.kind='batches' AND json_extract(r.body,'$.projectId') IS NOT NULL AND NOT EXISTS(SELECT 1 FROM batch_numbers n WHERE n.batch_id=r.id);
    UPDATE records SET body=json_set(body,'$.batchNumber',(SELECT batch_number FROM batch_numbers WHERE batch_id=records.id))
      WHERE kind='batches' AND EXISTS(SELECT 1 FROM batch_numbers WHERE batch_id=records.id) AND json_extract(body,'$.batchNumber') IS NOT (SELECT batch_number FROM batch_numbers WHERE batch_id=records.id);
    DROP TRIGGER IF EXISTS assign_batch_number;
    DROP TRIGGER IF EXISTS preserve_batch_number;
    CREATE TRIGGER assign_batch_number AFTER INSERT ON records WHEN NEW.kind='batches' AND json_extract(NEW.body,'$.projectId') IS NOT NULL
    BEGIN
      INSERT INTO batch_numbers(batch_id,project_id,batch_number)
      SELECT NEW.id,json_extract(NEW.body,'$.projectId'),COALESCE(MAX(batch_number),0)+1
        FROM batch_numbers WHERE project_id=json_extract(NEW.body,'$.projectId')
      ON CONFLICT(batch_id) DO NOTHING;
      UPDATE records SET body=json_set(body,'$.batchNumber',(SELECT batch_number FROM batch_numbers WHERE batch_id=NEW.id))
        WHERE kind='batches' AND id=NEW.id;
    END;
    CREATE TRIGGER preserve_batch_number AFTER UPDATE ON records
      WHEN NEW.kind='batches' AND EXISTS(SELECT 1 FROM batch_numbers WHERE batch_id=NEW.id) AND json_extract(NEW.body,'$.batchNumber') IS NOT (SELECT batch_number FROM batch_numbers WHERE batch_id=NEW.id)
    BEGIN
      UPDATE records SET body=json_set(body,'$.batchNumber',(SELECT batch_number FROM batch_numbers WHERE batch_id=NEW.id))
        WHERE kind='batches' AND id=NEW.id;
    END;
    COMMIT;
  `);
  // Only workspace writes invalidate a poll. Other connections are covered by data_version.
  const stateKinds = new Set(['projects','projectSpaces','assets','jobs','batches','talentJobs','settings']);
  const instance = randomBytes(16).toString('hex');
  const dataVersion = db.prepare('PRAGMA data_version');
  let revision = 0;
  // Bounded write log. A gap, rollback or external connection change requires a full snapshot.
  const writes=[];
  function invalidate(){revision++;writes.length=0;}
  function recordWrite(kind,value,old){
    if(kind==='settings'||(old&&(old.userId!==(value.userId??null)||old.batchId!==(value.batchId??null))))return invalidate();
    writes.push({revision:++revision,kind,id:value.id,insert:!old});
    if(writes.length>256)writes.shift();
  }
  db.exec("CREATE INDEX IF NOT EXISTS jobs_by_batch ON records(json_extract(body,'$.batchId')) WHERE kind='jobs'");
  const byBatch=db.prepare("SELECT body FROM records WHERE kind='jobs' AND json_extract(body,'$.batchId')=? ORDER BY rowid DESC");
  const beforeWrite=db.prepare("SELECT json_extract(body,'$.userId') AS userId,json_extract(body,'$.batchId') AS batchId FROM records WHERE kind=? AND id=?");
  db.exec(`CREATE INDEX IF NOT EXISTS queued_images ON records(kind)
    WHERE kind IN ('jobs','talentJobs') AND json_extract(body,'$.status')='queued'`);
  const queued = db.prepare(`SELECT body FROM records WHERE kind=?
    AND kind IN ('jobs','talentJobs') AND json_extract(body,'$.status')='queued' ORDER BY rowid`);
  function decode(body){const v=JSON.parse(body);if(!v.encrypted)return v;if(!key)throw new Error('请通过桌面应用打开加密资料。');const d=createDecipheriv('aes-256-gcm',key,Buffer.from(v.iv,'base64'));d.setAuthTag(Buffer.from(v.tag,'base64'));return JSON.parse(Buffer.concat([d.update(Buffer.from(v.data,'base64')),d.final()]).toString());}
  function encode(kind,value){
    if(kind!=='settings')return JSON.stringify(value);
    if(!key){
      if(value.apiKey||value.imageApiKey||value.models?.some(model=>model?.apiKey)){
        throw Object.assign(new Error('保存模型密钥前必须在服务端配置 STUDIO_STORAGE_KEY。'),{status:400});
      }
      return JSON.stringify(value);
    }
    const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);const data=Buffer.concat([c.update(JSON.stringify(value),'utf8'),c.final()]);return JSON.stringify({encrypted:true,iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),data:data.toString('base64')});}
  if(key){db.exec('PRAGMA secure_delete=ON;');let migrated=false;for(const row of db.prepare("SELECT id,body FROM records WHERE kind='settings'").all()){if(!JSON.parse(row.body).encrypted){db.prepare("UPDATE records SET body=? WHERE kind='settings' AND id=?").run(encode('settings',JSON.parse(row.body)),row.id);migrated=true;}}if(migrated)db.exec('PRAGMA wal_checkpoint(TRUNCATE); VACUUM; PRAGMA wal_checkpoint(TRUNCATE);');}
  const historyPage=createHistoryReader(db);
  // Only the most recent batch contributes to the generation quote.
  const ref="substr(json_extract(body,'$.reference'),6)";
  const jobRef="substr("+ref+",1,instr("+ref+"||':',':')-1)";
  const consumed="kind='pointReservations' AND json_extract(body,'$.status')='consumed' AND substr(json_extract(body,'$.reference'),1,5)='jobs:'";
  db.exec(`CREATE INDEX IF NOT EXISTS consumed_job_reference ON records(${jobRef}) WHERE ${consumed};
    CREATE INDEX IF NOT EXISTS project_batch_time ON records(json_extract(body,'$.projectId'),json_extract(body,'$.createdAt')) WHERE kind='batches';`);
  const projectQueries=[false,true].map(scoped=>{
    const owner=scoped?" AND json_extract(body,'$.userId')=?":"";
    const project="json_extract(body,'$.projectId')=?"+owner;
    return {
      // Repeat the partial index predicate so SQLite can use history_children.
      completion:db.prepare("SELECT json_extract(body,'$.cardId') AS cardId,json_extract(body,'$.status') AS status FROM records INDEXED BY history_children WHERE kind IN ('jobs','batches') AND kind='jobs' AND "+project+" ORDER BY rowid DESC"),
      generated:db.prepare("SELECT 1 FROM records INDEXED BY history_children WHERE kind IN ('jobs','batches') AND "+project+" LIMIT 1"),
      latest:db.prepare("SELECT id,json_extract(body,'$.createdAt') AS createdAt FROM records WHERE kind='batches' AND "+project+" ORDER BY createdAt DESC,rowid DESC LIMIT 1"),
      tasks:db.prepare("SELECT id,json_extract(body,'$.cardId') AS cardId,json_extract(body,'$.status') AS status FROM records WHERE kind='jobs' AND json_extract(body,'$.batchId') IS ? AND "+project)
    };
  });
  const charges=db.prepare(`SELECT body FROM records WHERE ${consumed} AND ${jobRef} IN (SELECT value FROM json_each(?))`);
  function projectActivity(projectId,userId,existsOnly){
    const scoped=userId!==null;
    const sql=projectQueries[Number(scoped)],args=scoped?[projectId,userId]:[projectId];
    if(existsOnly)return !!sql.generated.get(...args);
    const latest=sql.latest.get(...args);
    const jobs=sql.tasks.all(latest?.id??null,...args).map(j=>({...j,projectId,batchId:latest?.id}));
    const reservations=jobs.length?charges.all(JSON.stringify(jobs.map(j=>j.id))).map(row=>decode(row.body)):[];
    return {jobs,batches:latest?[{...latest,projectId}]:[],reservations};
  }
  return {
    historyPage,setsPage:createSetsReader(db),aplusIds:createAplusReader(db),projectActivity,projectSummaries:createSummaryReader(db),homeRows:createHomeReader(db),
    completionInputs(projectId,userId){
      const scoped=userId!==null;
      const sql=projectQueries[Number(scoped)],args=scoped?[projectId,userId]:[projectId];
      // Completed-workspace checks count every attempt, unlike the latest-batch quote.
      const jobs=sql.completion.all(...args).map(row=>({...row,projectId}));
      const latest=jobs.length?sql.latest.get(...args):null;
      const batch=latest&&this.get('batches',latest.id);
      return {jobs,batches:batch?[batch]:[]};
    },
    stateVersion() { return instance + '.' + revision + '.' + dataVersion.get().data_version; },
    stateChanges(base,current){
      const [key,n,external]=base.split('.');
      if(key!==instance||external!==current.split('.')[2]||!writes.length||Number(n)<writes[0].revision-1)return null;
      return writes.filter(w=>w.revision>Number(n));
    },
    batchJobs(id){return byBatch.all(id).map(r=>decode(r.body));},
    queuedImages(kind) { return queued.all(kind).map(row=>decode(row.body)); },
    get(kind, id) { const r = db.prepare('SELECT body FROM records WHERE kind=? AND id=?').get(kind,id); return r ? decode(r.body) : null; },
    list(kind) { return db.prepare('SELECT body FROM records WHERE kind=? ORDER BY rowid DESC').all(kind).map(r=>decode(r.body)); },
    put(kind, value) {
      const tracked=stateKinds.has(kind),old=tracked&&kind!=='settings'?beforeWrite.get(kind,value.id):null;
      db.prepare('INSERT INTO records(kind,id,body) VALUES (?,?,?) ON CONFLICT(kind,id) DO UPDATE SET body=excluded.body').run(kind,value.id,encode(kind,value));
      if(tracked)recordWrite(kind,value,old);
      if(kind==='batches')return decode(db.prepare('SELECT body FROM records WHERE kind=? AND id=?').get(kind,value.id).body);return value; },
    remove(kind, id) {
      const changes = db.prepare('DELETE FROM records WHERE kind=? AND id=?').run(kind,id).changes;
      if (changes && stateKinds.has(kind)) invalidate();
      return changes;
    },
    transaction(fn) {db.exec('BEGIN IMMEDIATE');try{const value=fn();db.exec('COMMIT');return value;}catch(e){db.exec('ROLLBACK');invalidate();throw e;}},
    close() { db.close(); }
  };
}
