const {app,BrowserWindow,Menu,dialog,shell,utilityProcess,safeStorage}=require('electron');
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
app.setName('Shelfie');
app.setPath('userData',process.argv.includes('--desktop-smoke')&&process.env.STUDIO_SMOKE_DIR?process.env.STUDIO_SMOKE_DIR:path.join(app.getPath('appData'),'ShiguangStudio'));
let window,worker,origin,quitting=false,closePrompt=false;
const smoke=process.argv.includes('--desktop-smoke');
if(!app.requestSingleInstanceLock()){app.quit();}else{
app.on('second-instance',()=>{if(window){if(window.isMinimized())window.restore();window.show();window.focus();}});
app.whenReady().then(start).catch(async e=>{await dialog.showMessageBox({type:'error',title:'Shelfie 启动失败',message:e.message});app.quit();});
}
async function exists(p){try{await fs.access(p);return true;}catch{return false;}}
async function start(){
  const root=app.getAppPath(),userRoot=app.getPath('userData'),data=path.join(userRoot,'data');
  await fs.mkdir(userRoot,{recursive:true});
  if(!safeStorage.isEncryptionAvailable())throw new Error('Windows 密钥加密不可用，暂时无法安全启动。');
  const keyPath=path.join(userRoot,'storage-key.bin');
  let key;
  if(await exists(keyPath))key=safeStorage.decryptString(await fs.readFile(keyPath));
  else{key=crypto.randomBytes(32).toString('base64');await fs.writeFile(keyPath,safeStorage.encryptString(key),{flag:'wx'});}
  let importDir=smoke?(process.env.STUDIO_SMOKE_IMPORT||''):'';
  if(!await exists(path.join(data,'studio.sqlite'))&&!smoke){
    const choice=await dialog.showMessageBox({type:'question',title:'欢迎使用Shelfie',message:'是否导入已有的本地企划和图片？',detail:'导入会复制资料，原项目仍保留。全新开始也可以正常使用。',buttons:['导入已有资料','全新开始'],defaultId:0,cancelId:1});
    if(choice.response===0){const chosen=await dialog.showOpenDialog({title:'选择包含 studio.sqlite 和 files 的 data 文件夹',defaultPath:path.join(root,'data'),properties:['openDirectory']});if(chosen.canceled){app.quit();return;}importDir=chosen.filePaths[0];if(!await exists(path.join(importDir,'studio.sqlite')))throw new Error('所选文件夹没有 studio.sqlite，请选择原项目的 data 文件夹。');}
  }
  const log=await fs.open(path.join(userRoot,'desktop.log'),'a');
  worker=utilityProcess.fork(path.join(root,'desktop','worker.mjs'),[],{stdio:'pipe',env:{...process.env,PORT:'0',STUDIO_DATA_DIR:data,STUDIO_STORAGE_KEY:key,STUDIO_IMPORT_DIR:importDir,ALLOW_TEXT_REQUESTS:'1',ALLOW_MODEL_REQUESTS:smoke?'0':'1'}});
  for(const stream of [worker.stdout,worker.stderr])stream?.on('data',chunk=>log.write(chunk).catch(()=>{}));
  worker.on('exit',()=>{if(!quitting){dialog.showErrorBox('本地服务已停止','请重新打开Shelfie。未完成的生图请先查看服务商记录。');app.quit();}});
  const ready=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('本地服务启动超时，请查看桌面日志。')),60000);worker.on('message',msg=>{if(msg.type==='ready'){clearTimeout(timer);resolve(msg);}});worker.once('exit',()=>{clearTimeout(timer);reject(new Error('本地服务启动失败，请查看桌面日志。'));});});
  origin=`http://127.0.0.1:${ready.port}`;
  Menu.setApplicationMenu(Menu.buildFromTemplate([{label:'Shelfie',submenu:[{label:'打开资料文件夹',click:()=>shell.openPath(data)},{label:'打开日志文件夹',click:()=>shell.openPath(userRoot)},{type:'separator'},{label:'退出',click:()=>window.close()}]},{label:'编辑',submenu:[{role:'undo',label:'撤销'},{role:'redo',label:'重做'},{type:'separator'},{role:'cut',label:'剪切'},{role:'copy',label:'复制'},{role:'paste',label:'粘贴'},{role:'selectAll',label:'全选'}]},{label:'视图',submenu:[{role:'reload',label:'刷新'},{role:'resetZoom',label:'实际大小'},{role:'zoomIn',label:'放大'},{role:'zoomOut',label:'缩小'},{role:'togglefullscreen',label:'全屏'}]}]));
  window=new BrowserWindow({title:'Shelfie',width:1440,height:960,minWidth:1080,minHeight:720,show:false,backgroundColor:'#edf2e9',icon:path.join(root,'desktop','icon.ico'),webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,devTools:!app.isPackaged}});
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  window.webContents.on('will-navigate',(e,url)=>{if(new URL(url).origin!==origin)e.preventDefault();});
  window.webContents.session.on('will-download',(_event,item)=>{item.setSaveDialogOptions({title:'保存 Shelfie 作品',defaultPath:path.join(app.getPath('downloads'),path.basename(item.getFilename()))});});
  window.webContents.session.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
  window.on('close',e=>{if(quitting)return;e.preventDefault();if(!closePrompt){closePrompt=true;confirmClose().finally(()=>{closePrompt=false;});}});
  await window.loadURL(origin);
  window.show();
  if(smoke){
    const state=await fetch(origin+'/api/state').then(r=>r.json());
    if(state.projects.length)await window.loadURL(origin+'/#sets/'+state.projects[0].id);
    let rendered=false;
    for(let n=0;n<100;n++){rendered=await window.webContents.executeJavaScript("!!document.querySelector('.sidebar') && !!document.querySelector('#content')?.textContent.trim()");if(rendered)break;await new Promise(r=>setTimeout(r,100));}
    await new Promise(r=>setTimeout(r,1500));
    await fs.writeFile(path.join(userRoot,'smoke-window.png'),(await window.webContents.capturePage()).toPNG());
    await fs.writeFile(path.join(userRoot,'smoke-result.json'),JSON.stringify({ok:rendered,sqlite:true,title:window.getTitle(),projects:state.projects.length,assets:state.assets.length,imageRequestsAllowed:state.settings.allowed}));quitting=true;app.quit();
  }
}
async function confirmClose(){
  try{const s=await fetch(origin+'/api/state').then(r=>r.json());const pending=s.jobs.some(j=>['queued','running'].includes(j.status));if(pending){const result=await dialog.showMessageBox(window,{type:'warning',title:'图片任务进行中',message:'关闭会中断图片接收，服务商仍可能计费。',buttons:['继续等待','退出应用'],defaultId:0,cancelId:0});if(result.response===0)return;}}
  catch{const result=await dialog.showMessageBox(window,{type:'warning',message:'无法确认后台任务状态，是否退出？',buttons:['留在应用','退出'],defaultId:0,cancelId:0});if(result.response===0)return;}
  quitting=true;app.quit();
}
app.on('before-quit',e=>{if(!quitting&&window&&!window.isDestroyed()){e.preventDefault();window.close();return;}quitting=true;worker?.kill();});
app.on('window-all-closed',()=>{if(quitting)app.quit();});
