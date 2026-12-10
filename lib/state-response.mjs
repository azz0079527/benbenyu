import {gzip} from 'node:zlib';
import {promisify} from 'node:util';

const compress=promisify(gzip);

// State contains private data: compress transport, never cache across accounts.
export async function sendStateResponse(req,res,value){
 const body=Buffer.from(JSON.stringify(value));
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Accept-Encoding'};
 const gzipAccepted=String(req.headers['accept-encoding']||'').split(',').some(entry=>{
  const [encoding,...parameters]=entry.trim().toLowerCase().split(';');
  const quality=parameters.find(parameter=>parameter.trim().startsWith('q='));
  return encoding==='gzip'&&(!quality||Number(quality.trim().slice(2))>0);
 });
 let payload=body;
 if(body.length>=1024&&gzipAccepted){
  payload=await compress(body,{level:1});
  headers['Content-Encoding']='gzip';
 }
 headers['Content-Length']=payload.length;
 res.writeHead(200,headers);
 res.end(payload);
}
