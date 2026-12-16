export async function readChatCompletionStream(body,{onFirstEvent,onText}={}){
 const decoder=new TextDecoder();
 let pending='', eventData=[];
 let id, usage, finishReason;
 let content='', refusal='';
 let sawEvent=false, receivedBytes=0;
 const incomplete=()=>Object.assign(
  new Error('流式策划响应中断，未收到完整方案。服务商可能已计费，请先核对中转站记录再重试。'),
  {code:'MODEL_STREAM_INCOMPLETE'}
 );
 function readEvent(){
  if(!eventData.length)return false;
  const data=eventData.join('\n').trim();
  eventData=[];
  if(data==='[DONE]')return true;
  let event;
  try{event=JSON.parse(data);}catch{throw incomplete();}
  if(!event||typeof event!=='object'||event.error)throw incomplete();
  if(!sawEvent){sawEvent=true;onFirstEvent?.();}
  if(typeof event.id==='string')id=event.id;
  if(event.usage)usage=event.usage;
  const choice=event.choices?.find(item=>item.index===0)??event.choices?.[0];
  if(typeof choice?.delta?.content==='string'&&choice.delta.content){
   content+=choice.delta.content;
   onText?.(choice.delta.content);
  }
  if(typeof choice?.delta?.refusal==='string')refusal+=choice.delta.refusal;
  if(choice?.finish_reason)finishReason=choice.finish_reason;
  return false;
 }
 try{
  for await(const chunk of body){
   receivedBytes+=chunk.byteLength;
   pending+=decoder.decode(chunk,{stream:true});
   // Bound unexpected data from an endpoint that never terminates an event.
   if(receivedBytes>16_000_000)throw incomplete();
   for(let boundary;(boundary=pending.indexOf('\n'))>=0;){
    const line=pending.slice(0,boundary).replace(/\r$/,'');
    pending=pending.slice(boundary+1);
    if(!line){
     if(readEvent()){
      if(!finishReason)throw incomplete();
      return {id,usage,choices:[{finish_reason:finishReason,message:{content,...(refusal?{refusal}:{})}}]};
     }
    }else if(line.startsWith('data:')){
     eventData.push(line.slice(5).replace(/^ /,''));
    }
   }
  }
 }catch(error){
  if(error.code==='MODEL_STREAM_INCOMPLETE')throw error;
  throw Object.assign(incomplete(),{cause:error});
 }
 throw incomplete();
}
