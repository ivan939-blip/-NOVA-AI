export const PROMPT_PRESETS=Object.freeze([
 {id:'portrait',label:'Портрет',text:'Композиція: портрет із виразним обличчям.'},
 {id:'fullbody',label:'Повний зріст',text:'Композиція: персонаж у повний зріст, від голови до ніг, без обрізання.'},
 {id:'cover',label:'Обкладинка',text:'Композиція: художня обкладинка з виразним центральним акцентом.'},
 {id:'landscape',label:'Пейзаж',text:'Композиція: широкий план, виразна просторова глибина.'},
 {id:'dark',label:'Темний фон',text:'Фон: темний, якщо це не суперечить основному опису.'},
 {id:'neon',label:'Неонове світло',text:'Освітлення: неонові акценти, якщо доречно до основного опису.'},
 {id:'detail',label:'Деталізація',text:'Якість: природні деталі та виразні текстури.'}
].map(Object.freeze));
const ENHANCEMENT='Зберігай заданий сюжет, персонажів, композицію, точні написи та стиль. Поліпшуй лише доречні деталі, освітлення, чіткість і узгодженість зображення.';
export function applyPromptTool(prompt,id){
 const original=String(prompt||'').trim();
 const text=id==='enhance'?ENHANCEMENT:PROMPT_PRESETS.find(x=>x.id===id)?.text;
 if(!text)throw Error('Невідомий шаблон.');
 if(id==='enhance'&&!original)throw Error('Спочатку напиши, що потрібно створити.');
 if(original.includes(text))return original;
 // Prefix instructions so a title at the end of the original description stays intact.
 const result=original?text+'\n\n'+original:text;
 if(result.length>1800)throw Error('Опис завеликий. Скороти його перед додаванням шаблону.');
 return result;
}
