// Descriptive language statistics only; not an AI detector.
import fs from "node:fs";
function metrics(raw){
 const body=raw.split(/^## 参考文献\s*$/m)[0].split(/^## 摘要\s*$/m)[1];
 const paras=body.split(/\n\s*\n/).map(p=>p.split("\n").filter(l=>l.trim()&&!/^\s*(#|\||\*\*关键词：|技术错误率\s*=|n\s*≈)/.test(l)).join(" ").trim()).filter(Boolean);
 const len=x=>[...x.replace(/\s/g,"")].length;
 const lengths=paras.map(len).sort((a,b)=>a-b);
 const sentences=paras.flatMap(p=>p.split(/[。！？!?]+/).map(x=>x.trim()).filter(Boolean));
 const sl=sentences.map(len);const median=a=>a.length?(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2:0;
 const sections=body.split(/^#{2,3}\s+.+$/m).map(x=>x.trim()).filter(Boolean);
 return {sentences:sl.length,mean_sentence_chars:Number((sl.reduce((a,b)=>a+b,0)/sl.length).toFixed(2)),short_sentence_le_30:sl.filter(n=>n<=30).length,short_sentence_percent:Number((100*sl.filter(n=>n<=30).length/sl.length).toFixed(2)),paragraphs:lengths.length,paragraph_min:lengths[0],paragraph_median:median(lengths),paragraph_max:lengths.at(-1),question_marks:(paras.join("\n").match(/[？?]/g)||[]).length,tables:([...body.matchAll(/^\|[^\n]+\n(?:^\|[^\n]+\n)+/gm)]).length,question_opening_sections:sections.filter(x=>/^[^。！？!?]*[？?]/.test(x)).length,english_parentheticals:(paras.join("\n").match(/（[A-Za-z][A-Za-z0-9 ,.-]*）/g)||[]).length}
}
for(const p of process.argv.slice(2))console.log(JSON.stringify({file:p,...metrics(fs.readFileSync(p,"utf8"))},null,2));
