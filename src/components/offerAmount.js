export function offerAmount(price,rate){
 const base=Number(price);
 if(!Number.isSafeInteger(base)||base<=0||![5,10,15,20].includes(rate))return null;
 const amount=Number((BigInt(base)*BigInt(100-rate)+50n)/100n);
 return amount>0&&amount<base?amount:null;
}
