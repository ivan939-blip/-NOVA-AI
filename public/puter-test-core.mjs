export const MODELS=Object.freeze({'gpt-image-2.6-sunburst':'medium','gpt-image-2.6-flare':'medium','gemini-3-pro-image':'1K'});
export function optionsFor(model,testMode){
  if(!Object.hasOwn(MODELS,model))throw Error('Невідома модель.');
  return {model,quality:MODELS[model],ratio:{w:1,h:1},test_mode:testMode===true};
}
export function remainingAllowance(data){
  const n=data?.allowanceInfo?.remaining;
  return typeof n==='number'&&Number.isFinite(n)?n:null;
}
export async function requestImage(puter,prompt,model,testMode){
  if(typeof prompt!=='string'||!prompt.trim()||prompt.length>1800)throw Error('Введи опис до 1800 символів.');
  const options=optionsFor(model,testMode);
  if(!options.test_mode){
    const remaining=remainingAllowance(await puter.auth.getMonthlyUsage());
    if(remaining===null||remaining<=0)throw Error('Немає підтвердженого залишку квоти. Реальну генерацію зупинено.');
  }
  return puter.ai.txt2img(prompt.trim(),options);
}
export function errorText(error){
  const value=[error?.error,error?.code,error?.message,error?.msg].filter(x=>typeof x==='string').join(' ');
  if(/card_verification|payment|billing|credit|quota|allowance|subscription|402/i.test(value))return 'Puter вимагає перевірку або оплату, чи квота вичерпана. Не додавай платіжні дані.';
  if(/popup|auth_window_closed|unsupported_origin/i.test(value))return 'Вхід не завершено. Відкрий сторінку в Chrome та повтори.';
  return 'Puter не завершив запит. Перевір інтернет та доступність моделі. Автоматичних повторів немає.';
}
