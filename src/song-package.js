// Explicit creative mode: only song + prompt generation, not general Suno questions.
const song = /пісн|песн|lyrics|song\b/iu;
const prompt = /промп|prompt|suno/iu;
const create = /створ|напиш|згенер|зроб|склад|придум|дай|write|create|generate|compose/iu;
const another = /^(?:ще(?:\s+(?:одну|один|раз|пісню))?|давай\s+ще(?:\s+одну)?|іншу(?:\s+пісню)?|другу(?:\s+пісню)?|ще\s+одну\s+пісню|another(?:\s+song)?)[.!?\s]*$/iu;
function explicit(text){return song.test(text)&&prompt.test(text)&&create.test(text);}
export function songPackageRequested(messages){
  const users=messages.filter(m=>m.role==='user').map(m=>m.content.trim());
  const last=users.at(-1)||'';
  if(explicit(last))return true;
  if(!another.test(last))return false;
  for(let i=users.length-2;i>=0;i--){if(another.test(users[i]))continue;return explicit(users[i]);}
  return false;
}
export const SONG_PACKAGE_INSTRUCTION='Для цього завдання поверни тільки JSON-об’єкт із трьома рядковими полями: title (назва), lyrics (завершений оригінальний текст пісні з переносами рядків та секціями), style (готовий музичний промпт англійською). Не додавай вступів, звертань, оцінок користувача, Markdown чи пояснень поза JSON. Дотримуйся поточних та попередніх явних вимог користувача. Якщо він просить ще одну, створи іншу пісню без повторів. Перевага змісту над багатослівністю.';
export function parseSongPackage(raw){
  if(typeof raw!=='string')return null;
  const cleaned=raw.trim().replace(/^\x60{3}(?:json)?\s*/i,'').replace(/\s*\x60{3}$/,'');
  try{
    const obj=JSON.parse(cleaned);
    if(!obj||typeof obj!=='object'||Array.isArray(obj))return null;
    const fields=['title','lyrics','style'];
    if(fields.some(k=>typeof obj[k]!=='string'||!obj[k].trim()))return null;
    const title=obj.title.trim(),lyrics=obj.lyrics.trim(),style=obj.style.trim();
    if(title.length>180||/[\r\n]/.test(title)||lyrics.length>16000||style.length>4000||lyrics.split(/\r?\n/).filter(l=>l.trim()).length<4||style.length<15||/\x60{3}/.test(lyrics+style+title))return null;
    return {title,lyrics,style};
  }catch{return null;}
}
export function formatSongPackage(data){
  const fence='\x60\x60\x60';
  return '### '+data.title+'\n\n**Текст пісні**\n\n'+fence+'\n'+data.lyrics+'\n'+fence+'\n\n**Промпт для Suno**\n\n'+fence+'\n'+data.style+'\n'+fence;
}
