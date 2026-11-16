const {app,BrowserWindow,nativeImage}=require('electron');
const fs=require('node:fs');const path=require('node:path');
app.disableHardwareAcceleration();app.on('window-all-closed',()=>{});
app.whenReady().then(async()=>{
 const base=path.resolve(__dirname,'../output/shelfie-brand');
 async function render(file,width,height){const w=new BrowserWindow({width,height,show:false,frame:false,transparent:true,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,offscreen:true}});await w.loadURL('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(fs.readFileSync(path.join(base,file),'utf8')));await new Promise(r=>setTimeout(r,500));const img=await w.webContents.capturePage();w.destroy();return img;}
 const icon=await render('shelfie-icon.svg',1024,1024);fs.writeFileSync(path.join(base,'shelfie-icon-1024.png'),icon.toPNG());
 const sizes=[16,24,32,48,64,128,256];const images=sizes.map(size=>icon.resize({width:size,height:size,quality:'best'}).toPNG());const head=Buffer.alloc(6+16*sizes.length);head.writeUInt16LE(1,2);head.writeUInt16LE(sizes.length,4);let offset=head.length;sizes.forEach((size,i)=>{const at=6+i*16;head[at]=size===256?0:size;head[at+1]=size===256?0:size;head.writeUInt16LE(1,at+4);head.writeUInt16LE(32,at+6);head.writeUInt32LE(images[i].length,at+8);head.writeUInt32LE(offset,at+12);offset+=images[i].length;fs.writeFileSync(path.join(base,`shelfie-icon-${size}.png`),images[i]);});fs.writeFileSync(path.join(base,'shelfie.ico'),Buffer.concat([head,...images]));
 const board=await render('shelfie-concept.svg',1600,1000);fs.writeFileSync(path.join(base,'shelfie-concept.png'),board.toPNG());app.quit();
}).catch(e=>{console.error(e);app.exit(1);});

