// Limited Markdown renderer. Escape every source fragment; no raw HTML or links.
const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function inline(value){
  return String(value).split(/(\x60[^\x60\n]+\x60|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*)/g).map(part=>{
    if(part.startsWith('\x60')&&part.endsWith('\x60')&&part.length>2)return '<code>'+escape(part.slice(1,-1))+'</code>';
    if((part.startsWith('**')&&part.endsWith('**')||part.startsWith('__')&&part.endsWith('__'))&&part.length>4)return '<strong>'+escape(part.slice(2,-2))+'</strong>';
    if(part.startsWith('*')&&part.endsWith('*')&&part.length>2)return '<em>'+escape(part.slice(1,-1))+'</em>';
    return escape(part);
  }).join('');
}
export function renderAnswerMarkdown(value){
  const lines=String(value??'').replace(/\r\n?/g,'\n').split('\n');
  const out=[];let paragraph=[],list='',code=null;
  const flush=()=>{if(paragraph.length){out.push('<p>'+paragraph.map(inline).join('<br>')+'</p>');paragraph=[];}};
  const closeList=()=>{if(list){out.push('</'+list+'>');list='';}};
  const flushCode=()=>{out.push('<pre><code>'+escape(code.join('\n'))+'</code></pre>');code=null;};
  for(const line of lines){
    if(code!==null){if(/^\s*\x60{3,}\s*$/.test(line))flushCode();else code.push(line);continue;}
    if(/^\s*\x60{3,}/.test(line)){flush();closeList();code=[];continue;}
    if(!line.trim()){flush();closeList();continue;}
    const heading=line.match(/^\s*(#{1,6})\s+(.+)$/);
    if(heading){flush();closeList();const level=Math.min(4,Math.max(2,heading[1].length));out.push('<h'+level+'>'+inline(heading[2])+'</h'+level+'>');continue;}
    if(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)){flush();closeList();out.push('<hr>');continue;}
    const item=line.match(/^\s*([-*+]|\d+\.)\s+(.+)$/);
    if(item){flush();const tag=/^\d/.test(item[1])?'ol':'ul';if(list!==tag){closeList();list=tag;out.push('<'+tag+'>');}out.push('<li>'+inline(item[2])+'</li>');continue;}
    closeList();paragraph.push(line);
  }
  if(code!==null)flushCode();flush();closeList();return out.join('');
}
