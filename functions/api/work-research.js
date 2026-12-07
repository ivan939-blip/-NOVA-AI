import {researchWeb} from '../../src/web-research.js';
import {researchQuery} from '../../src/assistant-tools.js';
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json;charset=utf-8','Cache-Control':'no-store'}});
export async function onRequestPost({request}){
 try{
  const raw=await request.text();
  if(raw.length>2048)return json({error:'Запит завеликий.'},400);
  const body=JSON.parse(raw),topic=researchQuery(body?.topic);
  if(!topic)return json({error:'Введи коротку публічну тему без секретів, email чи URL.'},400);
  const result=await researchWeb(topic);
  return json(result);
 }catch{return json({error:'Не вдалося виконати пошук.'},400);}
}
