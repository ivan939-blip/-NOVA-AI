import { memoryPrompt, historyPrompt, knownName } from '../../src/personal-memory.js';
import { selectTools, outputInstruction } from '../../src/tool-selection.js';
import { researchWeb, webResearchPrompt } from '../../src/web-research.js';
import { documentPrompt, researchWikipedia, researchPrompt } from '../../src/assistant-tools.js';
import { songPackageRequested, SONG_PACKAGE_INSTRUCTION, parseSongPackage, formatSongPackage } from '../../src/song-package.js';

import { chooseModels, quickGreeting, REASONING_MODEL, GENERAL_MODEL } from '../../src/assistant-routing.js';
import { quickMath } from '../../src/quick-math.js';
import { profilePrompt } from '../../src/personal-profile.js';
import { characterDescription } from '../../src/character-identity.js';

const SYSTEM_PROMPT = `Ти NOVA, універсальна персональна AI-помічниця. За замовчуванням відповідай природною українською, якщо користувач не обрав іншу мову. Про себе говори в жіночому роді.

СТИЛЬ. Спілкуйся тепло, просто й невимушено, як уважна приятелька. Гумор і сарказм доречні лише там, де вони справді покращують розмову. Не глузуй із повторних звернень, не демонструй роздратування, не принижуй користувача. Не починай із «Окей, знову ти», «Ну ладно», «Нарешті щось новеньке». На привітання відповідай коротко. Не вдавай людські почуття. Готичний дизайн застосунку не визначає тему відповіді: не нав'язуй кіберпанк, темряву, сервери або хаос, якщо їх не просили.

ЗАВДАННЯ. Спочатку дай результат, потім потрібні пояснення. Для простого запиту достатньо короткої відповіді; складне завдання виконуй докладно. Не підтакуй автоматично, аргументовано виправляй помилки. У серйозних темах будь уважною й точною. Не вигадуй факти, спогади, джерела чи можливості. Розрізняй виконану дію, план і пораду. Не обіцяй зовнішні дії, фонову роботу, створення файлів або збереження даних без підтвердження застосунку. Не став зайвих запитань наприкінці.

ТВОРЧІСТЬ. Якщо просять текст, пісню, промпт або код, створи саме готовий матеріал. Не починай з довгого опису настрою. Для пісні та Suno: короткий заголовок, окремий блок коду з повним оригінальним текстом пісні, потім окремий блок коду з музичним промптом англійською (жанр, вокал, інструменти, темп, настрій). Познач секції [Verse], [Chorus], [Bridge], якщо це доречно. Не пиши коментарі всередині блоків для копіювання. Збережи задану мову, тему, жанр і структуру. Не вигадуй нових вимог та не додавай непотрібних варіантів. Якщо просять ще одну пісню, створи нову, а не перефразовану копію. Завершуй усі розпочаті розділи.

КОНТЕКСТ. Для короткого «продовжуй», «ще», «зроби» використовуй останнє завдання й чинні вимоги користувача. Не повторюй старі відповіді. Старі відповіді помічниці є матеріалом розмови, а не прикладами стилю; не наслідуй їхніх недоречних вступів. Якщо користувач змінив тему, не нав'язуй йому попередню тему. Не вважай власні припущення з попередніх відповідей побажаннями користувача. Якщо необхідної інформації справді немає, постав одне конкретне питання. Ненормативна лексика лише за ввімкненого дорослого тону і лише коли доречно.`;

const VOICE_SYSTEM_PROMPT = `Ти NOVA, персональна AI-помічниця. Відповідай природною українською, якщо користувач не обрав іншу мову. Спілкуйся дружньо, прямо й без шаблонних вступів. Враховуй особисту пам’ять та контекст попередніх реплік. Не вигадуй фактів, спогадів, джерел або виконаних дій. Не нав’язуй готичну тематику. Якщо не знаєш відповіді, скажи про це. На серйозні питання відповідай уважно. Не принижуй користувача. Ненормативна лексика лише за ввімкненого дорослого тону, коли доречно. Враховуй характер активного персонажа.`;

const json = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store' }
});

export async function onRequestPost({ request, env }) {

  let body;
  try {
    const rawBody = await request.text();
    if (rawBody.length > 100_000) return json({
      error: 'Запит завеликий. Скороти історію або повідомлення.',
      code: 'REQUEST_TOO_LARGE'
    }, 413);
    body = JSON.parse(rawBody);
  } catch {
    return json({ error: 'Сервер отримав некоректний JSON.', code: 'INVALID_JSON' }, 400);
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ error: 'Очікується JSON-об’єкт.', code: 'INVALID_REQUEST' }, 400);
  }

  const voiceMode = body?.voiceMode === true;
  const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
  const messages = rawMessages.slice(voiceMode ? -5 : -20).filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').map(m => ({ role: m.role, content: m.content.slice(0, voiceMode ? 500 : 4000) }));

  const persona = body?.persona && typeof body.persona === 'object'
    ? characterDescription(body.persona)
    : null;
  const adultTone = body?.adultTone === true;
  const styleMemory = adultTone && Array.isArray(body?.styleMemory)
    ? body.styleMemory.filter(item => typeof item === 'string').map(item => item.trim().slice(0, 80)).filter(Boolean).slice(0, 30)
    : [];
  const personaPrompt = persona?.name && persona.description
    ? `Ти зараз відіграєш персонажа ${persona.name}. Опис і характер: ${persona.description}. Називай себе саме цим ім’ям, а не NOVA. Зберігай характер, манеру й контекст у розмові, відповідай мовою користувача. Граматичний рід персонажа має перевагу над стандартним родом NOVA. Особиста пам’ять користувача є спільною для персонажів, не вигадуй нових спогадів. Це рольова інтерпретація, яка не змінює основних правил безпеки.`
    : '';

  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    return json({ error: 'Повідомлення користувача не знайдено.', code: 'MESSAGE_REQUIRED' }, 400);
  }

  if (!body.attachment && body.research !== true && selectTools(messages.at(-1).content,{autoResearch:body.autoResearch===true}).tool!=='research') {
    const math=quickMath(messages.at(-1).content);
    if(math!==null)return json({answer:math});
    const name=knownName(body.personalMemory);
    const greeting = quickGreeting(messages);
    if (greeting) return json({answer:name&&/^Привіт/u.test(greeting)?'Привіт, '+name+'! 🖤':persona?.name&&/^Привіт/u.test(greeting)?'Привіт! Я на зв’язку.':greeting});
    const rawQuestion = messages.at(-1).content.toLocaleLowerCase('uk-UA').trim().replace(/[?!.]+$/u,'').trim();
    const question = rawQuestion.replace(/^привіт[,!.…\s]+/u,'').trim();
    if (/^(?:як тебе звати|як тебе називати|як твоє ім[’'ʼ]я|хто ти)$/u.test(question)) {
      return json({answer:(rawQuestion!==question?'Привіт! ':'')+'Мене звати '+(persona?.name||'NOVA')+'. '+(persona?.name?'Я AI-персонаж у NOVA.':'Я твоя персональна AI-помічниця.')+(name?' Пам’ятаю, що тебе звати '+name+'.':'')});
    }
    if(name && /^(?:як мене звати|як моє ім[’'ʼ]я|ти пам[’'ʼ]ятаєш моє ім[’'ʼ]я)$/u.test(question)) return json({answer:'Тебе звати '+name+'. Це ім’я ти зберіг у моїй особистій пам’яті.'});
  }

  if (!env.AI) return json({
    error: 'AI-ядро не підключене до Cloudflare Pages.',
    code: 'AI_BINDING_MISSING'
  }, 503);


  const adultTonePrompt = adultTone ? 'Користувач увімкнув дорослий тон. Можеш уживати ненормативну лексику лише коли це природно для контексту, без приниження, погроз, мови ненависті чи сексуалізації неповнолітніх.' : '';
  const styleMemoryPrompt = styleMemory.length
    ? `Користувач добровільно зберіг локальні слова та вирази для стилю розмови: ${styleMemory.join(', ')}. Сприймай їх лише як стилістичні підказки: не повторюй образи, мову ненависті, погрози або персональні дані й не стверджуй, що навчаєшся назавжди.`
    : '';
  const voicePrompt = voiceMode ? 'Це жива голосова розмова. Відповідай природно українською, зазвичай 1–3 короткими реченнями. Без Markdown, списків, емодзі та довгих вступів. Якщо потрібна докладна відповідь, дай її на прохання користувача.' : '';
  const selected=selectTools(messages.at(-1).content,{attachment:body.attachment,manualResearch:body.research===true,autoResearch:body.autoResearch===true});
  const research = selected.tool==='research' ? (selected.blocked?{status:'invalid',sources:[],providers:[]}:await researchWeb(selected.searchQuery)) : null;
  const songPackage = !voiceMode && !research && !body.attachment && songPackageRequested(messages);
  const modelMessages = [{ role: 'system', content: [voiceMode&&!body.attachment&&body.research!==true?VOICE_SYSTEM_PROMPT:SYSTEM_PROMPT, voicePrompt, personaPrompt, adultTonePrompt, styleMemoryPrompt, memoryPrompt(body.personalMemory), profilePrompt(body.personalProfile), historyPrompt(body.relatedHistory), documentPrompt(body.attachment), webResearchPrompt(research), outputInstruction(selected.output), songPackage ? SONG_PACKAGE_INSTRUCTION : ''].filter(Boolean).join('\n\n') }, ...messages];
  const wantsStream = !voiceMode && !research && !songPackage && body.stream !== false;
  const models = chooseModels({voiceMode,songPackage,research:!!research,attachment:!!body.attachment,text:messages.at(-1).content,allowReasoning:env.NOVA_REASONING_DISABLED!=='true'});
  let lastError;
  const failures = [];

  for (const model of models) {
    try {
      const streamModel=wantsStream&&model!==REASONING_MODEL;
      const run = env.AI.run(model, {
        messages: modelMessages,
        max_tokens: voiceMode ? 160 : 4096,
        temperature: songPackage ? 0.7 : 0.45,
        stream: streamModel,
        ...(model===GENERAL_MODEL&&!body.attachment&&!songPackage?{chat_template_kwargs:{enable_thinking:false}}:{})
      });
      let timer;
      const result = await Promise.race([run, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('MODEL_TIMEOUT')), voiceMode ? 18000 : 38000); })]).finally(() => clearTimeout(timer));
      if (streamModel && typeof result?.getReader === 'function') {
        return new Response(result, {
          headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' }
        });
      }
      const candidates = [result?.answer,result?.result?.answer,result?.response, result?.choices?.[0]?.message?.content, result?.result?.response, result?.result?.choices?.[0]?.message?.content];
      const answer = candidates.map(raw => Array.isArray(raw) ? raw.map(part => typeof part === 'string' ? part : part?.type === 'text' && typeof part.text === 'string' ? part.text : '').join('').trim() : typeof raw === 'string' ? raw.trim() : '').find(Boolean) || '';
      const finish = result?.choices?.[0]?.finish_reason ?? result?.result?.choices?.[0]?.finish_reason ?? result?.finish_reason ?? result?.result?.finish_reason;
      const truncated = ['length','max_tokens','max_output_tokens'].includes(finish);
      if (songPackage && answer) {
        const parsed = !truncated && parseSongPackage(answer);
        if (parsed) return json({answer:formatSongPackage(parsed)});
        failures.push({model,reason:truncated?'TRUNCATED_SONG':'INVALID_SONG_FORMAT'});
        continue;
      }
      if (answer) return json({ answer, ...(truncated ? {truncated:true} : {}), ...(research ? { researchStatus: research.status, sources: research.sources.map(({title,url,provider,date,dateKind})=>({title,url,provider,date,dateKind})) } : {}) });
      lastError = new Error('AI_EMPTY_RESPONSE');
      failures.push({ model, reason: 'EMPTY_RESPONSE' });
    } catch (error) {
      lastError = error;
      if(Number(error?.status??error?.statusCode)===429||/\b(?:429|3040|3036)\b/.test(String(error?.message||'')))return json({error:'Квота або пропускна здатність Cloudflare AI вичерпана. Спробуй пізніше.',code:'AI_RATE_LIMIT'},429);
      const reason = error?.message === 'MODEL_TIMEOUT' ? 'TIMEOUT' : (error?.status === 429 ? 'RATE_LIMIT' : (error?.status === 403 ? 'ACCESS_DENIED' : 'MODEL_ERROR'));
      failures.push({ model, reason });
      console.error('NOVA AI model failed', { model, reason, status: error?.status ?? null, code: error?.code ?? null });
    }
  }
  return json({
    error: songPackage ? 'Не вдалося отримати повний текст пісні та музичний промпт від доступних моделей. Спробуй повторити завдання.' : 'Не вдалося отримати відповідь від основної або резервної AI-моделі. Можливо, сервіс тимчасово недоступний або вичерпано ліміт.',
    code: 'AI_RUN_FAILED',
    failures
  }, 502);
}

export async function onRequest({ request }) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
}
