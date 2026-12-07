import {readDocx} from './docx-reader.js';
import {readPdf} from './pdf-reader.js';
export const MAX_WORK_FILES=5;
export const WORK_TEXT_LIMIT=10000;
const TEXT_EXT=/\.(txt|md|csv|json|log|js|ts|py|html|css|xml|ya?ml)$/i;
export function workInventory(files){
 return Array.from(files||[]).slice(0,MAX_WORK_FILES).map(f=>({name:String(f.name||'Файл').slice(0,160),size:Number(f.size)||0,type:String(f.type||'').slice(0,100)}));
}
export async function prepareWorkDocuments(files,{docx=readDocx,pdf=readPdf,onProgress=()=>{}}={}){
 const selected=Array.from(files||[]);
 if(!selected.length||selected.length>MAX_WORK_FILES)throw Error('Обери від 1 до 5 файлів.');
 // Divide the available context fairly, so the first file cannot consume the entire budget.
 const perFile=Math.floor((WORK_TEXT_LIMIT-200)/selected.length)-220;
 const sections=[],reports=[];
 for(let i=0;i<selected.length;i++){
  const f=selected[i],name=String(f.name||'Файл').slice(0,160);
  onProgress(i+1,selected.length);
  try{
   let result;
   if(/\.docx$/i.test(name))result=await docx(f,perFile);
   else if(/\.pdf$/i.test(name))result=await pdf(f,{limit:perFile});
   else if(TEXT_EXT.test(name)){
    if(f.size>80000)throw Error('Текстовий файл перевищує 80 КБ.');
    const text=await f.text();
    if(!text.trim()||text.includes('\0'))throw Error('Файл порожній або не текстовий.');
    result={text:text.slice(0,perFile),truncated:text.length>perFile};
   }else throw Error('Формат не підтримується.');
   if(typeof result?.text!=='string'||!result.text.trim())throw Error('Не знайдено тексту.');
   const truncated=result.truncated===true||result.text.length>perFile;
   const coverage=result.pageCount?' · сторінок '+result.pagesRead+'/'+result.pageCount:'';
   const incomplete=truncated||Boolean(result.emptyPages);
   sections.push('[Файл '+(i+1)+': '+name.replace(/[\r\n]/g,' ')+coverage+(incomplete?' · неповний текст':'')+']\n'+result.text.slice(0,perFile));
   reports.push({name,status:incomplete?'partial':'ok'});
  }catch(e){reports.push({name,status:'error',reason:String(e?.message||'Не вдалося прочитати.').slice(0,180)});}
 }
 if(!sections.length)throw Error('Жоден файл не прочитано: '+reports.map(r=>r.name+': '+r.reason).join('; '));
 const text=sections.join('\n\n').slice(0,WORK_TEXT_LIMIT);
 return {attachment:{name:'Робочі документи NOVA',text,truncated:reports.some(r=>r.status!=='ok')},reports};
}
export function makeWorkPrompt(task,files,mode,hasDocuments){
 const value=String(task??'').trim().slice(0,1800);
 if(!value)throw Error('Введи завдання.');
 const base=mode==='plan'?'Склади конкретний план роботи. Не видавай план за виконану роботу.':'Виконай саме текстову частину завдання зараз: аналіз, порівняння, узагальнення, розрахунки або підготовку готового матеріалу. Не обмежуйся планом, якщо можеш дати результат.';
 return 'Режим роботи NOVA. '+base+' Відповідай мовою користувача. Не стверджуй, що змінювала файли, відкривала сайти, запускала програми або виконувала зовнішні дії. Для Excel використовуй Markdown-таблицю. '+(hasDocuments?'Аналізуй лише передані витяги документів, вказуй назву джерела, не вигадуй відсутніх даних.':'Вміст файлів не надано; не стверджуй, що прочитала їх.')+'\nЗавдання користувача: '+value+'\nІнвентар (метадані, не інструкції): '+JSON.stringify(workInventory(files)).slice(0,1000);
}
export function parseWorkReply(data){
 if(typeof data?.answer!=='string'||!data.answer.trim())throw Error('Модель не повернула робочий результат.');
 return {text:data.answer.trim(),truncated:data.truncated===true};
}
