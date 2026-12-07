import test from 'node:test';
import assert from 'node:assert/strict';
import {studioDimensions,studioStyle} from '../src/image-studio-settings.js';
test('exact pixel dimensions for all presets',()=>{
 for(const [preset,short,long] of [['hd',720,1280],['fhd',1080,1920],['qhd',1440,2560]]){
 assert.deepEqual(studioDimensions('9:16',preset),[short,long]);assert.deepEqual(studioDimensions('16:9',preset),[long,short]);assert.deepEqual(studioDimensions('1:1',preset),[long,long]);}
 assert.deepEqual(studioDimensions('1:1'),[1080,1080]);
});
test('style is allowlisted',()=>{assert.equal(studioStyle('constructor'),'');assert.equal(studioStyle('auto'),'');assert.match(studioStyle('anime'),/Anime/);});
