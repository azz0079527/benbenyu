import{test}from'node:test';import assert from'node:assert/strict';
import{readFile}from'node:fs/promises';
const source=await readFile(new URL('../public/sets-lab.js',import.meta.url),'utf8');
const {libraryImages,addLibrarySelection}=await import('data:text/javascript;base64,'+Buffer.from(source.split('// End pure output settings helpers.')[0]).toString('base64'));
test('图片库过滤删除和视频，来源分类及最近使用排序不修改数据',()=>{
 const assets=[{id:'old',source:'upload',mime:'image/png',url:'/a',createdAt:'2026-01-01'},{id:'new',source:'generated',mime:'image/jpeg',url:'/b',createdAt:'2026-02-01'},{id:'sample',source:'sample',mime:'image/svg+xml',url:'/c'},{id:'deleted',source:'upload',deleted:true,url:'/d'},{id:'video',mime:'video/mp4',url:'/e'}],projects=[{assetIds:['old'],updatedAt:'2026-03-01'}],before=JSON.stringify({assets,projects});
 assert.deepEqual(libraryImages(assets,projects).map(a=>a.id),['old']);assert.deepEqual(libraryImages(assets,projects,'upload').map(a=>a.id),['old']);assert.deepEqual(libraryImages(assets,projects,'generated').map(a=>a.id),['new']);assert.deepEqual(libraryImages(assets,projects,'sample').map(a=>a.id),['sample']);assert.deepEqual(libraryImages(assets,projects,'all').map(a=>a.id),['new','old','sample']);assert.equal(JSON.stringify({assets,projects}),before);
});
test('最近使用与我的上传仅含上传图片，分别按使用时间和上传时间排序',()=>{
 const assets=[{id:'early',source:'upload',url:'/early',createdAt:'2026-01-01'},{id:'late',source:'upload',url:'/late',createdAt:'2026-02-01'},{id:'result',source:'generated',url:'/result',createdAt:'2026-03-01'}],projects=[{assetIds:['early','result'],updatedAt:'2026-04-01'}];
 assert.deepEqual(libraryImages(assets,projects,'recent').map(a=>a.id),['early','late']);assert.deepEqual(libraryImages(assets,projects,'upload').map(a=>a.id),['late','early']);
});
test('选择仅在临时数组切换，保留已添加图片，最多六张',()=>{
 const existing=['a','b'],selected=[];const next=addLibrarySelection(selected,'c',existing);assert.deepEqual(next,['c']);assert.deepEqual(selected,[]);assert.deepEqual(existing,['a','b']);assert.deepEqual(addLibrarySelection(next,'a',existing),['c']);assert.deepEqual(addLibrarySelection(next,'c',existing),[]);assert.throws(()=>addLibrarySelection(['c','d','e','f'],'g',existing),/最多.*6/);assert.deepEqual(addLibrarySelection(['c','d','e','f'],'f',existing),['c','d','e']);
});
