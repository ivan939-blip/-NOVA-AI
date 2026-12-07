import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,writeFile,mkdir,rm,cp,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const version='6.5.438';
const destination=resolve('public/pdf-runtime');
const exists=async path=>{try{await stat(path);return true;}catch{return false;}};
if(await exists(join(destination,'version.txt'))&&
 (await readFile(join(destination,'version.txt'),'utf8')).trim()===version&&
 await exists(join(destination,'build','pdf.mjs'))&&await exists(join(destination,'build','pdf.worker.mjs'))){
 console.log('PDF.js runtime '+version+' is ready.');
}else{
 const temp=await mkdtemp(join(tmpdir(),'nova-pdf-'));
 try{
  // npm pack uses the registry's distribution integrity verification; never run package scripts.
  if(!process.env.npm_execpath)throw Error('Run via npm run prepare:pdf.');
  const raw=execFileSync(process.execPath,[process.env.npm_execpath,'pack','pdfjs-dist@'+version,'--ignore-scripts','--json','--pack-destination',temp],{encoding:'utf8',timeout:180000});
  const info=JSON.parse(raw)[0];
  if(info.name!=='pdfjs-dist'||info.version!==version||info.filename!=='pdfjs-dist-'+version+'.tgz')throw Error('Unexpected PDF.js package');
  execFileSync('tar',['-xzf',join(temp,info.filename),'-C',temp],{timeout:60000});
  const source=join(temp,'package');
  await rm(destination,{recursive:true,force:true});await mkdir(join(destination,'build'),{recursive:true});
  // Legacy build supports older mobile browsers. Keep sibling modules in place.
  await cp(join(source,'legacy','build'),join(destination,'build'),{recursive:true,filter:p=>!p.endsWith('.map')});
  for(const name of ['cmaps','standard_fonts','wasm','iccs','LICENSE']){
   const path=join(source,name);if(await exists(path))await cp(path,join(destination,name),{recursive:true});
  }
  await writeFile(join(destination,'version.txt'),version+'\n');
  console.log('Prepared local PDF.js '+version);
 }finally{await rm(temp,{recursive:true,force:true});}
}

const writerVersion='0.3.16';
const writer=join(destination,'writer');
if(!(await exists(join(writer,'version.txt'))&&
 (await readFile(join(writer,'version.txt'),'utf8')).trim()===writerVersion&&
 await exists(join(writer,'pdfmake.min.js'))&&await exists(join(writer,'vfs_fonts.js')))){
 const temp=await mkdtemp(join(tmpdir(),'nova-pdf-writer-'));
 try{
  const raw=execFileSync(process.execPath,[process.env.npm_execpath,'pack','pdfmake@'+writerVersion,'--ignore-scripts','--json','--pack-destination',temp],{encoding:'utf8',timeout:180000});
  const info=JSON.parse(raw)[0];
  if(info.name!=='pdfmake'||info.version!==writerVersion||info.filename!=='pdfmake-'+writerVersion+'.tgz')throw Error('Unexpected pdfmake package');
  execFileSync('tar',['-xzf',join(temp,info.filename),'-C',temp],{timeout:60000});
  const source=join(temp,'package');
  await rm(writer,{recursive:true,force:true});await mkdir(writer,{recursive:true});
  for(const name of ['pdfmake.min.js','vfs_fonts.js'])await cp(join(source,'build',name),join(writer,name));
  for(const name of ['LICENSE','LICENSE.txt','LICENSE.md','LICENSES','fonts'])if(await exists(join(source,name)))await cp(join(source,name),join(writer,name),{recursive:true});
  await writeFile(join(writer,'version.txt'),writerVersion+'\n');
  console.log('Prepared local PDF writer '+writerVersion);
 }finally{await rm(temp,{recursive:true,force:true});}
}
