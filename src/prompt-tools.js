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

export const VARIATION_PRESETS=Object.freeze([
 {id:'repeat',label:'Ще один варіант',text:''},
 {id:'composition',label:'Інша композиція',text:'Варіація: зміни ракурс і композицію, зберігши основний сюжет та задані написи.'},
 {id:'lighting',label:'Інше освітлення',text:'Варіація: запропонуй інше виразне освітлення, зберігши сюжет, композицію та задані написи.'},
 {id:'details',label:'Інші деталі',text:'Варіація: зміни другорядні художні деталі, не змінюючи основний сюжет, персонажів та задані написи.'}
].map(Object.freeze));
export function variationPrompt(prompt,id){
 const original=String(prompt||'').trim();
 const preset=VARIATION_PRESETS.find(p=>p.id===id);
 if(!original||!preset)throw Error('Немає опису або невідомий варіант.');
 // Replace only our own previously generated prefix, not arbitrary user text.
 let base=original;
 if(id!=='repeat')for(const p of VARIATION_PRESETS){if(p.text&&base.startsWith(p.text+'\n\n')){base=base.slice(p.text.length+2);break;}}
 const result=id==='repeat'?original:preset.text+'\n\n'+base;
 if(result.length>1800)throw Error('Опис завеликий. Скороти його перед створенням варіанта.');
 return result;
}
