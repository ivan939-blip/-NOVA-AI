import test from 'node:test';
import assert from 'node:assert/strict';
import {readPortraitBackup,makePortraitBackup,isPortrait} from '../src/portrait-library.js';
const sample='data:image/jpeg;base64,AA==';
test('portrait backups preserve only named original portraits and never erase missing ones',()=>{
 const b=makePortraitBackup([['NOVA',sample],['LUNA',''],['NYX',sample],['VEX',''],['other',sample]]);
 assert.deepEqual(readPortraitBackup(b),[['NOVA',sample],['NYX',sample]]);
});
test('portrait backup rejects unknown keys and executable sources',()=>{
 for(const portraits of [{NOVA:'https://example.org/photo.jpg'},{LUNA:'data:image/svg+xml;base64,AA=='},{unknown:sample},{}])assert.throws(()=>readPortraitBackup({format:'nova-portraits',version:1,portraits}));
 assert.equal(isPortrait(sample),true);
});
