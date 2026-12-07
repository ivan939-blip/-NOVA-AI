// Deliberately narrow grammar: never execute user-provided code or guess a word problem.
const number='[+-]?\\d{1,10}(?:[.,]\\d{1,8})?';
const currency='(?:долар(?:ів|и|а)?|доларів\\s+сша|usd|\\$|грив(?:ень|ні|ня|ню)|uah|₴|євро|eur|€)';
const pattern=new RegExp('^('+number+')\\s*('+currency+')?\\s*(\\+|−|-|×|\\*|÷|/|:|плюс|мінус|помножити\\s+на|поділити\\s+на|розділити\\s+на|додати|відняти)\\s*('+number+')\\s*('+currency+')?$','iu');
function money(s){
 if(!s)return '';
 if(/^(?:долар|usd|\$)/iu.test(s))return 'USD';
 if(/^(?:грив|uah|₴)/iu.test(s))return 'UAH';
 return 'EUR';
}
function fraction(raw){
 const [whole,decimal='']=raw.replace(',','.').split('.');
 const negative=whole.startsWith('-');
 return {n:BigInt(whole.replace(/^[+-]/,'')+decimal)*(negative?-1n:1n),d:10n**BigInt(decimal.length)};
}
function decimal(n,d,places){
 if(d<0n){n=-n;d=-d;}
 const neg=n<0n;if(neg)n=-n;
 const scale=10n**BigInt(places),q=(n*scale*2n+d)/(2n*d);
 const str=q.toString().padStart(places+1,'0');
 const whole=places?str.slice(0,-places):str;
 const tail=places?str.slice(-places):'';
 return {text:(neg&&q!==0n?'−':'')+whole+(tail?','+tail:''),rounded:n*scale%d!==0n};
}
export function quickMath(input){
 let text=String(input??'').toLocaleLowerCase('uk-UA').trim().replace(/[?!]+$/u,'').trim();
 if(text.length>120)return null;
 text=text.replace(/^(?:скільки буде|порахуй|обчисли|розрахуй)\s+/u,'').replace(/\s*=\s*(?:скільки буде)?$/u,'').replace(/\s+скільки буде$/u,'').trim();
 const match=pattern.exec(text);if(!match)return null;
 const [,left,u1,op,right,u2]=match,a=fraction(left),b=fraction(right),unit=money(u1),other=money(u2);
 const plus=/^(?:\+|плюс|додати)$/u.test(op),minus=/^(?:−|-|мінус|відняти)$/u.test(op),multiply=/^(?:×|\*|помножити\s+на)$/u.test(op);
 if(other&&(!unit||unit!==other||multiply||(!plus&&!minus)))return null;
 if(!plus&&!minus&&!multiply&&b.n===0n)return 'На нуль ділити не можна.';
 let n,d,symbol;
 if(plus||minus){n=a.n*b.d+(plus?1n:-1n)*b.n*a.d;d=a.d*b.d;symbol=plus?'+':'−';}
 else if(multiply){n=a.n*b.n;d=a.d*b.d;symbol='×';}
 else{n=a.n*b.d;d=a.d*b.n;symbol='÷';}
 const out=decimal(n,d,unit?2:8);
 // Strip only fractional trailing zeros (not integer zeros).
 const result=unit?out.text:out.text.replace(/(,\d*?)0+$/u,'$1').replace(/,$/u,'');
 return left.replace('.',',')+' '+symbol+' '+right.replace('.',',')+(out.rounded?' ≈ ':' = ')+result+(unit?' '+unit:'')+'.';
}
