import { openFaceEditor } from './face-enhance.js';
import { PROVIDERS, providerOutcome, providerLabel, puterBalanceState } from './provider-status.js';
import { PROMPT_PRESETS, applyPromptTool, VARIATION_PRESETS, variationPrompt } from './prompt-tools.js';
import { HORDE_QUALITY, listHordeModels, generateHorde } from './horde-image.js';
import { listCloudGallery, uploadCloudGallery, downloadCloudGallery, deleteCloudGallery } from './cloud-gallery.js';
import { createGalleryBackup, readGalleryBackup } from './gallery-backup.js';
import { openLocalPhotoEditor } from './local-photo-editor.js';
import { IMAGE_EDIT_PRESETS, buildEditPrompt } from './image-edit-presets.js';
import { studioDimensions } from './image-studio-settings.js';
import { renderAnswerMarkdown } from './answer-markdown.js';
import './style.css';
import './crimson/home.css';
import crimsonHeroine from './crimson/heroine.webp';
import crimsonLogo from './crimson/winged-logo.webp';
import crimsonSigil from './crimson/sigil.webp';
import { portraitLibrary, BUILTIN_NAMES, isPortrait, makePortraitBackup, readPortraitBackup } from './portrait-library.js';
import { imageLibrary, makeImageRecord, imageFilename, filterImageRecords } from './image-library.js';
import { loadPuter, generatePuter, puterImageData, puterError, wantsHighResolution } from './puter-image.js';
import { compressWallpaper, installChatTheme } from './chat-theme.js';
import { vexSpeechSpeed } from './vex-voice-data.js';
import { playLocalVex, stopLocalVex, localVexSupported, unlockLocalVex, hasPendingVex, replayLocalVex } from './vex-local-voice.js';
import { safeSourceUrl } from './web-research.js';
import { createPdf } from './pdf-export.js';
import { createWord, createExcel, EXPORT_TYPES } from './document-export.js';
import { readPdf } from './pdf-reader.js';
import { runWorkPipeline, WORK_STEPS } from './work-pipeline.js';
import { MAX_WORK_FILES, prepareWorkDocuments, makeWorkPrompt, parseWorkReply, localWork } from './work-documents.js';
import { readDocx } from './docx-reader.js';
import { selectTools, TOOL_LABELS } from './tool-selection.js';
import { quickMath } from './quick-math.js';
import { speechText, chooseCharacterVoice, characterVoiceKey, speechParameters } from './speech-text.js';
import { characterIdentity, characterDescription, messageIdentity, CHARACTER_CARDS, characterCard, characterChats, characterChatKey } from './character-identity.js';
import { installProfile, normalizeProfile, learnStyle, PROFILE_OPTIONS, PROFILE_KEY } from './personal-profile.js';
import { normalizeMemory, addMemory, memoryCommand, recallHistory, suggestMemory, memoryQuery, nameSuggestion, knownName, saveConfirmedName, automaticMemory, recoverNameCandidate, MEMORY_LIMIT, MEMORY_CATEGORIES, memoryCategory, searchMemory, relevantMemory, exportMemory, importMemory } from './personal-memory.js';
import { accountMemoryKey, initialAccountMemory, synchronizeAccountMemory } from './account-memory-sync.js';
import { readCloudMemory, saveCloudMemory, deleteCloudMemory, mergeCloudNotes } from './cloud-memory.js';
import { supabase, isCloudReady } from './supabase.js';

const $ = (s) => document.querySelector(s);
const store = {
  get(k, fallback) { try { return JSON.parse(localStorage.getItem(k)) ?? fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { console.warn('NOVA local storage write failed',e); return false; } }
};
let personalMemory = normalizeMemory(store.get('nova-personal-memory', []));
let accountMemoryId=null,accountSyncState=null,accountSyncEpoch=0,accountSyncBusy=false,accountSyncTimer=null,accountSyncStatus='';
let autoMemoryEnabled = store.get('nova-auto-memory', false) === true;
let recallEnabled = store.get('nova-cross-chat-recall', false) === true;
function writePersonalMemory(items) {
  const next = normalizeMemory(items);
  if(accountMemoryId&&accountSyncState?.enabled){
    if(!commitAccountMemory({...accountSyncState,notes:next}))return false;
    scheduleAccountSync();return true;
  }
  if (!store.set('nova-personal-memory', next)) return false;
  personalMemory = next;
  return true;
}
function commitAccountMemory(next){
 if(!accountMemoryId||!store.set(accountMemoryKey(accountMemoryId),next))return false;
 accountSyncState=next;personalMemory=normalizeMemory(next.notes);return true;
}
function activateAccountMemory(id){
 if(id===accountMemoryId&&accountSyncState?.enabled)return;
 accountSyncEpoch++;clearTimeout(accountSyncTimer);accountSyncBusy=false;accountMemoryId=null;accountSyncState=null;
 personalMemory=normalizeMemory(store.get('nova-personal-memory',[]));
 const saved=id?store.get(accountMemoryKey(id),null):null;
 if(saved?.enabled===true&&Array.isArray(saved.notes)){
  accountMemoryId=id;accountSyncState=saved;personalMemory=normalizeMemory(saved.notes);
  accountSyncStatus='Очікує синхронізації.';scheduleAccountSync();
 }else accountSyncStatus='';
}
function updateAccountSyncStatus(message){
 accountSyncStatus=message;
 const el=$('#cloud-memory-auto-status');if(el)el.textContent=message;
}
function scheduleAccountSync(){
 clearTimeout(accountSyncTimer);
 if(accountMemoryId&&accountSyncState?.enabled)accountSyncTimer=setTimeout(()=>void syncAccountMemory(),1200);
}
async function syncAccountMemory(){
 if(!supabase||!accountMemoryId||session?.user?.id!==accountMemoryId||accountSyncBusy||!accountSyncState?.enabled)return;
 const id=accountMemoryId,epoch=accountSyncEpoch;
 const valid=()=>accountMemoryId===id&&session?.user?.id===id&&accountSyncEpoch===epoch&&accountSyncState?.enabled===true;
 accountSyncBusy=true;updateAccountSyncStatus('Синхронізація…');
 try{
  const outcome=await synchronizeAccountMemory({client:supabase,userId:id,state:accountSyncState,readState:()=>accountSyncState,commit:commitAccountMemory,isCurrent:valid});
  if(!valid())return;
  updateAccountSyncStatus(({synced:'Синхронізовано.',pending:'Є нові локальні зміни.',conflict:'Конфлікт версій. Автозапис зупинено; обери копію вручну.',private:'Нотатки містять ймовірні секрети. Вилучи їх перед синхронізацією.',storage:'Не вдалося записати локальну копію.'})[outcome]||'Синхронізацію зупинено.');
  if(outcome==='synced'){const panel=$('.personal-memory-panel');panel?.dispatchEvent(new Event('nova-memory-refresh'));}
  if(outcome==='pending')scheduleAccountSync();
 }catch(e){if(valid())updateAccountSyncStatus('Хмара недоступна або версія змінилася. Локальні зміни збережено.');}
 finally{if(valid())accountSyncBusy=false;}
}
function rememberFact(value) {
  const identity=nameSuggestion([{role:'user',text:value}]);
  const result = identity?saveConfirmedName(personalMemory,identity):addMemory(personalMemory, value);
  if (result.status === 'private') return 'Не зберігаю паролі, ключі чи інші ймовірні секрети в особистій пам’яті.';
  if (result.status === 'duplicate') return 'Ця нотатка вже є в моїй пам’яті.';
  if (result.status === 'full') return 'Пам’ять заповнена. Видали непотрібні нотатки.';
  if (result.status !== 'added') return 'Напиши непорожню нотатку до 240 символів.';
  return writePersonalMemory(result.items) ? 'Зберегла нотатку в пам’яті цього пристрою.' : 'Не вдалося зберегти нотатку на пристрої.';
}
function bindCloudMemory(panel,onRestored){
 const root=panel.querySelector('#nova-cloud-memory');if(!root)return;
 const q=id=>root.querySelector('#cloud-memory-'+id),status=q('status');
 const userId=session?.user?.id;
 const ready=Boolean(supabase&&userId);
 const auto=()=>accountMemoryId===userId&&accountSyncState?.enabled===true;
 let loaded=false,snapshot=null,busy=false;
 const valid=()=>root.isConnected&&session?.user?.id===userId&&ready;
 q('account').textContent=ready?'Акаунт: '+(session.user.email||'NOVA ID'):'Для хмарної копії потрібен налаштований Supabase та вхід до NOVA ID.';
 function controls(){
  q('check').disabled=!valid()||busy||auto();
  q('save').disabled=!valid()||busy||!loaded||auto();
  for(const action of ['merge','restore','delete'])q(action).disabled=!valid()||busy||!loaded||!snapshot||auto();
  q('auto-toggle').disabled=!valid()||busy;
  q('auto-now').disabled=!valid()||busy||!auto();
  q('auto-resolve').disabled=!valid()||busy||!auto();
  q('auto-toggle').textContent=auto()?'Вимкнути автосинхронізацію':'Увімкнути автосинхронізацію';
  q('auto-status').textContent=auto()?accountSyncStatus:'Автосинхронізацію вимкнено.';
 }
 const show=()=>{status.textContent=snapshot?'Хмарна копія: '+snapshot.notes.length+' нотаток, версія '+snapshot.revision+'.':'Хмарної копії ще немає.';};
 const run=async action=>{
  if(!valid()||busy)return;
  busy=true;controls();
  try{await action();}
  catch(e){if(valid()){loaded=false;snapshot=null;status.textContent=e.message||'Помилка хмарної пам’яті.';}}
  finally{busy=false;controls();}
 };
 q('auto-toggle').onclick=()=>{
  if(!valid()||busy)return;
  if(auto()){
   if(!window.confirm('Вимкнути синхронізацію? Нотатки акаунта залишаться у його локальній і хмарній копіях. NOVA повернеться до пам’яті пристрою.'))return;
   if(!store.set(accountMemoryKey(userId),{...accountSyncState,enabled:false})){status.textContent='Не вдалося зберегти налаштування.';return;}
   activateAccountMemory(null);onRestored();controls();return;
  }
  if(!window.confirm('Увімкнути автоматичний обмін нотатками для '+(session.user.email||'NOVA ID')+'? Хмарні записи не мають наскрізного шифрування.'))return;
  void run(async()=>{
   const remote=await readCloudMemory(supabase,userId);if(!valid())return;
   const saved=store.get(accountMemoryKey(userId),null);
   let next;
   if(saved&&Array.isArray(saved.notes)){next={...saved,enabled:true};}
   else{
    const useDevice=!remote&&window.confirm('Хмарної копії немає. Скопіювати поточні нотатки пристрою до цього акаунта? Переконайся, що вони твої. Скасувати = почати з порожньої пам’яті.');
    next=initialAccountMemory(remote,useDevice?personalMemory:[]);
   }
   if(!store.set(accountMemoryKey(userId),next))throw Error('Не вдалося створити локальну пам’ять акаунта.');
   activateAccountMemory(userId);onRestored();controls();
  });
 };
 q('auto-now').onclick=()=>{if(valid()&&auto())void syncAccountMemory();};
 q('auto-resolve').onclick=()=>{
  if(!valid()||!auto()||busy||accountSyncBusy)return;
  const epoch=accountSyncEpoch;accountSyncBusy=true;
  void run(async()=>{
   const remote=await readCloudMemory(supabase,userId);if(!valid()||!auto())return;
   const local=accountSyncState.notes.slice();
   if(window.confirm('Залишити хмарну копію ('+(remote?.notes.length??0)+' нотаток) і замінити нею локальну пам’ять цього акаунта?')){
    if(!commitAccountMemory(initialAccountMemory(remote,[])))throw Error('Не вдалося записати пам’ять.');
    if(!remote){if(!store.set(accountMemoryKey(userId),{...accountSyncState,enabled:false}))throw Error('Не вдалося вимкнути синхронізацію.');activateAccountMemory(null);}
    onRestored();updateAccountSyncStatus(remote?'Хмарну версію відновлено.':'Хмарної копії немає; синхронізацію вимкнено.');controls();return;
   }
   if(!window.confirm('Замість цього замінити хмарну копію локальними нотатками саме цього акаунта ('+local.length+')?'))return;
   const saved=await saveCloudMemory(supabase,userId,local,remote?.revision??null,remote?.updated_at);
   if(!valid()||!auto())return;
   if(!commitAccountMemory({...accountSyncState,base:initialAccountMemory(saved).base}))throw Error('Не вдалося записати стан синхронізації.');
   updateAccountSyncStatus('Конфлікт вирішено.');scheduleAccountSync();onRestored();
  }).finally(()=>{if(epoch===accountSyncEpoch)accountSyncBusy=false;});
 };
 q('check').onclick=()=>run(async()=>{
  const result=await readCloudMemory(supabase,userId);
  if(!valid())return;snapshot=result;loaded=true;show();
 });
 q('save').onclick=()=>{
  if(!valid()||!loaded||busy)return;
  if(!window.confirm('Зберегти '+personalMemory.length+' локальних нотаток в акаунт '+(session.user.email||'NOVA ID')+'? Це замінить попередню хмарну копію, якщо вона є.'))return;
  void run(async()=>{
   const result=await saveCloudMemory(supabase,userId,personalMemory,snapshot?.revision??null,snapshot?.updated_at);
   if(!valid())return;snapshot=result;loaded=true;show();
  });
 };
 q('merge').onclick=()=>{
  if(!valid()||!loaded||!snapshot||busy)return;
  const result=mergeCloudNotes(personalMemory,snapshot.notes);
  if(!result.added){status.textContent='Нових спогадів немає. Пропущено: '+result.skipped+'.';return;}
  if(!window.confirm('Додати '+result.added+' спогадів із копії до локальної пам’яті цього пристрою?'))return;
  if(!writePersonalMemory(result.notes)){status.textContent='Не вдалося записати пам’ять.';return;}
  onRestored();status.textContent='Додано '+result.added+'. Пропущено '+result.skipped+'.';
 };
 q('restore').onclick=()=>{
  if(!valid()||!loaded||!snapshot||busy)return;
  if(!window.confirm('Замінити всі '+personalMemory.length+' локальних нотаток на '+snapshot.notes.length+' із хмарної копії? Спочатку можна завантажити локальну резервну копію.'))return;
  if(!writePersonalMemory(snapshot.notes)){status.textContent='Не вдалося відновити пам’ять.';return;}
  onRestored();status.textContent='Локальну пам’ять відновлено з хмари.';
 };
 q('delete').onclick=()=>{
  if(!valid()||!loaded||!snapshot||busy||!window.confirm('Видалити хмарну копію? Локальні нотатки залишаться.'))return;
  void run(async()=>{
   await deleteCloudMemory(supabase,userId,snapshot.revision);
   if(!valid())return;snapshot=null;loaded=true;status.textContent='Хмарну копію видалено. Локальна пам’ять залишилася.';
  });
 };
 controls();
}
function installPersonalMemory() {
  const anchor = $('.chat-topbar');
  if (!anchor) return;
  const panel = document.createElement('details');
  panel.className = 'studio-card personal-memory-panel';
  panel.innerHTML = '<summary>✦ Особиста пам’ять (' + personalMemory.length + ' / '+MEMORY_LIMIT+')</summary><p>Нотатки зберігаються на цьому пристрої та надсилаються AI для відповідей у нових розмовах. Не додавай паролі чи інші секрети.</p><form id="memory-form"><label>Що NOVA має пам’ятати?<textarea id="memory-input" maxlength="240" required placeholder="Наприклад: люблю готичну музику"></textarea></label><button class="secondary" type="submit">Запам’ятати</button></form><p role="status" id="memory-status"></p><label class="identity-toggle"><input type="checkbox" id="memory-auto"> Автоматична пам’ять</label><p class="notice">Зберігати явно повідомлені ім’я, вподобання та проєкти з нових розмов без окремого підтвердження. Факти можна переглянути, змінити або видалити. Не зберігай секрети: фільтр не розпізнає всі приватні дані.</p><label class="identity-toggle"><input type="checkbox" id="memory-recall"> Використовувати попередні розмови</label><p class="notice">За згодою NOVA шукатиме відповідні фрагменти старих чатів і передаватиме їх AI. Вимкни, якщо не хочеш ділитися ними. Фільтр секретів не гарантує повної приватності.</p><button class="secondary" type="button" id="memory-recover-name">Відновити ім’я з попередніх чатів</button><div id="memory-suggestions"></div><label>Пошук спогадів<input id="memory-search" type="search" placeholder="Ім’я, музика, проєкт…"></label><label>Категорія<select id="memory-category"></select></label><div id="memory-items"></div><button class="secondary" type="button" id="memory-export">Завантажити резервну копію</button><label class="secondary">Відновити нотатки з копії<input type="file" id="memory-import" accept=".json,application/json" hidden></label><p class="notice">Копія містить особисті нотатки, не історію чатів чи налаштування профілю. Зберігай її приватно. Імпорт доповнює пам’ять, не замінюючи наявні нотатки.</p><details class="studio-card" id="nova-cloud-memory"><summary>☁ Хмарна пам’ять NOVA ID</summary><p>Хмарна копія містить лише нотатки. Автосинхронізація добровільна й використовує окрему локальну пам’ять акаунта. У ручному режимі пам’ять спільна для пристрою.</p><p id="cloud-memory-account"></p><p id="cloud-memory-status" role="status"></p><p id="cloud-memory-auto-status" role="status"></p><button type="button" class="secondary" id="cloud-memory-auto-toggle">Увімкнути автосинхронізацію</button><button type="button" class="secondary" id="cloud-memory-auto-now">Синхронізувати зараз</button><button type="button" class="secondary" id="cloud-memory-auto-resolve">Вирішити конфлікт копій</button><button type="button" class="secondary" id="cloud-memory-check">Перевірити хмарну копію</button><button type="button" class="secondary" id="cloud-memory-save">Зберегти в хмару</button><button type="button" class="secondary" id="cloud-memory-merge">Додати спогади з хмари</button><button type="button" class="secondary" id="cloud-memory-restore">Відновити точну копію</button><button type="button" class="secondary" id="cloud-memory-delete">Видалити хмарну копію</button><p>Копія не є наскрізно зашифрованою. Не зберігай паролі або чутливі дані. При конфлікті змін автоматичний запис зупиняється. Історія чатів, профіль та медіа не синхронізуються.</p></details><details id="nova-personal-profile" class="studio-card"></details><button class="secondary" type="button" id="memory-clear">Очистити пам’ять</button><p class="notice">Видалення нотатки не видаляє її з історії старих чатів.</p>';
  const slot=$('#nova-chat-memory-slot'); if(slot) slot.append(panel); else anchor.after(panel);
  installProfile(panel,store);
  bindCloudMemory(panel,()=>refresh());
  const items = panel.querySelector('#memory-items');
  const status = panel.querySelector('#memory-status');
  const input = panel.querySelector('#memory-input');
  const search=panel.querySelector('#memory-search'),category=panel.querySelector('#memory-category');
  for(const [key,title] of Object.entries(MEMORY_CATEGORIES)){const option=document.createElement('option');option.value=key;option.textContent=title;category.append(option);}
  search.oninput=refresh;category.onchange=refresh;
  panel.addEventListener('nova-memory-refresh',refresh);
  panel.querySelector('#memory-export').onclick=()=>{
    const blob=new Blob([exportMemory(personalMemory)],{type:'application/json'});
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download='NOVA-memory-'+new Date().toISOString().slice(0,10)+'.json';
    document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
    status.textContent='Резервну копію підготовлено. Перевір завантаження браузера.';
  };
  const importer=panel.querySelector('#memory-import');
  importer.onchange=async()=>{
    const file=importer.files?.[0];importer.value='';if(!file)return;
    try{
      if(file.size>500000)throw Error('Резервна копія завелика.');
      const raw=await file.text();if(!panel.isConnected)return;
      const result=importMemory(personalMemory,raw);
      if(!result.added){status.textContent='Нових нотаток немає. Пропущено: '+result.skipped+'.';return;}
      if(!window.confirm('Додати '+result.added+' нотаток із копії? Наявні залишаться.'))return;
      if(!writePersonalMemory(result.notes))throw Error('Не вдалося зберегти нотатки.');
      refresh();status.textContent='Додано: '+result.added+'. Пропущено: '+result.skipped+'.';
    }catch(e){status.textContent=e.message;}
  };
  const automatic = panel.querySelector('#memory-auto');
  automatic.checked = autoMemoryEnabled;
  automatic.onchange = () => {
    if(store.set('nova-auto-memory',automatic.checked)){
      autoMemoryEnabled=automatic.checked;
      status.textContent=autoMemoryEnabled?'Автоматичну пам’ять увімкнено для нових повідомлень.':'Автоматичну пам’ять вимкнено. Збережені нотатки залишаються.';
    }else{automatic.checked=autoMemoryEnabled;status.textContent='Не вдалося зберегти налаштування.';}
  };
  panel.querySelector('#memory-recover-name').onclick=()=>{
    const candidate=recoverNameCandidate(conversations);
    if(!candidate){status.textContent='Не знайшла явного знайомства в старих чатах. Напиши «Мене звати …».';return;}
    if(!window.confirm('Зберегти ім’я «'+candidate+'» з історії розмов у особистій пам’яті?'))return;
    const result=saveConfirmedName(personalMemory,candidate);
    if(result.status==='duplicate'){status.textContent='Це ім’я вже збережено.';return;}
    if(result.status!=='added'||!writePersonalMemory(result.items)){status.textContent='Не вдалося зберегти ім’я.';return;}
    refresh();status.textContent='Ім’я відновлено. Воно доступне в нових чатах.';
  };
  const recall = panel.querySelector('#memory-recall');
  recall.checked = recallEnabled;
  recall.onchange = () => {
    if (store.set('nova-cross-chat-recall', recall.checked)) { recallEnabled = recall.checked; refresh(); }
    else { recall.checked = recallEnabled; status.textContent = 'Не вдалося зберегти налаштування.'; }
  };
  function refresh() {
    const suggestions = panel.querySelector('#memory-suggestions');
    suggestions.replaceChildren();
    if (recallEnabled) {
      const candidates = suggestMemory(conversations, personalMemory);
      if (candidates.length) {
        const heading = document.createElement('p'); heading.textContent = 'Пропозиції для пам’яті (лише після твого підтвердження):'; suggestions.append(heading);
        for (const fact of candidates) {
          const button = document.createElement('button'); button.type = 'button'; button.className = 'secondary'; button.textContent = '＋ ' + fact;
          button.onclick = () => { status.textContent = rememberFact(fact); refresh(); }; suggestions.append(button);
        }
      }
    }
    panel.querySelector('summary').textContent = '✦ Особиста пам’ять (' + personalMemory.length + ' / '+MEMORY_LIMIT+')';
    items.replaceChildren();
    const visible=searchMemory(personalMemory,search.value,category.value);
    if(!visible.length){const empty=document.createElement('p');empty.textContent='Немає відповідних нотаток.';items.append(empty);}
    visible.forEach(fact => {
      const index=personalMemory.indexOf(fact);
      const row = document.createElement('div');
      row.className = 'saved';
      const label = document.createElement('p');
      label.textContent = MEMORY_CATEGORIES[memoryCategory(fact)]+': '+fact;
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.textContent = 'Змінити';
      edit.onclick = () => {
        const value = window.prompt('Виправ нотатку:', fact);
        if (value === null) return;
        const rest = personalMemory.filter((_, i) => i !== index);
        const result = addMemory(rest, value);
        if (result.status !== 'added') { status.textContent = 'Нотатка порожня, задовга або вже існує.'; return; }
        if (writePersonalMemory(result.items)) { refresh(); status.textContent = 'Нотатку оновлено.'; }
        else status.textContent = 'Не вдалося оновити пам’ять.';
      };
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '×';
      remove.setAttribute('aria-label', 'Видалити нотатку');
      remove.onclick = () => {
        if (writePersonalMemory(personalMemory.filter((_, i) => i !== index))) { refresh(); status.textContent = 'Нотатку видалено.'; }
        else status.textContent = 'Не вдалося видалити нотатку.';
      };
      row.append(label, edit, remove);
      items.append(row);
    });
    panel.querySelector('#memory-clear').disabled = personalMemory.length === 0;
  }
  panel.querySelector('#memory-form').onsubmit = event => {
    event.preventDefault();
    status.textContent = rememberFact(input.value);
    if (status.textContent.startsWith('Зберегла')) input.value = '';
    refresh();
  };
  panel.querySelector('#memory-clear').onclick = () => {
    if (!window.confirm('Видалити всі особисті нотатки з цього пристрою?')) return;
    if (writePersonalMemory([])) { refresh(); status.textContent = 'Пам’ять очищено.'; }
    else status.textContent = 'Не вдалося очистити пам’ять.';
  };
  refresh();
}
let active = 'home';
const welcomeMessage = {role:'nova', text:'Привіт! Я NOVA. Допоможу з твоїми запитаннями, ідеями та завданнями.'};
const legacyMessages = store.get('nova-messages', [welcomeMessage]);
let conversations = store.get('nova-conversations', []);
if (!Array.isArray(conversations) || !conversations.length) conversations = [{id:'nova-first', title:'Нова розмова', messages:legacyMessages, updatedAt:Date.now()}];
let activeConversationId = store.get('nova-active-conversation', conversations[0].id);
if (!conversations.some(chat => chat.id === activeConversationId)) activeConversationId = conversations[0].id;
let messages = conversations.find(chat => chat.id === activeConversationId).messages;
let library = store.get('nova-library', []);
let galleryImages=[], galleryNotice='', galleryLoaded=false, galleryBusy=false;
let cloudGalleryOwner='',cloudGalleryItems=[],cloudGalleryNotice='',cloudGalleryBusy=false,cloudGallerySelected='';
let galleryQuery='',galleryFavorites=false,gallerySort='newest',galleryFormat='all';
const galleryFavoritePending=new Set();
let imageSavedId='', imageSaveNotice='';
let adult = store.get('nova-adult', false);
let adultTone = store.get('nova-adult-tone', false);
let adultLearning = store.get('nova-adult-learning', false);
let adultVocabulary = store.get('nova-adult-vocabulary', []);
if (!Array.isArray(adultVocabulary)) adultVocabulary = [];
let session = null;
let authNotice = '';
let authMode = 'login';
let chatBusy = false;
let pendingAttachment = null;
let researchNext = false;
let autoResearchEnabled=store.get('nova-auto-research',false)===true;
let imageBusy = false;
let imageCloudFallback = false;
let imageNativeSize = false;
let imageResult = '';
let imageResultFormat = '9:16 · 1080 × 1920';
let imageResultModel = '';
let imageError = '';
let imagePrompt = '';
let studioRatio='auto', studioExport='png', studioResolution='auto', studioArtStyle='auto', studioHighQuality=false;
let studioProvider='cloudflare';
const savedHorde=store.get('nova-horde-settings',{});
let hordeQuality=HORDE_QUALITY.some(([id])=>id===savedHorde?.quality)?savedHorde.quality:'balanced',hordeModel=typeof savedHorde?.model==='string'&&savedHorde.model.length<=120?savedHorde.model:'',hordeModels=[],hordeModelsBusy=false,hordeModelsNotice='';
let hordeFit=savedHorde?.fit==='contain'?'contain':'cover';
function saveHordeSettings(){store.set('nova-horde-settings',{quality:hordeQuality,model:hordeModel,fit:hordeFit});}
const providerStates={};let providerCheckBusy=false;
function setProviderState(id,state){providerStates[id]={state,at:Date.now()};}
let promptUndo=null;
let translationBusy=false,translationPreview=null,translationNotice='';
let hordeController=null,hordeProgress='';
let studioCloudMode='economy';
let studioEditPreset='',studioEditDetails='';
let imageResultPrompt = '';
let imageResultOwner = '';
let imageReference = '';
let imagePuterReference = '';
let imageReferenceRatio = '';
let imageResultRatio = '';
let imageReferenceName = '';
let imagePresentation = 'unspecified';
let preserveFace = true;
let adultModel = store.get('nova-adult-image-model', 'unspecified');
let adultStyle = store.get('nova-adult-image-style', 'photorealistic');
let customCharacters = store.get('nova-characters', []);
let characterNotice = '';
let portraitCache=new Map(), portraitBusy=false;
const portraitKey=name=>name==='NOVA'?'nova-realistic-portrait':'nova-character-photo-'+name;
function storedPortrait(name){const value=portraitCache.has(name)?portraitCache.get(name):store.get(portraitKey(name),'');return isPortrait(value)?value:'';}
async function savePortraits(entries){await portraitLibrary.put(entries);for(const [name,data] of entries)portraitCache.set(name,data);}
async function hydratePortraits(){try{portraitCache=await portraitLibrary.list();const legacy=[...new Set([...BUILTIN_NAMES,...customCharacters.map(p=>p.name)])].filter(name=>!portraitCache.has(name)).map(name=>[name,store.get(portraitKey(name),'')]).filter(([,data])=>isPortrait(data));if(legacy.length)await savePortraits(legacy);}catch{characterNotice='Не вдалося відкрити резервне сховище портретів. Старі локальні дані не видалено.';}}
let activeCharacter = Object.hasOwn(conversations.find(c=>c.id===activeConversationId)||{},'persona') ? conversations.find(c=>c.id===activeConversationId).persona : store.get('nova-active-character', null);
let musicTracks = store.get('nova-music-tracks', []);
let musicNotice = '';
let musicPrompt = '';
let voiceAutoSpeak = store.get('nova-voice-autospeak', true);
let voiceSendAfterRecognition = store.get('nova-voice-send-after-recognition', false);
let voiceListening = false;
let currentRecognition = null;
let voiceSpeechUnlocked = false;
// Microphone sessions always require a new explicit start after reload.
let voiceConversationMode = false;
let voiceNotice = '';
let voicePhase = 'idle';
let voiceSessionId = 0;
let voiceSpeechUtterance = null;
let voiceRestartTimer = null;
let voiceRequest=null;
let voiceRecognitionFailed = false;
let workFiles = [];
let workTaskDraft = '';
let workSearchDraft = '';
let workPipelineTopic='';
let workPipelineKind='docx';
let workPipelineSteps=[];
let workPreparedFile=null;
let workReports = [];
let workResultType = 'plan';
let workTruncated = false;
let workController = null;
let workPlan = '';
let workStatus = '';
let workBusy = false;
let workDirectory = null;
let workScopes = store.get('nova-work-scopes', { files:true, browser:false, apps:false });
if(!workScopes || typeof workScopes !== 'object') workScopes={files:true,browser:false,apps:false};
let workActionQueue = store.get('nova-work-action-queue', []);
if(!Array.isArray(workActionQueue)) workActionQueue=[];
let workDesktopApps = [];
let workPendingApp = '';
let workVoiceListening = false;

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const nativeVoice = () => Boolean(window.NovaVoice);
const voiceInputSupported = Boolean(SpeechRecognition || nativeVoice());
const voiceOutputSupported = Boolean(('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window) || nativeVoice());
function vexVoiceIndicator(message){
 if(hasPendingVex())return 'Звук готовий';
 if(voicePhase==='speaking'){
  const percent=String(message).match(/\((\d+)%\)/);
  if(percent)return 'Завантаження '+percent[1]+'%';
  return String(message).includes('VEX говорить')?'Говорить…':'Готую звук…';
 }
 return /голос для VEX/i.test(message)?'Перевір голос':'';
}
function setVoiceNotice(message) {
 voiceNotice=message;const status=$('#voice-status');if(status)status.textContent=message;
 const feedback=$('#nova-voice-feedback'),replay=$('#nova-vex-replay')||$('#voice-room-replay'),stop=$('#nova-vex-stop');
 if(feedback){feedback.textContent=vexVoiceIndicator(message);feedback.title=message;}
 if(replay)replay.hidden=!hasPendingVex();
 if(stop)stop.hidden=voicePhase!=='speaking'||hasPendingVex();
}
function voiceStartLabel(){return !voiceConversationMode?'🎙 Почати розмову':voicePhase==='thinking'||voicePhase==='speaking'?'🎙 Перебити':'🎙 Слухати';}
function setVoicePhase(phase){voicePhase=phase;const start=$('#voice-room-start');if(start)start.textContent=voiceStartLabel();const room=$('.nova-voice-room');if(room)room.dataset.voicePhase=phase;const label=$('#voice-phase-label');if(label)label.textContent=({idle:'Готова до розмови',listening:'Слухаю тебе',thinking:'NOVA думає',speaking:'NOVA говорить'})[phase]||'Готова до розмови';}
function unlockNOVAVoice(){
  if(characterIdentity(activeCharacter).name==='VEX'&&store.get('nova-vex-local-voice',false)===true)void unlockLocalVex();
  if(!voiceOutputSupported)return;
  try { window.speechSynthesis.resume(); voiceSpeechUnlocked=true; } catch(error){console.warn('NOVA speech unlock failed',error);}
}
function isVoiceScreen(){return active==='voice'||active==='chat';}
function scheduleNextVoiceTurn(sessionId){
  clearTimeout(voiceRestartTimer);
  if(!voiceConversationMode||sessionId!==voiceSessionId||chatBusy||voiceListening||currentRecognition||voicePhase!=='idle'||!isVoiceScreen())return;
  voiceRestartTimer=setTimeout(()=>{
    if(voiceConversationMode&&sessionId===voiceSessionId&&!chatBusy&&!voiceListening&&!currentRecognition&&voicePhase==='idle'&&isVoiceScreen())startVoiceInput();
  },250);
}
function voiceFriendlyText(text){
  return String(text || '')
    .replace(/ДІАГНОСТИКА:[\s\S]*$/i, '')
    .replace(/https?:\/\/\S+/g, ' посилання ')
    .replace(/\*\*|__|[#*]/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[•►▶]/g, ', ')
    .replace(/\s+/g, ' ').trim().slice(0, 2500);
}
function speakNOVA(text,speaker=characterIdentity(activeCharacter).name){
  const voiceProfile=speechParameters(characterIdentity({name:speaker}));
  if(!voiceOutputSupported&&!nativeVoice()&&!(speaker==='VEX'&&store.get('nova-vex-local-voice',false)===true&&localVexSupported())){setVoiceNotice('Голос NOVA недоступний у цьому браузері. Спробуй Chrome і перевір голосовий рушій Android.');return false;}
  if(!text)return false;
  const sessionId=voiceSessionId;
  const voices=availableCharacterVoices();
  const voice=chooseCharacterVoice(voices,speaker,store.get(characterVoiceKey(speaker),''),store.get('nova-uk-voice',''));
  if(speaker==='VEX'&&store.get('nova-vex-local-voice',false)===true){
    try{window.speechSynthesis?.cancel();window.NovaVoice?.stopSpeaking();}catch{}
    setVoicePhase('speaking');
    return playLocalVex(speechText(voiceFriendlyText(text)),{speed:vexSpeechSpeed(store.get('nova-vex-speech-speed',1.12)),status:message=>{if(sessionId===voiceSessionId)setVoiceNotice(message);},end:()=>{if(sessionId!==voiceSessionId)return;setVoicePhase('idle');setVoiceNotice('VEX завершив озвучення.');scheduleNextVoiceTurn(sessionId);},error:message=>{if(sessionId!==voiceSessionId)return;setVoicePhase('idle');setVoiceNotice('Локальний голос для VEX: '+message);}});
  }
  stopLocalVex();
  if(speaker==='VEX'&&!voice){setVoicePhase('idle');setVoiceNotice('Не знайдено чоловічий голос для VEX. Увімкни «Локальний голос Микита» в Інструменти → Голосові налаштування.');return false;}
  if(nativeVoice()){
    try{setVoicePhase('speaking');setVoiceNotice(speaker+' говорить…');const spoken=speechText(voiceFriendlyText(text));if(typeof window.NovaVoice.speakWithVoice==='function')window.NovaVoice.speakWithVoice(spoken,voice?.voiceURI||'',voiceProfile.rate,voiceProfile.pitch);else window.NovaVoice.speak(spoken);return true;}
    catch(error){setVoiceNotice('Помилка Android TTS: '+(error?.message||'невідомо'));return false;}
  }
  try {
    window.speechSynthesis.cancel();
    const utterance=new SpeechSynthesisUtterance(speechText(String(text).replace(/[`*_#]/g,' ')).slice(0,3500));
    voiceSpeechUtterance=utterance;
    utterance.lang='uk-UA';utterance.rate=voiceProfile.rate;utterance.pitch=voiceProfile.pitch;utterance.volume=1;
    if(voice)utterance.voice=voice;
    else if(voices.length){setVoiceNotice('Український голос не знайдено. Додай українську мову в налаштуваннях синтезу мовлення Android.');}
    const info=$('#nova-voice-info');if(info)info.textContent=voice?'Голос: '+voice.name+' ('+voice.lang+')':'Український голос не знайдено; запитано uk-UA у системного рушія.';
    utterance.onstart=()=>{if(sessionId!==voiceSessionId)return;setVoicePhase('speaking');setVoiceNotice('NOVA говорить…');};
    utterance.onend=()=>{
      if(voiceSpeechUtterance===utterance)voiceSpeechUtterance=null;
      if(sessionId!==voiceSessionId)return;
      setVoicePhase('idle');setVoiceNotice('NOVA слухатиме твою наступну фразу.');
      scheduleNextVoiceTurn(sessionId);
    };
    utterance.onerror=event=>{
      if(voiceSpeechUtterance===utterance)voiceSpeechUtterance=null;
      if(sessionId!==voiceSessionId||event.error==='canceled'||event.error==='interrupted')return;
      setVoicePhase('idle');setVoiceNotice('Не вдалося відтворити голос NOVA ('+(event.error||'помилка')+'). Перевір Android Text-to-Speech.');
    };
    setVoicePhase('speaking');setVoiceNotice('NOVA озвучує відповідь…');
    window.speechSynthesis.resume();
    window.speechSynthesis.speak(utterance);
    return true;
  }catch(error){setVoicePhase('idle');setVoiceNotice('Помилка голосу: '+(error?.message||'невідома'));return false;}
}
function interruptVoiceRequest(resume=false){
 if(!voiceRequest)return false;
 voiceRequest.interrupted=true;voiceRequest.resume=resume;voiceRequest.controller.abort();return true;
}
function startVoiceInput(){
  if(!voiceInputSupported&&!nativeVoice()){setVoiceNotice('Розпізнавання голосу недоступне у цьому Android WebView. Відкрий NOVA у Chrome.');return;}
  if(!isVoiceScreen())return;
  if(chatBusy){if(voiceConversationMode&&interruptVoiceRequest(true))setVoiceNotice('Зупиняю відповідь. Скоро слухатиму тебе.');return;}
  if(voiceListening||currentRecognition)return;
  if(voicePhase==='speaking'){
    voiceSessionId++;stopLocalVex();voiceSpeechUtterance=null;
    try{window.speechSynthesis?.cancel();window.NovaVoice?.stopSpeaking();}catch{}
    setVoicePhase('idle');
  }
  clearTimeout(voiceRestartTimer);
  const sessionId=voiceSessionId;
  if(nativeVoice()){
    currentRecognition={abort:()=>window.NovaVoice.stopListening()};
    voiceListening=true;setVoicePhase('listening');setVoiceNotice('NOVA слухає…');
    try{window.NovaVoice.listen();}catch(error){voiceListening=false;currentRecognition=null;setVoiceNotice('Помилка Android мікрофона: '+(error?.message||'невідомо'));}
    return;
  }
  let recognition;
  try{recognition=new SpeechRecognition();}catch(error){setVoiceNotice('Мікрофон недоступний: '+(error?.message||'помилка'));return;}
  currentRecognition=recognition;
  recognition.lang='uk-UA';recognition.interimResults=true;recognition.maxAlternatives=1;
  let transcript='';let finalTranscript='';let failed=false;
  recognition.onstart=()=>{if(sessionId!==voiceSessionId)return;voiceListening=true;setVoicePhase('listening');setVoiceNotice('NOVA слухає…');const b=$('#voice-input');if(b)b.disabled=true;};
  recognition.onresult=event=>{
    if(sessionId!==voiceSessionId)return;
    transcript=Array.from(event.results).map(r=>r[0]?.transcript||'').join(' ').trim();
    finalTranscript=Array.from(event.results).filter(r=>r.isFinal).map(r=>r[0]?.transcript||'').join(' ').trim()||finalTranscript;
    const input=$('#chat-input');if(input)input.value=transcript;
    setVoiceNotice(transcript?'Почула: '+transcript:'Говори…');
  };
  recognition.onerror=event=>{
    failed=true;
    if(sessionId!==voiceSessionId)return;
    const permission=event.error==='not-allowed'||event.error==='service-not-allowed';
    if(permission){voiceConversationMode=false;store.set('nova-voice-conversation-mode',false);}
    setVoiceNotice(permission?'Дозволь доступ до мікрофона в налаштуваннях Android.':'Помилка розпізнавання ('+event.error+'). Спробуй ще раз.');
  };
  recognition.onend=()=>{
    if(sessionId!==voiceSessionId||currentRecognition!==recognition)return;
    currentRecognition=null;
    voiceListening=false;const b=$('#voice-input');if(b)b.disabled=false;
    const text=(finalTranscript||transcript).trim();
    if(text&&!failed&&!chatBusy&&isVoiceScreen()&&(voiceConversationMode||voiceSendAfterRecognition)){
      setVoiceNotice('Почула: '+text+'. Надсилаю NOVA…');setVoicePhase('thinking');
      learnAdultVocabulary(text);messages.push({role:'user',text});persistChat();
      askNOVA(text);
    }else if(voiceConversationMode&&!failed){setVoicePhase('idle');setVoiceNotice('Слухаю далі…');scheduleNextVoiceTurn(sessionId);}
    else setVoicePhase('idle');
  };
  try{recognition.start();}catch(error){currentRecognition=null;voiceListening=false;setVoicePhase('idle');setVoiceNotice('Не вдалося ввімкнути мікрофон: '+(error?.message||'перевір дозволи'));}
}

window.addEventListener('nova-native-voice',event=>{
  const {type,value}=event.detail||{};
  if(type==='apps-ready'){loadDesktopApplications();return;}
  if(type==='recognition-result'&&workVoiceListening){workVoiceListening=false;applyWorkVoiceCommand(value);return;}
  if(type==='recognition-error'&&workVoiceListening){workVoiceListening=false;const notice=$('#work-voice-notice');if(notice)notice.textContent='Не вдалося розпізнати команду. Спробуй ще раз.';return;}
  if(type==='speech-start'&&voicePhase==='speaking'){setVoicePhase('speaking');setVoiceNotice('NOVA говорить…');}
  if(type==='speech-end'&&voicePhase==='speaking'){setVoicePhase('idle');if(voiceConversationMode)scheduleNextVoiceTurn(voiceSessionId);}
  if(type==='speech-error'&&voicePhase==='speaking'){setVoicePhase('idle');setVoiceNotice('Помилка озвучення Android: '+(value||'невідомо'));}
  if(type==='recognition-start'&&currentRecognition&&isVoiceScreen()){setVoicePhase('listening');setVoiceNotice('NOVA слухає…');}
  if(type==='recognition-result'){
    if(!currentRecognition||!isVoiceScreen())return;
    voiceListening=false;currentRecognition=null;
    const text=String(value||'').trim();
    if(text&&!chatBusy&&(voiceConversationMode||voiceSendAfterRecognition)){setVoiceNotice('Почула: '+text+'. Надсилаю NOVA…');setVoicePhase('thinking');learnAdultVocabulary(text);messages.push({role:'user',text});persistChat();askNOVA(text);}
    else {setVoicePhase('idle');if(voiceConversationMode){setVoiceNotice('Не розпізнано слова. Слухаю ще раз…');scheduleNextVoiceTurn(voiceSessionId);}else{const input=$('#chat-input');if(input)input.value=text;setVoiceNotice(text?'Розпізнано: '+text:'Не вдалося розпізнати слова.');}}
  }
  if(type==='recognition-error'){if(!currentRecognition)return;voiceListening=false;currentRecognition=null;setVoicePhase('idle');const code=Number(value);if(voiceConversationMode&&(code===6||code===7||code===8)){setVoiceNotice('Не почула фразу. Слухаю ще раз…');scheduleNextVoiceTurn(voiceSessionId);}else setVoiceNotice('Мікрофон Android: '+(value||'помилка')+'. Перевір дозволи та натисни «Почати».');}
});

const audioStore = (() => {
  const open = () => new Promise((resolve, reject) => { const request=indexedDB.open('nova-audio',1); request.onupgradeneeded=()=>request.result.createObjectStore('tracks'); request.onsuccess=()=>resolve(request.result); request.onerror=()=>reject(request.error); });
  const run = async (mode, id, value) => { const db=await open(); return new Promise((resolve,reject)=>{const tx=db.transaction('tracks',mode); const request=mode==='readwrite' ? (value ? tx.objectStore('tracks').put(value,id) : tx.objectStore('tracks').delete(id)) : tx.objectStore('tracks').get(id); request.onsuccess=()=>resolve(request.result); request.onerror=()=>reject(request.error);}); };
  return {get:id=>run('readonly',id), put:(id,blob)=>run('readwrite',id,blob), remove:id=>run('readwrite',id)};
})();
async function hydrateMusicTracks(){ for(const track of musicTracks){try{const blob=await audioStore.get(track.id);if(blob)track.url=URL.createObjectURL(blob);}catch(error){console.warn('NOVA audio restore failed',error);} } render(); }
function audioDuration(file){ return new Promise((resolve,reject)=>{const audio=document.createElement('audio');const url=URL.createObjectURL(file);audio.preload='metadata';audio.onloadedmetadata=()=>{URL.revokeObjectURL(url);resolve(Math.round(audio.duration));};audio.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('Браузер не зміг прочитати аудіофайл.'));};audio.src=url;});}
function formatDuration(seconds){const m=Math.floor((seconds||0)/60),s=(seconds||0)%60;return `${m}:${String(s).padStart(2,'0')}`;}
function isSupportedAudio(file){return Boolean(file?.type?.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|flac|aac|webm)$/i.test(file?.name||''));}

function esc(t) { return String(t ?? '').replace(/[&<>"']/g, ch => { switch (ch) { case '&': return '&amp;'; case '<': return '&lt;'; case '>': return '&gt;'; case '"': return '&quot;'; case "'": return '&#39;'; default: return ch; } }); }
function chatTitle(chat) { const first=chat.messages?.find(message=>message.role==='user')?.text || chat.title || 'Нова розмова'; return first.replace(/\s+/g,' ').slice(0,42); }
function learnAdultVocabulary(text) {
  if (!adult || !adultTone || !adultLearning) return;
  const words = String(text || '').toLocaleLowerCase('uk-UA').match(/[\p{L}\p{N}'’-]{3,}/gu) || [];
  const ignored = new Set(['це','так','але','для','про','або','мене','тобі','тому','щоб','коли','якщо','дуже','треба','можна','буде','після','також','тільки','будь','please']);
  adultVocabulary = [...new Set([...adultVocabulary, ...words.filter(word => !ignored.has(word))])].slice(-30);
  store.set('nova-adult-vocabulary', adultVocabulary);
}
function persistChat() { const chat=conversations.find(item=>item.id===activeConversationId); if(chat){ chat.messages=messages; chat.persona=activeCharacter; chat.title=chatTitle(chat); chat.updatedAt=Date.now(); } conversations.sort((a,b)=>b.updatedAt-a.updatedAt); store.set('nova-conversations',conversations); store.set('nova-active-conversation',activeConversationId); store.set('nova-messages',messages); }
function newChat() { if(chatBusy)return; if(voiceConversationMode||voiceListening||voicePhase==='speaking')stopVoiceRoom(); pendingAttachment=null; researchNext=false; const id=globalThis.crypto?.randomUUID?.() || `nova-${Date.now()}`; const chat={id,title:'Нова розмова',messages:[characterWelcome(activeCharacter)],persona:activeCharacter,updatedAt:Date.now()}; conversations.unshift(chat); activeConversationId=id; messages=chat.messages; active='chat'; persistChat(); render(); }
function openChat(id) { if(chatBusy)return; if(voiceConversationMode||voiceListening||voicePhase==='speaking')stopVoiceRoom(); pendingAttachment=null; researchNext=false; const chat=conversations.find(item=>item.id===id); if(!chat)return; activeConversationId=id; messages=chat.messages; activeCharacter=chat.persona||null; store.set('nova-active-character',activeCharacter); active='chat'; store.set('nova-active-conversation',id); render(); }
function deleteChat(id) { if(chatBusy)return; if(voiceConversationMode||voiceListening||voicePhase==='speaking')stopVoiceRoom(); pendingAttachment=null; researchNext=false; conversations=conversations.filter(chat=>chat.id!==id); if(!conversations.length){ const replacement={id:`nova-${Date.now()}`,title:'Нова розмова',messages:[{...welcomeMessage}],updatedAt:Date.now()}; conversations=[replacement]; } if(id===activeConversationId){ activeConversationId=conversations[0].id; messages=conversations[0].messages; activeCharacter=conversations[0].persona||null; store.set('nova-active-character',activeCharacter); } persistChat(); render(); }
function icon(n) { return ({home:'⌂',chat:'◈',image:'◇',music:'♫',characters:'♙',library:'▣',adult:'18+',work:'⚙'})[n]; }
function navItem(id, label) { return `<button class="nav-item ${active===id?'active':''}" data-go="${id}"><span>${icon(id)}</span><small>${label}</small></button>`; }
function novaHomeIcon(name){const paths={copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',chat:'<path d="M21 11.5a8.4 8.4 0 0 1-9 8.5 10 10 0 0 1-3.8-.7L3 22l1.6-5.2A8.1 8.1 0 0 1 3 11.5 9 9 0 0 1 12 3a9 9 0 0 1 9 8.5Z"/><path d="M8 12h.01M12 12h.01M16 12h.01" stroke-width="3"/>',image:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m3 17 6-6 4 4 3-3 5 5v2H3Z" fill="currentColor" fill-opacity=".6"/><circle cx="16" cy="8" r="1" fill="currentColor"/>',characters:'<path d="M17 22c-2-2-3-4-3-6 2-1 3-3 3-6 0-5-3-8-7-8S4 5 4 9l-2 3 3 1v3c0 1 1 2 3 2h2v4" fill="currentColor" fill-opacity=".34"/><path d="M11 2c7-1 10 3 10 8 0 4-2 7-1 12M7 9h1"/>',library:'<path d="m12 3 10 5-10 5L2 8l10-5ZM2 12l10 5 10-5M2 16l10 5 10-5"/>',work:'<rect x="2" y="7" width="20" height="14" rx="3"/><path d="M8 7V4h8v3M2 13h20M10 12v3h4v-3"/>',home:'<path d="m2 11 10-8 10 8M5 10v11h5v-7h4v7h5V10"/>',modes:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M9 2h6l.7 3 2.6 1.5 3-.8 2.5 4.3-2.3 2.2v2l2.3 2.2-2.5 4.3-3-.8-2.6 1.5-.7 3H9l-.7-3-2.6-1.5-3 .8L.2 16.4l2.3-2.2v-2L.2 10l2.5-4.3 3 .8L8.3 5Z" transform="translate(1 1) scale(.92)"/>',profile:'<circle cx="12" cy="8" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',bell:'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"/>',send:'<path d="m3 3 19 9-19 9 4-9-4-9Zm4 9h15"/>'};return name==='adult'?'<span class="nova-age-icon">18+</span>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name]||paths.chat)+'</svg>';}
function novaPortrait(){return storedPortrait('NOVA')||import.meta.env.BASE_URL+'nova-realistic-hero.jpg';}
function hero() {
  return `<header class="nova-home-header">
    <button id="nova-home-profile" aria-label="Профіль">${novaHomeIcon('profile')}</button>
    <div class="nova-home-brand">
      <img src="${crimsonLogo}" alt="NOVA AI" width="702" height="107">
      <small>ТВІЙ ПЕРСОНАЛЬНИЙ AI-ПОМІЧНИК</small>
    </div>
    <button id="nova-home-notices" aria-label="Сповіщення">${novaHomeIcon('bell')}</button>
  </header>
  <section class="nova-home-portrait">
    <img src="${crimsonHeroine}" alt="Героїня NOVA на тлі кривавого місяця">
    <div class="nova-portrait-shade"></div>
    <button id="nova-home-portrait-picker" type="button" aria-label="Налаштування портрета NOVA" title="Налаштування портрета NOVA"></button>
  </section>`;
}
function homeCard(id, title, subtitle){return `<button class="nova-assistant-tile" data-go="${id}"><span class="nova-tile-icon">${novaHomeIcon(id)}</span><span class="nova-tile-copy"><b>${title}</b><small>${subtitle}</small></span><span class="nova-tile-arrow" aria-hidden="true">›</span></button>`;}
function home(){return `<section class="screen home-screen nova-assistant-home">${hero()}<section class="nova-ask-panel"><div class="nova-ask-heading"><img src="${crimsonSigil}" alt="" width="92" height="88"><div><h1>Чим тобі допомогти?</h1><p>Я NOVA, твій персональний AI-помічник.<br>Питай, створюй, плануй, досліджуй.</p></div></div><form id="nova-home-ask"><span>${novaHomeIcon('chat')}</span><input id="nova-home-input" maxlength="4000" autocomplete="off" placeholder="Напиши запит…" aria-label="Напиши запит" required><button type="submit" aria-label="Надіслати" ${chatBusy?'disabled':''}>${novaHomeIcon('send')}</button></form></section><div class="nova-assistant-grid">${homeCard('chat','AI Чат','Спілкуйся з NOVA на будь-які теми')}${homeCard('image','Студія зображень','Створюй зображення з AI')}${homeCard('characters','Персонажі','Різні AI-персонажі')}${homeCard('library','Моя бібліотека','Збережені матеріали')}${homeCard('adult','Режим 18+','Дорослий тон і налаштування')}${homeCard('work','Робочий режим','Ідеї, тексти, аналіз, плани')}</div></section>`;}
function stopVoiceRoom(){interruptVoiceRequest(false);voiceSessionId++;stopLocalVex();try{window.NovaVoice?.stopListening();window.NovaVoice?.stopSpeaking();}catch{}clearTimeout(voiceRestartTimer);setVoicePhase('idle');voiceConversationMode=false;store.set('nova-voice-conversation-mode',false);try{currentRecognition?.abort();}catch{}currentRecognition=null;voiceListening=false;voiceSpeechUtterance=null;window.speechSynthesis?.cancel();setVoiceNotice('Розмову завершено.');}
function voiceRoom(){const latest=messages.slice(-6),speaker=characterIdentity(activeCharacter).name;return `<section class="screen nova-voice-room" data-voice-phase="${voicePhase}"><button class="voice-back" id="voice-back">← Повернутися до чату</button><div class="voice-room-hero"><img src="${esc(characterPhoto(speaker)||novaPortrait())}" alt="${esc(speaker)}"/><div class="voice-room-shade"></div><div class="voice-room-title"><span>LIVE · ${esc(speaker)}</span><h2>Голосова розмова</h2><p id="voice-status">${esc(voiceNotice||'Натисни «Почати розмову»')}</p></div></div><div class="voice-visualizer" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div><p class="voice-phase-label" id="voice-phase-label">${({idle:"Готова до розмови",listening:"Слухаю тебе",thinking:"NOVA думає",speaking:"NOVA говорить"})[voicePhase]}</p><div class="voice-room-actions"><button id="voice-room-start">${voiceStartLabel()}</button><button id="voice-room-stop">■ Завершити</button><button id="voice-room-test" type="button">🔊 Перевірити голос</button><button id="voice-room-replay" type="button" ${hasPendingVex()?'':'hidden'}>▶ Відтворити готовий звук</button></div><div class="voice-room-transcript" aria-live="polite">${latest.map(m=>`<p><b>${m.role==='nova'?esc(messageIdentity(m).name):'Ти'}:</b> ${esc(m.text)}</p>`).join('')}</div>${!voiceInputSupported&&!nativeVoice()?'<p class="voice-room-help">Розпізнавання голосу недоступне у цьому Android WebView. Спробуй Chrome.</p>':''}</section>`;}
function speechReplyControls() {
  const options = messages.map((message, index) => {
    if (message.role !== 'nova' || message.failed) return '';
    const text = message.text.replace(/\s+/g, ' ').trim();
    const label = text.length > 72 ? text.slice(0, 72) + '…' : text;
    return `<option value="${index}">${esc(label)}</option>`;
  }).reverse().join('');
  if (!options) return '';
  return `<div class="nova-voice-selection">
    <label>Відповідь для озвучення <select id="nova-speech-reply">${options}</select></label>
    <button type="button" class="secondary" id="nova-speak-reply">🔊 Озвучити</button>
  </div>`;
}
function chat() { const onlyWelcome=messages.length===1&&messages[0].role==='nova'; const voiceState=voiceNotice || (voiceInputSupported?'Натисни мікрофон і скажи повідомлення.':'Голосове введення не підтримується цим браузером.'); return `<section class="screen chat-screen nova-refined-chat"><header class="chat-topbar"><button class="nova-chat-head-button" id="nova-chat-history-toggle" aria-label="Історія розмов" aria-expanded="false">${novaHomeIcon('modes')}</button>${activeCharacter?characterAvatar(characterIdentity(activeCharacter),true):'<img class="nova-chat-portrait'+bundledPortraitClass('NOVA',characterPhoto('NOVA'))+'" src="'+esc(characterPhoto('NOVA'))+'" alt="NOVA"/>'}<div class="nova-chat-title"><h2>${esc(activeCharacter?characterIdentity(activeCharacter).name:'NOVA AI')}</h2><span>${chatBusy?'Готує відповідь…':'Персональна помічниця'}</span></div><button class="nova-chat-head-button" id="nova-chat-new" aria-label="Нова розмова" ${chatBusy?'disabled':''}>＋</button></header><div id="nova-chat-history" class="nova-chat-history" hidden><b>Історія: ${esc(characterChatKey(activeCharacter))}</b>${characterChats(conversations,activeCharacter).map(item=>`<div class="nova-chat-history-row"><button data-open-chat="${esc(item.id)}" ${chatBusy?'disabled':''}>${esc(chatTitle(item))}</button><button data-delete-chat="${esc(item.id)}" aria-label="Видалити розмову" ${chatBusy?'disabled':''}>×</button></div>`).join('')}<button class="secondary" id="clear-chat" ${chatBusy?'disabled':''}>Очистити поточну розмову</button></div>${activeCharacter?`<div class="active-persona">✧ ${esc(activeCharacter.name)} ${characterIdentity(activeCharacter).name==='VEX'?'<div class="nova-inline-voice"><span id="nova-voice-feedback" role="status" title="'+esc(voiceNotice)+'">'+esc(vexVoiceIndicator(voiceNotice))+'</span><button type="button" id="nova-vex-replay" aria-label="Відтворити готовий звук" title="Відтворити готовий звук" '+(hasPendingVex()?'':'hidden')+'>▶</button><button type="button" id="nova-vex-stop" aria-label="Зупинити озвучення" title="Зупинити озвучення" '+(voicePhase==='speaking'&&!hasPendingVex()?'':'hidden')+'>■</button></div>':''}<button id="clear-persona">×</button></div>`:''}<div class="nova-message-stage"><div class="nova-chat-wallpaper" aria-hidden="true"></div><div class="messages">${messages.map((m,index)=>`<article class="message ${m.role}"><div class="message-avatar">${m.role==='user'?'Ти':characterAvatar(messageIdentity(m))}</div><div class="message-body"><b class="nova-message-author">${m.role==='user'?'Ти':esc(messageIdentity(m).name)}</b><div class="nova-answer-content">${m.role==='nova'?renderAnswerMarkdown(m.text):'<p>'+esc(m.text)+'</p>'}</div>${renderResearchSources(m.sources)}${m.autoMemorySaved?'<div class="nova-truncated-note">✓ Збережено в особистій пам’яті</div>':''}${m.nameCandidate&&m.role==='nova'&&!m.nameDecision&&index===messages.length-1?'<div class="nova-truncated-note">Запам’ятати ім’я: '+esc(m.nameCandidate)+'?<br><button type="button" data-save-name="'+index+'">Запам’ятати</button> <button type="button" data-dismiss-name="'+index+'">Не зараз</button></div>':''}${m.usedTool&&TOOL_LABELS[m.usedTool]?'<small class="nova-used-tool">Інструмент: '+esc(TOOL_LABELS[m.usedTool])+'</small>':''}${m.truncated?'<div class="nova-truncated-note">Відповідь досягла ліміту. <button type="button" data-continue-answer="'+index+'">Продовжити</button></div>':''}${m.role==='nova'&&m.text!==welcomeMessage.text?'<button class="copy-answer" type="button" data-copy-answer="'+esc(m.text)+'" aria-label="Копіювати відповідь" title="Копіювати відповідь">'+novaHomeIcon('copy')+'</button><span class="nova-copy-status" role="status"></span>'+(!chatBusy&&!m.failed&&!m.truncated?'<details class="nova-export-answer"><summary>'+(m.suggestedExport&&TOOL_LABELS[m.suggestedExport]?'Зберегти: '+esc(TOOL_LABELS[m.suggestedExport]):'Зберегти файл')+'</summary><button type="button" data-export-index="'+index+'" data-export-kind="docx">Word (.docx)</button><button type="button" data-export-index="'+index+'" data-export-kind="xlsx">Excel (.xlsx)</button><button type="button" data-export-index="'+index+'" data-export-kind="pdf">PDF (.pdf)</button><small role="status"></small></details>':''):''}</div></article>`).join('')}${onlyWelcome?`<div class="prompt-grid"><button data-suggestion="Допоможи написати сильний промпт для Image Studio">✦ Створити образ</button><button data-suggestion="Допоможи мені розібратися із завданням">✦ Допоможи із завданням</button><button data-suggestion="Допоможи з ідеєю для мого проєкту">◈ Обміркувати ідею</button></div>`:''}</div></div><dialog class="nova-chat-toolbox nova-chat-settings-dialog" id="nova-chat-toolbox" aria-labelledby="nova-chat-settings-title"><div class="nova-theme-head"><h2 id="nova-chat-settings-title">Налаштування чату</h2><button type="button" id="nova-close-chat-settings" aria-label="Закрити налаштування">×</button></div><h3 class="nova-tools-heading">Інструменти</h3><div class="nova-chat-tools"><button type="button" class="secondary" id="nova-open-chat-theme">✦ Тема чату</button><label class="secondary nova-attach-action">＋ Фото / файл<input type="file" id="nova-chat-file" accept=".pdf,.docx,.txt,.md,.csv,.json,.log,.js,.py,.html,.css,.xml,.yaml,.yml,image/jpeg,image/png,image/webp" ${chatBusy?'disabled':''} hidden></label><label class="nova-research-toggle"><input type="checkbox" id="nova-research" ${researchNext?'checked':''} ${chatBusy?'disabled':''}> Пошук в інтернеті</label><label class="nova-research-toggle"><input type="checkbox" id="nova-auto-research" ${autoResearchEnabled?'checked':''} ${chatBusy?'disabled':''}> Автоматичний пошук актуальних новин</label><small>Надсилається лише поточний запит до відкритих індексів. Для новин: «Новини: тема», для науки: «Наукові статті: тема», для коду: «GitHub: тема».</small><span id="nova-chat-attachment" role="status"></span><img id="nova-chat-photo-preview" class="nova-chat-photo-preview" alt="Прикріплене фото" hidden><button type="button" id="nova-remove-attachment" class="secondary">Прибрати файл</button></div><details class="nova-chat-voice-settings"><summary>Голосові налаштування</summary><div class="voice-bar"><button type="button" id="voice-input" ${voiceInputSupported?'':'disabled'} aria-label="Сказати повідомлення">🎙</button><span id="voice-status">${esc(voiceState)}</span><button type="button" id="voice-test" ${voiceOutputSupported?'':'disabled'} aria-label="Перевірити голос NOVA">🔊</button><label><input id="voice-autospeak" type="checkbox" ${voiceAutoSpeak?'checked':''} ${voiceOutputSupported?'':'disabled'}> Озвучувати NOVA</label><label><input id="voice-send-after-recognition" type="checkbox" ${voiceSendAfterRecognition?'checked':''} ${voiceInputSupported?'':'disabled'}> Надсилати голосом</label><button type="button" id="voice-conversation" class="voice-conversation-toggle" ${voiceInputSupported&&voiceOutputSupported?'':'disabled'} aria-pressed="${voiceConversationMode}">${voiceConversationMode?'■ Завершити діалог':'☎ Голосовий діалог'}</button></div>${speechReplyControls()}<div class="nova-voice-selection"><label>Голос ${esc(characterIdentity(activeCharacter).name)}<select id="nova-uk-voice"></select></label><p id="nova-voice-info" role="status"></p>${characterIdentity(activeCharacter).name==='VEX'?'<label><input type="checkbox" id="nova-vex-local-voice"> Локальний голос Микита (без платних API)</label><label>Швидкість мовлення <select id="nova-vex-speed"><option value="0.9">Повільна (0,9×)</option><option value="1">Звичайна (1×)</option><option value="1.12">Трохи швидша (1,12×)</option><option value="1.25">Швидка (1,25×)</option></select></label><small>Перше озвучення завантажить модель (~77 МБ) та рушій ONNX. Синтез на пристрої може бути повільним; потрібен сучасний браузер. Українські фрази підтримуються, інші символи можуть пропускатися.</small><a class="secondary nova-voice-install" href="https://play.google.com/store/apps/details?id=com.github.olga_yakovleva.rhvoice.android" target="_blank" rel="noopener noreferrer">Встановити український голос RHVoice</a><small>У RHVoice завантаж голос Анатоль, обери RHVoice в системних налаштуваннях синтезу мовлення та перезапусти NOVA.</small>':''}<button class="secondary" type="button" id="nova-name-voice-test">Перевірити вимову імені</button></div></details><div id="nova-chat-memory-slot"></div><button type="button" class="secondary" id="nova-done-chat-settings">Готово</button></dialog><div class="nova-chat-dock"><p id="nova-tool-indicator" class="nova-chat-pending" role="status" ${pendingAttachment||researchNext?'':'hidden'}>${pendingAttachment?esc('Вкладення: '+pendingAttachment.name):researchNext?'Інтернет-пошук увімкнено':''}</p><form class="composer" id="chat-form"><button type="button" id="chat-voice-mode" class="chat-voice-mode" aria-label="Голосова розмова"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg></button><textarea id="chat-input" rows="1" maxlength="4000" ${chatBusy?'disabled':''} placeholder="Напиши ${esc(characterIdentity(activeCharacter).name)}…" autocomplete="off"></textarea><button class="nova-chat-send" ${chatBusy?'disabled':''} aria-label="Надіслати">${chatBusy?'…':novaHomeIcon('send')}</button></form><p class="composer-note">NOVA може помилятися. Перевіряй важливе.</p></div></section>`; }
function imageEditTools(){
 const preset=IMAGE_EDIT_PRESETS.find(x=>x.id===studioEditPreset);
 return `<div class="nova-photo-tools"><b>AI-редактор фото</b><div class="nova-photo-tool-grid">${IMAGE_EDIT_PRESETS.map(x=>`<button type="button" data-photo-tool="${x.id}" aria-pressed="${x.id===studioEditPreset}" class="${x.id===studioEditPreset?'selected':''}" ${imageBusy?'disabled':''}>${esc(x.label)}</button>`).join('')}</div>${preset?`<label>Потрібна зміна<textarea id="photo-tool-details" maxlength="1000" placeholder="${esc(preset.placeholder)}" ${imageBusy?'disabled':''}>${esc(studioEditDetails)}</textarea></label><button type="button" class="secondary" id="apply-photo-tool" ${imageBusy?'disabled':''}>Підготувати опис редагування</button>`:''}<small>Інструменти готують опис для AI. Перевір його перед генерацією; модель може змінити й інші деталі. Оригінал не перезаписується.</small></div>`;
}
function promptToolsPanel(){
 return `<details class="nova-prompt-tools" id="studio-prompt-tools"><summary>✦ Розумний промпт та шаблони</summary><div class="nova-prompt-grid">${PROMPT_PRESETS.map(p=>`<button type="button" class="secondary" data-prompt-preset="${p.id}" ${imageBusy?'disabled':''}>${esc(p.label)}</button>`).join('')}</div><div class="nova-prompt-grid"><button type="button" class="secondary" id="enhance-image-prompt" ${imageBusy?'disabled':''}>✦ Покращити опис</button><button type="button" class="secondary" id="undo-image-prompt" ${imageBusy||!promptUndo||promptUndo.after!==imagePrompt?'disabled':''}>↶ Скасувати</button></div><small>Локальні шаблони, без AI-запиту. Перевір опис перед генерацією.</small><p id="prompt-tool-status" role="status"></p><button type="button" class="secondary" id="translate-image-prompt" ${imageBusy||translationBusy?'disabled':''}>${translationBusy?'Перекладаю…':'Перекласти англійською'}</button><small>Переклад через Cloudflare AI витрачає частину його безкоштовної квоти. Надсилається лише опис, не фото. Не вводь приватні дані.</small><div id="translation-preview">${translationPreview&&translationPreview.original===imagePrompt?`<label>Англійський опис<textarea id="translated-prompt" maxlength="1800">${esc(translationPreview.text)}</textarea></label><button type="button" class="secondary" id="apply-translated-prompt">Використати переклад</button><button type="button" class="secondary" id="discard-translated-prompt">Залишити оригінал</button>`:''}</div><p id="translation-notice" role="status">${esc(translationNotice)}</p></details>`;
}
function imageVariationPanel(){
 if(!imageResultPrompt||imageResultOwner!=='image')return '';
 return `<details class="nova-prompt-tools"><summary>✦ Варіації зображення</summary><div class="nova-prompt-grid">${VARIATION_PRESETS.map(p=>`<button type="button" class="secondary" data-image-variation="${p.id}" ${imageBusy||imageEditPreparing?'disabled':''}>${esc(p.label)}</button>`).join('')}</div><small>Готує опис попередньої генерації. Перевір промпт і вибраний генератор перед окремим запуском. Це не гарантує схожість обличчя. Для редагування самого фото використовуй «Редагувати це зображення».</small></details>`;
}
function providerStatusPanel(){
 return `<details class="nova-prompt-tools" id="studio-provider-status"><summary>Стан генераторів</summary><div class="nova-provider-status-list">${PROVIDERS.map(([id,name])=>{const record=providerStates[id];return `<div class="nova-provider-status-row"><b>${name}</b><span data-state="${record?.state||'unknown'}">${providerLabel(record?.state)}</span>${record?`<small>${esc(new Date(record.at).toLocaleTimeString('uk-UA'))}</small>`:''}</div>`;}).join('')}</div><button type="button" class="secondary" id="check-image-providers" ${imageBusy||providerCheckBusy?'disabled':''}>${providerCheckBusy?'Перевіряю…':'Перевірити підключення'}</button><small>Статус стосується останньої перевірки або запиту, не гарантує наступну генерацію. Перевірка не створює зображення і не запускає вхід Puter.</small></details>`;
}
async function checkImageProviders(){
 if(providerCheckBusy||imageBusy)return;
 providerCheckBusy=true;const panel=$('#studio-provider-status');if(panel)panel.open=true;
 const btn=$('#check-image-providers');if(btn)btn.disabled=true;
 async function check(id,fn){const c=new AbortController();const timer=setTimeout(()=>c.abort(),8000);try{setProviderState(id,await fn(c.signal));}catch{setProviderState(id,'error');}finally{clearTimeout(timer);}}
 try{await Promise.all([
 check('cloudflare',async signal=>{const res=await fetch(import.meta.env.BASE_URL+'api/health',{cache:'no-store',signal});if(!res.ok)throw Error('Health');const data=await res.json();return data.api==='online'?(data.ai===true?'configured':'unconfigured'):'error';}),
 check('horde',async signal=>{const res=await fetch('https://aihorde.net/api/v2/status/heartbeat',{signal,credentials:'omit',cache:'no-store'});if(!res.ok)throw Error('Horde');return 'online';}),
 check('puter',async signal=>{const sdk=window.puter;if(!sdk?.auth?.isSignedIn?.())return 'signin';let cancel;try{const usage=await Promise.race([sdk.auth.getMonthlyUsage(),new Promise((_,reject)=>{cancel=()=>reject(Error('Timeout'));signal.addEventListener('abort',cancel,{once:true});})]);return puterBalanceState(usage);}finally{if(cancel)signal.removeEventListener('abort',cancel);}})
 ]);}finally{providerCheckBusy=false;if(active==='image'){render();const p=$('#studio-provider-status');if(p)p.open=true;}}
}
function hordeSettingsPanel(){
 return `<div class="nova-prompt-tools nova-horde-settings"><b>Налаштування AI Horde</b><label>Режим якості<select id="horde-quality" ${imageBusy?'disabled':''}>${HORDE_QUALITY.map(([id,label])=>`<option value="${id}" ${hordeQuality===id?'selected':''}>${label}</option>`).join('')}</select></label><label>Модель<select id="horde-model" ${imageBusy||hordeModelsBusy?'disabled':''}><option value="">Автоматичний вибір</option>${hordeModel&&!hordeModels.some(m=>m.name===hordeModel)?`<option value="${esc(hordeModel)}" selected>${esc(hordeModel)} · збережена (не перевірено)</option>`:''}${hordeModels.map(m=>`<option value="${esc(m.name)}" ${m.name===hordeModel?'selected':''}>${m.recommended?'★ ':''}${esc(m.name)} · ${m.count} вик.</option>`).join('')}</select></label><label>Підгонка пропорцій<select id="horde-fit" ${imageBusy?'disabled':''}><option value="cover" ${hordeFit==='cover'?'selected':''}>Без смуг · легке обрізання</option><option value="contain" ${hordeFit==='contain'?'selected':''}>Увесь кадр · можливі поля</option></select></label><button type="button" class="secondary" id="refresh-horde-models" ${imageBusy||hordeModelsBusy?'disabled':''}>${hordeModelsBusy?'Завантажую…':'Оновити список моделей'}</button><small role="status">${esc(hordeModelsNotice||'Список популярних моделей із доступними виконавцями. Вища якість може збільшити чергу; сервер може знизити параметри безкоштовного запиту.')}</small></div>`;
}
async function refreshHordeModels(){
 if(hordeModelsBusy||imageBusy)return;
 hordeModelsBusy=true;hordeModelsNotice='';render();
 try{const models=await listHordeModels();hordeModels=models;if(!models.some(m=>m.name===hordeModel)){hordeModel='';saveHordeSettings();}hordeModelsNotice=models.length?'Знайдено моделей: '+models.length+'. Доступність може змінитися.':'Підбірка моделей порожня. Доступний автоматичний вибір.';}
 catch(error){hordeModelsNotice=error.message||'Не вдалося оновити моделі.';}
 finally{hordeModelsBusy=false;if(active==='image')render();}
}
function imageStudio() { return `<section class="screen nova-image-studio"><div class="page-head"><h2>Image Studio</h2><p>Створи зображення за описом або фото.</p></div><div class="studio-card image-card"><label>Твій промпт<textarea id="image-prompt" maxlength="1800" placeholder="Наприклад: перетвори фото на готичний неоновий портрет...">${esc(imagePrompt)}</textarea></label>${promptToolsPanel()}<label>Генератор<select id="studio-provider" ${imageBusy?'disabled':''}><option value="cloudflare" ${studioProvider==='cloudflare'?'selected':''}>Cloudflare · основний (квота)</option><option value="puter" ${studioProvider==='puter'?'selected':''}>Puter / GPT Image · за вибором</option><option value="horde" ${studioProvider==='horde'?'selected':''}>AI Horde · безкоштовна черга</option></select></label>${providerStatusPanel()}${studioProvider==='cloudflare'?`<label>Режим Cloudflare<select id="studio-cloud-mode" ${imageBusy?'disabled':''}><option value="economy" ${studioCloudMode==='economy'?'selected':''}>Економний · FLUX Schnell</option><option value="professional" ${studioCloudMode==='professional'?'selected':''}>Професійні обкладинки · Leonardo (більше квоти)</option></select></label><small class="notice">Економний режим не запускає додатковий AI-планувальник. Для редагування фото використовується окрема модель.</small>`:''}${studioProvider==='horde'?'<p class="notice">AI Horde: анонімна черга, лише звичайні зображення за текстом. Опис передається мережі добровольців. Анонімні результати можуть потрапляти до набору даних LAION. Не вводь приватні дані. Фото-референси не підтримуються.</p>'+hordeSettingsPanel():''}<label>Пропорції зображення<select id="studio-ratio" ${imageBusy?'disabled':''}>${[['auto','Автоматично за описом'],['1:1','1:1 · квадрат'],['9:16','9:16 · вертикальне'],['16:9','16:9 · горизонтальне']].map(([value,label])=>`<option value="${value}" ${studioRatio===value?'selected':''}>${label}</option>`).join('')}</select></label><label>Роздільна здатність файлу<select id="studio-resolution" ${imageBusy?'disabled':''}>${[['auto','Автоматична'],['hd','HD · 1280 px'],['fhd','Full HD · 1920 px'],['qhd','2K / QHD · 2560 px']].map(([value,label])=>`<option value="${value}" ${studioResolution===value?'selected':''}>${label}</option>`).join('')}</select></label><label>Художній стиль<select id="studio-style" ${imageBusy?'disabled':''}>${[['auto','За описом'],['photo','Фотореалізм'],['gothic','Готика'],['cyberpunk','Кіберпанк'],['fantasy','Фентезі'],['anime','Аніме'],['render3d','3D']].map(([value,label])=>`<option value="${value}" ${studioArtStyle===value?'selected':''}>${label}</option>`).join('')}</select></label><label class="identity-toggle"><input type="checkbox" id="studio-high-quality" ${studioHighQuality?'checked':''} ${imageBusy||studioProvider!=='puter'?'disabled':''}> Підвищена AI-якість (Puter, більше квоти)</label><p class="notice">Розмір файлу може бути досягнутий масштабуванням, а не додатковою AI-деталізацією.</p><label class="image-picker">✎ Локально редагувати фото з телефону<input id="local-photo-file" type="file" accept="image/jpeg,image/png,image/webp" hidden></label><label class="image-picker">▧ Додати фото (необов’язково)<input id="image-reference-file" type="file" accept="image/jpeg,image/png,image/webp" hidden></label>${imageReference?`<div class="reference-preview"><img src="${imageReference}" alt="Твоє фото-референс"/><div><b>${esc(imageReferenceName)}</b><small>Фото надсилається вибраному генератору лише після підтвердження.</small></div><button class="icon-button" id="clear-image-reference" aria-label="Прибрати фото">×</button></div><div class="identity-controls"><b>Людина на фото</b><div class="chips"><button type="button" data-presentation="feminine" class="${imagePresentation==='feminine'?'selected':''}">Жіночий образ</button><button type="button" data-presentation="masculine" class="${imagePresentation==='masculine'?'selected':''}">Чоловічий образ</button><button type="button" data-presentation="unspecified" class="${imagePresentation==='unspecified'?'selected':''}">Не вказувати</button></div><label class="identity-toggle"><input id="preserve-face" type="checkbox" ${preserveFace?'checked':''}> Зберігати ключові риси обличчя</label><small>Це вибір користувача, не автоматичне визначення за фото. Генеративна модель може трохи змінити риси.</small></div>${imageEditTools()}`:`<p class="notice image-reference-help">JPEG, PNG, WebP · до 5 МБ. Фото надсилається лише для генерації.</p>`}<button class="primary" id="generate-image" ${imageBusy?'disabled':''}>${imageBusy?'⟳ Генерую...':imageReference?'✦ Генерувати за фото':'✦ Створити зображення'}</button>${hordeController&&imageBusy?`<p class="notice" id="horde-progress" role="status">${esc(hordeProgress)}</p><button type="button" class="secondary" id="horde-cancel">Скасувати AI Horde</button>`:''}${imageCloudFallback&&!imageBusy?'<button type="button" class="secondary" id="generate-cloud-image">Спробувати резервний Cloudflare</button>':''}${imageError?'<p class="image-error">'+esc(imageError)+'</p>':''}${imageResult&&imageResultOwner==='image'?'<div class="generated-image"><img src="'+imageResult+'" alt="Згенероване NOVA зображення"/><button type="button" class="secondary" id="view-generated-image">⛶ На весь екран</button><button type="button" class="secondary" id="local-edit-generated">Локальний редактор</button><p class="notice">Формат '+esc(imageResultFormat)+' PNG'+(imageResultModel?' · '+esc(imageResultModel):'')+(imageNativeSize?' (оригінальний розмір)':' (масштабування; не додаткова AI-деталізація)')+'</p><label>Формат завантаження<select id="studio-export">'+[['png','PNG · без втрат'],['jpg','JPG · менший файл'],['webp','WebP · компактний']].map(([value,label])=>'<option value="'+value+'" '+(studioExport===value?'selected':'')+'>'+label+'</option>').join('')+'</select></label><button type="button" class="secondary download-image">↓ Зберегти на телефон</button><p class="notice" id="image-autosave-status" role="status">'+esc(imageSaveNotice)+'</p><button class="secondary" id="save-image-concept" '+(imageSavedId?'disabled':'')+'>'+(imageSavedId?'✓ Збережено до бібліотеки':'Зберегти до бібліотеки')+'</button><button type="button" class="secondary" id="edit-generated-image">Редагувати це зображення</button><button type="button" class="secondary" id="face-enhance-generated">AI-покращити обличчя</button>'+imageVariationPanel()+'</div>':''}</div><p class="notice">Пропорції можна вибрати вручну або визначити за описом. Бібліотека зберігає PNG; формат завантаження можна змінити без повторної генерації. Cloudflare є основним генератором, доступність залежить від його квоти. Puter / GPT Image запускається лише після вибору цього генератора та може показати власне вікно оплати при нестачі балансу. Не підтверджуй платежі. Опис надсилається вибраному сервісу. Фото та редагування підтримуються обома генераторами за наявності відповідної моделі.</p></section>`; }
function musicLab(){return `<section class="screen"><div class="page-head"><span>03 // SOUND VAULT</span><h2>Music Lab</h2><p>Твої аудіофайли залишаються у сховищі цього браузера — вони не надсилаються на сервер.</p></div><div class="studio-card music-upload"><label class="audio-picker">♫ Завантажити пісню<input id="music-file" type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac" hidden></label><p class="notice" role="status">${esc(musicNotice || 'Підтримуються аудіофайли до 50 МБ.')}</p></div><div class="music-list">${musicTracks.length?musicTracks.map(track=>`<article class="track-card"><div><b>${esc(track.name)}</b><small>${formatDuration(track.duration)} · ${esc(track.mime||'audio')}</small></div>${track.url?`<audio controls preload="metadata" src="${esc(track.url)}"></audio>`:'<p class="notice">Відкрий файл повторно, якщо браузер очистив локальне аудіосховище.</p>'}<label>Інструменти — вкажи або підтвердь після прослуховування<input data-track-instruments="${esc(track.id)}" value="${esc(track.instruments||'')}" placeholder="Наприклад: синтезатор, бас, ударні"></label><div class="track-actions"><button class="secondary" data-check-track="${esc(track.id)}">Перевірити склад</button><button class="primary" data-prompt-track="${esc(track.id)}">Створити промпт</button><button class="icon-button" data-remove-track="${esc(track.id)}" aria-label="Видалити пісню">×</button></div></article>`).join(''):`<div class="empty"><span>♫</span><h3>Додай першу пісню</h3><p>Після завантаження NOVA збереже файл локально та допоможе сформувати промпт.</p></div>`}</div>${musicPrompt?`<div class="studio-card music-result"><b>ГОТОВИЙ МУЗИЧНИЙ ПРОМПТ</b><p>${esc(musicPrompt)}</p><button class="secondary" id="copy-music-prompt">Копіювати промпт</button></div>`:''}</section>`;}
function characters(){return `<section class="screen nova-character-screen"><div class="page-head"><span>03 // SOUL ARCHIVE</span><h2>Персонажі</h2><p>Твоя команда AI-помічників. Особиста пам’ять спільна, розмови окремі.</p></div>${characterNotice?`<p class="notice" role="status">${esc(characterNotice)}</p>`:''}<div class="nova-character-cards">${CHARACTER_CARDS.map(p=>characterCardHTML(p)).join('')}${customCharacters.map(p=>characterCardHTML({...p,intro:'Власний персонаж',bio:p.description,skills:'Індивідуальний характер'},true)).join('')}</div><div class="studio-card"><h3>Резервна копія портретів</h3><p class="notice">Збережи копію перед перевстановленням. Портрети не синхронізуються між браузером та APK автоматично.</p><button type="button" class="secondary" id="export-portraits" ${portraitBusy?'disabled':''}>Зберегти копію портретів</button><label class="image-picker">Відновити портрети з копії<input type="file" id="import-portraits" accept=".json,application/json" hidden ${portraitBusy?'disabled':''}></label></div><button class="secondary" id="new-character">＋ Створити персонажа</button><div id="character-create"></div></section>`;}
function cloudGalleryPanel(visibleCount){
 const userId=session?.user?.id;
 if(!supabase||!userId)return '<div class="nova-gallery-tools"><b>Хмарні копії</b><small>Потрібен налаштований Supabase та вхід до акаунта NOVA. Локальна бібліотека доступна без входу.</small></div>';
 const current=cloudGalleryOwner===userId,items=current?cloudGalleryItems:[];
 return `<div class="nova-gallery-tools"><b>Хмарні копії · Supabase</b><small>Приватне сховище акаунта. Лише ручне завантаження видимої групи; до 6 МБ на файл. Копії не мають наскрізного шифрування.</small><button type="button" class="secondary" id="cloud-gallery-upload" ${cloudGalleryBusy||galleryBusy||!visibleCount?'disabled':''}>↑ Зберегти вибрану групу в хмарі</button>${!visibleCount?'<small>Немає зображень для копіювання. Імпортуй фото з телефону або очисть фільтри, якщо вони приховують збережені фото.</small>':''}<button type="button" class="secondary" id="cloud-gallery-list" ${cloudGalleryBusy?'disabled':''}>Оновити список копій</button>${items.length?`<label>Резервна копія<select id="cloud-gallery-select" ${cloudGalleryBusy?'disabled':''}><option value="">Обери копію</option>${items.map(x=>`<option value="${esc(x.name)}" ${x.name===cloudGallerySelected?'selected':''}>${esc(new Date(x.date).toLocaleString('uk-UA'))} · ${(x.size/1048576).toFixed(2)} МБ</option>`).join('')}</select></label><button type="button" class="secondary" id="cloud-gallery-restore" ${cloudGalleryBusy?'disabled':''}>Відновити вибрану копію</button><button type="button" class="secondary" id="cloud-gallery-delete" ${cloudGalleryBusy?'disabled':''}>Видалити вибрану хмарну копію</button>`:''}<small role="status">${esc(current?cloudGalleryNotice:'Натисни «Оновити список копій».')}</small></div>`;
}
function libraryView() { const visible=filterImageRecords(galleryImages,{query:galleryQuery,favorites:galleryFavorites,sort:gallerySort,format:galleryFormat});return `<section class="screen"><div class="page-head"><span>04 // MEMORY VAULT</span><h2>My Library</h2><p>${session ? 'Збережено на цьому пристрої; синхронізація текстів доступна.' : 'Збереження на цьому пристрої.'}</p><button class="secondary library-music-link" data-go="music">♫ Music Lab</button><label class="image-picker">＋ Імпортувати зображення з телефону<input id="gallery-import" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden ${galleryBusy?'disabled':''}></label><p class="notice">${esc(galleryNotice||'Нові зображення зберігаються автоматично тут, у цьому браузері або застосунку. Для перенесення між ними імпортуй збережені файли.')}</p><div class="nova-gallery-tools"><form id="gallery-search-form"><label>Пошук зображень<input id="gallery-search" type="search" maxlength="180" value="${esc(galleryQuery)}" placeholder="Опис або модель AI"></label><button type="submit" class="secondary">Знайти</button><button type="button" class="secondary" id="gallery-clear-search">Очистити</button></form><div class="nova-gallery-filters"><label>Сортування<select id="gallery-sort">${[['newest','Спочатку нові'],['oldest','Спочатку старі'],['largest','За розміром']].map(([v,t])=>`<option value="${v}" ${gallerySort===v?'selected':''}>${t}</option>`).join('')}</select></label><label>Формат<select id="gallery-format">${[['all','Усі'],['image/png','PNG'],['image/jpeg','JPG'],['image/webp','WebP']].map(([v,t])=>`<option value="${v}" ${galleryFormat===v?'selected':''}>${t}</option>`).join('')}</select></label></div><button type="button" class="secondary" id="gallery-favorites" aria-pressed="${galleryFavorites}">${galleryFavorites?'★ Лише обране':'☆ Показати обране'}</button><small>Зображень: ${visible.length} / ${galleryImages.length}</small><button type="button" class="secondary" id="gallery-backup" ${galleryBusy||!visible.length?'disabled':''}>↓ Резервна копія вибраної групи</button><label class="image-picker">↑ Відновити резервну копію<input id="gallery-restore" type="file" accept=".json,application/json" hidden ${galleryBusy?'disabled':''}></label><small>Зберігаються видимі за фільтрами зображення, описи й обране. До 24 МБ фото на копію. Файл не зашифрований; зберігай приватно.</small></div>${cloudGalleryPanel(visible.length)}</div><div class="library">${visible.map(x=>`<article class="saved"><img class="library-thumb" src="${esc(x.url)}" alt="Збережене зображення"/><div><small>IMAGE · ${esc(new Date(x.createdAt).toLocaleDateString('uk-UA'))}</small><p>${esc(x.text||'Зображення')}</p><small>${esc(x.model)}</small><small class="nova-image-meta">${esc(x.blob.type.split('/')[1].toUpperCase())} · ${(x.blob.size/1048576).toFixed(2)} МБ</small><button type="button" class="secondary" data-gallery-favorite="${esc(x.id)}" aria-pressed="${x.favorite===true}" ${galleryFavoritePending.has(x.id)?'disabled':''}>${x.favorite===true?'★ В обраному':'☆ В обране'}</button><button type="button" class="secondary" data-gallery-view="${esc(x.id)}">⛶ Переглянути</button><button type="button" class="secondary" data-gallery-local="${esc(x.id)}">Локальний редактор</button><button type="button" class="secondary" data-gallery-face="${esc(x.id)}">AI-покращити обличчя</button><button type="button" class="secondary" data-gallery-edit="${esc(x.id)}" ${imageBusy?'disabled':''}>Редагувати</button><button type="button" class="secondary" data-gallery-download="${esc(x.id)}">↓ Завантажити</button></div><button data-gallery-remove="${esc(x.id)}" aria-label="Видалити зображення">×</button></article>`).join('')}${galleryImages.length&&!visible.length?'<p class="notice">За цими фільтрами зображень не знайдено.</p>':''}${library.length?library.map((x,i)=>`<article class="saved">${x.image?'<img class="library-thumb" src="'+x.image+'" alt="Збережене зображення"/>':'<div class="saved-icon">'+(x.type==='image'?'✦':'▷')+'</div>'}<div><small>${x.type==='image'?'IMAGE':'VIDEO IDEA'} · ${x.date}</small><p>${esc(x.text)}</p></div><button data-remove="${i}" aria-label="Видалити">×</button></article>`).join(''):galleryImages.length?'':`<div class="empty"><span>▣</span><h3>Тут поки тихо</h3><p>Збережені матеріали з’являться тут.</p></div>`}</div></section>`; }
function adultView() { return `<section class="screen adult"><div class="adult-mark">18<span>+</span></div><div class="page-head"><span>05 // PRIVATE CHAMBER</span><h2>18+ Mode</h2><p>${adult?'Приватний режим увімкнено на цьому пристрої.':'Цей простір призначений лише для повнолітніх.'}</p></div>${adult?`<div class="studio-card adult-studio"><h3>Генератор 18+</h3><p class="notice">Лише вигадані або повнолітні люди, які дали явну згоду. Не завантажуй фото реальних людей для інтимної генерації; запити про неповнолітніх або без згоди блокуються.</p><label class="identity-toggle"><input id="adult-tone" type="checkbox" ${adultTone?'checked':''}> Дорослий тон у чаті (можлива ненормативна лексика)</label><label class="identity-toggle"><input id="adult-learning" type="checkbox" ${adultLearning?'checked':''} ${adultTone?'':'disabled'}> Запам’ятовувати мої слова локально для 18+ чату</label><p class="notice">${adultLearning&&adultTone?`Збережено ${adultVocabulary.length} слів на цьому пристрої. NOVA використовує їх тільки як стильову підказку в 18+ чаті.`:'Навчання вимкнено. Увімкни дорослий тон і добровільну локальну пам’ять.'}</p>${adultVocabulary.length?'<button class="secondary adult-memory-clear" id="clear-adult-vocabulary">Очистити вивчені слова</button>':''}<label>Приватний опис<textarea id="adult-prompt" maxlength="1800" placeholder="Наприклад: чуттєвий, але неявний готичний портрет повнолітньої вигаданої героїні…">${esc(imagePrompt)}</textarea></label><button class="primary" id="generate-adult-image" ${imageBusy?'disabled':''}>${imageBusy?'⟳ Генерую…':'✦ Створити 18+ зображення'}</button>${imageError?'<p class="image-error">'+esc(imageError)+'</p>':''}${imageResult&&imageResultOwner==='adult'?'<div class="generated-image"><img src="'+imageResult+'" alt="Згенероване NOVA приватне зображення"/><button type="button" class="secondary download-image">↓ Зберегти на телефон</button><button class="secondary" id="save-image-concept">Зберегти опис до Library</button></div>':''}<button class="secondary" id="disable-adult">Вимкнути режим</button></div>`:`<div class="studio-card"><h3>Підтвердження віку</h3><p>Підтверджую, що мені виповнилося 18 років і створюватиму лише законний контент за участі повнолітніх зі згодою.</p><button class="primary" id="enable-adult">Мені 18+</button></div>`}</section>`; }
function workView(){ return `<section class="screen work-screen"><div class="page-head"><span>06 // NOVA WORK MODE</span><h2>Режим роботи</h2><p>NOVA може виконувати текстові завдання, аналізувати вибрані документи та створювати файли.</p></div><div class="studio-card work-card"><label>Завдання для NOVA<textarea id="work-task" maxlength="1800" ${workBusy?'disabled':''} placeholder="Наприклад: порівняй ці документи та створи таблицю висновків.">${esc(workTaskDraft)}</textarea></label><div class="work-actions"><label class="secondary file-action">▧ Додати файли<input id="work-files" type="file" accept=".pdf,.docx,.txt,.md,.csv,.json,.log,.js,.ts,.py,.html,.css,.xml,.yaml,.yml" multiple ${workBusy?'disabled':''} hidden></label><button class="secondary" id="choose-work-folder" type="button" ${workBusy?'disabled':''}>▣ Обрати папку</button>${workFiles.length?'<button class="secondary" id="clear-work-files" type="button" '+(workBusy?'disabled':'')+'>Прибрати файли</button>':''}</div><p class="notice">До 5 документів; сумарно до 10 000 символів тексту. Вміст надсилається AI лише після підтвердження. План використовує лише назви та розміри.</p><p class="notice" id="work-status" role="status">${esc(workStatus || 'Готова до роботи.')}</p>${workFiles.length?`<ul class="work-file-list">${workFiles.map(file=>`<li>${esc(file.name)} <small>${Math.ceil(file.size/1024)} КБ</small></li>`).join('')}</ul>`:''}<details class="studio-card"><summary>Локальні інструменти (без AI)</summary><p class="notice">Вибрані файли не надсилаються на сервер. Об’єднання та пошук обмежені 80 000 символів витягнутого тексту.</p><div class="work-actions"><button class="secondary" data-local-work="combine" ${workBusy?'disabled':''}>Об’єднати тексти</button><button class="secondary" data-local-work="report" ${workBusy?'disabled':''}>Інвентар файлів</button></div><label>Пошукова фраза<input id="work-search" maxlength="160" value="${esc(workSearchDraft)}" ${workBusy?'disabled':''}></label><button class="secondary" data-local-work="search" ${workBusy?'disabled':''}>Знайти в документах</button></details><details class="studio-card" id="work-pipeline" ${workPipelineSteps.length?'open':''}><summary>Багатокрокове завдання</summary><p class="notice">NOVA готує матеріал і файл. Пошук необов’язковий; вводь лише публічну тему. Вибрані документи не передаються пошуковим сервісам.</p><label>Публічна тема пошуку<input id="work-pipeline-topic" maxlength="240" value="${esc(workPipelineTopic)}" ${workBusy?'disabled':''} placeholder="Наприклад: Новини: космос"></label><label>Формат<select id="work-pipeline-kind" ${workBusy?'disabled':''}>${['docx','xlsx','pdf'].map(k=>`<option value="${k}" ${k===workPipelineKind?'selected':''}>${k.toUpperCase()}</option>`).join('')}</select></label><button class="primary" id="run-work-pipeline" ${workBusy?'disabled':''}>Виконати всі етапи</button>${workPipelineSteps.length?`<ol class="work-file-list" id="work-pipeline-steps">${WORK_STEPS.map((label,i)=>`<li>${esc(label)}: <b>${esc(({pending:'очікує',running:'виконується',done:'готово',skipped:'пропущено',partial:'частково',error:'помилка',cancelled:'зупинено'})[workPipelineSteps[i]]||'очікує')}</b></li>`).join('')}</ol>`:''}${workPreparedFile?`<button class="secondary" id="download-prepared-work" ${workBusy?'disabled':''}>↓ Готовий файл ${esc(workPreparedFile.kind.toUpperCase())}</button>`:''}</details><button class="secondary" id="create-work-plan" ${workBusy?'disabled':''}>Створити план</button><button class="primary" id="execute-work-task" ${workBusy?'disabled':''}>${workBusy?'⟳ NOVA працює…':'✦ Виконати текстове завдання'}</button>${workBusy?'<button class="secondary" id="cancel-work-task">Зупинити</button>':''}${workReports.length?`<ul class="work-file-list">${workReports.map(r=>`<li>${esc(r.name)}: ${esc(r.status==='ok'?'прочитано':r.status==='partial'?'частково прочитано':r.reason)}</li>`).join('')}</ul>`:''}${workPlan?`<div class="work-plan"><b>${workResultType==='plan'?'ПЛАН NOVA':'РЕЗУЛЬТАТ NOVA'}</b><div class="nova-answer-content">${renderAnswerMarkdown(workPlan)}</div>${workTruncated?'<p class="notice">Відповідь неповна. Повтори завдання з меншим обсягом.</p>':''}<div class="work-actions"><button class="secondary" id="download-work-plan">↓ TXT</button>${['docx','xlsx','pdf'].map(kind=>`<button class="secondary" data-work-export="${kind}" ${workBusy||workTruncated?'disabled':''}>${kind.toUpperCase()}</button>`).join('')}<button class="secondary" id="save-work-plan" ${workDirectory&&!workBusy?'':'disabled'}>▣ Записати в обрану папку</button></div></div>`:''}</div></section>`; }
function content(){ return (({home,chat,voice:voiceRoom,image:imageStudio,music:musicLab,characters,library:libraryView,adult:adultView,work:workView})[active] || home)(); }
function authModal(){return `<div class="modal-backdrop" role="presentation"><section class="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title"><button class="modal-close" id="close-auth" aria-label="Закрити">×</button><span class="eyebrow">NOVA IDENTITY</span><h2 id="auth-title">${session ? 'Твій профіль' : authMode==='register' ? 'Створити NOVA ID' : 'Увійти до NOVA'}</h2>${session?`<p>${esc(session.user.email)}</p><button class="secondary" id="sign-out">Вийти</button>`:isCloudReady?`<div class="auth-tabs" role="tablist"><button type="button" data-auth-mode="login" class="${authMode==='login'?'selected':''}" role="tab" aria-selected="${authMode==='login'}">Увійти</button><button type="button" data-auth-mode="register" class="${authMode==='register'?'selected':''}" role="tab" aria-selected="${authMode==='register'}">Реєстрація</button></div><p>${authMode==='register'?'Створи NOVA ID. Ми надішлемо лист для підтвердження email.':'Увійди за email і паролем до свого NOVA ID.'}</p><form id="auth-form"><label>Email<input type="email" id="auth-email" autocomplete="email" placeholder="name@example.com" required/></label><label>Пароль<input type="password" id="auth-password" autocomplete="${authMode==='register'?'new-password':'current-password'}" placeholder="Мінімум 6 символів" minlength="6" required/></label>${authMode==='register'?'<label>Повтори пароль<input type="password" id="auth-password-confirm" autocomplete="new-password" placeholder="Повтори пароль" minlength="6" required/></label>':''}<button class="primary" type="submit">${authMode==='register'?'Створити акаунт':'Увійти'}</button></form><p class="notice" role="status">${esc(authNotice || (authMode==='register'?'Після реєстрації підтверди email і повернися для входу.':'Використовуй email, з яким зареєстрований NOVA ID.'))}</p>`:`<p>Хмарний обліковий запис ще не налаштований для цього deployment.</p><p class="notice">Хмарний вхід запрацює після підключення безкоштовного проєкту Supabase.</p>`}</section></div>`;}
function workspaceSidebar(){return `<aside class="workspace-sidebar"><button class="nova-brand" data-go="home"><span>✦</span> NOVA <i>AI</i></button><button class="new-chat" id="new-chat">＋ Нова розмова</button><div class="sidebar-section"><small>РОЗМОВИ</small><div class="conversation-list">${conversations.map(chat=>`<div class="conversation ${chat.id===activeConversationId?'selected':''}"><button data-open-chat="${esc(chat.id)}">${esc(chatTitle(chat))}</button><button class="conversation-delete" data-delete-chat="${esc(chat.id)}" aria-label="Видалити розмову">×</button></div>`).join('')}</div></div><div class="sidebar-tools"><button data-go="image">◇ Image Studio</button><button data-go="music">♫ Music Lab</button><button data-go="characters">♙ Characters</button><button data-go="library">▣ My Library</button><button data-go="work">⚙ Режим роботи</button></div><button class="sidebar-account" id="open-auth">${session?'● '+esc(session.user.email):'○ Увійти до NOVA'}</button></aside>`;}
function render(){ if((voiceConversationMode||voiceListening)&&!isVoiceScreen())stopVoiceRoom(); const hadAuth=Boolean($('.modal-backdrop')); const homeNav=active==='home'; const chatNav=active==='chat'; $('#app').innerHTML=`<main class="app-shell">${workspaceSidebar()}<div class="app-content">${content()}</div><nav aria-label="Основна навігація">${homeNav?novaHomeNav():chatNav?novaChatNav():navItem('home','Головна')+navItem('image','Галерея')+navItem('chat','Історія')+navItem('library','Вибране')+'<button class="nav-item" id="open-settings"><span>⚙</span><small>Налаштування</small></button>'}</nav></main>`; bind(); if(hadAuth&&!session){$('#app').insertAdjacentHTML('beforeend',authModal());bindAuth();} }
function novaHomeNav(){return [['home','Головна'],['chat','Чат'],['library','Бібліотека'],['modes','Режими'],['settings','Налаштування']].map(([id,label])=>`<button class="nav-item ${id==='home'?'active':''}" ${id==='home'?'aria-current="page"':''} ${id==='settings'?'id="nova-home-settings"':id==='modes'?'id="nova-home-modes"':'data-go="'+id+'"'}><span>${novaHomeIcon(id)}</span><small>${label}</small></button>`).join('');}
function bindNovaHome(){
  const form=$('#nova-home-ask'); if(!form)return;
  form.onsubmit=event=>{event.preventDefault();const value=$('#nova-home-input').value.trim();if(!value||chatBusy)return;active='chat';messages.push({role:'user',text:value});persistChat();askNOVA(value);};
  $('#nova-home-profile').onclick=()=>{$('#app').insertAdjacentHTML('beforeend',authModal());bindAuth();};
  $('#nova-home-notices').onclick=()=>window.alert('Нових сповіщень немає. Автоматичні нагадування ще не підключені.');
  $('#nova-home-modes').onclick=()=>{document.querySelector('.nova-assistant-grid')?.scrollIntoView({behavior:'smooth',block:'center'});};
  $('#nova-home-portrait-picker').onclick=()=>$('#nova-home-settings').click();
  $('#nova-home-settings').onclick=()=>{
    const dialog=document.createElement('dialog');dialog.className='nova-portrait-settings';
    dialog.innerHTML='<h2>Налаштування NOVA</h2><p>Тут можна переглянути й оновити власний збережений портрет NOVA. На головній показується ілюстрація Crimson Eclipse.</p><img class="nova-saved-portrait-preview" alt="Власний портрет NOVA" hidden><label>Власний портрет NOVA<input type="file" accept="image/jpeg,image/png,image/webp" id="nova-portrait-file"></label><p role="status"></p><button type="button" class="secondary" data-reset>Повернути стандартний портрет</button><button type="button" class="secondary" data-profile>Профіль та акаунт</button><button type="button" class="primary" data-close>Готово</button>';
    document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove());dialog.showModal();
    const status=dialog.querySelector('[role="status"]');
    const preview=dialog.querySelector('.nova-saved-portrait-preview');
    const showSavedPortrait=()=>{
      const portrait=storedPortrait('NOVA');
      preview.hidden=!portrait;
      if(portrait)preview.src=portrait;
      else preview.removeAttribute('src');
    };
    showSavedPortrait();
    dialog.querySelector('input').onchange=async event=>{const file=event.target.files?.[0];if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>4000000){status.textContent='Обери JPG, PNG або WebP до 4 МБ.';return;}const reader=new FileReader();reader.onerror=()=>{status.textContent='Не вдалося прочитати файл.';};reader.onload=async()=>{try{const img=new Image();img.src=reader.result;await img.decode();await savePortraits([['NOVA',reader.result]]);showSavedPortrait();status.textContent='Портрет збережено.';render();}catch{status.textContent='Не вдалося зберегти портрет. Попередній не змінено.';}};reader.readAsDataURL(file);};
    dialog.querySelector('[data-reset]').onclick=async()=>{if(!confirm('Повернути стандартний портрет NOVA?'))return;try{await savePortraits([['NOVA','']]);showSavedPortrait();render();status.textContent='Стандартний портрет відновлено.';}catch{status.textContent='Не вдалося зберегти.';}};
    dialog.querySelector('[data-profile]').onclick=()=>{dialog.close();$('#app').insertAdjacentHTML('beforeend',authModal());bindAuth();};
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  };
}
// FLUX Schnell returns a fixed-size image. Export a real 9:16 PNG by
// center-cropping to the requested aspect ratio, then resizing to 1080x1920.
async function formatImagePortrait916(source, title='', poster=false, aspectRatio='9:16', titleStyle='classic', resolution='auto', fit='contain'){
  const image=new Image();image.src=source;await image.decode();
  const [width,height]=studioDimensions(aspectRatio,resolution);
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const context=canvas.getContext('2d');if(!context)throw new Error('Canvas unavailable');
  const sw=image.naturalWidth,sh=image.naturalHeight;
  context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';
  // Preserve the entire image when adapting to a different aspect ratio.
  // Use edge-to-edge blurred fill rather than cropping the subject.
  const cover=Math.max(width/sw,height/sh),contain=Math.min(width/sw,height/sh);
  const draw=(scale)=>context.drawImage(image,(width-sw*scale)/2,(height-sh*scale)/2,sw*scale,sh*scale);
  if(fit==='cover'){draw(cover);}else if(Math.abs(sw/sh-width/height)>.001){
    context.fillStyle='#100a1d';context.fillRect(0,0,width,height);
    context.save();context.filter='blur(42px)';draw(cover*1.12);context.restore();
    draw(contain);
  }else draw(cover);
  if(title){
    const cleanTitle=String(title).slice(0,120);
    const maxWidth=width*.88;
    let size=Math.min(width,height)*.082;
    const metallic=titleStyle==='metallic';
    const font=()=>{context.font='800 '+Math.round(size)+'px '+(metallic?'Georgia, Times New Roman, serif':'system-ui, sans-serif');};
    font();
    const lines=[];let line='';
    for(const word of cleanTitle.split(/\s+/)){
      const proposed=line?line+' '+word:word;
      if(line&&context.measureText(proposed).width>maxWidth){lines.push(line);line=word;}else line=proposed;
    }
    if(line)lines.push(line);
    size=Math.min(size,height*.24/Math.max(1,lines.length)/1.18);
    font();
    const spacing=size*1.18,block=spacing*lines.length;
    const lastBaseline=height*.90;
    const firstBaseline=lastBaseline-(lines.length-1)*spacing;
    const gradient=context.createLinearGradient(0,Math.max(0,firstBaseline-block*.65),0,height);
    gradient.addColorStop(0,'rgba(5,2,12,0)');gradient.addColorStop(.48,'rgba(9,5,18,.58)');gradient.addColorStop(1,'rgba(9,5,18,.86)');
    context.fillStyle=gradient;context.fillRect(0,Math.max(0,firstBaseline-block*.65),width,height);
    context.textAlign='center';context.textBaseline='middle';
    context.strokeStyle='rgba(8,3,15,.85)';context.lineWidth=Math.max(2,size*.045);
    context.fillStyle='#fff0ff';context.shadowColor='#b45cff';context.shadowBlur=14;
    lines.forEach((text,i)=>{
      const y=firstBaseline+i*spacing;
      if(metallic){
        const metal=context.createLinearGradient(0,y-size*.54,0,y+size*.54);
        metal.addColorStop(0,'#f9fbff');metal.addColorStop(.22,'#b8c7d7');metal.addColorStop(.38,'#f5f7ff');metal.addColorStop(.52,'#69778e');metal.addColorStop(.66,'#e9ecf5');metal.addColorStop(1,'#a2acba');
        context.fillStyle=metal;context.shadowColor='#68a9ff';context.shadowBlur=10;
      }else if(titleStyle==='neon'){context.fillStyle='#f0fbff';context.shadowColor='#29caff';context.shadowBlur=20;}
      context.strokeText(text,width/2,y,maxWidth);context.fillText(text,width/2,y,maxWidth);
    });
    context.shadowBlur=0;
  }
  return canvas.toDataURL('image/png');
}
async function downloadAnswerFile(message,kind){
  if(!Object.hasOwn(EXPORT_TYPES,kind))throw Error('Непідтримуваний формат.');
  const bytes=kind==='pdf'?await createPdf(message.text):kind==='docx'?createWord(message.text):createExcel(message.text);
  return downloadPreparedBytes(bytes,kind);
}
function downloadPreparedBytes(bytes,kind){
  if(!Object.hasOwn(EXPORT_TYPES,kind)||!(bytes instanceof Uint8Array)||!bytes.length)throw Error('Файл недоступний.');
  const name='NOVA-'+Date.now()+'.'+kind;
  if(typeof window.NovaVoice?.saveDocument==='function'){
    let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    const result=window.NovaVoice.saveDocument(kind,btoa(binary));
    if(result!=='OK')throw Error('Android не зберіг документ ('+result+').');
    return 'Збережено: Завантаження → NOVA AI.';
  }
  const url=URL.createObjectURL(new Blob([bytes],{type:EXPORT_TYPES[kind]}));
  const link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  return 'Файл підготовлено. Перевір завантаження браузера.';
}
async function hydrateImageGallery(){
 try{const records=await imageLibrary.list();for(const old of galleryImages)URL.revokeObjectURL(old.url);galleryImages=records.sort((a,b)=>b.createdAt-a.createdAt).map(x=>({...x,url:URL.createObjectURL(x.blob)}));galleryLoaded=true;}
 catch{galleryNotice='Не вдалося відкрити локальне сховище. Збережені файли телефону не видалено.';}
}
async function addGalleryImage(blob,text,model){
 const record=makeImageRecord(blob,text,model);
 await imageLibrary.put(record);
 galleryImages.unshift({...record,url:URL.createObjectURL(record.blob)});
 return record.id;
}
async function autosaveResult(){
 if(!imageResult||imageSavedId)return;
 try{const blob=await (await fetch(imageResult)).blob();imageSavedId=await addGalleryImage(blob,imageResultPrompt,imageResultModel);imageSaveNotice='✓ Автоматично збережено до бібліотеки.';}
 catch{imageSaveNotice='Автозбереження не вдалося. Завантаж зображення на телефон або повтори збереження.';}
}
async function importGalleryFiles(files){
 if(galleryBusy)return;galleryBusy=true;let saved=0,failed=0;
 try{for(const file of files){try{
  makeImageRecord(file,file.name);
  const url=URL.createObjectURL(file);try{const image=new Image();image.src=url;await image.decode();}finally{URL.revokeObjectURL(url);}
  await addGalleryImage(file,file.name,'Імпорт із телефону');saved++;
 }catch{failed++;}}galleryNotice='Імпортовано: '+saved+(failed?' · Не вдалося: '+failed:'')+'.';}
 finally{galleryBusy=false;render();}
}
async function runCloudGallery(action){
 const userId=session?.user?.id;
 if(!supabase||!userId||cloudGalleryBusy||galleryBusy)return;
 if(cloudGalleryOwner!==userId){cloudGalleryOwner=userId;cloudGalleryItems=[];cloudGalleryNotice='';cloudGallerySelected='';}
 const stillCurrent=()=>session?.user?.id===userId;
 const selected=cloudGallerySelected;
 if(action==='upload'&&!filterImageRecords(galleryImages,{query:galleryQuery,favorites:galleryFavorites,sort:gallerySort,format:galleryFormat}).length){cloudGalleryNotice='Немає зображень для копіювання. Імпортуй фото або очисть фільтри.';render();return;}
 if(action==='upload'&&!confirm('Завантажити вибрані фотографії та їх описи у приватне сховище Supabase цього акаунта? Локальна бібліотека може містити фото інших користувачів цього пристрою.'))return;
 if(['restore','delete'].includes(action)&&!selected){cloudGalleryNotice='Спочатку обери копію.';render();return;}
 if(action==='delete'&&!confirm('Видалити вибрану хмарну копію? Локальні фото залишаться.'))return;
 cloudGalleryBusy=true;cloudGalleryNotice='Виконую операцію…';render();
 try{
  if(action==='upload'){
   const records=filterImageRecords(await imageLibrary.list(),{query:galleryQuery,favorites:galleryFavorites,sort:gallerySort,format:galleryFormat});
   if(!records.length)throw Error('Немає зображень для копіювання. Імпортуй фото або очисть фільтри.');
   const name=await uploadCloudGallery(supabase,userId,records,{stillCurrent});
   if(!stillCurrent())return;
   cloudGallerySelected=name;cloudGalleryNotice='✓ Хмарну копію збережено.';
  }else if(action==='restore'){
   const records=await downloadCloudGallery(supabase,userId,selected,{validateImage:async blob=>{const url=URL.createObjectURL(blob);try{const img=new Image();img.src=url;await img.decode();}finally{URL.revokeObjectURL(url);}}});
   if(!stillCurrent()||!confirm('Відновити '+records.length+' зображень на цей пристрій? Наявні записи не перезаписуються.'))return;
   if(!stillCurrent())return;
   const result=await imageLibrary.restore(records);await hydrateImageGallery();
   cloudGalleryNotice='Відновлено: '+result.added+' · уже існують: '+result.skipped+'.';
  }else if(action==='delete'){
   await deleteCloudGallery(supabase,userId,selected);if(!stillCurrent())return;
   cloudGallerySelected='';cloudGalleryNotice='Хмарну копію видалено.';
  }
  if(stillCurrent()){cloudGalleryItems=await listCloudGallery(supabase,userId);if(action==='list')cloudGalleryNotice=cloudGalleryItems.length?'Копій показано: '+cloudGalleryItems.length+' (до 50 найновіших).':'Хмарне сховище доступне. Резервних копій ще немає.';}
 }catch(error){if(stillCurrent())cloudGalleryNotice=error.message||'Хмарна операція не вдалася.';}
 finally{cloudGalleryBusy=false;if(!stillCurrent()){cloudGalleryOwner='';cloudGalleryItems=[];cloudGallerySelected='';cloudGalleryNotice='';}if(active==='library')render();}
}
async function exportGalleryBackup(){
 if(galleryBusy)return;galleryBusy=true;
 try{
  const records=filterImageRecords(await imageLibrary.list(),{query:galleryQuery,favorites:galleryFavorites,sort:gallerySort,format:galleryFormat});
  const data=await createGalleryBackup(records);
  if(typeof window.NovaVoice?.saveGalleryBackup==='function'){
   const result=window.NovaVoice.saveGalleryBackup(data);if(result!=='OK')throw Error('Android не зберіг резервну копію ('+result+').');
   galleryNotice='✓ Резервна копія у Завантаження → NOVA AI.';
  }else{
   const url=URL.createObjectURL(new Blob([data],{type:'application/json'})),link=document.createElement('a');
   link.href=url;link.download='NOVA-Library-'+Date.now()+'.json';document.body.append(link);
   try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
   galleryNotice='Копію передано браузеру. Перевір Завантаження.';
  }
 }catch(e){galleryNotice=e.message||'Не вдалося створити копію.';}
 finally{galleryBusy=false;if(active==='library')render();}
}
async function restoreGalleryBackup(file){
 if(!file||galleryBusy)return;galleryBusy=true;
 try{
  const records=await readGalleryBackup(file,{validateImage:async blob=>{const url=URL.createObjectURL(blob);try{const img=new Image();img.src=url;await img.decode();}catch{throw Error('Резервна копія містить пошкоджене фото.');}finally{URL.revokeObjectURL(url);}}});
  if(!confirm('Відновити '+records.length+' зображень? Наявні записи не перезаписуються.'))return;
  const result=await imageLibrary.restore(records);await hydrateImageGallery();
  galleryNotice='Відновлено: '+result.added+' · уже існують: '+result.skipped+'.';
 }catch(e){galleryNotice=e.message||'Не вдалося відновити копію.';}
 finally{galleryBusy=false;if(active==='library')render();}
}
function imageBlobDataUrl(blob){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result);
    reader.onerror=()=>reject(Error('Не вдалося прочитати зображення.'));
    reader.readAsDataURL(blob);
  });
}
async function saveImageToDevice(blob,filename,dataUrl){
  if(!blob.size||!['image/png','image/jpeg','image/webp'].includes(blob.type))throw Error('Некоректний формат зображення.');
  if(typeof window.NovaVoice?.saveImage==='function'){
    if(blob.size>18000000)throw Error('Android підтримує збереження зображень до 18 МБ. Оригінал залишається в бібліотеці.');
    const saved=window.NovaVoice.saveImage(dataUrl||await imageBlobDataUrl(blob));
    if(saved!=='OK')throw Error('Android не зміг зберегти файл ('+saved+').');
    return '✓ Збережено: Галерея → Pictures → NOVA AI.';
  }
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;link.download=filename;document.body.appendChild(link);
  try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  return 'Файл передано браузеру. Перевір папку «Завантаження».';
}
async function downloadGalleryImage(record){
  try{galleryNotice=await saveImageToDevice(record.blob,imageFilename(record));}
  catch(error){galleryNotice=error.message||'Не вдалося зберегти зображення.';}
  if(active==='library')render();
}
async function downloadGeneratedImage(){
  if(!imageResult||imageResultOwner!==active)return;
  const source=imageResult,owner=active;
  const exportFormat=owner==='image'?studioExport:'png';
  try{
    const response=await fetch(source);
    if(!response.ok)throw Error('Зображення недоступне.');
    let blob=await response.blob();
    const mime=({'png':'image/png','jpg':'image/jpeg','webp':'image/webp'})[exportFormat]||'image/png';
    if(blob.type!==mime){
      const image=new Image();image.src=source;await image.decode();
      const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
      const ctx=canvas.getContext('2d');if(!ctx)throw Error('Не вдалося підготувати файл.');
      if(mime==='image/jpeg'){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);}
      ctx.drawImage(image,0,0);
      blob=await new Promise(resolve=>canvas.toBlob(resolve,mime,.94));
      if(!blob||blob.type!==mime)throw Error('Цей пристрій не підтримує обраний формат.');
    }
    const extension=({'image/jpeg':'jpg','image/webp':'webp','image/png':'png'})[blob.type];
    const notice=await saveImageToDevice(blob,'NOVA-AI-'+Date.now()+'.'+(extension||'png'),blob.type==='image/png'?source:undefined);
    if(active===owner&&imageResult===source){imageError=notice;render();}
  }catch(error){
    if(active===owner&&imageResult===source){imageError=error.message||'Не вдалося зберегти зображення.';render();}
  }
}
async function launchFaceEditor(blob,description){
 try{if(document.querySelector('.nova-face-editor[open]'))return;await openFaceEditor(blob,{onSave:async copy=>{await addGalleryImage(copy,(description||'Зображення')+' · AI-відновлення','AI Horde · CodeFormer');if(active==='library')render();}});}
 catch(error){if(active==='library')galleryNotice=error.message;else imageError=error.message;render();}
}
async function launchLocalEditor(blob){
 try{await openLocalPhotoEditor(blob,{onSave:async copy=>{await addGalleryImage(copy,'Локально відредаговане фото','Локальний редактор NOVA');if(active==='library')render();return '✓ Копію збережено в бібліотеці.';},onDownload:copy=>saveImageToDevice(copy,'NOVA-edit-'+Date.now()+'.png')});}
 catch(error){if(active==='library')galleryNotice=error.message;else imageError=error.message;render();}
}
function openImageViewer(source){
  if(!source)return;
  const dialog=document.createElement('dialog');
  dialog.className='nova-image-viewer';
  dialog.setAttribute('aria-label','Повноекранний перегляд зображення');
  dialog.innerHTML='<div class="nova-viewer-toolbar"><button type="button" data-zoom="-1" aria-label="Зменшити">−</button><button type="button" data-zoom="0">100%</button><button type="button" data-zoom="1" aria-label="Збільшити">＋</button><button type="button" data-close aria-label="Закрити">×</button></div><div class="nova-viewer-scroll"><img alt="Зображення у повному розмірі"/></div>';
  const img=dialog.querySelector('img'), viewport=dialog.querySelector('.nova-viewer-scroll');
  let zoom=1,baseWidth=0;
  function fit(){if(!img.naturalWidth||!viewport.clientWidth||!viewport.clientHeight)return;
    baseWidth=Math.min(img.naturalWidth,viewport.clientWidth,img.naturalWidth*viewport.clientHeight/img.naturalHeight);
    img.style.width=Math.max(1,baseWidth*zoom)+'px';
    dialog.querySelector('[data-zoom="0"]').textContent=Math.round(zoom*100)+'%';
  }
  function close(){if(dialog.open)dialog.close();else dialog.remove();}
  img.addEventListener('load',fit,{once:true});
  dialog.querySelector('[data-close]').onclick=close;
  dialog.querySelectorAll('[data-zoom]').forEach(button=>button.onclick=()=>{
    const step=Number(button.dataset.zoom);zoom=step===0?1:Math.max(1,Math.min(4,zoom+step*.5));fit();
  });
  const observer=new ResizeObserver(fit);
  dialog.addEventListener('close',()=>{observer.disconnect();dialog.remove();},{once:true});
  document.body.append(dialog);
  dialog.showModal();observer.observe(viewport);img.src=source;fit();
}
let imageEditPreparing=false;
async function editStudioImage(blob,name){
  if(imageBusy||imageEditPreparing)return;
  imageEditPreparing=true;
  const origin=active;
  let url='';
  try{
    if(!blob||!['image/png','image/jpeg','image/webp'].includes(blob.type))throw Error('Непідтримуваний формат зображення.');
    url=URL.createObjectURL(blob);
    const img=new Image();img.src=url;await img.decode();
    const ratio=img.naturalWidth===img.naturalHeight?'1:1':img.naturalWidth>img.naturalHeight?'16:9':'9:16';
    let file=blob;
    if(blob.size>5*1024*1024){
      const canvas=document.createElement('canvas'),scale=Math.min(1,1536/Math.max(img.naturalWidth,img.naturalHeight));
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      const ctx=canvas.getContext('2d');if(!ctx)throw Error('Не вдалося підготувати фото.');
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      file=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.88));
      if(!file)throw Error('Не вдалося стиснути фото.');
    }
    const [prepared,fallback]=await Promise.all([prepareReferenceImage(file,1536),prepareReferenceImage(file)]);
    if(active!==origin||imageBusy)return;
    imagePuterReference=prepared;imageReference=fallback;imageReferenceRatio=ratio;imageReferenceName=name;
    studioRatio='auto';studioEditPreset='';studioEditDetails='';imagePrompt='';imageCloudFallback=false;imageError='Введи опис змін: наприклад, заміни фон або освітлення.';
    active='image';render();$('#image-prompt')?.focus();
  }catch(error){
    if(active===origin){if(origin==='library')galleryNotice=error.message||'Не вдалося підготувати фото.';else imageError=error.message||'Не вдалося підготувати фото.';render();}
  }finally{if(url)URL.revokeObjectURL(url);imageEditPreparing=false;}
}
async function generateImage(provider='auto'){
  const freePrompt=$('#image-prompt')?.value.trim() || $('#adult-prompt')?.value.trim() || '';
  const prompt=freePrompt;
  if(!prompt||imageBusy||providerCheckBusy)return;
  const usePuter=provider!=='cloudflare'&&active==='image'&&studioProvider==='puter';
  const useHorde=provider!=='cloudflare'&&active==='image'&&studioProvider==='horde';
  const selectedRatio=active==='image'&&studioRatio!=='auto'?studioRatio:undefined;
  const reference=imagePuterReference||imageReference;
  if(useHorde&&reference){imageError='AI Horde підтримує лише текст. Прибери фото або обери інший генератор.';render();return;}
  if(useHorde&&!window.confirm('AI Horde: опис передається добровольцям, а результати анонімної генерації можуть бути передані LAION для набору даних. Не вводь приватні дані. Продовжити?'))return;
  const resolution=active==='image'?studioResolution:'auto';
  const artStyle=active==='image'?studioArtStyle:'auto';
  const highResolution=usePuter&&(studioHighQuality||wantsHighResolution(prompt));
  if(highResolution&&!window.confirm('Висока якість може витратити значно більше квоти Puter. Створити одне зображення?'))return;
  if(usePuter&&reference&&!window.confirm('Надіслати вибране фото та опис у Puter / OpenAI для редагування? Використовуй лише фото, які маєш право передавати. Не підтверджуй оплату.'))return;
  if(!usePuter&&active==='image'&&imageReference&&!window.confirm('Надіслати вибране фото та опис у Cloudflare Workers AI для редагування? Використовуй лише фото, які маєш право передавати.'))return;
  const cloudMode=active==='image'&&provider!=='cloudflare'&&studioProvider==='cloudflare'?studioCloudMode:'economy';
  if(!usePuter&&cloudMode==='professional'&&!imageReference&&!window.confirm('Професійний режим обкладинок може використати більше квоти Cloudflare. Продовжити?'))return;
  const autoSave=active==='image';
  const resultOwner=active;
  const statusProvider=useHorde?'horde':usePuter?'puter':'cloudflare';
  if(autoSave)setProviderState(statusProvider,'working');
  imagePrompt=freePrompt;imageBusy=true;imageError='';imageCloudFallback=false;
  // Keep the previous ordinary studio result until a new result is ready.
  // Never reuse a result from a different studio.
  if(resultOwner!=='image'||imageResultOwner!=='image'){
    imageResult='';imageResultPrompt='';imageSavedId='';imageSaveNotice='';imageResultModel='';imageNativeSize=false;imageResultOwner='';
  }
  function commitImageResult(source,model,ratio,format,nativeSize){
    imageResult=source;imageResultPrompt=prompt;imageResultOwner=resultOwner;
    imageSavedId='';imageSaveNotice='';imageResultModel=model;
    imageResultRatio=ratio;imageResultFormat=format;imageNativeSize=nativeSize;
    if(autoSave)setProviderState(statusProvider,'success');
  }
  if(useHorde){hordeController=new AbortController();hordeProgress='Надсилаю запит у AI Horde…';}
  render();
  if(useHorde){
    const controller=hordeController;
    try{
      const result=await generateHorde(prompt,{aspectRatio:selectedRatio,artStyle,quality:hordeQuality,model:hordeModel,signal:controller.signal,onProgress:message=>{hordeProgress=message;const el=$('#horde-progress');if(el)el.textContent=message;}});
      if(controller.signal.aborted)throw new DOMException('Aborted','AbortError');
      const source=await formatImagePortrait916(result.source,'',false,result.ratio,'classic',resolution,hordeFit);
      if(controller.signal.aborted)throw new DOMException('Aborted','AbortError');
      const [width,height]=studioDimensions(result.ratio,resolution);
      commitImageResult(source,'AI Horde · '+result.model,result.ratio,result.ratio+' · '+width+' × '+height,false);
      if(autoSave)await autosaveResult();
    }catch(e){imageError=controller.signal.aborted?'Генерацію AI Horde скасовано.':e.message||'AI Horde недоступний.';if(autoSave)setProviderState(statusProvider,providerOutcome(imageError));}
    finally{hordeController=null;hordeProgress='';imageBusy=false;render();}
    return;
  }
  if(usePuter){
    try{
      const sdkAlreadyLoaded=Boolean(window.puter?.ai?.txt2img);
      const sdk=await loadPuter();
      if(!sdk.auth.isSignedIn()){
        if(!sdkAlreadyLoaded){imageError='Puter готовий. Натисни «Створити зображення» ще раз для входу.';if(autoSave)setProviderState(statusProvider,'signin');return;}
        await sdk.auth.signIn();
      }
      const result=await generatePuter(sdk,prompt,{reference,referenceRatio:imageReferenceRatio,preserveFace,presentation:imagePresentation,highResolution,aspectRatio:selectedRatio,artStyle});
      const source=await puterImageData(result.source);
      const image=new Image();image.src=source;await image.decode();
      const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
      const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');ctx.drawImage(image,0,0);
      const [rw,rh]=result.ratio.split(':').map(Number);
      const [targetWidth,targetHeight]=studioDimensions(result.ratio,resolution);
      if((selectedRatio&&canvas.width*rh!==canvas.height*rw)||(resolution!=='auto'&&(canvas.width!==targetWidth||canvas.height!==targetHeight))){
        const formatted=await formatImagePortrait916(source,'',false,result.ratio,'classic',resolution);
        const finalImage=new Image();finalImage.src=formatted;await finalImage.decode();
        commitImageResult(formatted,'GPT Image 2.6 Sunburst · Puter',result.ratio,result.ratio+' · '+finalImage.naturalWidth+' × '+finalImage.naturalHeight,false);
      }else{
        const divisor=(a,b)=>b?divisor(b,a%b):a;
        const gcd=divisor(canvas.width,canvas.height);
        const actualRatio=canvas.width/gcd+':'+canvas.height/gcd;
        commitImageResult(canvas.toDataURL('image/png'),'GPT Image 2.6 Sunburst · Puter',result.ratio,actualRatio+' · '+canvas.width+' × '+canvas.height,true);
      }
      if(autoSave)await autosaveResult();
    }catch(e){const info=puterError(e);imageError=info.message;imageCloudFallback=info.fallback;if(autoSave)setProviderState(statusProvider,providerOutcome(imageError));}
    finally{imageBusy=false;render();}
    return;
  }
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),120000);
  try{
    const res=await fetch(`${import.meta.env.BASE_URL}api/image`,{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({prompt,aspectRatio:selectedRatio,artStyle,referenceImage:imageReference||undefined,presentation:imagePresentation,preserveFace,adultMode:Boolean(adult&&active==='adult'),adultModel,adultStyle,novaFocus:'auto',seed:Math.floor(Math.random()*4_294_967_295)+1,strictPrompt:true,cloudMode,smartArt:active==='image'&&cloudMode==='professional'}),signal:controller.signal
    });
    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error((data.error||data.code||'Сервер не повернув зображення.')+(Number.isInteger(data.providerCode)?' (Cloudflare '+data.providerCode+')':''));
    if(typeof data.image!=='string'||!data.image.startsWith('data:image/'))throw new Error('Сервер повернув некоректне зображення.');
    const ratio=['1:1','16:9','9:16'].includes(data.aspectRatio)?data.aspectRatio:'9:16';
    const source=await formatImagePortrait916(data.image, typeof data.title==='string'?data.title:'', data.poster===true,ratio,data.titleStyle,resolution);
    const [width,height]=studioDimensions(ratio,resolution);
    commitImageResult(source,typeof data.imageModel==='string'?data.imageModel:'',ratio,ratio+' · '+width+' × '+height,false);
    if(autoSave)await autosaveResult();
  }catch(e){
    imageError=e.name==='AbortError'?'Генерація перевищила 2 хвилини. Спробуй коротший опис або повтори пізніше.':e.message||'Не вдалося згенерувати зображення.';
    if(autoSave)setProviderState(statusProvider,providerOutcome(imageError));
  }finally{clearTimeout(timeout);imageBusy=false;render();}
}
async function executeWorkPipeline(){
 if(workBusy)return;
 const task=$('#work-task')?.value.trim();
 if(!task){workStatus='Введи завдання.';render();return;}
 const files=workScopes.files?workFiles.slice():[];
 const topic=workPipelineTopic.trim(),kind=workPipelineKind;
 if(!window.confirm('Виконати завдання? '+(topic?'Публічна тема буде передана пошуковим сервісам. ':'')+(files.length?'Витяги '+files.length+' документів будуть передані AI, але не пошуковим сервісам. ':'')+'Результат буде підготовлено у форматі '+kind.toUpperCase()+'.'))return;
 workTaskDraft=task;workBusy=true;workPlan='';workReports=[];workTruncated=false;workResultType='pipeline';workPreparedFile=null;
 workPipelineSteps=WORK_STEPS.map(()=> 'pending');
 const controller=new AbortController();workController=controller;
 workStatus='Виконую багатокрокове завдання…';render();
 const timer=setTimeout(()=>controller.abort(),180000);
 try{
  const result=await runWorkPipeline({task,topic,files,kind,signal:controller.signal,
   onStep:(i,state)=>{workPipelineSteps[i]=state;render();},
   request:async(path,body,signal)=>{
    const response=await fetch(`${import.meta.env.BASE_URL}api/${path}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(data.error||'Не вдалося виконати запит.');
    return data;
   }});
  if(controller.signal.aborted)throw Error('Зупинено.');
  workPlan=result.text;workReports=result.reports;workTruncated=result.truncated;
  if(result.bytes)workPreparedFile={kind:result.kind,bytes:result.bytes};
  workStatus=result.bytes?'Матеріал і файл готові. Завантаж файл окремою кнопкою.':result.exportError?'Текст готовий, але файл не створено: '+result.exportError:'Отримано неповний матеріал.';
 }catch(e){workPipelineSteps=workPipelineSteps.map(state=>state==='running'?(controller.signal.aborted?'cancelled':'error'):state);workStatus=controller.signal.aborted?'Завдання зупинено.':e.message||'Помилка робочого завдання.';}
 finally{clearTimeout(timer);workBusy=false;workController=null;render();}
}
async function executeLocalWork(operation){
 if(workBusy)return;
 if(!workScopes.files||!workFiles.length){workStatus='Дозволь роботу з обраними файлами та додай документи.';render();return;}
 workSearchDraft=$('#work-search')?.value.trim()||workSearchDraft;
 workBusy=true;workPlan='';workReports=[];workTruncated=false;workResultType='local';workPreparedFile=null;workPipelineSteps=[];
 const controller=new AbortController();workController=controller;
 workStatus='Локальна обробка…';render();
 try{
  const result=await localWork(workFiles.slice(),operation,workSearchDraft,{onProgress:(n,total)=>{
   if(controller.signal.aborted)throw Error('Зупинено.');
   const status=$('#work-status');if(status)status.textContent='Читаю файл '+n+' / '+total;
  }});
  if(controller.signal.aborted)throw Error('Зупинено.');
  workPlan=result.text;workReports=result.reports;
  workStatus='Локальна операція завершена. Нічого не надіслано до AI.'+(result.partial?' Частину даних не прочитано.':'');
 }catch(e){workStatus=controller.signal.aborted?'Завдання зупинено.':e.message||'Помилка локальної обробки.';}
 finally{workBusy=false;workController=null;render();}
}
async function createWorkPlan(mode='plan'){
 const task=$('#work-task')?.value.trim();
 if(!task||workBusy)return;
 const files=workScopes.files?workFiles.slice():[];
 if(mode==='execute'&&files.length&&!window.confirm('Надіслати AI витягнутий текст із '+files.length+' вибраних файлів? Не надсилай секретні дані.'))return;
 workTaskDraft=task;workBusy=true;workPlan='';workReports=[];workTruncated=false;workResultType=mode;workPreparedFile=null;workPipelineSteps=[];
 const controller=new AbortController();workController=controller;
 workStatus='NOVA готує завдання…';render();
 let timeout;
 try{
  let attachment;
  if(mode==='execute'&&files.length){
   const prepared=await prepareWorkDocuments(files,{onProgress:(n,total)=>{if(controller.signal.aborted)throw Error('Зупинено.');workStatus='Читаю файл '+n+' / '+total;const el=$('#work-status');if(el)el.textContent=workStatus;}});
   attachment=prepared.attachment;workReports=prepared.reports;
  }
  if(controller.signal.aborted)throw Error('Зупинено.');
  workStatus='NOVA формує '+(mode==='plan'?'план':'результат')+'…';render();
  timeout=setTimeout(()=>controller.abort(),90000);
  const response=await fetch(`${import.meta.env.BASE_URL}api/chat`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({stream:false,messages:[{role:'user',content:makeWorkPrompt(task,files,mode,Boolean(attachment))}],attachment}),signal:controller.signal});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.error||'AI-сервер тимчасово недоступний.');
  if(controller.signal.aborted)throw Error('Зупинено.');
  const reply=parseWorkReply(data);workPlan=reply.text;workTruncated=reply.truncated;
  workStatus=workTruncated?'Отримано неповну відповідь.':mode==='plan'?'План готовий. Зовнішніх дій не виконано.':'Текстовий результат готовий. Оригінальні файли не змінено.';
 }catch(error){workStatus=controller.signal.aborted?'Завдання зупинено.':error.message||'Не вдалося виконати завдання.';}
 finally{clearTimeout(timeout);workBusy=false;workController=null;render();}
}
function downloadWorkPlan(){ if(!workPlan)return;const blob=new Blob([workPlan],{type:'text/plain;charset=utf-8'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='NOVA-work-'+Date.now()+'.txt';link.click();setTimeout(()=>URL.revokeObjectURL(url),30000); }
async function saveWorkPlan(){
 if(!workDirectory||!workPlan||workBusy)return;
 if(!window.confirm('Створити новий TXT-файл в обраній папці?'))return;
 const name='NOVA-work-'+(globalThis.crypto?.randomUUID?.()||Date.now())+'.txt';
 try{
  const file=await workDirectory.getFileHandle(name,{create:true});
  const writer=await file.createWritable();
  try{await writer.write(workPlan);await writer.close();}catch(e){await writer.abort().catch(()=>{});throw e;}
  workStatus='Результат записано: '+name;
 }catch(error){workStatus='Не вдалося записати файл у папку.';}render();
}
async function askNOVA(text, options={}) {
  const route=selectTools(text,{attachment:options.attachment,manualResearch:options.research===true,autoResearch:autoResearchEnabled});
  options={...options,research:route.tool==='research'};
  const speaker=characterIdentity(activeCharacter).name;
  const initialCount=messages.length;
  const requestChatId=activeConversationId;
  const endpoint=options.attachment?.kind==='image'?'vision':'chat';
  const requestVoiceSession=voiceConversationMode?voiceSessionId:null;
  if(voiceConversationMode){setVoicePhase('thinking');setVoiceNotice('Питання надіслано. Чекаю відповідь AI…');}
  chatBusy=true;
  render();
  const controller=new AbortController();
  const turn=requestVoiceSession!==null?{controller,session:requestVoiceSession,interrupted:false,resume:false}:null;
  if(turn)voiceRequest=turn;
  const timeout=setTimeout(()=>controller.abort(),turn?45000:90000);
  let reply=null;
  try {
    if(route.blocked){messages.push({role:'nova',text:'Не виконую інтернет-пошук: запит порожній, задовгий або може містити приватні дані. Сформулюй коротку публічну тему без секретів і адрес сайтів.'});return;}
    const math=route.tool==='math'?route.answer:null;
    if(math!==null){messages.push({role:'nova',text:math});return;}
    if(!options.attachment&&!options.research){
      const style=learnStyle(store.get(PROFILE_KEY,null),text);
      if(style.locked){
        messages.push({role:'nova',text:'Цей параметр задано вручну. Щоб дозволити його автоматичну зміну, відкрий Інструменти → Особиста пам’ять → Профіль і проєкти.'});
        return;
      }
      if(style.changed){
        const saved=store.set(PROFILE_KEY,style.profile);
        messages.push({role:'nova',text:saved?'Домовилися. Збережено побажання щодо стилю: '+PROFILE_OPTIONS[style.key][style.option].toLocaleLowerCase('uk-UA')+'.':'Не вдалося зберегти побажання на пристрої.'});
        return;
      }
    }
    const suggestedName = !options.attachment && !options.research ? nameSuggestion(messages) : null;
    const command = !options.attachment&&!options.research?memoryCommand(text):null;
    if (command) {
      messages.push({role:'nova',text:rememberFact(command.value)});
      return;
    }
    let autoSaved=false;
    if(autoMemoryEnabled&&!options.attachment&&!options.research){
      const candidate=automaticMemory(personalMemory,messages,true);
      if(candidate.status==='added')autoSaved=writePersonalMemory(candidate.items);
    }
    if(suggestedName){
      if(autoSaved){
        messages.push({role:'nova',text:'Приємно познайомитися, '+suggestedName+'! Запам’ятала твоє ім’я в особистій пам’яті цього пристрою.'});
        return;
      }
      const already=knownName(personalMemory)===suggestedName;
      messages.push({role:'nova',text:already?'Рада знову спілкуватися з тобою!':'Приємно познайомитися! Можу зберегти твоє ім’я, щоб пам’ятати його в нових розмовах.',...(already?{}:{nameCandidate:suggestedName})});
      return;
    }
    const history=messages.slice(voiceConversationMode?-5:-20)
      .filter((m,i,items)=>!m.failed&&!(m.role==='nova'&&(m.text.startsWith('ДІАГНОСТИКА:')||m.text==='Модель не надіслала текстової відповіді. Спробуй ще раз.'))&&!(i===0&&m.role==='nova')&&!(i===items.length-1&&m.role==='user'&&m.text===text))
      .map(m=>({role:m.role==='nova'?'assistant':'user',content:String(m.text).slice(0,voiceConversationMode?500:2000)}));
    const payload={messages:[...history,{role:'user',content:text}],attachment:options.attachment||undefined,research:options.research===true,autoResearch:autoResearchEnabled,stream:!voiceConversationMode,voiceMode:voiceConversationMode,personalMemory:relevantMemory(personalMemory,memoryQuery(text,messages)),personalProfile:normalizeProfile(store.get(PROFILE_KEY,null)),relatedHistory:recallEnabled?recallHistory(characterChats(conversations,activeCharacter),activeConversationId,memoryQuery(text,messages)):[],persona:characterDescription(activeCharacter),adultTone:Boolean(adult&&adultTone),styleMemory:adult&&adultTone&&adultLearning?adultVocabulary:undefined};
    const requestChat=stream=>fetch(`${import.meta.env.BASE_URL}api/chat`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,stream}),signal:controller.signal});
    const result=endpoint==='vision'?await fetch(`${import.meta.env.BASE_URL}api/vision`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:text,image:options.attachment.image}),signal:controller.signal}):await requestChat(payload.stream);

    if(!result.ok) {
      const raw=await result.text();
      let data;
      try { data=JSON.parse(raw); } catch { data={error:raw}; }
      const diagnostics=Array.isArray(data.failures)
        ? data.failures.slice(0,3).map(item=>`${String(item.model||'model').replace('@cf/','')}: ${String(item.reason||'UNKNOWN')}`).join('; ')
        : '';
            throw new Error(`${data.code || `HTTP_${result.status}`}: ${data.error || 'Сервер не повернув відповідь.'}${diagnostics ? ' | Моделі: '+diagnostics : ''}`);
    }

    if(turn?.interrupted)return;
    const contentType=result.headers.get('content-type') || '';
    if(contentType.includes('text/event-stream') && result.body) {
      reply={role:'nova',speaker,text:'',autoMemorySaved:autoSaved};
      messages.push(reply);
      render();
      const replyEl=document.querySelector('.messages .message.nova:last-child .nova-answer-content');
      const reader=result.body.getReader();
      const decoder=new TextDecoder();
      let buffer='';

      const addChunk=(chunk)=>{
        if(!chunk) return;
        reply.text+=chunk;
        if(replyEl){const scroller=replyEl.closest('.messages');const follow=scroller&&scroller.scrollHeight-scroller.scrollTop-scroller.clientHeight<90;replyEl.innerHTML=renderAnswerMarkdown(reply.text);if(follow)scroller.scrollTop=scroller.scrollHeight;}
      };
      let terminal=false,streamFailure=null;
      const parseEvent=(event)=>{
        const data=event.split(/\r?\n/).filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trim()).join('\n');
        if(!data)return;
        if(data==='[DONE]'){terminal=true;return;}
        let packet;try{packet=JSON.parse(data);}catch{return;}
        if(packet.error)throw Error(typeof packet.error==='string'?packet.error:packet.error.message||'Помилка потоку AI.');
        const delta=packet?.choices?.[0]?.delta?.content ?? packet?.choices?.[0]?.message?.content ?? packet?.response ?? '';
        if(Array.isArray(delta))addChunk(delta.map(part=>typeof part==='string'?part:part?.text||'').join(''));
        else if(typeof delta==='string')addChunk(delta);
        const finish=packet?.choices?.[0]?.finish_reason??packet?.finish_reason;
        if(['length','max_tokens','max_output_tokens'].includes(finish))reply.truncated=true;
        if(finish||packet.done===true)terminal=true;
      };
      try{
        while(!terminal){
          const next=await reader.read();
          if(next.done){buffer+=decoder.decode();if(buffer.trim())parseEvent(buffer);break;}
          buffer+=decoder.decode(next.value,{stream:true});
          const events=buffer.split(/\r?\n\r?\n/);
          buffer=events.pop()||'';
          for(const event of events){parseEvent(event);if(terminal)break;}
        }
      }catch(error){streamFailure=error;}finally{void reader.cancel().catch(()=>{});}
      if(!reply.text.trim()){
        if(controller.signal.aborted)throw streamFailure||new DOMException('Aborted','AbortError');
        if(streamFailure&&/\b(?:429|3040|3036)\b|rate.limit|quota/i.test(streamFailure.message||''))throw streamFailure;
        // Retry only an empty stream; never replace already-visible partial output.
        const retry=await requestChat(false);
        const data=await retry.json();
        if(!retry.ok||typeof data.answer!=='string'||!data.answer.trim())throw Error(data.error||'Модель не повернула відповідь після повторної спроби.');
        reply.text=data.answer;reply.truncated=data.truncated===true;reply.sources=validResearchSources(data.sources);
      }else if(streamFailure){reply.truncated=true;throw streamFailure;}
    } else {
      const data=await result.json();
      if(turn?.interrupted)return;
      if(typeof data.answer!=='string'||!data.answer.trim()) throw new Error(data.error || 'Сервер не повернув текст відповіді.');
      messages.push({role:'nova',text:data.answer,truncated:data.truncated===true,sources:validResearchSources(data.sources),autoMemorySaved:autoSaved});
    }
  } catch(error) {
    if(turn?.interrupted)return;
    const detail=error?.name==='AbortError'
      ? `Час очікування вичерпано (${voiceConversationMode?45:90} секунд). AI-сервер не завершив відповідь.`
      : error?.message?.includes('Failed to fetch')
        ? 'Не вдалося з’єднатися з /api/'+endpoint+'. Перевір інтернет і повтори запит.'
        : `Помилка AI: ${error?.message || 'невідома помилка'}`;
    if(options.attachment&&activeConversationId===requestChatId&&active==='chat'&&!pendingAttachment){pendingAttachment=options.attachment;}
    if(reply) {reply.failed=true;reply.text=reply.text ? `${reply.text}\n\nДІАГНОСТИКА: ${detail}` : `ДІАГНОСТИКА: ${detail}`;}
    else messages.push({role:'nova',failed:true,text:`ДІАГНОСТИКА: ${endpoint==='vision'?'VISION_REQUEST_FAILED':'CHAT_REQUEST_FAILED'}. ${detail}${options.attachment&&pendingAttachment===options.attachment?' Вкладення залишено для повторної спроби.':''}`});
  } finally {
    clearTimeout(timeout);
    if(voiceRequest===turn)voiceRequest=null;
    if(turn?.interrupted){
      for(const m of messages.slice(initialCount))if(m.role==='nova'){m.failed=true;m.interrupted=true;}
      chatBusy=false;persistChat();
      const resume=turn.resume&&voiceConversationMode&&voiceSessionId===turn.session&&isVoiceScreen();
      if(resume){setVoicePhase('idle');setVoiceNotice('Відповідь зупинено. Слухаю тебе.');}
      render();if(resume)scheduleNextVoiceTurn(turn.session);return;
    }
    for(const m of messages.slice(initialCount))if(m.role==='nova'){m.speaker=speaker;if(!m.failed&&!route.blocked&&TOOL_LABELS[route.tool])m.usedTool=route.tool;if(!m.failed&&!m.truncated&&route.output&&route.tool!=='vision')m.suggestedExport=route.output;}
    chatBusy=false;
    persistChat();
    const newestReply=messages.slice().reverse().find(message=>message.role==='nova');
    render();
    const voiceSessionActive=requestVoiceSession!==null&&voiceConversationMode&&requestVoiceSession===voiceSessionId;
    const shouldSpeak=requestVoiceSession===null?voiceAutoSpeak&&isVoiceScreen():voiceSessionActive;
    if(shouldSpeak&&!newestReply?.failed&&newestReply?.text&&newestReply.text!==welcomeMessage.text&&!newestReply.text.startsWith('ДІАГНОСТИКА:')){
      const started=speakNOVA(newestReply.text,messageIdentity(newestReply).name);
      if(!started&&voiceSessionActive&&messageIdentity(newestReply).name!=='VEX')setVoiceNotice('NOVA отримала текст, але не змогла озвучити його. Перевір голос Android.');
    }else if(voiceSessionActive){
      setVoicePhase('idle');
      const errorText=newestReply?.text||'Сервер не повернув відповідь.';
      setVoiceNotice('NOVA не отримала відповідь від AI: '+errorText.slice(0,220));
    }
  }
}
async function compactImage(dataUrl){return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>{const canvas=document.createElement('canvas');const max=768,scale=Math.min(1,max/Math.max(img.width,img.height));canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL('image/jpeg',0.78));};img.onerror=()=>reject(new Error('Не вдалося підготувати зображення для збереження.'));img.src=dataUrl;});}
async function prepareReferenceImage(file,maxEdge=512){if(!file?.type.match(/^image\/(jpeg|png|webp)$/))throw new Error('Обери JPEG, PNG або WebP.');if(file.size>5*1024*1024)throw new Error('Фото має бути до 5 МБ.');const raw=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Не вдалося прочитати фото.'));reader.readAsDataURL(file);});return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>{const scale=Math.min(1,maxEdge/Math.max(img.width,img.height));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL('image/jpeg',0.84));};img.onerror=()=>reject(new Error('Браузер не зміг підготувати фото.'));img.src=raw;});}
async function saveDraft(type, text, image='') { const item={type,text,image,date:new Intl.DateTimeFormat('uk-UA',{day:'2-digit',month:'short'}).format(new Date())}; library.unshift(item);if(!store.set('nova-library',library)){library.shift();throw new Error('Бібліотека пристрою переповнена. Видали старі записи й повтори.');}let cloudWarning='';if(session&&supabase&&!image){const {data,error}=await supabase.from('library_items').insert({user_id:session.user.id,type,prompt:text}).select('id').single();if(error){item.cloudError=true;store.set('nova-library',library);cloudWarning='Збережено лише на цьому пристрої: хмарна синхронізація не вдалася.';}if(data?.id){item.cloudId=data.id;store.set('nova-library',library);}}return {cloudWarning};}
async function loadCloudLibrary(){if(!session||!supabase)return;const {data,error}=await supabase.from('library_items').select('id,type,prompt,created_at').order('created_at',{ascending:false});if(error){console.error('Cloud library load failed',error);return;}if(data){const fmt=d=>new Intl.DateTimeFormat('uk-UA',{day:'2-digit',month:'short'}).format(new Date(d));const localImages=library.filter(x=>x.image);const cloudItems=data.map(x=>({type:x.type,text:x.prompt,date:fmt(x.created_at),cloud:true,cloudId:x.id}));const unsynced=library.filter(x=>!x.image&&!x.cloud&&!data.some(y=>y.prompt===x.text&&y.type===x.type));library=[...localImages,...unsynced,...cloudItems];try{store.set('nova-library',library);}catch(e){console.warn('Library local cache limit',e);}}}
async function loadDesktopApplications(){
  const bridge=window.NovaDesktop||window.NovaVoice;
  if(!bridge?.listApplications)return;
  try { const listed=await bridge.listApplications();workDesktopApps=Array.isArray(listed)?listed:JSON.parse(listed);render(); } catch { workDesktopApps=[]; }
}

function findSpokenApplication(command){
  const text=command.toLowerCase();
  const aliases={chrome:['chrome','хром','гугл'],edge:['edge','едж','майкрософт'],explorer:['провідник','папк'],notepad:['блокнот','notepad'],calculator:['калькулятор','calc'],youtube:['youtube','ютуб'],maps:['maps','мап','карти'],settings:['налаштуван','settings']};
  return workDesktopApps.find(app=>(aliases[app.id]||[app.label.toLowerCase()]).some(alias=>text.includes(alias)));
}

function updatePendingAppUI(){
  const select=$('#work-app-select'), open=$('#open-work-app'), notice=$('#work-voice-notice');
  if(select)select.value=workPendingApp;
  if(open)open.disabled=!workPendingApp;
  if(notice&&workPendingApp){const app=workDesktopApps.find(item=>item.id===workPendingApp);notice.textContent=`Розпізнано: ${app?.label||'програма'}. Підтвердь відкриття кнопкою нижче.`;}
}

function applyWorkVoiceCommand(rawCommand){
  const task=$('#work-task'), notice=$('#work-voice-notice');
  const command=String(rawCommand||'').trim();
  if(!task||!command)return;
  task.value=command;workTaskDraft=command.slice(0,1800);
  const normalized=command.toLowerCase();
  const spokenApp=findSpokenApplication(command);
  if(spokenApp){workScopes.apps=true;workPendingApp=spokenApp.id;workActionQueue=[{title:`Відкрити програму: ${spokenApp.label}`}];updatePendingAppUI();}
  else if(/запусти|відкрий програм|launch/.test(normalized)){workScopes.apps=true;workActionQueue=[{title:`Дія у програмі: ${command}`}];if(notice)notice.textContent='Яку саме програму відкрити? Назви доступну програму зі списку нижче.';}
  else if(/відкрий|open/.test(normalized)){workScopes.browser=true;workActionQueue=[{title:`Браузерна дія: ${command}`}];}
  else {workActionQueue=[{title:`Робоче завдання: ${command}`}];}
  store.set('nova-work-scopes',workScopes);store.set('nova-work-action-queue',workActionQueue);
  if(notice&&!spokenApp)notice.textContent='Команду розпізнано. Перевір текст і створюй план або список дій.';
}

function startWorkVoiceCommand(){
  const notice=$('#work-voice-notice');
  if(!SpeechRecognition&&nativeVoice()){workVoiceListening=true;if(notice)notice.textContent='Слухаю команду…';window.NovaVoice.listen();return;}
  if(!SpeechRecognition){if(notice)notice.textContent='Голосові команди недоступні на цьому пристрої.';return;}
  const recognition=new SpeechRecognition();
  recognition.lang='uk-UA';recognition.interimResults=false;recognition.maxAlternatives=1;
  if(notice)notice.textContent='Слухаю команду…';
  recognition.onresult=event=>{
    applyWorkVoiceCommand(event.results[0]?.[0]?.transcript);
  };
  recognition.onerror=()=>{if(notice)notice.textContent='Не вдалося розпізнати команду. Спробуй ще раз або введи текст.';};
  recognition.start();
}

function installWorkConsole(){
  const task=$('#work-task');
  if(!task||$('#work-console'))return;
  const console=document.createElement('section');
  console.id='work-console';
  console.className='work-console';
  const queued=workActionQueue.length?`<ul>${workActionQueue.map(item=>`<li><b>${esc(item.title)}</b><small>Очікує твого окремого підтвердження</small></li>`).join('')}</ul>`:'';
  console.innerHTML=`<b>КОНСОЛЬ ДІЙ NOVA</b><p>Обери, для чого підготувати кроки. NOVA не натискає кнопки, не керує програмами та не змінює дані без окремого підтвердження.</p><button type="button" class="secondary" id="work-voice-command">🎙 Сказати команду</button><small id="work-voice-notice">Скажи, наприклад: «Відкрий сайт і підготуй перевірку» або «Запусти програму та створи список кроків».</small><label><input type="checkbox" data-work-scope="files" ${workScopes.files?'checked':''}> Обрані файли й папки</label><label><input type="checkbox" data-work-scope="browser" ${workScopes.browser?'checked':''}> Браузер: підготувати дії та перевірки</label><label><input type="checkbox" data-work-scope="apps" ${workScopes.apps?'checked':''}> Програми: підготувати послідовність дій</label><button type="button" class="secondary" id="build-work-queue">＋ Створити список дій</button>${queued}`;
  task.closest('label')?.after(console);
  const appBridge=window.NovaDesktop||window.NovaVoice;
  if(appBridge?.openApplication){
    const launcher=document.createElement('div');
    launcher.className='work-app-launcher';
    launcher.innerHTML=`<label>Програма для відкриття<select id="work-app-select"><option value="">Обери програму…</option>${workDesktopApps.map(app=>`<option value="${esc(app.id)}" ${workPendingApp===app.id?'selected':''}>${esc(app.label)}</option>`).join('')}</select></label><button type="button" class="secondary" id="open-work-app" ${workPendingApp?'':'disabled'}>↗ Підтвердити відкриття</button>`;
    console.querySelector('#work-voice-command')?.after(launcher);
  } else {
    const note=document.createElement('small');note.className='work-desktop-note';note.textContent='Відкривання програм доступне у Windows desktop-версії NOVA.';console.querySelector('#work-voice-command')?.after(note);
  }
  console.querySelectorAll('[data-work-scope]').forEach(input=>input.onchange=()=>{workScopes[input.dataset.workScope]=input.checked;store.set('nova-work-scopes',workScopes);});
  console.querySelector('#work-voice-command')?.addEventListener('click',startWorkVoiceCommand);
  console.querySelector('#work-app-select')?.addEventListener('change',event=>{workPendingApp=event.target.value;updatePendingAppUI();});
  console.querySelector('#open-work-app')?.addEventListener('click',async()=>{
    const appInfo=workDesktopApps.find(app=>app.id===workPendingApp);if(!appInfo||!appBridge)return;
    if(!window.confirm(`Відкрити «${appInfo.label}» на цьому пристрої?`))return;
    const opened=await appBridge.openApplication(appInfo.id);const result=typeof opened==='string'?JSON.parse(opened):opened;
    workStatus=result.ok?`Відкрито: ${result.label}.`:(result.error||'Не вдалося відкрити програму.');render();
  });
  console.querySelector('#build-work-queue')?.addEventListener('click',()=>{
    const taskText=task.value.trim()||'Поточне завдання';
    workActionQueue=[];
    if(workScopes.files)workActionQueue.push({title:`Перевірити обрані файли для: ${taskText}`});
    if(workScopes.browser)workActionQueue.push({title:'Відкрити та перевірити потрібні сторінки у браузері'});
    if(workScopes.apps)workActionQueue.push({title:'Підготувати кроки у вибраних програмах'});
    if(!workActionQueue.length)workActionQueue.push({title:'Уточнити область роботи перед будь-якою дією'});
    store.set('nova-work-action-queue',workActionQueue);workStatus='Список дій сформовано. Кожну зовнішню дію NOVA виконує лише після окремого підтвердження.';render();
  });
}

function installAdultCreativeControls(){
  const prompt=$('#adult-prompt');
  if(!prompt||$('#adult-creative-controls'))return;
  const controls=document.createElement('section');
  controls.id='adult-creative-controls';
  controls.className='adult-creative-controls';
  controls.innerHTML=`<b>Реалістичний персонаж</b><small>Лише вигаданий повнолітній образ. Вибір додається до промпту.</small><label>Тип персонажа</label><div class="chips"><button type="button" data-adult-model="feminine" class="${adultModel==='feminine'?'selected':''}">Жіночий</button><button type="button" data-adult-model="masculine" class="${adultModel==='masculine'?'selected':''}">Чоловічий</button><button type="button" data-adult-model="androgynous" class="${adultModel==='androgynous'?'selected':''}">Андрогінний</button></div><label>Візуальний стиль</label><div class="chips"><button type="button" data-adult-style="photorealistic" class="${adultStyle==='photorealistic'?'selected':''}">Fashion photo</button><button type="button" data-adult-style="cinematic" class="${adultStyle==='cinematic'?'selected':''}">Cinematic</button><button type="button" data-adult-style="gothic" class="${adultStyle==='gothic'?'selected':''}">Gothic</button></div><label>Готові безпечні деталі</label><div class="chips"><button type="button" data-adult-preset="full-length editorial pose, elegant evening outfit, detailed fabric, violet rim lighting">Повний зріст</button><button type="button" data-adult-preset="close-up beauty portrait, detailed skin texture, soft studio lighting, fashion magazine composition">Портрет</button><button type="button" data-adult-preset="dark gothic fashion, moonlit castle, dramatic violet light, confident pose">Готична сцена</button></div>`;
  prompt.closest('label')?.before(controls);
  controls.querySelectorAll('[data-adult-model]').forEach(button=>button.onclick=()=>{adultModel=button.dataset.adultModel;store.set('nova-adult-image-model',adultModel);installAdultCreativeControls();render();});
  controls.querySelectorAll('[data-adult-style]').forEach(button=>button.onclick=()=>{adultStyle=button.dataset.adultStyle;store.set('nova-adult-image-style',adultStyle);installAdultCreativeControls();render();});
  controls.querySelectorAll('[data-adult-preset]').forEach(button=>button.onclick=()=>{imagePrompt=(prompt.value.trim()+' '+button.dataset.adultPreset).trim();prompt.value=imagePrompt;prompt.focus();});
}

function bind(){
  bindRefinedChat();
  bindAssistantTools();
  bindNovaHome();
  installPersonalMemory();
  document.querySelectorAll('.download-image').forEach(button=>button.addEventListener('click',downloadGeneratedImage));
  installWorkConsole();
  installAdultCreativeControls();
  document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>{active=b.dataset.go;render();});
  $('#new-chat')?.addEventListener('click',newChat);
  document.querySelectorAll('[data-open-chat]').forEach(b=>b.onclick=()=>openChat(b.dataset.openChat));
  document.querySelectorAll('[data-delete-chat]').forEach(b=>b.onclick=()=>deleteChat(b.dataset.deleteChat));
  document.querySelectorAll('[data-suggestion]').forEach(b=>b.onclick=()=>{const input=$('#chat-input');if(input){input.value=b.dataset.suggestion;input.focus();}});
  document.querySelectorAll('[data-save-name],[data-dismiss-name]').forEach(b=>b.onclick=()=>{
    if(chatBusy)return;
    const m=messages[Number(b.dataset.saveName??b.dataset.dismissName)];
    if(!m||m.role!=='nova'||!m.nameCandidate||m.nameDecision)return;
    if(b.hasAttribute('data-save-name')){
      const result=saveConfirmedName(personalMemory,m.nameCandidate);
      if(result.status!=='duplicate'&&(result.status!=='added'||!writePersonalMemory(result.items))){b.textContent='Не вдалося зберегти';return;}
      m.nameDecision='saved';
      m.text+='\n\nІм’я збережено в особистій пам’яті цього пристрою.';
    }else m.nameDecision='dismissed';
    persistChat();render();
  });
  document.querySelectorAll('[data-continue-answer]').forEach(b=>b.onclick=()=>{if(chatBusy)return;const m=messages[Number(b.dataset.continueAnswer)];if(!m)return;const text='Продовж обірвану відповідь точно з місця зупинки, не повторюй попередній текст. Ось останній фрагмент: '+m.text.slice(-1400);messages.push({role:'user',text});persistChat();askNOVA(text);});
  document.querySelectorAll('[data-copy-answer]').forEach(button=>{
    const status=button.nextElementSibling;
    let feedbackTimer;
    button.onclick=async()=>{
      clearTimeout(feedbackTimer);
      status.textContent='';
      try{
        await navigator.clipboard.writeText(button.dataset.copyAnswer);
        status.textContent='Скопійовано';
      }catch{
        status.textContent='Не вдалося скопіювати';
      }
      feedbackTimer=setTimeout(()=>{status.textContent='';},2400);
    };
  });
  $('#open-voice-room')?.addEventListener('click',()=>{active='voice';render();});
  $('#chat-voice-mode')?.addEventListener('click',()=>{active='voice';render();});
  $('#voice-back')?.addEventListener('click',()=>{stopVoiceRoom();active='chat';render();});
  $('#voice-room-start')?.addEventListener('click',()=>{unlockNOVAVoice();if(!voiceInputSupported&&!nativeVoice()){setVoiceNotice('На цьому Android WebView голосове введення недоступне. Відкрий NOVA AI у Chrome.');return;}if(!voiceOutputSupported&&!nativeVoice()){setVoiceNotice('На цьому пристрої недоступне озвучення. Перевір налаштування синтезу мовлення Android.');return;}if(voiceConversationMode){if(!voiceListening)startVoiceInput();return;}voiceSessionId++;voiceConversationMode=true;voiceAutoSpeak=true;voiceSendAfterRecognition=true;store.set('nova-voice-conversation-mode',true);store.set('nova-voice-autospeak',true);store.set('nova-voice-send-after-recognition',true);render();startVoiceInput();});
  $('#voice-room-replay')?.addEventListener('click',()=>{void replayLocalVex();});
  $('#voice-room-stop')?.addEventListener('click',()=>{stopVoiceRoom();render();});
  $('#voice-room-test')?.addEventListener('click',()=>{unlockNOVAVoice();speakNOVA('Привіт! Мене звати '+characterIdentity(activeCharacter).name+'. Тепер ми можемо розмовляти голосом.');});
  $('#voice-input')?.addEventListener('click',startVoiceInput);
  $('#voice-conversation')?.addEventListener('click',()=>{unlockNOVAVoice();voiceConversationMode=!voiceConversationMode;store.set('nova-voice-conversation-mode',voiceConversationMode);if(voiceConversationMode){voiceSessionId++;voiceAutoSpeak=true;voiceSendAfterRecognition=true;store.set('nova-voice-autospeak',true);store.set('nova-voice-send-after-recognition',true);setVoiceNotice('Голосовий діалог увімкнено. Говори після сигналу.');startVoiceInput();}else{stopVoiceRoom();}const b=$('#voice-conversation');if(b){b.textContent=voiceConversationMode?'■ Завершити діалог':'☎ Голосовий діалог';b.setAttribute('aria-pressed',String(voiceConversationMode));}});
  $('#voice-autospeak')?.addEventListener('change',event=>{voiceAutoSpeak=event.target.checked;store.set('nova-voice-autospeak',voiceAutoSpeak);});
  $('#voice-send-after-recognition')?.addEventListener('change',event=>{voiceSendAfterRecognition=event.target.checked;store.set('nova-voice-send-after-recognition',voiceSendAfterRecognition);});
  $('#voice-test')?.addEventListener('click',()=>{unlockNOVAVoice();speakNOVA('Привіт. Мене звати '+characterIdentity(activeCharacter).name+'. Голосовий канал працює.');});
  document.querySelectorAll('[data-export-index]').forEach(button=>button.onclick=async()=>{
    const message=messages[Number(button.dataset.exportIndex)],kind=button.dataset.exportKind;
    const status=button.closest('.nova-export-answer').querySelector('[role=status]');
    if(chatBusy||!message||message.failed||message.truncated)return;
    button.disabled=true;status.textContent='Створюю файл…';
    try{status.textContent=await downloadAnswerFile(message,kind);}catch(error){status.textContent=error.message||'Не вдалося створити файл.';}finally{button.disabled=false;}
  });
  $('#nova-speak-reply')?.addEventListener('click',()=>{
    const reply=messages[Number($('#nova-speech-reply').value)];
    if(!reply)return;
    $('#nova-chat-toolbox').close();
    speakNOVA(reply.text,messageIdentity(reply).name);
  });
  $('#chat-input')?.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();$('#chat-form')?.requestSubmit();}});
  $('#chat-form')?.addEventListener('submit',async e=>{e.preventDefault();const input=$('#chat-input'),text=input.value.trim()||(pendingAttachment?.kind==='image'?'Опиши та проаналізуй це зображення.':pendingAttachment?'Підсумуй зміст цього документа.':'');if(!text||chatBusy)return;unlockNOVAVoice();learnAdultVocabulary(text);messages.push({role:'user',text:pendingAttachment?.kind==='image'?text+' [Фото: '+pendingAttachment.name+']':text});persistChat();const options={attachment:pendingAttachment,research:researchNext};pendingAttachment=null;researchNext=false;await askNOVA(text,options);});
  $('#clear-chat')?.addEventListener('click',()=>{if(chatBusy)return;pendingAttachment=null;researchNext=false;messages=[characterWelcome(activeCharacter)];persistChat();render();});
  $('#clear-persona')?.addEventListener('click',()=>switchCharacter(null));
  const promptInput=$('#image-prompt');
  function syncPromptUndo(){const undo=$('#undo-image-prompt');if(undo)undo.disabled=imageBusy||!promptUndo||promptUndo.after!==imagePrompt;}
  function clearTranslation(){translationPreview=null;translationNotice='';const preview=$('#translation-preview');if(preview)preview.replaceChildren();const notice=$('#translation-notice');if(notice)notice.textContent='';}
  promptInput?.addEventListener('input',e=>{imagePrompt=e.target.value;promptUndo=null;clearTranslation();syncPromptUndo();});
  const openPromptTools=()=>{render();const panel=$('#studio-prompt-tools');if(panel)panel.open=true;};
  $('#translate-image-prompt')?.addEventListener('click',async()=>{
   if(!promptInput||imageBusy||translationBusy)return;
   const original=promptInput.value;
   if(!original.trim()){translationNotice='Спочатку введи опис.';openPromptTools();return;}
   if(!/[а-яіїєґ]/iu.test(original)){translationNotice='Опис не містить кирилиці. Переклад не потрібен.';openPromptTools();return;}
   if(!confirm('Надіслати опис до Cloudflare AI для перекладу англійською? Переклад використовує частину квоти.'))return;
   translationBusy=true;translationPreview=null;translationNotice='';openPromptTools();
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
   try{
    const res=await fetch(import.meta.env.BASE_URL+'api/translate-prompt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:original}),signal:controller.signal});
    const data=await res.json();
    if(!res.ok)throw Error(typeof data.error==='string'?data.error:'Переклад недоступний.');
    if(typeof data.translation!=='string'||!data.translation.trim()||data.translation.length>1800)throw Error('Некоректний переклад.');
    if(imagePrompt===original){translationPreview={original,text:data.translation};translationNotice='Перевір переклад, особливо назви та точні написи.';}
   }catch(e){if(imagePrompt===original)translationNotice=e.name==='AbortError'?'Час перекладу вичерпано. Оригінал збережено.':e.message||'Переклад недоступний.';}
   finally{clearTimeout(timer);translationBusy=false;if(active==='image')openPromptTools();}
  });
  $('#translated-prompt')?.addEventListener('input',e=>{if(translationPreview)translationPreview.text=e.target.value;});
  $('#apply-translated-prompt')?.addEventListener('click',()=>{
   if(imageBusy||!translationPreview||translationPreview.original!==imagePrompt)return;
   const next=translationPreview.text.trim();if(!next||next.length>1800)return;
   promptUndo={before:imagePrompt,after:next};imagePrompt=next;clearTranslation();openPromptTools();
  });
  $('#discard-translated-prompt')?.addEventListener('click',()=>{clearTranslation();openPromptTools();});
  function applyTool(id){
    if(!promptInput||imageBusy)return;
    const status=$('#prompt-tool-status');
    try{const before=promptInput.value,after=applyPromptTool(before,id);if(after===before){if(status)status.textContent='Цей шаблон уже є в описі.';return;}promptUndo={before,after};imagePrompt=after;promptInput.value=after;clearTranslation();syncPromptUndo();if(status)status.textContent='Опис оновлено. Перевір його перед генерацією.';}
    catch(error){if(status)status.textContent=error.message;}
  }
  document.querySelectorAll('[data-prompt-preset]').forEach(b=>b.onclick=()=>applyTool(b.dataset.promptPreset));
  $('#enhance-image-prompt')?.addEventListener('click',()=>applyTool('enhance'));
  $('#undo-image-prompt')?.addEventListener('click',()=>{if(!promptInput||imageBusy||!promptUndo||promptUndo.after!==imagePrompt)return;imagePrompt=promptUndo.before;promptInput.value=imagePrompt;promptUndo=null;clearTranslation();syncPromptUndo();const status=$('#prompt-tool-status');if(status)status.textContent='Попередній опис відновлено.';});
  document.querySelectorAll('[data-photo-tool]').forEach(b=>b.onclick=()=>{
    if(imageBusy||!imageReference)return;
    studioEditPreset=b.dataset.photoTool;studioEditDetails='';render();$('#photo-tool-details')?.focus();
  });
  $('#photo-tool-details')?.addEventListener('input',e=>{studioEditDetails=e.target.value;});
  $('#apply-photo-tool')?.addEventListener('click',()=>{
    if(imageBusy||!imageReference)return;
    try{imagePrompt=buildEditPrompt(studioEditPreset,studioEditDetails);imageError='Опис підготовлено. Перевір його та натисни «Генерувати за фото».';render();$('#image-prompt')?.focus();}
    catch(error){imageError=error.message;render();}
  });
  $('#studio-ratio')?.addEventListener('change',e=>{studioRatio=['1:1','9:16','16:9'].includes(e.target.value)?e.target.value:'auto';});
  $('#studio-export')?.addEventListener('change',e=>{studioExport=['png','jpg','webp'].includes(e.target.value)?e.target.value:'png';});
  $('#studio-resolution')?.addEventListener('change',e=>{studioResolution=['hd','fhd','qhd'].includes(e.target.value)?e.target.value:'auto';});
  $('#studio-style')?.addEventListener('change',e=>{studioArtStyle=['photo','gothic','cyberpunk','fantasy','anime','render3d'].includes(e.target.value)?e.target.value:'auto';});
  $('#horde-quality')?.addEventListener('change',e=>{if(HORDE_QUALITY.some(([id])=>id===e.target.value)){hordeQuality=e.target.value;saveHordeSettings();}});
  $('#horde-model')?.addEventListener('change',e=>{hordeModel=hordeModels.some(m=>m.name===e.target.value)?e.target.value:'';saveHordeSettings();});
  $('#horde-fit')?.addEventListener('change',e=>{hordeFit=e.target.value==='contain'?'contain':'cover';saveHordeSettings();});
  $('#refresh-horde-models')?.addEventListener('click',refreshHordeModels);
  $('#studio-provider')?.addEventListener('change',e=>{studioProvider=['puter','horde'].includes(e.target.value)?e.target.value:'cloudflare';studioHighQuality=false;imageCloudFallback=false;imageError='';render();});
  $('#studio-cloud-mode')?.addEventListener('change',e=>{studioCloudMode=e.target.value==='professional'?'professional':'economy';});
  $('#studio-high-quality')?.addEventListener('change',e=>{studioHighQuality=e.target.checked;});
  $('#image-reference-file')?.addEventListener('change',async event=>{const file=event.target.files?.[0];if(!file)return;try{const prepared=await prepareReferenceImage(file,1536);const fallback=await prepareReferenceImage(file);const img=new Image();img.src=prepared;await img.decode();imagePuterReference=prepared;imageReference=fallback;imageReferenceRatio=img.naturalWidth===img.naturalHeight?'1:1':img.naturalWidth>img.naturalHeight?'16:9':'9:16';imageReferenceName=file.name;studioEditPreset='';studioEditDetails='';imageError='';render();}catch(error){imageError=error.message||'Не вдалося підготувати фото.';render();}});
  $('#clear-image-reference')?.addEventListener('click',()=>{imageReference='';imagePuterReference='';imageReferenceRatio='';imageReferenceName='';studioEditPreset='';studioEditDetails='';imageError='';render();});
  document.querySelectorAll('[data-presentation]').forEach(b=>b.onclick=()=>{imagePresentation=b.dataset.presentation;render();});
  $('#preserve-face')?.addEventListener('change',event=>{preserveFace=event.target.checked;});
  $('#local-photo-file')?.addEventListener('change',e=>{const file=e.target.files?.[0];e.target.value='';if(file)void launchLocalEditor(file);});
  $('#local-edit-generated')?.addEventListener('click',async()=>{if(imageResultOwner!=='image'||!imageResult)return;try{await launchLocalEditor(await (await fetch(imageResult)).blob());}catch(error){imageError=error.message;render();}});
  document.querySelectorAll('[data-gallery-local]').forEach(b=>b.onclick=()=>{const item=galleryImages.find(x=>x.id===b.dataset.galleryLocal);if(item)void launchLocalEditor(item.blob);});
  $('#view-generated-image')?.addEventListener('click',()=>{if(imageResultOwner==='image')openImageViewer(imageResult);});
  document.querySelectorAll('[data-gallery-face]').forEach(b=>b.onclick=()=>{const item=galleryImages.find(x=>x.id===b.dataset.galleryFace);if(item)void launchFaceEditor(item.blob,item.text);});
  $('#face-enhance-generated')?.addEventListener('click',async()=>{if(imageBusy||imageResultOwner!=='image'||!imageResult)return;const source=imageResult,description=imageResultPrompt;try{const blob=await (await fetch(source)).blob();if(active==='image'&&source===imageResult)await launchFaceEditor(blob,description);}catch(error){imageError=error.message;render();}});
  $('#edit-generated-image')?.addEventListener('click',async()=>{if(imageBusy||imageEditPreparing||!imageResult||imageResultOwner!=='image')return;const source=imageResult;try{const blob=await (await fetch(source)).blob();if(active==='image'&&source===imageResult)await editStudioImage(blob,'Попереднє зображення NOVA');}catch(error){imageError=error.message||'Фото недоступне.';render();}});
  $('#horde-cancel')?.addEventListener('click',()=>hordeController?.abort());
  document.querySelectorAll('[data-image-variation]').forEach(button=>button.onclick=()=>{
   if(imageBusy||imageEditPreparing||active!=='image'||imageResultOwner!=='image')return;
   try{
    const next=variationPrompt(imageResultPrompt,button.dataset.imageVariation);
    if(imagePrompt.trim()&&imagePrompt.trim()!==imageResultPrompt.trim()&&imagePrompt.trim()!==next&&!confirm('Замінити поточний незавершений опис варіантом останньої генерації?'))return;
    promptUndo={before:imagePrompt,after:next};imagePrompt=next;imageError='Опис варіанта підготовлено. Перевір його та натисни «Створити зображення».';
    imageCloudFallback=false;render();$('#image-prompt')?.focus();
   }catch(error){imageError=error.message;render();}
  });
  $('#check-image-providers')?.addEventListener('click',checkImageProviders);
  $('#generate-image')?.addEventListener('click',()=>{if(!providerCheckBusy)generateImage();});
  $('#generate-cloud-image')?.addEventListener('click',()=>generateImage('cloudflare'));
  $('#generate-adult-image')?.addEventListener('click',generateImage);
  $('#save-image-concept')?.addEventListener('click',async()=>{if(active==='image'){await autosaveResult();render();return;}const text=imageResultPrompt.trim();if(text&&imageResult){try{const {cloudWarning}=await saveDraft('image',text,await compactImage(imageResult));imageError=cloudWarning||'Зображення та опис збережено до Library.';}catch(e){imageError=e.message;}render();}});
  $('#gallery-search-form')?.addEventListener('submit',e=>{e.preventDefault();galleryQuery=$('#gallery-search')?.value||'';render();});
  $('#gallery-clear-search')?.addEventListener('click',()=>{galleryQuery='';render();});
  $('#gallery-sort')?.addEventListener('change',e=>{gallerySort=e.target.value;render();});
  $('#gallery-format')?.addEventListener('change',e=>{galleryFormat=e.target.value;render();});
  $('#gallery-favorites')?.addEventListener('click',()=>{galleryFavorites=!galleryFavorites;render();});
  document.querySelectorAll('[data-gallery-favorite]').forEach(b=>b.onclick=async()=>{
    const id=b.dataset.galleryFavorite,item=galleryImages.find(x=>x.id===id);if(!item||galleryFavoritePending.has(id))return;
    galleryFavoritePending.add(id);b.disabled=true;
    try{const {url,...record}=item;record.favorite=item.favorite!==true;await imageLibrary.put(record);if(galleryImages.includes(item))item.favorite=record.favorite;}
    catch(error){galleryNotice='Не вдалося змінити обране.';}
    finally{galleryFavoritePending.delete(id);if(active==='library')render();}
  });
  $('#cloud-gallery-select')?.addEventListener('change',e=>{cloudGallerySelected=e.target.value;});
  for(const action of ['upload','list','restore','delete'])$('#cloud-gallery-'+action)?.addEventListener('click',()=>void runCloudGallery(action));
  $('#gallery-backup')?.addEventListener('click',()=>void exportGalleryBackup());
  $('#gallery-restore')?.addEventListener('change',e=>{const file=e.target.files?.[0];if(file)void restoreGalleryBackup(file);});
  $('#gallery-import')?.addEventListener('change',e=>{void importGalleryFiles(Array.from(e.target.files||[]));});
  document.querySelectorAll('[data-gallery-view]').forEach(b=>b.onclick=()=>{const item=galleryImages.find(x=>x.id===b.dataset.galleryView);if(item)openImageViewer(item.url);});
  document.querySelectorAll('[data-gallery-edit]').forEach(b=>b.onclick=()=>{const item=galleryImages.find(x=>x.id===b.dataset.galleryEdit);if(item)void editStudioImage(item.blob,'Зображення з бібліотеки NOVA');});
  document.querySelectorAll('[data-gallery-download]').forEach(b=>b.onclick=()=>{const item=galleryImages.find(x=>x.id===b.dataset.galleryDownload);if(item)downloadGalleryImage(item);});
  document.querySelectorAll('[data-gallery-remove]').forEach(b=>b.onclick=async()=>{if(!confirm('Видалити це зображення з локальної бібліотеки?'))return;const item=galleryImages.find(x=>x.id===b.dataset.galleryRemove);if(!item||galleryFavoritePending.has(item.id))return;try{await imageLibrary.remove(item.id);galleryImages=galleryImages.filter(x=>x.id!==item.id);URL.revokeObjectURL(item.url);if(imageSavedId===item.id){imageSavedId='';imageSaveNotice='';}galleryNotice='Зображення видалено з бібліотеки.';}catch{galleryNotice='Не вдалося видалити зображення.';}render();});
  document.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{library.splice(+b.dataset.remove,1);store.set('nova-library',library);render();});
  $('#music-file')?.addEventListener('change',async event=>{const file=event.target.files?.[0];if(!file)return;if(!isSupportedAudio(file)){musicNotice='Обери аудіофайл.';render();return;}if(file.size>50*1024*1024){musicNotice='Файл більший за 50 МБ. Стисни його або вибери інший.';render();return;}try{musicNotice='Зчитую аудіофайл…';render();const duration=await audioDuration(file),id=globalThis.crypto?.randomUUID?.()||`track-${Date.now()}`;await audioStore.put(id,file);const track={id,name:file.name.replace(/\.[^.]+$/,''),duration,mime:file.type||'audio/unknown',instruments:'',url:URL.createObjectURL(file)};musicTracks.unshift(track);if(!store.set('nova-music-tracks',musicTracks.map(({url,...item})=>item))){musicTracks.shift();URL.revokeObjectURL(track.url);await audioStore.remove(id);throw new Error('Не вдалося зберегти каталог пісень у браузері.');}musicNotice='Пісню збережено локально. Додай або підтвердь інструменти після прослуховування.';render();}catch(error){musicNotice=error.message||'Не вдалося зберегти аудіофайл.';render();}});
  document.querySelectorAll('[data-check-track]').forEach(b=>b.onclick=()=>{const track=musicTracks.find(item=>item.id===b.dataset.checkTrack),input=document.querySelector(`[data-track-instruments="${b.dataset.checkTrack}"]`);if(!track)return;track.instruments=input?.value.trim()||'';store.set('nova-music-tracks',musicTracks.map(({url,...item})=>item));musicNotice=track.instruments?`Склад для «${track.name}» збережено: ${track.instruments}.`:'Прослухай трек і впиши інструменти для точного промпту. Автоматичного AI-розпізнавання тут немає.';render();});
  document.querySelectorAll('[data-prompt-track]').forEach(b=>b.onclick=()=>{const track=musicTracks.find(item=>item.id===b.dataset.promptTrack),input=document.querySelector(`[data-track-instruments="${b.dataset.promptTrack}"]`);if(!track)return;track.instruments=input?.value.trim()||track.instruments||'інструменти не вказані';store.set('nova-music-tracks',musicTracks.map(({url,...item})=>item));musicPrompt=`Створи оригінальну композицію, натхнену моїм завантаженим треком «${track.name}» (${formatDuration(track.duration)}). Інструментальний склад: ${track.instruments}. Передай подібний настрій, динаміку та енергію, але не копіюй мелодію, вокал, текст або впізнавані елементи оригіналу. Додай темну кінематографічну атмосферу NOVA AI.`;render();});
  document.querySelectorAll('[data-remove-track]').forEach(b=>b.onclick=async()=>{const track=musicTracks.find(item=>item.id===b.dataset.removeTrack);if(track){if(track.url)URL.revokeObjectURL(track.url);try{await audioStore.remove(track.id);}catch(error){console.warn('NOVA audio delete failed',error);}musicTracks=musicTracks.filter(item=>item.id!==track.id);store.set('nova-music-tracks',musicTracks.map(({url,...item})=>item));render();}});
  $('#copy-music-prompt')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(musicPrompt);const button=$('#copy-music-prompt');if(button)button.textContent='✓ Скопійовано';}catch{}});
  $('#enable-adult')?.addEventListener('click',()=>{adult=true;store.set('nova-adult',true);render();}); $('#disable-adult')?.addEventListener('click',()=>{adult=false;adultTone=false;adultLearning=false;store.set('nova-adult',false);store.set('nova-adult-tone',false);store.set('nova-adult-learning',false);render();});
  $('#adult-tone')?.addEventListener('change',event=>{adultTone=event.target.checked;if(!adultTone)adultLearning=false;store.set('nova-adult-tone',adultTone);store.set('nova-adult-learning',adultLearning);render();});
  $('#adult-learning')?.addEventListener('change',event=>{adultLearning=Boolean(adultTone&&event.target.checked);store.set('nova-adult-learning',adultLearning);render();});
  $('#clear-adult-vocabulary')?.addEventListener('click',()=>{adultVocabulary=[];store.set('nova-adult-vocabulary',adultVocabulary);render();});
  $('#work-task')?.addEventListener('input',e=>{workTaskDraft=e.target.value.slice(0,1800);});
  $('#work-files')?.addEventListener('change',event=>{
    if(workBusy)return;const selected=Array.from(event.target.files||[]);
    if(selected.length>MAX_WORK_FILES){workStatus='Обери не більше 5 файлів.';render();return;}
    workFiles=selected;workReports=[];workStatus=workFiles.length?'Обрано файлів: '+workFiles.length+'. Вміст ще не передано AI.':'Файли не обрано.';render();
  });
  $('#clear-work-files')?.addEventListener('click',()=>{if(workBusy)return;workFiles=[];workReports=[];workStatus='Файли прибрано.';render();});
  $('#work-search')?.addEventListener('input',e=>{workSearchDraft=e.target.value.slice(0,160);});
  document.querySelectorAll('[data-local-work]').forEach(button=>button.onclick=()=>executeLocalWork(button.dataset.localWork));
  $('#work-pipeline-topic')?.addEventListener('input',e=>{workPipelineTopic=e.target.value.slice(0,240);});
  $('#work-pipeline-kind')?.addEventListener('change',e=>{workPipelineKind=e.target.value;});
  $('#run-work-pipeline')?.addEventListener('click',executeWorkPipeline);
  $('#download-prepared-work')?.addEventListener('click',()=>{
   if(workBusy||!workPreparedFile)return;
   try{workStatus=downloadPreparedBytes(workPreparedFile.bytes,workPreparedFile.kind);}catch(e){workStatus=e.message;}
   render();
  });
  $('#cancel-work-task')?.addEventListener('click',()=>workController?.abort());
  $('#execute-work-task')?.addEventListener('click',()=>createWorkPlan('execute'));
  document.querySelectorAll('[data-work-export]').forEach(button=>button.onclick=async()=>{
    if(workBusy||workTruncated||!workPlan)return;button.disabled=true;
    try{workStatus=await downloadAnswerFile({text:workPlan},button.dataset.workExport);}catch(e){workStatus=e.message;}
    render();
  });
  $('#choose-work-folder')?.addEventListener('click',async()=>{if(!window.showDirectoryPicker){workStatus='Цей браузер не підтримує вибір папки. Можна завантажити план на пристрій.';render();return;}try{workDirectory=await window.showDirectoryPicker({mode:'readwrite'});workStatus=`Обрано папку «${workDirectory.name}». NOVA ще нічого в ній не змінювала.`;}catch{workStatus='Папку не обрано.';}render();});
  $('#create-work-plan')?.addEventListener('click',()=>createWorkPlan('plan'));
  $('#download-work-plan')?.addEventListener('click',downloadWorkPlan);
  $('#save-work-plan')?.addEventListener('click',saveWorkPlan);
  document.querySelectorAll('[data-character]').forEach(b=>b.onclick=()=>switchCharacter(b.dataset.character==='NOVA'?null:characterDescription({name:b.dataset.character,description:b.dataset.intro})));
  document.querySelectorAll('[data-custom-character]').forEach(b=>b.onclick=()=>{const p=customCharacters.find(x=>String(x.id)===b.dataset.customCharacter);if(p)switchCharacter({name:p.name,description:p.description});});
  bindCharacterPortraits();
  document.querySelectorAll('[data-delete-character]').forEach(b=>b.onclick=e=>{e.stopPropagation();customCharacters=customCharacters.filter(x=>String(x.id)!==String(b.dataset.deleteCharacter));store.set('nova-characters',customCharacters);render();});
  $('#new-character')?.addEventListener('click',()=>{const host=$('#character-create');host.innerHTML=`<form class="studio-card character-form" id="character-form"><h3>Створити персонажа</h3><label>Ім’я<input id="character-name" maxlength="32" placeholder="Ім’я" required></label><label>Характер та вступ<textarea id="character-description" maxlength="1800" placeholder="Хто він/вона і з чого починає розмову..." required></textarea></label><p class="notice" id="character-save-status" role="status"></p><button class="primary" type="submit">Створити</button></form>`;$('#character-form').addEventListener('submit',e=>{e.preventDefault();const name=$('#character-name').value.trim(),description=$('#character-description').value.trim(),status=$('#character-save-status');if(!name||!description){status.textContent='Заповни ім’я та опис персонажа.';return;}if([...CHARACTER_CARDS,...customCharacters].some(p=>p.name.toLocaleLowerCase()===name.toLocaleLowerCase())){status.textContent='Персонаж із таким ім’ям уже існує.';return;}const id=globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2,8)}`;customCharacters=[{id,name,description},...customCharacters];if(store.set('nova-characters',customCharacters)){characterNotice='Персонажа збережено на цьому пристрої.';render();}else status.textContent='Не вдалося зберегти персонажа.';});});
  $('#open-auth')?.addEventListener('click',()=>{$('#app').insertAdjacentHTML('beforeend',authModal());bindAuth();});
  $('#open-settings')?.addEventListener('click',()=>{$('#app').insertAdjacentHTML('beforeend',authModal());bindAuth();});
}
function bindAuth(){ $('#close-auth')?.addEventListener('click',()=>$('.modal-backdrop')?.remove()); document.querySelectorAll('[data-auth-mode]').forEach(button=>button.addEventListener('click',()=>{authMode=button.dataset.authMode;authNotice='';$('.modal-backdrop')?.remove();$('#app').insertAdjacentHTML('beforeend',authModal());bindAuth();})); $('#sign-out')?.addEventListener('click',async()=>{const {error}=await supabase?.auth.signOut();if(error){authNotice=error.message;render();return;}session=null;activateAccountMemory(null);render();}); $('#auth-form')?.addEventListener('submit',async e=>{e.preventDefault();const email=$('#auth-email')?.value.trim(),password=$('#auth-password')?.value,confirm=$('#auth-password-confirm')?.value;const form=$('#auth-form');const button=form?.querySelector('button');if(authMode==='register'&&password!==confirm){authNotice='Паролі не збігаються.';render();return;}if(button)button.disabled=true;const result=authMode==='register'?await supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin}}):await supabase.auth.signInWithPassword({email,password});if(result.error){authNotice=result.error.message;render();return;}session=result.data.session;activateAccountMemory(session?.user?.id);if(!session){authNotice=authMode==='register'?'Лист для підтвердження надіслано. Підтвердь email, потім увійди.':'Потрібне підтвердження email. Перевір пошту та увійди повторно.';authMode='login';$('.modal-backdrop')?.remove();$('#app').insertAdjacentHTML('beforeend',authModal());bindAuth();return;}authNotice='';await loadCloudLibrary();render();});}
async function initializeCloud(){if(!supabase)return;const {data}=await supabase.auth.getSession();session=data.session;activateAccountMemory(session?.user?.id);if(session)await loadCloudLibrary();supabase.auth.onAuthStateChange((_event,next)=>{session=next;activateAccountMemory(session?.user?.id);setTimeout(async()=>{if(session)await loadCloudLibrary();render();},0);});}
await initializeCloud();
await hydrateImageGallery();
await hydratePortraits();
setInterval(()=>{if(accountMemoryId&&accountSyncState?.enabled&&navigator.onLine)void syncAccountMemory();},60000);
window.addEventListener('online',scheduleAccountSync);
window.addEventListener('storage',e=>{
 if(!accountMemoryId||e.key!==accountMemoryKey(accountMemoryId))return;
 const saved=store.get(accountMemoryKey(accountMemoryId),null);
 if(!saved?.enabled){activateAccountMemory(null);render();return;}
 if(!Array.isArray(saved.notes))return;
 accountSyncEpoch++;accountSyncBusy=false;accountSyncState=saved;personalMemory=normalizeMemory(saved.notes);
 $('.personal-memory-panel')?.dispatchEvent(new Event('nova-memory-refresh'));scheduleAccountSync();
});
loadDesktopApplications();
render();
hydrateMusicTracks();
if ('serviceWorker' in navigator) navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);


function validResearchSources(value){
  const providers=['Wikipedia','GDELT','Crossref','GitHub'];
  return Array.isArray(value)?value.filter(s=>typeof s?.title==='string'&&safeSourceUrl(s.url)).slice(0,12).map(s=>({title:s.title.slice(0,240),url:safeSourceUrl(s.url),provider:providers.includes(s.provider)?s.provider:'Wikipedia',date:typeof s.date==='string'&&/^\d{4}(?:-\d{2}){0,2}$/.test(s.date)?s.date:'',dateKind:['indexed','published','updated'].includes(s.dateKind)?s.dateKind:''})):[];
}
function renderResearchSources(value){
  const sources=validResearchSources(value);
  const labels={indexed:'Індексація',published:'Публікація',updated:'Оновлення'};
  return sources.length?'<div class="nova-sources"><b>Знайдені джерела</b>'+sources.map((s,i)=>'<a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">['+(i+1)+'] '+esc(s.title)+'</a><small>'+esc(s.provider)+(s.date?' · '+esc(labels[s.dateKind]||'Дата')+': '+esc(s.date):'')+'</small>').join('')+'</div>':'';
}
async function prepareChatPhoto(file){
 if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>8*1024*1024)throw Error('Обери JPEG, PNG або WebP до 8 МБ.');
 const url=URL.createObjectURL(file);
 try{
  const img=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error('Не вдалося прочитати фото.'));image.src=url;});
  if(!img.width||!img.height)throw Error('Зображення порожнє.');
  const canvas=document.createElement('canvas'),scale=Math.min(1,1280/Math.max(img.width,img.height));
  canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  let data=canvas.toDataURL('image/jpeg',.85);if(data.length>1400000)data=canvas.toDataURL('image/jpeg',.65);
  if(data.length>1400000)throw Error('Фото завелике після підготовки.');
  return data;
 }finally{URL.revokeObjectURL(url);}
}
function bindAssistantTools(){
 const input=$('#nova-chat-file');if(!input)return;
 const status=$('#nova-chat-attachment'),remove=$('#nova-remove-attachment'),preview=$('#nova-chat-photo-preview'),research=$('#nova-research');
 let version=0;
 const refresh=()=>{
  const indicator=$('#nova-tool-indicator'),photo=pendingAttachment?.kind==='image';
  if(indicator){indicator.hidden=!pendingAttachment&&!researchNext;indicator.textContent=pendingAttachment?'Вкладення: '+pendingAttachment.name:researchNext?'Інтернет-пошук увімкнено':'';}
  status.textContent=pendingAttachment?(photo?'Фото: '+pendingAttachment.name+' — буде передано до AI лише після надсилання.':pendingAttachment.kind==='pdf'?'Файл: '+pendingAttachment.name+' — прочитано '+pendingAttachment.pagesRead+' із '+pendingAttachment.pageCount+' сторінок.'+(pendingAttachment.truncated?' Передається лише частина тексту (до 10 000 символів, максимум 40 сторінок).':'')+(pendingAttachment.emptyPages?' Сторінки без тексту: '+pendingAttachment.emptyPages+'.':'')+' Надсилання лише після запиту.':'Файл: '+pendingAttachment.name+' — '+(pendingAttachment.truncated?'перші 10 000 із '+pendingAttachment.characters+' символів (решта не передається).':'буде передано AI з наступним запитом.')):'';
  preview.hidden=!photo;if(photo)preview.src=pendingAttachment.image;else preview.removeAttribute('src');
  remove.hidden=!pendingAttachment;remove.disabled=chatBusy;research.disabled=chatBusy||Boolean(pendingAttachment);research.checked=researchNext;
 };
 refresh();
 research.onchange=e=>{researchNext=e.target.checked;refresh();};
 const auto=$('#nova-auto-research');auto.onchange=e=>{if(store.set('nova-auto-research',e.target.checked))autoResearchEnabled=e.target.checked;else auto.checked=autoResearchEnabled;};
 remove.onclick=()=>{version++;pendingAttachment=null;input.value='';refresh();};
 input.onchange=async()=>{
  const file=input.files?.[0];if(!file)return;
  const id=++version;pendingAttachment=null;refresh();
  try{
   if(/^image\//.test(file.type)){
    status.textContent='Готую фото…';const image=await prepareChatPhoto(file);
    if(id!==version||!input.isConnected||chatBusy)return;
    pendingAttachment={kind:'image',name:file.name.slice(0,160),image};researchNext=false;refresh();return;
   }
   if(/\.pdf$/i.test(file.name)){
    status.textContent='Читаю PDF…';
    const doc=await readPdf(file,{onProgress:(page,total)=>{if(id===version&&input.isConnected)status.textContent='Читаю PDF: сторінка '+page+' / '+total;}});
    if(id!==version||!input.isConnected||chatBusy)return;
    pendingAttachment=doc;researchNext=false;refresh();return;
   }
   if(/\.docx$/i.test(file.name)){
    status.textContent='Читаю документ Word…';const doc=await readDocx(file);
    if(id!==version||!input.isConnected||chatBusy)return;
    pendingAttachment=doc;researchNext=false;refresh();return;
   }
   if(file.size>80000||!/\.(txt|md|csv|json|log|js|py|html|css|xml|ya?ml)$/i.test(file.name))throw Error('Підтримуються фото JPEG/PNG/WebP, PDF і DOCX до 8 МБ та текстові файли до 80 КБ.');
   const content=await file.text();if(id!==version||!input.isConnected||chatBusy)return;
   if(!content.trim()||content.includes('\0'))throw Error('Файл порожній або не текстовий.');
   if(content.length>10000)throw Error('Файл завеликий: скороти до 10 000 символів.');
   pendingAttachment={name:file.name.slice(0,160),text:content};researchNext=false;refresh();
  }catch(e){if(id===version&&input.isConnected)status.textContent=e.message||'Не вдалося прочитати файл.';}
 };
}

function novaChatNav(){return [['home','Головна'],['chat','Чат'],['library','Бібліотека'],['modes','Режими'],['settings','Налаштування']].map(([id,label])=>`<button class="nav-item ${id==='chat'?'active':''}" ${id==='settings'?'id="nova-chat-settings"':'data-go="'+(id==='modes'?'home':id)+'"'}><span>${novaHomeIcon(id)}</span><small>${label}</small></button>`).join('');}
function bindRefinedChat(){
  bindUkrainianVoice();
  const screen=$('.nova-refined-chat');if(!screen)return;
  const history=$('#nova-chat-history'),toggle=$('#nova-chat-history-toggle');
  toggle.onclick=()=>{history.hidden=!history.hidden;toggle.setAttribute('aria-expanded',String(!history.hidden));};
  $('#nova-chat-new').onclick=newChat;
  installChatTheme(screen,store);
  const settings=$('#nova-chat-toolbox');
  $('#nova-chat-settings')?.addEventListener('click',()=>{if(settings&&!settings.open)settings.showModal();});
  const closeSettings=()=>{if(settings?.open)settings.close();};
  $('#nova-close-chat-settings')?.addEventListener('click',closeSettings);
  $('#nova-done-chat-settings')?.addEventListener('click',closeSettings);
  screen.querySelectorAll('.nova-answer-content pre').forEach(pre=>{const code=pre.querySelector('code');if(!code)return;const copy=document.createElement('button');copy.type='button';copy.className='nova-copy-block';copy.textContent='Копіювати блок';copy.onclick=async()=>{try{await navigator.clipboard.writeText(code.textContent);copy.textContent='Скопійовано';}catch{copy.textContent='Не вдалося скопіювати';}};pre.after(copy);});
  const scroller=screen.querySelector('.messages');
  if(scroller)requestAnimationFrame(()=>{if(scroller.isConnected)scroller.scrollTop=scroller.scrollHeight;});
}

function characterAvatar(identity,header=false){const photo=characterPhoto(identity.name);return photo?'<img class="nova-character-avatar '+(header?'nova-chat-portrait':'')+bundledPortraitClass(identity.name,photo)+'" src="'+esc(photo)+'" alt="'+esc(identity.name)+'"/>':'<span class="nova-character-avatar '+(header?'nova-chat-portrait':'')+'" style="background:'+esc(identity.color)+'" aria-label="'+esc(identity.name)+'">'+esc(identity.icon)+'</span>';}

function characterWelcome(persona){const name=characterChatKey(persona);return persona?{role:'nova',speaker:name,text:'Привіт! Я '+name+'. '+(characterCard(name)?.intro||'Готовий до розмови.')+'.'}:{...welcomeMessage};}
function switchCharacter(persona){
 if(chatBusy)return;
 if(voiceConversationMode||voiceListening||voicePhase==='speaking')stopVoiceRoom();
 persistChat();
 const old=characterChats(conversations,persona).find(x=>x.id!==activeConversationId)||characterChats(conversations,persona)[0];
 if(characterChatKey(activeCharacter)===characterChatKey(persona)){active='chat';render();return;}
 activeCharacter=persona;store.set('nova-active-character',persona);
 if(old){openChat(old.id);return;}
 newChat();
}
function bundledCharacterPhoto(name){
 return BUILTIN_NAMES.includes(name)?import.meta.env.BASE_URL+'characters/'+name.toLowerCase()+'.jpg':'';
}
const prefersSavedCharacterPhoto=name=>store.get('nova-use-saved-portrait-'+name,false);
function characterPhoto(name){
 const bundled=bundledCharacterPhoto(name);
 if(name==='NOVA'||(bundled&&!prefersSavedCharacterPhoto(name)))return bundled;
 return storedPortrait(name)||bundled;
}
async function saveCharacterPhotos(entries){
 await savePortraits(entries);
 for(const [name] of entries)if(name!=='NOVA'&&bundledCharacterPhoto(name))store.set('nova-use-saved-portrait-'+name,true);
}
function bundledPortraitClass(name,photo){
 return photo&&photo===bundledCharacterPhoto(name)?' bundled-character-'+name.toLowerCase():'';
}
function openCharacterPortrait(name){
 const source=characterPhoto(name);if(!source)return;
 const dialog=document.createElement('dialog');dialog.className='nova-character-portrait-dialog';
 const title=document.createElement('h2');title.id='nova-character-portrait-title';title.textContent=name;
 dialog.setAttribute('aria-labelledby',title.id);
 const img=document.createElement('img');img.src=source;img.alt='Портрет '+name;
 const close=document.createElement('button');close.type='button';close.className='secondary';close.textContent='Закрити';close.onclick=()=>dialog.close();
 dialog.append(title,img,close);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}
function characterCardHTML(p,custom=false){
 const photo=characterPhoto(p.name),id=characterIdentity({name:p.name}),name=esc(p.name);
 const chatAction=custom?'data-custom-character="'+esc(p.id)+'"':'data-character="'+name+'" data-intro="'+esc(p.intro)+'"';
 const saved=storedPortrait(p.name);
 const photoToggle=saved&&bundledCharacterPhoto(p.name)
  ? `<button type="button" class="secondary" data-character-photo-toggle="${name}">${prefersSavedCharacterPhoto(p.name)?'Показати стандартний портрет':'Показати збережений портрет'}</button>`
  : saved?`<button type="button" class="secondary" data-character-reset="${name}">Скинути портрет</button>`:'';
 return `<article class="nova-character-card">
  <div class="nova-character-card-overview">
   <div class="nova-character-card-art">${photo
    ? `<img src="${esc(photo)}" alt="${name}"/>`
    : `<span style="background:${esc(id.color)}">${esc(id.icon)}</span>`}</div>
   <div class="nova-character-card-copy">
    <h3>${name}</h3><strong>${esc(p.intro)}</strong><p>${esc(p.bio)}</p><small>${esc(p.skills)}</small>
   </div>
  </div>
  <div class="nova-character-card-controls">
   <div class="nova-character-card-buttons">
    <button class="primary" ${chatAction}>Відкрити чат</button>
    ${photo?`<button type="button" class="secondary" data-character-view="${name}">Переглянути портрет</button>`:''}
   </div>
   ${p.name!=='NOVA'?`<details class="nova-character-portrait-options">
    <summary>Налаштування портрета</summary>
    <div class="nova-character-actions">
     <label class="secondary">Обрати фото<input hidden type="file" accept="image/jpeg,image/png,image/webp" data-character-photo="${name}"></label>
     ${p.portraitPrompt?`<button type="button" class="secondary" data-character-generate="${name}">Створити портрет AI</button>`:''}
     ${photoToggle}
    </div>
   </details>`:''}
   ${custom?`<button class="secondary" data-delete-character="${esc(p.id)}">Видалити персонажа</button>`:''}
   <p role="status" class="nova-character-status"></p>
  </div>
 </article>`;
}
function bindCharacterPortraits(){
 document.querySelectorAll('[data-character-view]').forEach(b=>b.onclick=()=>openCharacterPortrait(b.dataset.characterView));
 const save=async(name,file)=>{const photo=await compressWallpaper(file);await saveCharacterPhotos([[name,photo]]);};
 $('#export-portraits')?.addEventListener('click',async()=>{const backup=makePortraitBackup(BUILTIN_NAMES.map(name=>[name,storedPortrait(name)]));if(!Object.keys(backup.portraits).length){characterNotice='Немає власних портретів для копіювання.';render();return;}try{const file=new File([JSON.stringify(backup)],'NOVA-portraits.json',{type:'application/json'});if(window.NovaVoice&&navigator.canShare?.({files:[file]})&&navigator.share){await navigator.share({files:[file],title:'Резервна копія NOVA'});}else{const url=URL.createObjectURL(file);const link=document.createElement('a');link.href=url;link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}characterNotice='Копію підготовлено. Перевір збереження файлу NOVA-portraits.json.';}catch{characterNotice='Не вдалося експортувати копію. Спробуй у Chrome.';}render();});
 $('#import-portraits')?.addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file||portraitBusy)return;portraitBusy=true;try{if(file.size>23000000)throw Error('Файл копії завеликий.');const entries=readPortraitBackup(JSON.parse(await file.text()));for(const [,data] of entries){const image=new Image();image.src=data;await image.decode();}if(!confirm('Відновити портрети: '+entries.map(([name])=>name).join(', ')+'? Інші персонажі залишаться без змін.'))return;await saveCharacterPhotos(entries);characterNotice='Відновлено портретів: '+entries.length+'.';}catch(e){characterNotice=e.message||'Не вдалося відновити портрети.';}finally{portraitBusy=false;render();}});
 document.querySelectorAll('[data-character-photo]').forEach(input=>input.onchange=async()=>{const file=input.files?.[0];if(!file)return;const status=input.closest('article').querySelector('[role=status]');try{await save(input.dataset.characterPhoto,file);characterNotice='Портрет збережено на цьому пристрої.';render();}catch(e){status.textContent=e.message;}});
 document.querySelectorAll('[data-character-photo-toggle]').forEach(button=>button.onclick=()=>{
  const name=button.dataset.characterPhotoToggle;
  store.set('nova-use-saved-portrait-'+name,!prefersSavedCharacterPhoto(name));
  render();
 });
 document.querySelectorAll('[data-character-reset]').forEach(button=>button.onclick=async()=>{
  if(!confirm('Скинути портрет персонажа?'))return;
  try{await savePortraits([[button.dataset.characterReset,'']]);render();}
  catch{button.closest('article').querySelector('[role=status]').textContent='Не вдалося скинути портрет.';}
 });
 document.querySelectorAll('[data-character-generate]').forEach(b=>b.onclick=async()=>{
  const name=b.dataset.characterGenerate,p=characterCard(name),status=b.closest('article').querySelector('[role=status]');
  if(!p?.portraitPrompt||b.disabled)return;
  b.disabled=true;status.textContent='Створюю портрет. Використовується квота Workers AI…';
  try{
   const res=await fetch(import.meta.env.BASE_URL+'api/image',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:p.portraitPrompt,novaFocus:'portrait',strictPrompt:true})});
   const data=await res.json();if(!res.ok||!data.image)throw Error(data.error||'Не вдалося створити портрет.');
   if(!/^data:image\/(?:jpeg|png|webp);base64,/i.test(data.image))throw Error('Некоректний формат зображення.');
   const blob=await (await fetch(data.image)).blob();await save(name,blob);
   characterNotice='Портрет '+name+' збережено.';if(active==='characters')render();
  }catch(e){status.textContent=e.message||'Помилка генерації.';}finally{b.disabled=false;}
 });
}

function availableCharacterVoices(){
 if(nativeVoice()){
  try{return JSON.parse(window.NovaVoice.getUkrainianVoices?.()||'[]');}catch{return [];}
 }
 return Array.from(window.speechSynthesis?.getVoices()||[]).filter(v=>/^uk(?:[-_]|$)/i.test(v.lang||''));
}
function bindUkrainianVoice(){
 const replay=$('#nova-vex-replay');if(replay)replay.onclick=()=>{void replayLocalVex();};const stop=$('#nova-vex-stop');if(stop)stop.onclick=()=>{stopLocalVex();try{window.speechSynthesis?.cancel();window.NovaVoice?.stopSpeaking();}catch{}setVoicePhase('idle');setVoiceNotice('VEX: озвучення зупинено.');};
 const select=$('#nova-uk-voice'),info=$('#nova-voice-info'),test=$('#nova-name-voice-test');
 if(!select||!info||!test)return;
 const speaker=characterIdentity(activeCharacter).name,key=characterVoiceKey(speaker);
 const local=$('#nova-vex-local-voice'),speed=$('#nova-vex-speed');
 if(speed){speed.value=String(vexSpeechSpeed(store.get('nova-vex-speech-speed',1.12)));if(!speed.value)speed.value='1.12';speed.onchange=()=>{if(!store.set('nova-vex-speech-speed',Number(speed.value)))speed.value=String(vexSpeechSpeed(store.get('nova-vex-speech-speed',1.12)));};}
 if(local){local.checked=store.get('nova-vex-local-voice',false)===true;local.disabled=!localVexSupported();local.onchange=()=>{if(!store.set('nova-vex-local-voice',local.checked)){local.checked=!local.checked;return;}if(!local.checked)stopLocalVex();else{voiceAutoSpeak=true;store.set('nova-voice-autospeak',true);const auto=$('#voice-autospeak');if(auto)auto.checked=true;void unlockLocalVex();}fill();};}
 const fill=()=>{
  if(!select.isConnected)return;
  const voices=availableCharacterVoices();
  const chosen=chooseCharacterVoice(voices,speaker,store.get(key,''),store.get('nova-uk-voice',''));
  select.replaceChildren();
  const auto=document.createElement('option');auto.value='';auto.textContent=speaker==='VEX'?'Автоматично: чоловічий голос':'Автоматичний вибір';select.append(auto);
  for(const v of voices){const option=document.createElement('option');option.value=v.voiceURI;option.textContent=v.name+' ('+v.lang+')';select.append(option);}
  const saved=store.get(key,'');select.value=voices.some(v=>v.voiceURI===saved)?saved:'';select.disabled=!voices.length;
  info.textContent=local?.checked?'Локальний голос Микита. Модель завантажиться при першому озвученні.':chosen?'Голос: '+chosen.name+' ('+chosen.lang+')':speaker==='VEX'?'Чоловічий голос не визначено. Якщо у списку немає потрібного голосу, встанови RHVoice з голосом Анатоль. Браузер має підтримувати доступ до цього системного голосу.':'Український голос не знайдено. Перевір налаштування синтезу мовлення Android.';
 };
 fill();
 if(window.speechSynthesis)window.speechSynthesis.onvoiceschanged=fill;
 select.onchange=()=>{store.set(key,select.value);fill();};
 test.onclick=()=>{unlockNOVAVoice();speakNOVA('Привіт! Мене звати '+speaker+'.',speaker);};
}
