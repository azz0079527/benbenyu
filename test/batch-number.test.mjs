import {test} from 'node:test';import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';import {openStore} from '../lib/store.mjs';
test('batch numbers survive deletion, updates, reopening and independent connections',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'batch-identity-'));let store,other;
 try{store=openStore(root);const put=(id,projectId='p')=>store.put('batches',{id,projectId,createdAt:'2026-11-14T11:02:00Z'});
 for(let i=1;i<=5;i++)assert.equal(put('b'+i).batchNumber,i);
 store.remove('batches','b2');store.remove('batches','b5');assert.equal(store.get('batches','b3').batchNumber,3);
 assert.equal(put('b6').batchNumber,6);assert.equal(put('q1','q').batchNumber,1);
 assert.equal(store.put('batches',{...store.get('batches','b3'),batchNumber:99}).batchNumber,3);
 other=openStore(root);assert.equal(other.put('batches',{id:'b7',projectId:'p'}).batchNumber,7);
 assert.throws(()=>store.transaction(()=>{put('rollback');throw Error('rollback');}));assert.equal(put('b8').batchNumber,8);
 for(const b of store.list('batches').filter(b=>b.projectId==='p'))store.remove('batches',b.id);
 store.close();store=openStore(root);assert.equal(put('b9').batchNumber,9);
 }finally{other?.close();store?.close();rmSync(root,{recursive:true,force:true});}
});
test('legacy batches receive stable chronological numbers once',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'batch-legacy-'));let store;
 try{const db=new DatabaseSync(path.join(root,'studio.sqlite'));db.exec('CREATE TABLE records(kind TEXT,id TEXT,body TEXT,PRIMARY KEY(kind,id))');
 for(const [id,createdAt] of [['late','2026-11-14'],['early','2026-11-13']])db.prepare('INSERT INTO records VALUES(?,?,?)').run('batches',id,JSON.stringify({id,projectId:'p',createdAt}));db.close();
 store=openStore(root);assert.equal(store.get('batches','early').batchNumber,1);assert.equal(store.get('batches','late').batchNumber,2);store.remove('batches','early');store.close();store=openStore(root);assert.equal(store.get('batches','late').batchNumber,2);assert.equal(store.put('batches',{id:'new',projectId:'p'}).batchNumber,3);
 }finally{store?.close();rmSync(root,{recursive:true,force:true});}
});
test('database rules also protect writes from a running server opened before migration',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'batch-running-'));let db,store;
 try{db=new DatabaseSync(path.join(root,'studio.sqlite'));db.exec('CREATE TABLE records(kind TEXT,id TEXT,body TEXT,PRIMARY KEY(kind,id))');store=openStore(root);
 const insert=id=>db.prepare('INSERT INTO records VALUES(?,?,?)').run('batches',id,JSON.stringify({id,projectId:'p'}));
 insert('one');insert('two');db.prepare("DELETE FROM records WHERE id='two'").run();insert('three');assert.equal(store.get('batches','three').batchNumber,3);
 db.prepare("UPDATE records SET body=? WHERE kind='batches' AND id='three'").run(JSON.stringify({id:'three',projectId:'p',batchNumber:1}));assert.equal(store.get('batches','three').batchNumber,3);
 }finally{db?.close();store?.close();rmSync(root,{recursive:true,force:true});}
});
