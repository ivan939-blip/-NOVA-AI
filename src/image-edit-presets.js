export const IMAGE_EDIT_PRESETS=Object.freeze([
 {id:'background',label:'Заміна фону',instruction:'Заміни лише задній фон на',placeholder:'наприклад, нічне місто або поле троянд',required:true},
 {id:'clothing',label:'Зміна одягу',instruction:'Заміни одяг на',placeholder:'наприклад, чорне пальто або готичну сукню',required:true},
 {id:'remove',label:'Прибрати об’єкт',instruction:'Видали із зображення',placeholder:'наприклад, автомобіль ліворуч',required:true},
 {id:'lighting',label:'Освітлення',instruction:'Зміни освітлення на',placeholder:'наприклад, м’яке світло заходу сонця',required:true},
 {id:'color',label:'Кольорокорекція',instruction:'Відкоригуй кольори:',placeholder:'наприклад, теплі тони та природний контраст',required:true},
 {id:'restore',label:'Відновити фото',instruction:'Обережно віднови фото: прибери шум, подряпини та дефекти без вигадування нових деталей.',placeholder:'Додаткові побажання (необов’язково)',required:false},
 {id:'detail',label:'Деталізація',instruction:'Покращ чіткість і природну деталізацію зображення без надмірної різкості.',placeholder:'Додаткові побажання (необов’язково)',required:false}
].map(Object.freeze));
export function buildEditPrompt(id,details=''){
 const preset=IMAGE_EDIT_PRESETS.find(x=>x.id===id);
 if(!preset)throw Error('Обери інструмент редагування.');
 const value=String(details).trim();
 if(preset.required&&!value)throw Error('Опиши потрібну зміну.');
 if(value.length>1000)throw Error('Опис зміни має бути до 1000 символів.');
 return [preset.instruction+(preset.required?' '+value+'.':value?' '+value:''),'Збережи всі інші деталі, композицію та впізнавані риси обличчя, якщо користувач не просить їх змінити.'].join(' ');
}
