import fs from 'node:fs';const path=new URL('../public/app.js',import.meta.url);let s=fs.readFileSync(path,'utf8');
s=s.replace('state.projects.filter(p=>p.kind===draft.kind),ids=',"state.projects.filter(p=>p.kind===draft.kind&&(galleryGrouping!=='project'||!draft.projectSpaceId||p.projectSpaceId===draft.projectSpaceId)),ids=");fs.writeFileSync(path,s);
