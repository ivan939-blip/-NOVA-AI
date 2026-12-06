// Route exact small talk locally, and use a stronger model only for clear technical tasks.
export const GENERAL_MODEL='@cf/zai-org/glm-4.7-flash';
export const FAST_MODEL='@cf/meta/llama-3.1-8b-instruct-fast';
export const REASONING_MODEL='@cf/openai/gpt-oss-120b';
const technical=/(?:проаналізуй|аналізуй|налагодь|відлагод|рефактор|архітектур|алгоритм|програмуван|(?:виправ|знайди|розбери)\s+(?:всі\s+)?(?:помил|баг|код)|(?:напиши|створи)\s+(?:програм|код|скрипт)|debug\b|refactor\b|algorithm\b|javascript\b|python\b|typescript\b|SQL\b)/iu;
export function chooseModels({voiceMode=false,songPackage=false,research=false,attachment=false,text='',allowReasoning=true}={}){
  if(voiceMode)return [FAST_MODEL,GENERAL_MODEL];
  if(allowReasoning&&!songPackage&&(attachment||technical.test(text)))return [REASONING_MODEL,GENERAL_MODEL];
  return [GENERAL_MODEL,FAST_MODEL];
}
const greetings={
  'привіт':['Привіт! 🖤 Рада твоєму повідомленню.','Привіт! Я на зв’язку.','Привіт, друже! 🖤'],
  'доброго ранку':['Доброго ранку! Гарного тобі дня.'],
  'добрий день':['Добрий день! Я на зв’язку.'],
  'добрий вечір':['Добрий вечір! 🖤'],
  'добраніч':['Добраніч! Гарного відпочинку.']
};
export function quickGreeting(messages){
  const clean=s=>String(s??'').toLocaleLowerCase('uk-UA').trim().replace(/[!.…]+$/u,'').trim();
  const key=clean(messages.at(-1)?.content).replace(/,\s*nova$/iu,'').replace(/,\s*нова$/iu,'');
  const options=Object.hasOwn(greetings,key)?greetings[key]:null;
  if(!options)return null;
  const prior=messages.filter(m=>m.role==='user'&&clean(m.content)===key).length;
  return options[Math.max(0,prior-1)%options.length];
}
