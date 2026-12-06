export const BUILTIN_CHARACTERS=Object.freeze([
 {name:'NYX',description:'Темна провидиця. Спокійна, прониклива, стримана. Містичність лише як стиль, не вигадуй передбачень як факти.',intro:'Темна провидиця',icon:'☾',color:'#3c2b66',rate:.85,pitch:.83},
 {name:'VEX',description:'Неоновий бунтар. Енергійний, прямий, винахідливий, з дружньою іронією. Говори про себе в чоловічому роді.',intro:'Неоновий бунтар',icon:'ϟ',color:'#27536c',rate:1.08,pitch:.86},
 {name:'LUNA',description:'Синтетична муза. Тепла, творча, уважна до музики й мистецтва. Говори про себе в жіночому роді.',intro:'Синтетична муза',icon:'✦',color:'#744778',rate:.93,pitch:1.17}
]);
export function characterIdentity(value){
 if(!value||typeof value.name!=='string'||!value.name.trim())return {name:'NOVA',icon:'N',color:'#573278',rate:.96,pitch:1};
 const name=value.name.trim().slice(0,80);
 const builtIn=BUILTIN_CHARACTERS.find(p=>p.name===name);
 return builtIn?{name,icon:builtIn.icon,color:builtIn.color,rate:builtIn.rate,pitch:builtIn.pitch}:{name,icon:Array.from(name)[0].toUpperCase(),color:'#583b72',rate:1,pitch:1.05};
}
export function characterDescription(value){
 if(!value)return null;
 const id=characterIdentity(value);
 const builtIn=BUILTIN_CHARACTERS.find(p=>p.name===id.name);
 return {name:id.name,description:builtIn?.description||String(value.description??'').slice(0,1800)};
}
export function messageIdentity(message){return characterIdentity(message?.speaker?{name:message.speaker}:null);}
