import test from 'node:test';
import assert from 'node:assert/strict';
import {piperTextChunks,piperIds,mykytaId,VEX_MODEL,vexSpeechSpeed,vexSpeechScales} from '../src/vex-voice-data.js';
test('Piper Ukrainian text is normalized and split into bounded chunks',()=>{
 assert.deepEqual(piperTextChunks('ПРИВІТ, Векс! AI 🖤'),['привіт, векс! ей ай']);
 assert.deepEqual(piperTextChunks(''),[]);
 assert.equal(piperTextChunks('а'.repeat(350)).join('').length,350);
 assert.ok(piperTextChunks('Привіт '.repeat(300)).every(x=>x.length<=160));
 assert.match(VEX_MODEL,/uk_UA-ukrainian_tts-medium\.onnx$/);
});
test('Piper text model uses BOS, padding and EOS, with explicit male speaker id',()=>{
 const config={phoneme_type:'text',num_speakers:3,speaker_id_map:{lada:0,mykyta:1,tetiana:2},phoneme_id_map:{'^':[1],'$':[2],'_':[0],'а':[12],'б':[13]}};
 assert.deepEqual(piperIds('аб',config),[1,12,0,13,0,2]);
 assert.equal(mykytaId(config),1);
 assert.throws(()=>mykytaId({...config,speaker_id_map:{mykyta:0}}));
});

test('speech speed changes model duration without resampling audio or altering other synthesis scales',()=>{
 assert.equal(vexSpeechSpeed(undefined),1.12);
 assert.equal(vexSpeechSpeed(Infinity),1.12);
 assert.equal(vexSpeechSpeed(3),1.3);
 assert.equal(vexSpeechSpeed(.2),.85);
 assert.deepEqual(vexSpeechScales(1),[.667,1,.8]);
 assert.deepEqual(vexSpeechScales(1.25),[.667,.8,.8]);
});
