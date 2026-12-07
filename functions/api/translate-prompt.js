const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
export async function onRequestPost({request,env}){
 let body;
 try{const raw=await request.text();if(raw.length>14000)return json({error:'Запит завеликий.'},413);body=JSON.parse(raw);}
 catch{return json({error:'Некоректний запит.'},400);}
 const prompt=typeof body?.prompt==='string'?body.prompt.trim():'';
 if(!prompt||prompt.length>1800)return json({error:'Введи опис до 1800 символів.'},400);
 if(!/[а-яіїєґ]/iu.test(prompt))return json({translation:prompt,unchanged:true});
 if(!env.AI)return json({error:'Перекладач Cloudflare не підключено.'},503);
 try{
  const result=await env.AI.run('@cf/meta/m2m100-1.2b',{text:prompt,source_lang:'uk',target_lang:'en'});
  const translation=typeof result?.translated_text==='string'?result.translated_text.trim():'';
  if(!translation||translation.length>1800)return json({error:'Переклад відсутній або перевищує 1800 символів.'},502);
  return json({translation});
 }catch{return json({error:'Переклад недоступний. Перевір квоту Cloudflare або введи англійський опис вручну.'},503);}
}
