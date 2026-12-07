import {readDocx} from './docx-reader.js';
import {readPdf} from './pdf-reader.js';
export const MAX_WORK_FILES=5;
export const WORK_TEXT_LIMIT=10000;
export const LOCAL_WORK_TEXT_LIMIT=80000;
const TEXT_EXT=/\.(txt|md|csv|json|log|js|ts|py|html|css|xml|ya?ml)$/i;
export function workInventory(files){
 return Array.from(files||[]).slice(0,MAX_WORK_FILES).map(f=>({name:String(f.name||'Файл').slice(0,160),size:Number(f.size)||0,type:String(f.type||'').slice(0,100)}));
}
export async function prepareWorkDocuments(files,{docx=readDocx,pdf=readPdf,onProgress=()=>{},limit=WORK_TEXT_LIMIT}={}){
 const selected=Array.from(files||[]);
 if(!selected.length||selected.length>MAX_WORK_FILES)throw Error('Обери від 1 до 5 файлів.');
 // Divide the available context fairly, so the first file cannot consume the entire budget.
 const budget=Math.max(2000,Math.min(LOCAL_WORK_TEXT_LIMIT,Number.isFinite(limit)?Math.floor(limit):WORK_TEXT_LIMIT));
 const perFile=Math.floor((budget-200)/selected.length)-220;
 const sections=[],reports=[],documents=[];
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
   documents.push({name,text:result.text.slice(0,perFile),partial:incomplete});
   reports.push({name,status:incomplete?'partial':'ok'});
  }catch(e){reports.push({name,status:'error',reason:String(e?.message||'Не вдалося прочитати.').slice(0,180)});}
 }
 if(!sections.length)throw Error('Жоден файл не прочитано: '+reports.map(r=>r.name+': '+r.reason).join('; '));
 const text=sections.join('\n\n').slice(0,budget);
 return {attachment:{name:'Робочі документи NOVA',text,truncated:reports.some(r=>r.status!=='ok')},reports,documents};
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


// Local operations are deterministic and read-only. They never send document content over the network.
export async function localWork(files,operation,query='',options={}){
 if(!['combine','search','report'].includes(operation))throw Error('Невідома локальна операція.');
 if(operation==='report'){
  const inventory=workInventory(files);
  if(!inventory.length)throw Error('Обери файли.');
  const cell=s=>String(s).replace(/[\r\n]/g,' ').replace(/\|/g,'\\|');
  const total=inventory.reduce((sum,f)=>sum+f.size,0);
  return {text:'# Інвентар файлів\n\n| Файл | Тип | Розмір, байт |\n| --- | --- | --- |\n'+inventory.map(f=>'| '+cell(f.name)+' | '+cell(f.type||'Невідомий')+' | '+f.size+' |').join('\n')+'\n\nУсього: '+inventory.length+' файлів, '+total+' байт. Вміст не прочитано.',reports:[],partial:false};
 }
 const term=String(query??'').trim();
 if(operation==='search'&&(!term||term.length>160||/[\r\n]/.test(term)))throw Error('Введи пошукове слово або фразу до 160 символів.');
 const prepared=await prepareWorkDocuments(files,{...options,limit:LOCAL_WORK_TEXT_LIMIT});
 const partial=prepared.attachment.truncated;
 const warning=partial?'\n\nУвага: деякі файли прочитано частково або пропущено. Результат не охоплює весь їхній вміст.':'';
 if(operation==='combine')return {text:'# Об’єднані витяги документів\n\n'+prepared.attachment.text+warning,reports:prepared.reports,partial};
 const needle=term.toLocaleLowerCase('uk-UA');let count=0;const snippets=[];
 for(const doc of prepared.documents){
  const lines=doc.text.split('\n');
  for(let i=0;i<lines.length;i++){
   const hay=lines[i].toLocaleLowerCase('uk-UA');let offset=0;
   while(offset<hay.length){
    const index=hay.indexOf(needle,offset);if(index<0)break;
    count++;offset=index+needle.length;
    if(snippets.length<50){
     const excerpt=lines[i].slice(Math.max(0,index-70),Math.min(lines[i].length,index+needle.length+70));
     snippets.push('- '+doc.name.replace(/[\r\n]/g,' ')+' · рядок витягу '+(i+1)+': '+excerpt);
    }
   }
  }
 }
 return {text:'# Пошук у документах\n\nФраза: '+term+'\nЗбігів у прочитаному тексті: '+count+'\n\n'+(snippets.join('\n')||'Збігів не знайдено.')+(count>50?'\n\nПоказано перші 50 збігів.':'')+warning,reports:prepared.reports,partial};
}
