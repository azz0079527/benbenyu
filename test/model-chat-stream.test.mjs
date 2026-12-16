import test from 'node:test';
import assert from 'node:assert/strict';
import {readChatCompletionStream} from '../lib/model-chat-stream.mjs';
const event=data=>'data: '+JSON.stringify(data)+'\r\n\r\n';
const delta=(content,finish_reason=null)=>event({id:'reply',choices:[{index:0,delta:{content},finish_reason}]});
async function* fragmented(text){const bytes=Buffer.from(text);for(let i=0;i<bytes.length;i+=7)yield bytes.subarray(i,i+7);}
test('combines split UTF-8 and retains usage and finish reason',async()=>{
 const input=': heartbeat\r\n\r\n'+delta('{"商品":')+delta('"玻璃杯"}')+delta('','stop')+event({choices:[],usage:{completion_tokens:9}})+'data: [DONE]\n\n';
 let first=0;
 const out=await readChatCompletionStream(fragmented(input),{onFirstEvent:()=>first++});
 assert.equal(first,1);
 assert.deepEqual(out,{id:'reply',usage:{completion_tokens:9},choices:[{finish_reason:'stop',message:{content:'{"商品":"玻璃杯"}'}}]});
});
test('rejects disconnect even if partial text already forms valid JSON',async()=>{
 await assert.rejects(readChatCompletionStream(fragmented(delta('{}','stop'))),{code:'MODEL_STREAM_INCOMPLETE'});
 await assert.rejects(readChatCompletionStream(fragmented(delta('{}')+'data: [DONE]\n\n')),{code:'MODEL_STREAM_INCOMPLETE'});
});
