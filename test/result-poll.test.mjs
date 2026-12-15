import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {workspaceContext} from './helpers/workspace-context.mjs';

test('套图和 A+ 轮询只替换发生变化的图片卡片，相同结果跳过解析',async()=>{
 for(const kind of ['sets','aplus']){
  const tile=status=>({
   status,nodeType:1,nodeName:'ARTICLE',className:'batch-image-tile',dataset:{},
   matches:selector=>selector.includes('.batch-image-tile'),
   isEqualNode(other){return other.status===status;}
  });
  const first=tile('succeeded'),second=tile('running'),complete=tile('succeeded');
  first.nextSibling=second;
  first.replaceWith=()=>assert.fail('不应替换已完成的图片');
  second.replaceWith=node=>{first.nextSibling=node;};
  const root={firstChild:first,firstElementChild:first};
  let parsed=0;
  const ctx=await workspaceContext({root,kind,document:{
   createElement(tag){
    assert.equal(tag,'template');parsed++;
    return {content:{childNodes:[tile('succeeded'),complete]}};
   }
  }});
  vm.runInContext("draft={kind};updatePolledResults(root,'done');updatePolledResults(root,'done')",ctx);
  assert.equal(first.nextSibling,complete);
  assert.equal(parsed,1);
 }
});

test('手动切换作品后，即使轮询内容与上次相同也会重新核对当前页面',async()=>{
 const root={},gallery={};
 const ctx=await workspaceContext({root,document:{
  querySelector:q=>q==='#project-results'?root:gallery
 }});
 vm.runInContext(`
  draft={kind:'sets'};
  galleryContent=()=>'page2';
  updatePolledResults(root,'page1');
  refreshGallery();
  root.innerHTML='page2';
  updatePolledResults(root,'page1');
 `,ctx);
 assert.equal(gallery.innerHTML,'page2');
 assert.equal(root.innerHTML,'page1');
});
