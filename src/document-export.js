// Small self-contained OOXML writer. No remote services, macros, formulas or executable content.
const encoder=new TextEncoder();
const xml=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const relNS='http://schemas.openxmlformats.org/package/2006/relationships';
const officeRel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const contentNS='http://schemas.openxmlformats.org/package/2006/content-types';
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(bytes){let crc=0xffffffff;for(const b of bytes)crc=crcTable[(crc^b)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
export function zipStored(entries){
 const chunks=[],central=[];let offset=0,centralSize=0;
 for(const [name,content] of Object.entries(entries)){
  const n=encoder.encode(name),d=encoder.encode(content),crc=crc32(d);
  const h=new Uint8Array(30+n.length),v=new DataView(h.buffer);
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,d.length,true);v.setUint32(22,d.length,true);v.setUint16(26,n.length,true);h.set(n,30);
  const c=new Uint8Array(46+n.length),cv=new DataView(c.buffer);
  cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x800,true);cv.setUint16(14,33,true);cv.setUint32(16,crc,true);cv.setUint32(20,d.length,true);cv.setUint32(24,d.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);c.set(n,46);
  chunks.push(h,d);central.push(c);offset+=h.length+d.length;centralSize+=c.length;
 }
 const e=new Uint8Array(22),ev=new DataView(e.buffer);
 ev.setUint32(0,0x06054b50,true);ev.setUint16(8,central.length,true);ev.setUint16(10,central.length,true);ev.setUint32(12,centralSize,true);ev.setUint32(16,offset,true);
 const out=new Uint8Array(offset+centralSize+e.length);let pos=0;for(const b of [...chunks,...central,e]){out.set(b,pos);pos+=b.length;}return out;
}
function packageTypes(overrides){return decl+'<Types xmlns="'+contentNS+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+overrides.map(([part,type])=>'<Override PartName="/'+part+'" ContentType="'+type+'"/>').join('')+'</Types>';}
function rels(items){return decl+'<Relationships xmlns="'+relNS+'">'+items.map(([id,type,target])=>'<Relationship Id="'+id+'" Type="'+officeRel+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>';}
function textInput(value){const text=String(value??'');if(!text.trim())throw Error('Немає тексту для експорту.');if(text.length>100000)throw Error('Відповідь завелика для експорту (до 100 000 символів).');return text.replace(/\r\n?/g,'\n');}
export function createWord(value){
 const text=textInput(value),ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 let code=false;
 const body=text.split('\n').map(line=>{
  if(/^\s*\x60{3}/.test(line)){code=!code;return '';}
  const heading=!code&&line.match(/^\s*#{1,6}\s+(.+)$/);
  const content=heading?heading[1]:line;
  const style=heading?'<w:rPr><w:b/><w:sz w:val="30"/></w:rPr>':code?'<w:rPr><w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/><w:sz w:val="20"/></w:rPr>':'';
  return '<w:p><w:r>'+style+'<w:t xml:space="preserve">'+xml(content)+'</w:t></w:r></w:p>';
 }).join('');
 return zipStored({
  '[Content_Types].xml':packageTypes([['word/document.xml','application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml']]),
  '_rels/.rels':rels([['rId1','officeDocument','word/document.xml']]),
  'word/document.xml':decl+'<w:document xmlns:w="'+ns+'"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>'
 });
}
function rowCells(line){
 const trimmed=line.trim();if(!trimmed.startsWith('|')||!trimmed.endsWith('|'))return null;
 return trimmed.slice(1,-1).split(/(?<!\\)\|/u).map(v=>v.replace(/\\\|/g,'|').trim());
}
export function parseMarkdownTable(value){
 const lines=textInput(value).split('\n');let code=false;
 for(let i=0;i<lines.length-1;i++){
  if(/^\s*\x60{3}/.test(lines[i])){code=!code;continue;}if(code)continue;
  const header=rowCells(lines[i]),sep=rowCells(lines[i+1]);
  if(!header||header.length<2||!sep||sep.length!==header.length||!sep.every(x=>/^:?-{3,}:?$/.test(x)))continue;
  if(header.length>50)throw Error('Таблиця має більше 50 стовпців.');
  const rows=[header];
  for(let j=i+2;j<lines.length;j++){const row=rowCells(lines[j]);if(!row)break;if(row.length!==header.length)throw Error('У таблиці неоднакова кількість стовпців.');rows.push(row);if(rows.length>1000)throw Error('Таблиця має більше 1000 рядків.');}
  if(rows.length===1)throw Error('У таблиці немає рядків даних.');
  return rows;
 }
 throw Error('Для Excel попроси NOVA створити таблицю у Markdown.');
}
function column(index){let result='';for(let n=index+1;n;n=Math.floor((n-1)/26))result=String.fromCharCode(65+(n-1)%26)+result;return result;}
function cell(value,ref,header){
 const s=String(value);
 // Numeric literals only; never interpret formulas, dates, or identifiers with leading zero.
 if(!header&&/^-?(?:0|[1-9]\d{0,13})(?:[.,]\d{1,8})?$/.test(s)){
  const n=Number(s.replace(',','.'));if(Number.isFinite(n)&&s.replace(/[-.,]/g,'').length<=15)return '<c r="'+ref+'"><v>'+n+'</v></c>';
 }
 return '<c r="'+ref+'" t="inlineStr"'+(header?' s="1"':'')+'><is><t xml:space="preserve">'+xml(s)+'</t></is></c>';
}
export function createExcel(value){
 const rows=parseMarkdownTable(value);
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 const body=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>cell(v,column(j)+(i+1),i===0)).join('')+'</row>').join('');
 const main='application/vnd.openxmlformats-officedocument.spreadsheetml.';
 return zipStored({
  '[Content_Types].xml':packageTypes([['xl/workbook.xml',main+'sheet.main+xml'],['xl/worksheets/sheet1.xml',main+'worksheet+xml'],['xl/styles.xml',main+'styles+xml']]),
  '_rels/.rels':rels([['rId1','officeDocument','xl/workbook.xml']]),
  'xl/workbook.xml':decl+'<workbook xmlns="'+ns+'" xmlns:r="'+officeRel+'"><sheets><sheet name="NOVA" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':rels([['rId1','worksheet','worksheets/sheet1.xml'],['rId2','styles','styles.xml']]),
  'xl/worksheets/sheet1.xml':decl+'<worksheet xmlns="'+ns+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultColWidth="20"/><sheetData>'+body+'</sheetData></worksheet>',
  'xl/styles.xml':decl+'<styleSheet xmlns="'+ns+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
 });
}
export const EXPORT_TYPES=Object.freeze({docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',pdf:'application/pdf'});
