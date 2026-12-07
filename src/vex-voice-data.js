// Ukrainian Piper text model (not espeak): lower-case letters and interspersed PAD.
export const VEX_MODEL='https://huggingface.co/rhasspy/piper-voices/resolve/664c651454f055ed34bd83f09e024ffbc0da09ac/uk/uk_UA/ukrainian_tts/medium/uk_UA-ukrainian_tts-medium.onnx';
export const VEX_MODEL_CACHE='nova-voice-model-v1';
export function piperTextChunks(text){
 const cleaned=String(text??'').toLocaleLowerCase('uk-UA').normalize('NFC').replace(/[’ʼ‘]/gu,"'").replace(/ai/gi,'ей ай').replace(/[^а-яіїєґ\u0301\u0306\u0308 !',.?:;—-]+/giu,' ').replace(/\s+/g,' ').trim();
 const chunks=[];let chunk='';
 for(const word of cleaned.split(' ')){
  if(!word)continue;
  if(chunk&&chunk.length+word.length+1>160){chunks.push(chunk);chunk='';}
  if(word.length>160){for(let i=0;i<word.length;i+=160)chunks.push(word.slice(i,i+160));continue;}
  chunk+=(chunk?' ':'')+word;
 }
 if(chunk)chunks.push(chunk);
 return chunks;
}
export function piperIds(text,config){
 const map=config.phoneme_id_map;
 const ids=[...map['^']];
 for(const char of text){if(map[char]&&!['_','^','$'].includes(char))ids.push(...map[char],...map['_']);}
 ids.push(...map['$']);return ids;
}
export function mykytaId(config){
 if(config.phoneme_type!=='text'||config.num_speakers!==3||config.speaker_id_map?.mykyta!==1)throw Error('Несумісна конфігурація голосу Микита.');
 return config.speaker_id_map.mykyta;
}

export function vexSpeechSpeed(value){
 return typeof value==='number'&&Number.isFinite(value)?Math.max(.85,Math.min(1.3,value)):1.12;
}
export function vexSpeechScales(speed){
 return [.667,1/vexSpeechSpeed(speed),.8];
}
