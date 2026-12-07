export const PROVIDERS=Object.freeze([['cloudflare','Cloudflare'],['puter','Puter'],['horde','AI Horde']].map(Object.freeze));
export function providerOutcome(message){
 const text=String(message||'');
 if(/скасовано|aborted/i.test(text))return 'cancelled';
 if(/4006|квота.*вичерпана|нестачу квоти|необхідність оплати|low.balance|insufficient.funds/i.test(text))return 'quota';
 if(/відхилила опис|moderation|content.policy/i.test(text))return 'rejected';
 return 'error';
}
export function providerLabel(state){
 return ({unknown:'Ще не перевірено',working:'Запит виконується',success:'Остання генерація успішна',quota:'Повідомлено про нестачу квоти',error:'Останній запит не завершено',cancelled:'Запит скасовано',rejected:'Опис відхилено',configured:'AI-підключення є; квота невідома',unconfigured:'AI-підключення відсутнє',online:'API відповідає; черга та доступність моделі невідомі',signin:'Потрібен вхід',balance:'Є залишок квоти; генерація не перевірена',unknownBalance:'Залишок квоти невідомий'})[state]||'Ще не перевірено';
}
export function puterBalanceState(usage){
 const remaining=usage?.allowanceInfo?.remaining;
 return Number.isFinite(remaining)?remaining>0?'balance':'quota':'unknownBalance';
}
