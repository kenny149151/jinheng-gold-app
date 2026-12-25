export const regions={肇庆:['ZQ8','ZQ6','ZQ1','HT1','ZQC','ZQB'],深圳:['SVG','SZK','SNF','HT9','JTX','FS9'],珠海:['ZHC','HTG'],汕头:['HTF','HTH','HT8']};
export const branches=Object.entries(regions).flatMap(([region,codes])=>codes.map(code=>({code,region,general:['HT9','HT1','ZQ1'].includes(code),shopping:['SVG','JTX'].includes(code),coupon:code==='HTF',pending:['HTF','ZHC'].includes(code),mallRate:code==='HTF'?.03:code==='ZHC'?.08:0})));
export function resolveBranch(code){const b=branches.find(b=>b.code===code);if(!b)throw Error('请选择有效分店');return b;}
export function settleOldLots(lots){
 if(!Array.isArray(lots)||!lots.length||lots.length>10)throw Error('旧金请录入 1 至 10 项');
 let weight=0,credit=0;
 for(const i of lots){const hasAmount=Number.isFinite(i.amount);if(![i.gross,i.loss].every(Number.isFinite)||i.gross<=0||i.loss<0||i.loss>=100||(!hasAmount&&(!Number.isFinite(i.rate)||i.rate<=0))||(hasAmount&&i.amount<0))throw Error('请逐项填写旧金毛重、火耗百分比，以及回收价或核准抵扣额；无火耗请明确填 0');const net=i.gross*(1-i.loss/100);weight+=net;credit+=hasAmount?i.amount:net*i.rate;}
 return {weight,credit,recovery:credit/weight};
}
export function couponSettlement(branch,amount,plan='none'){
 if(!Number.isFinite(amount)||amount<0)throw Error('待付金额不能小于零');
 if(!['none','960','970'].includes(plan))throw Error('请选择有效券方案');
 const count=branch==='HTF'&&plan!=='none'?Math.floor((amount+1e-8)/1000):0;
 return {count,couponCost:count*(plan==='960'?31.88:21.88),cash:Math.max(0,amount-count*1000),face:count*1000};
}
function validate(x){for(const [k,v] of Object.entries(x))if(typeof v==='number'&&!Number.isFinite(v))throw Error('请填写完整有效的数字');}
export function rental(x){
 validate(x);const b=resolveBranch(x.branch);if(b.pending&&!['general','small'].includes(x.scenario))throw Error(b.code+' 的税制资料尚未核实；请选择明确标注的本次试算口径，不能把假设当成已确认税负');
 const general=b.pending?x.scenario==='general':b.general;
 const shopping=b.shopping&&x.shopping;
 const cardRate=shopping?0:0.003,shoppingRate=shopping?0.03:0;
 const weight=x.weight,old=x.exchange?x.oldWeight:0;
 if(weight<=0||x.material<=0||x.retail<=0||x.labor<0||x.costLabor<0||x.discount<0||old<0||x.recovery<0)throw Error('请检查克重、单价及工费');
 const sale=(x.retail+x.labor-x.discount)*weight;
 if(sale<=0)throw Error('成交金额必须大于零');
 const goldTax=x.goldTax??0.072,laborTax=x.laborTax??0.08,packRate=x.packRate??0.027;
 const goldCost=x.material*(1+goldTax),baseCost=(goldCost+x.costLabor*(1+laborTax))*weight;
 const costBeforeOldTax=baseCost*(1+packRate),packing=costBeforeOldTax-baseCost;
 const oldGoldTaxRelief=old*x.material*goldTax,taxedCost=costBeforeOldTax-oldGoldTaxRelief;
 const credit=old*x.recovery,due=sale-credit;
 if(due< -1e-8)throw Error('旧金抵扣超过成交金额，请核对；退款业务需单独处理');
 const beforeReceipt=sale*(1-cardRate-shoppingRate),settle=couponSettlement(x.branch,Math.max(0,due),x.plan);
 const card=settle.cash*cardRate,shoppingFee=due*shoppingRate,mallFee=sale*b.mallRate,received=due-card-shoppingFee-mallFee;
 if(received<0)throw Error('补差额不足覆盖商场及收款费用，现有表格没有此情形的计税口径，暂停利润输出');
 const divisor=general?1.13:1.01,taxRate=general?0.02:0.01,tax=due/divisor*(taxRate+0.05)*1.06;
 const commission=(x.exchange?beforeReceipt:sale)*(x.commissionRate??0.004);
 // The recovered gold's material tax relief is now explicit in taxedCost.
 // Compare its credited price with untaxed material cost to count relief once.
 const loss=old*(x.recovery-x.material),gross=sale-taxedCost-loss;
 const original=x.exchange?sale-taxedCost-loss-tax-commission-mallFee:sale-taxedCost-card-shoppingFee-tax-commission-mallFee;
 const adjusted=x.exchange?original-card-shoppingFee-settle.couponCost:original-settle.couponCost;
 return {sale,baseCost,costBeforeOldTax,oldGoldTaxRelief,taxedCost,packing,credit,due,card,shoppingFee,mallFee,received,tax,taxDivisor:divisor,vatRate:taxRate,goldTax,laborTax,packRate,commission,loss,gross,original,adjusted,margin:adjusted/sale,originalMargin:original/sale,...settle,template:(b.pending?'假设试算 · ':'')+(general?'一般纳税人 · 更新口径':'个体户 · 更新口径')};
}
export function htf(x){
 validate(x);const b=resolveBranch(x.branch);if(!b.coupon)throw Error('该计算模板仅适用于 HTF');
 if(x.weight<=0||x.material<=0||x.retail<=0||x.labor<0||x.discount<0||x.recovery<0||x.oldWeight<0)throw Error('请检查克重、单价及工费');
 const sale=(x.retail+x.labor-x.discount)*x.weight,old=x.exchange?x.oldWeight:0,credit=old*x.recovery,due=sale-credit;
 if(sale<=0||due<0)throw Error('成交金额无效或旧金抵扣超过成交金额');
 const taxedCost=(x.material+x.labor/3)*1.0708*x.weight,packing=taxedCost*0.0225;
 const loss=old*(x.recovery-x.material*1.0708);
 const mall=due*0.03,tax=due*(0.0177+0.0265+0.0027),card=due*0.0035;
 const commission=sale*(x.discount>=x.labor?0.004:0.005);
 const settle=couponSettlement('HTF',due,x.plan);
 const gross=sale-taxedCost-packing-loss-mall-tax-card-commission,adjusted=gross-settle.couponCost;
 return {sale,taxedCost,packing,credit,due,card,shoppingFee:mall,received:due-card-mall,tax,commission,loss,gross,original:gross,adjusted,margin:adjusted/sale,originalMargin:gross/sale,...settle,template:x.exchange?'HTF 原系统延伸试算·扣点基数待确认':'HTF 原系统按克模板'};
}
export function calculate(x){
 if(x.items?.length){
  if(x.items.length>10)throw Error('最多合并 10 件按克货品');
  for(const i of x.items){if(![i.weight,i.labor,i.costLabor,i.discount].every(Number.isFinite)||i.weight<=0||i.labor<0||i.costLabor<0||i.discount<0)throw Error('请完整填写每件货品的有效克重、工费和克减');if(x.retail+i.labor-i.discount<=0)throw Error('每件货品成交金额必须大于零，请核对克减');}
  const weight=x.items.reduce((s,i)=>s+i.weight,0),avg=k=>x.items.reduce((s,i)=>s+i[k]*i.weight,0)/weight;
  const a={...x,items:undefined,weight,labor:avg('labor'),costLabor:avg('costLabor'),discount:avg('discount')};
  const r=rental(a);
  return {...r,itemCount:x.items.length,totalWeight:weight};
 }
 return rental(x);
}
export const fixedRules={A1:[.8,.04,.022],T1:[.84,.03,.017],J1:[.74,.06,.03],J2:[.74,.04,.02],J3:[.74,.035,.017],J4:[.74,.035,.017],J5:[.74,.035,.017],S:[.74,.03,.015]};
export function fixedCommission(category,above,status='base',months=0){
 const rule=fixedRules[category];if(!rule)throw Error('请选择有效货类');let r=rule[above?1:2];
 if(category==='J2'){const n=Math.max(0,Math.min(12,Math.floor(months)));if(status==='met')r=Math.min(above?.08:.04,r+.02*n);if(status==='missed')r=Math.max(above?.04:.02,r-.02*n);}
 return r;
}
export function fixed(x){
 if(!Number.isFinite(x.months)||!Number.isInteger(x.months)||x.months<0||x.months>12)throw Error('J2 调整月数必须为 0 至 12 的整数');
 const b=resolveBranch(x.branch);if(!Array.isArray(x.items)||!x.items.length||x.items.length>10)throw Error('请填写 1 至 10 件货品');
 if(x.branch!=='HTF')throw Error('定价类目前保留 HTF 原系统模板，其他分店需补充定价类费用规则');
 let sale=0,taxedCost=0,bonus=0;
 for(const i of x.items){if(!Number.isFinite(i.sale)||!Number.isFinite(i.cost)||i.sale<=0||i.cost<=0)throw Error('每件成交价及成本必须大于零');sale+=i.sale;taxedCost+=i.cost*1.0708;if(x.category==='A1'){bonus+=([ [500,5],[1000,10],[5000,30],[10000,60],[15000,150],[25000,250],[35000,350],[50000,450],[Infinity,500] ].find(t=>i.sale<=t[0]))[1];}}
 const commission=sale*fixedCommission(x.category,x.above,x.status,x.months),mall=sale*.03,tax=sale*(2/113+3/113+.3/113),gross=sale-taxedCost-mall-tax-commission;
 const settle=couponSettlement(x.branch,sale,x.plan),card=settle.cash*.0035,adjusted=gross-card-settle.couponCost-bonus;
 return {sale,taxedCost,packing:0,loss:0,credit:0,due:sale,received:sale-card-mall,shoppingFee:mall,tax,commission,card,gross,original:gross,adjusted,margin:adjusted/sale,originalMargin:gross/sale,bonus,...settle,template:'HTF 原系统定价类模板'};
}
