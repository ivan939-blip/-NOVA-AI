// Convert only known, standalone brand names for Ukrainian speech synthesis.
const SPOKEN_NAMES = {NOVA:'Нова',LUNA:'Луна',NYX:'Нікс',VEX:'Векс'};
export function speechText(text){
 return String(text??'').replace(/(^|[^\p{L}\p{N}_])(NOVA|LUNA|NYX|VEX)(?=$|[^\p{L}\p{N}_])/gu,(_,prefix,name)=>prefix+SPOKEN_NAMES[name]);
}

export function selectUkrainianVoice(voices,preferred=''){
 const uk=Array.from(voices||[]).filter(v=>/^uk(?:[-_]|$)/i.test(v.lang||''));
 return uk.find(v=>preferred&&v.voiceURI===preferred)||uk.find(v=>v.default)||uk.find(v=>/^uk[-_]ua$/i.test(v.lang||''))||uk[0]||null;
}
export function speechParameters(identity){
 const rate=Number(identity?.rate),pitch=Number(identity?.pitch);
 return {rate:Math.min(.98,Math.max(.82,Number.isFinite(rate)?rate:.92)),pitch:Math.min(1.08,Math.max(.86,Number.isFinite(pitch)?pitch:1))};
}

export function characterVoiceKey(speaker){return 'nova-uk-voice-'+String(speaker||'NOVA');}
export function chooseCharacterVoice(voices,speaker,preferred='',legacy=''){
 const uk=Array.from(voices||[]).filter(v=>/^uk(?:[-_]|$)/i.test(v.lang||''));
 const selected=uk.find(v=>preferred&&v.voiceURI===preferred);
 if(selected)return selected;
 // Web Speech and Android do not expose gender consistently. Only trust
 // explicit male labels or known male voice names, never pitch alone.
 if(speaker==='VEX')return uk.find(v=>/(?:^|[\s_-])(?:male|ostap|остап|dmytro|дмитро|mykola|микола|anatol|anatoliy|анатоль|анатолій|volodymyr|володимир)(?:$|[\s_-])/iu.test(v.name||'')&&!/female|жіноч/iu.test(v.name||''))||null;
 return selectUkrainianVoice(uk,speaker==='NOVA'?legacy:'');
}
