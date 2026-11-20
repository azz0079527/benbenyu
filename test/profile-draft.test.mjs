import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
test('profile rerender preserves unsaved frame, avatar and text for the current account',()=>{
const auth=fs.readFileSync(new URL('../public/auth.js',import.meta.url),'utf8');const start=auth.indexOf('let profileDraftAccountId;'),end=auth.indexOf('globalThis.ShelfieProfile=',start);assert.ok(start>=0&&end>start);
const ctx=vm.createContext({account:{id:'one',name:'原昵称',bio:'',avatarFrame:3},profileDraft:undefined,profileFrames:Array.from({length:10},(_,i)=>String(i)),profileIcon:()=>'',esc:v=>String(v??'')});
vm.runInContext(auth.slice(start,end),ctx);vm.runInContext('profileRender();profileDraft.avatarFrame=7;profileDraft.name="新昵称";profileDraft.bio="未保存简介";profileDraft.avatarUrl="data:image/png;base64,test";',ctx);
const html=vm.runInContext('profileRender()',ctx);assert.ok(html.includes('pf-avatar pf-frame-7'));assert.ok(html.includes('value="新昵称"'));assert.ok(html.includes('未保存简介'));assert.ok(html.includes('data:image/png;base64,test'));assert.equal(ctx.profileDraft.avatarFrame,7);
ctx.account={id:'two',name:'另一个账号',avatarFrame:0};vm.runInContext('profileRender()',ctx);assert.equal(ctx.profileDraft.avatarFrame,0);assert.equal(ctx.profileDraft.name,'另一个账号');
});
