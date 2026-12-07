import {quickMath} from './quick-math.js';
import {researchQuery} from './assistant-tools.js';
export const TOOL_LABELS=Object.freeze({math:'Калькулятор',research:'Інтернет-пошук',vision:'Аналіз фото',document:'Аналіз документа',docx:'Документ Word',xlsx:'Таблиця Excel',pdf:'Документ PDF'});
// Only recognize unambiguous requests. Do not interpret quoted prompts or execute generated actions.
const explicit=/^(?:знайди|пошукай|перевір|подивись|пошук)\s+(?:це\s+)?(?:в|у)\s+інтернеті\s*[:—-]?\s*(.*)$/iu;
const index=/^(?:новини|останні новини|актуальні новини|наукові статті|github|репозиторії|бібліотеки)\s*:\s*(.+)$/iu;
const fresh=/^(?:(?:які|що за|розкажи про)\s+)?(?:останні|найновіші|актуальні|сьогоднішні)\s+новини\s+(?:про\s+)?(.+)$/iu;
const file=/^(?:створи|зроби|підготуй|сформуй|збережи|експортуй)\s+.{0,160}$/iu;
function outputKind(q){
 if(!file.test(q)||/[«»"\x60]/u.test(q))return '';
 const formats=[['docx',/(?:\bdocx\b|\bword\b|ворд)/iu],['xlsx',/(?:\bxlsx\b|\bexcel\b|ексель)/iu],['pdf',/\bpdf\b/iu]].filter(([,re])=>re.test(q));
 return formats.length===1?formats[0][0]:'';
}
export function selectTools(text,{attachment=null,manualResearch=false,autoResearch=false}={}){
 const q=String(text??'').trim();
 const output=outputKind(q);
 if(attachment)return {tool:attachment.kind==='image'?'vision':'document',output,searchQuery:''};
 if(!manualResearch){const math=quickMath(q);if(math!==null)return {tool:'math',answer:math,output:'',searchQuery:''};}
 const direct=q.match(explicit),special=q.match(index),recent=autoResearch?q.match(fresh):null;
 const requested=manualResearch||Boolean(direct||special||recent);
 if(requested){
  const candidate=direct?direct[1]:recent?'Новини: '+recent[1]:q;
  const searchQuery=researchQuery(candidate);
  return {tool:'research',searchQuery,output,blocked:!searchQuery};
 }
 return {tool:output||'chat',output,searchQuery:''};
}
export function outputInstruction(kind){
 if(kind==='xlsx')return 'Користувач просить файл Excel. Підготуй готові дані однією Markdown-таблицею з рядком заголовків, роздільником і однаковою кількістю стовпців. Числа подавай як числові літерали без одиниць у клітинках; одиниці у заголовках. Не обіцяй, що файл вже збережено: його створює локальний експорт NOVA.';
 if(kind==='docx'||kind==='pdf')return 'Користувач просить '+(kind==='docx'?'Word':'PDF')+'. Напиши повний готовий документ із заголовками та абзацами, без зайвого вступу про те, що зробиш. Не стверджуй, що файл вже збережено: його створює локальний експорт NOVA.';
 return '';
}
