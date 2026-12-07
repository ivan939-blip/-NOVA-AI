import {deflateRawSync} from 'node:zlib';
export const sampleXml='<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Тестовий документ NOVA</w:t></w:r></w:p><w:p><w:r><w:t>Сума: 750 доларів.</w:t></w:r></w:p></w:body></w:document>';
export function docxFixture(xml=sampleXml,method=8){
 const name=Buffer.from('word/document.xml'),data=Buffer.from(xml),packed=method===8?deflateRawSync(data):data;
 const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(method,8);local.writeUInt32LE(packed.length,18);local.writeUInt32LE(data.length,22);local.writeUInt16LE(name.length,26);
 const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(method,10);central.writeUInt32LE(packed.length,20);central.writeUInt32LE(data.length,24);central.writeUInt16LE(name.length,28);
 const e=Buffer.alloc(22);e.writeUInt32LE(0x06054b50);e.writeUInt16LE(1,8);e.writeUInt16LE(1,10);e.writeUInt32LE(central.length+name.length,12);e.writeUInt32LE(local.length+name.length+packed.length,16);
 return Buffer.concat([local,name,packed,central,name,e]);
}
