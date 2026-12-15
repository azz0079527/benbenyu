import {gzip} from 'node:zlib';
import {promisify} from 'node:util';

const compress=promisify(gzip);

export function acceptsGzip(req){
 return String(req.headers['accept-encoding']||'').split(',').some(entry=>{
  const [encoding,...parameters]=entry.trim().toLowerCase().split(';');
  const quality=parameters.find(parameter=>parameter.trim().startsWith('q='));
  return encoding==='gzip'&&(!quality||Number(quality.trim().slice(2))>0);
 });
}

// State contains private data: compress transport, never cache across accounts.
export async function sendStateResponse(req,res,value){
 const body=Buffer.from(JSON.stringify(value));
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Vary':'Accept-Encoding'};
 let payload=body;
 if(body.length>=1024&&acceptsGzip(req)){
  payload=await compress(body,{level:1});
  headers['Content-Encoding']='gzip';
 }
 headers['Content-Length']=payload.length;
 res.writeHead(200,headers);
 res.end(payload);
}
