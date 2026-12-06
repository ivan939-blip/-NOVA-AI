import test from 'node:test';
import assert from 'node:assert/strict';
import {piperTextChunks,piperIds,mykytaId,VEX_MODEL} from '../src/vex-voice-data.js';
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
