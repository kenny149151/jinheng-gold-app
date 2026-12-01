// Deliberately conservative: a candidate is never an approved transaction value.
export function parseNumericFragment(data={}) {
 const text=String(data.text||'').trim();
 if(Number(data.confidence)<85||!Number.isFinite(Number(data.confidence))||!/^\d+(?:\.\d{1,4})?$/.test(text))return null;
 const n=Number(text);return n>=0&&n<=10000?n:null;
}
export function parseLabel(data = {}) {
 const raw=String(data.text||'').normalize('NFKC');
 const lines=raw.split(/\r?\n/).map(s=>s.replace(/\s+/g,'').replaceAll('圓','元').replaceAll('費','费').replaceAll('總','总')).filter(Boolean);
 const text=lines.join('\n'), warnings=[];
 const blocked=/铂金|鉑金|铂950|鉑950|pt\s*950|18K|750|一口价|一口價|定价|定價|标价|標價|售价B|售價B|价格B|價格B/i.test(text);
 if(blocked) warnings.push('疑似铂金、K金或定价类标签，请勿套用按克黄金公式。');
 const gold=/足金|黄金|黃金/.test(text);
 if(!gold&&!blocked) warnings.push('未能确认是按克黄金，请核对材质和计价方式。');
 const weights=[],labors=[];
 for(const line of lines){
  for(const m of line.matchAll(/(?:金重|总质量|总重量|重量|净重|淨重)[:：]?([0-9]+(?:\.[0-9]{1,4})?)(?:克|g)(?![a-z\/／])/gi)) weights.push(Number(m[1]));
  if(/成本|进货|進貨/.test(line))continue;
  for(const m of line.matchAll(/(?:销售工费|銷售工费|手工费|工费)[:：]?[¥￥元]?([0-9]+(?:\.[0-9]{1,4})?)(?:元)?[\/／](克|g|件)/gi)) labors.push({value:Number(m[1]),unit:m[2].toLowerCase()==='件'?'piece':'gram'});
 }
 const weightValues=[...new Set(weights)],laborValues=[...new Set(labors.map(v=>v.value+'|'+v.unit))];
 const confidence=Number(data.confidence);
 const low=!Number.isFinite(confidence)||confidence<65;
 let weight=weightValues.length===1&&weightValues[0]>0&&weightValues[0]<=10000?weightValues[0]:null;
 let labor=laborValues.length===1&&labors[0].value>=0&&labors[0].value<=10000?labors[0]:null;
 if(weightValues.length>1)warnings.push('出现多组不同重量，请框选单件新货标签重试，勿混入旧金重量。');
 if(laborValues.length>1)warnings.push('出现多组工费，请框选单张标签重试。');
 if(low){warnings.push('文字识别清晰度不足，请重拍或手动输入。');weight=null;labor=null;}
 if(blocked){weight=null;labor=null;}
 // A high page average must not mask low-confidence digits in the relevant line.
 const structured=(data.blocks||[]).flatMap(b=>b.paragraphs||[]).flatMap(p=>p.lines||[]);
 function uncertain(label){return structured.some(l=>label.test(String(l.text).replace(/\s/g,''))&&(l.words||[]).some(w=>/\d/.test(w.text)&&Number(w.confidence)<75));}
 if(weight!==null&&uncertain(/金重|总质量|總質量|重量|净重|淨重/)){weight=null;warnings.push('重量数字不够清晰，请手动核对。');}
 if(labor&&uncertain(/工费|工費/)){labor=null;warnings.push('工费数字不够清晰，请手动核对。');}
 if(weight===null)warnings.push('重量认唔到，请手动输入或重拍。');
 if(labor===null)warnings.push('工费或单位认唔到，请手动输入。');
 return {weight,labor,blocked,gold,warnings,confidence:Number.isFinite(confidence)?confidence:0};
}
