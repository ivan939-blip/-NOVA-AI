// Download and persist fixed ranges of an immutable model. Cache entries are
// complete chunks (HTTP 200 wrappers), never partial network responses.
export const CHUNK_SIZE=4*1024*1024;
export async function downloadModel({url,cacheKey,cache,fetcher=fetch,status=()=>{},chunkSize=CHUNK_SIZE,timeoutMs=60000,retries=3}){
 let total=0,offset=0,output;
 while(!total||offset<total){
  const start=offset,end=total?Math.min(total-1,start+chunkSize-1):start+chunkSize-1;
  const key=cacheKey+'?nova-range='+start+'-'+end;
  let bytes,reportedTotal;
  try{
   const hit=await cache?.match(key);
   if(hit){
    const size=Number(hit.headers.get('X-Model-Size'));
    const data=new Uint8Array(await hit.arrayBuffer());
    if(Number.isSafeInteger(size)&&size>start&&size<=100000000&&(!total||size===total)&&data.length===Math.min(chunkSize,size-start)){bytes=data;reportedTotal=size;}
   }
  }catch{}
  if(!bytes){
   let last;
   for(let attempt=0;attempt<retries;attempt++){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
    try{
     const res=await fetcher(url,{headers:{Range:'bytes='+start+'-'+end},credentials:'omit',signal:controller.signal,cache:'no-store'});
     const range=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(res.headers.get('Content-Range')||'');
     if(res.status!==206||!range) {await res.body?.cancel();throw Error('Сервер не підтримує докачування (HTTP '+res.status+')');}
     const [a,b,size]=range.slice(1).map(Number);
     if(a!==start||!Number.isSafeInteger(size)||size<=start||size>100000000||b!==Math.min(end,size-1)||(total&&size!==total)){await res.body?.cancel();throw Error('Некоректний діапазон моделі');}
     const data=new Uint8Array(await res.arrayBuffer());
     if(data.length!==b-a+1)throw Error('Неповний фрагмент моделі');
     bytes=data;reportedTotal=size;
     try{await cache?.put(key,new Response(bytes,{headers:{'X-Model-Size':String(size)}}));}catch{}
     break;
    }catch(e){last=e;status('VEX: збережено '+(offset/1048576).toFixed(1)+' МБ. Повторюю лише поточний фрагмент ('+(attempt+1)+'/'+retries+').');}
    finally{clearTimeout(timer);}
   }
   if(!bytes)throw Error('Завантаження перервано на '+(offset/1048576).toFixed(1)+' МБ. Натисни озвучення ще раз для продовження. '+(last?.message||''));
  }
  if(!total){total=reportedTotal;output=new Uint8Array(total);}
  output.set(bytes,offset);offset+=bytes.length;
  status('VEX: завантажено '+(offset/1048576).toFixed(1)+' / '+(total/1048576).toFixed(1)+' МБ ('+Math.floor(offset/total*100)+'%).');
 }
 return output.buffer;
}
