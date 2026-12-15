import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStore} from '../lib/store.mjs';
import {ownedStore} from '../lib/ownership.mjs';
import {workspaceRow} from '../lib/workspace-view.mjs';

test('首页查询与增量字段一致，保留预览、复核、批次顺序和账号边界',async t=>{
 const dir=await mkdtemp(join(tmpdir(),'home-rows-')),raw=openStore(dir);
 t.after(async()=>{raw.close();await rm(dir,{recursive:true,force:true});});
 let actor={id:'one',role:'user'};
 const store=ownedStore(raw,{getStore:()=>({req:{actor}})});
 for(const [i,userId] of ['one','two','one','one'].entries()){
  const projectId='p'+i,batchId='b'+i;
  const project={id:projectId,userId,kind:'sets',product:'玻璃杯 "A"',name:null,cards:[{prompt:'内容'}]};
  raw.put('projects',project);
  raw.put('jobs',{id:'j'+i,userId,projectId,batchId,status:'succeeded',resultId:'a'+i,
   visualReview:{status:'running'},prompt:'细节',execution:{test:true},globalVisualDirection:'风格',
   task:i===2?null:i===3?undefined:{typeId:'scene',referenceAssetIds:['a','b'],extra:false}});
  raw.put('batches',{id:batchId,projectId,userId,jobIds:['j'+i],snapshot:i===2?null:i===3?undefined:project});
 }
 const check=count=>{
  const rows=store.homeRows();
  for(const kind of ['projects','jobs','batches']){
   assert.equal(rows[kind].length,count);
   const expected=store.list(kind).map(row=>workspaceRow('home',kind,row));
   assert.deepEqual(rows[kind],JSON.parse(JSON.stringify(expected)));
  }
 };
 check(3);
 actor={id:'two',role:'user'};check(1);
 actor={id:'admin',role:'admin'};check(4);
 actor=null;assert.throws(()=>store.homeRows(),{status:404});
});
