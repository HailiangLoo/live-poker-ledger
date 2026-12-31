'use strict';
const TS=(()=>{
  // Blinds are [SB, BB, ante]. Identical blinds can have different antes by buy-in.
  const rules={
    1200:{mins:90,buy:1000,fee:200,chips:40000,levelMins:30,levels:[[100,200,0],[200,300,0],[300,400,0]]},
    2300:{mins:120,buy:2000,fee:300,halfFee:200,level3Fee:200,chips:50000,levels:[[100,200,200],[200,300,300],[200,400,400]]},
    6600:{mins:150,buy:6000,fee:600,halfFee:300,level3Fee:300,chips:100000,levelMins:40,levels:[[200,400,400],[300,600,600],[400,800,800]]},
    11000:{mins:180,buy:10000,fee:1000,halfFee:500,chips:150000,levels:[[200,400,400],[400,800,800],[600,1200,1200]]}
  };
  const sum=(a,fn)=>a.reduce((t,x)=>t+fn(x),0);
  const clock=(ms=Date.now())=>new Date(ms+8*3600000).toISOString().slice(0,16);
  const ms=t=>Date.parse(t+'+08:00');
  const shift=(t,min)=>clock(ms(t)+min*60000);
  const isLevel3=(s,remain)=>s===6600&&Number.isFinite(remain)&&remain>=0&&remain<=50;
  const fee=(s,remain)=>isLevel3(s,remain)?rules[s].level3Fee:rules[s].fee;
  const isGame=e=>e.kind==='cash'||e.kind==='mtt'||e.kind==='plo';
  const canRun=e=>e.kind==='cash'||e.kind==='plo';
  // Omaha buy-ins are quoted per session, even when the amount matches a Hold’em tier.
  function priceRule(source){
    if(source?.kind==='plo'){
      const {buy,entry,startChips}=source;
      if(![buy,entry,startChips].every(Number.isSafeInteger)||buy<=0||entry<0||startChips<=0)return null;
      return {buy,chips:startChips,fee:entry}
    }
    // Historical custom entries keep the terms at buy-in, even after a template edit.
    if(source?.venueId)return source.structure??null;
    return rules[typeof source==='object'?source?.stake:source]
  }
  // Keep the full chip value until the final NT$100 rounding step.
  function cashQuote(stake,chips){
    const r=priceRule(stake);
    if(!r||!Number.isSafeInteger(chips)||chips<0)return null;
    const face=chips*r.buy/r.chips;
    // Unmodified TS and Omaha schedules keep their original payout rounding.
    const deduction=(r.buy+r.fee)*(r.cut??1)/100,after=face-deduction,unit=r.round??100;
    return {face,deduction,after,estimate:Math.max(0,Math.round(after/unit)*unit)}
  }
  const estimateCash=(stake,chips)=>cashQuote(stake,chips)?.estimate??null;
  // A payout can differ both from face value and from the rounded estimate.
  function payoutDetail(e){
    const q=canRun(e)&&cashQuote(e,e.chips);
    if(!q)return null;
    const {face,estimate}=q;
    const confirmed=!e.cashEstimated&&Number.isSafeInteger(e.cash);
    return {face,estimate,gap:confirmed?e.cash-face:null,
      difference:confirmed&&estimate!==null?e.cash-estimate:null}
  }
  // Use only real payouts, never feed the estimate back into its own accuracy check.
  function payoutCheck(events,stake=null){
    let count=0,hits=0,gap=0,error=0;
    for(const e of events){
      if(stake!=null&&e.stake!==stake)continue;
      const row=payoutDetail(e);
      if(!e.chips||e.payoutException||row?.difference==null)continue;
      count++;
      if(row.difference===0)hits++;
      gap+=row.gap;
      error+=Math.abs(row.difference)
    }
    return count?{count,hits,avgGap:gap/count,avgError:error/count}:null
  }
  function calc(d){
    const typed=n=>n===''?0:n; // A cleared field is not text to join.
    const rb=sum(d.rebuys,x=>typed(x.buy)),cost=typed(d.entry)+sum(d.rebuys,x=>typed(x.fee))+typed(d.misc);
    // Keep the field empty while typing so a later chip entry can still offer an estimate.
    const cash=d.cash===''?0:d.cash;
    return {cash,rb,n:d.rebuys.length,fee:cost,net:cash-d.buy-rb-cost};
  }
  // Old imports can contain totals only. Never infer a conflict from absent detail.
  function settlementDiff(e){
    if(e?.kind!=='cash'||!Array.isArray(e.rebuys)||![e.entry,e.misc,e.n,e.rb,e.fee].every(Number.isSafeInteger))return [];
    const detail=calc(e);
    return ['fee','rb','n'].filter(k=>detail[k]!==e[k]).map(k=>[k,e[k],detail[k]])
  }
  function settlementAmounts(d,original,reconcile=false){
    const c=calc(d);
    if(!original||reconcile||d.entry!==original.entry||d.misc!==original.misc||
       d.rebuys.length!==original.rebuys.length||d.rebuys.some((r,i)=>r.fee!==original.rebuys[i].fee||r.buy!==original.rebuys[i].buy))return c;
    const {rb,n,fee}=original;
    return {cash:c.cash,rb,n,fee,net:c.cash-d.buy-rb-fee}
  }
  function tableAt(log,t=Infinity){
    const list=log.filter(x=>x.at<=t&&x.seats);
    return list.length?list[list.length-1].seats:[];
  }
  function segments(log,from,to){
    const times=[from,...log.filter(x=>x.at>from&&x.at<to&&x.seats).map(x=>x.at),to];
    return times.slice(1).map((t,i)=>({length:t-times[i],seats:tableAt(log,times[i])})).filter(x=>x.length&&x.seats.length);
  }
  function meanCount(log,from,to,test){
    const seg=segments(log,from,to),l=sum(seg,x=>x.length);
    return l?sum(seg,x=>x.length*x.seats.filter(test).length)/l:null;
  }

  const inPlay=s=>s.type!=='out'&&s.type!=='away';
  // Keep the physical BTN for this deal, even if the seat is empty.
  // Only the next deal uses the seat that receives the first card now.
  function dealAt(seats,button,bbOnly=false){
    if(!Number.isInteger(button)||button<0||button>=seats.length)return null;
    const ring=seats.map((s,i)=>inPlay(s)?i:-1).filter(i=>i>=0);
    if(ring.length<2)return null;
    const dead=!inPlay(seats[button]);
    const next=i=>ring.find(j=>j>i)??ring[0];
    const first=next(button);
    if(bbOnly)return {button,dead,first,sb:null,bb:first};
    const sb=ring.length===2&&!dead?button:first;
    return {button,dead,first,sb,bb:next(sb)}
  }
  // Count completed hands before Hero's BB, never including the BB just reached.
  function opening(seats,button){
    const start=dealAt(seats,button),me=seats.findIndex(s=>s.type==='me');
    if(!start||me<0)return null;
    const n=seats.filter(inPlay).length;
    let hand=start,hands=0;
    // With a dead heads-up opener, the same player posts BB again on hand two.
    if(n===2&&start.dead&&start.bb===me){hand=dealAt(seats,start.first);hands++}
    while(hand.bb!==me){
      hand=dealAt(seats,hand.first);hands++
    }
    return {button,me,n,bb:start.bb,hands}
  }
  // The BTN at arrival is a snapshot. The first deal used for the BB counter
  // can have a different BTN when Hero waits for CO.
  function seatPosition(seats,button,bbOnly=false,me=seats.findIndex(s=>s.type==='me')){
    const deal=dealAt(seats,button,bbOnly);
    if(!deal||me<0)return null;
    if(me===button)return 'BTN';
    if(me===deal.sb)return 'SB';
    if(me===deal.bb)return 'BB';
    const rest=[];
    for(let i=(deal.bb+1)%seats.length;i!==button;i=(i+1)%seats.length){
      if(inPlay(seats[i]))rest.push(i)
    }
    const index=rest.indexOf(me),fromEnd=rest.length-1-index;
    if(fromEnd===0)return 'CO';
    if(index===0)return 'UTG';
    return fromEnd===1?'HJ':fromEnd===2?'LJ':'UTG+'+index
  }
  function lateEntry(seats,button,post=false){
    const seat=seats.findIndex(s=>s.type==='me'),position=seatPosition(seats,button);
    const restricted=position==='SB'||position==='BTN';
    const mode=restricted?(post?'post':'wait'):'direct';
    let first=button;
    if(mode==='wait'){
      // CO sits immediately before the first participating BTN. The seat
      // after Hero may be empty or away. Short-handed tables may have no CO.
      first=dealAt(seats,seat).first;
      if(seatPosition(seats,first)!=='CO')first=null
    }
    return {seat,button,position,mode,opening:opening(seats,first)}
  }
  function orbits(log){
    const taps=log.filter(x=>x.type==='bb'),laps=[];
    for(let i=0;i<taps.length;i++){
      const tap=taps[i],start=i?taps[i-1].at:log[0].at,end=tap.at;
      if(i===0&&tap.hands==null)continue;
      // Legacy logs have no recorded headcount except for manual corrections.
      const hands=tap.hands??meanCount(log,start,end,inPlay);
      if(end>=start&&hands>0)laps.push({start,end,hands,custom:tap.hands!=null,partial:!!tap.partial})
    }
    const hands=sum(laps,x=>x.hands),mins=sum(laps,x=>(x.end-x.start)/60000);
    return {laps,hands,mins,hph:mins?hands*60/mins:null,taps:taps.length,full:laps.filter(x=>!x.partial).length};
  }
  function cards(txt){
    const s=txt.toUpperCase().replace(/[♠♥♦♣]/g,c=>'SHDC'['♠♥♦♣'.indexOf(c)]).replace(/10/g,'T').replace(/[\s,，]/g,'');
    if(!/^([2-9TJQKA][SHDC])*$/.test(s))throw Error('按 As Kh 格式填牌，花色用 s h d c');
    return (s.match(/../g)||[]).map(p=>'23456789TJQKA'.indexOf(p[0])*4+'SHDC'.indexOf(p[1]));
  }
  // 5 或 7 张牌直接取最大牌型。各踢脚以 15 进制编码，A 可作为轮子顺子的 1。
  function straight(mask){
    if(mask&(1<<14))mask|=2;
    let m=mask&(mask>>1)&(mask>>2)&(mask>>3)&(mask>>4);
    return m?35-Math.clz32(m):0;
  }
  function top(mask,n){
    let v=0;
    while(n--){const i=31-Math.clz32(mask);v=v*15+i;mask^=1<<i}
    return v;
  }
  const unit=15**5;
  function rank(a){
    let one=0,two=0,three=0,four=0,s=0,h=0,d=0,c=0;
    for(let i=0;i<a.length;i++){
      const card=a[i],bit=1<<((card>>2)+2);
      four|=three&bit;three|=two&bit;two|=one&bit;one|=bit;
      switch(card&3){case 0:s|=bit;break;case 1:h|=bit;break;case 2:d|=bit;break;default:c|=bit}
    }
    function flush(m){for(let i=0;i<4&&m;i++)m&=m-1;return m!==0}
    let f=flush(s)?s:flush(h)?h:flush(d)?d:flush(c)?c:0;
    if(f){const x=straight(f);if(x)return 8*unit+x}
    if(four)return 7*unit+top(four,1)*15+top(one^four,1);
    const t=three?31-Math.clz32(three):0;
    if(t&&(two^(1<<t)))return 6*unit+t*15+top(two^(1<<t),1);
    if(f)return 5*unit+top(f,5);
    const seq=straight(one);
    if(seq)return 4*unit+seq;
    if(t)return 3*unit+t*225+top(one^(1<<t),2);
    if(two){
      const x=31-Math.clz32(two),other=two^(1<<x);
      if(other){
        const y=31-Math.clz32(other);
        return 2*unit+x*225+y*15+top(one^(1<<x)^(1<<y),1);
      }
      return unit+x*3375+top(one^two,3);
    }
    return top(one,5);
  }
  async function equity(hero,villain,board,progress=()=>{}){
    const A=cards(hero),B=cards(villain),C=cards(board),all=[...A,...B,...C];
    if(A.length!==2||B.length!==2||![0,3,4,5].includes(C.length))throw Error('双方各两张牌，公共牌为 0、3、4 或 5 张');
    if(new Set(all).size!==all.length)throw Error('有重复牌，请核对花色');
    const deck=Array.from({length:52},(_,i)=>i).filter(i=>!all.includes(i));
    const a=[...A,...C],b=[...B,...C];
    const n=5-C.length;
    let count=0,wins=0,ties=0;
    function run(at,left){
      if(!left){
        const cmp=rank(a)-rank(b);count++;if(cmp>0)wins++;if(!cmp)ties++;
        return;
      }
      for(let i=at;i<=deck.length-left;i++){a[7-left]=b[7-left]=deck[i];run(i+1,left-1)}
    }
    if(n===5){
      for(let i=0;i<=deck.length-5;i++){
        a[2]=b[2]=deck[i];run(i+1,4);
        progress(count/1712304);
        await new Promise(r=>setTimeout(r,0));
      }
    }else run(0,n);
    return {eq:(wins+ties/2)/count,count,wins,ties,street:['翻前','','','翻牌','转牌','河牌'][C.length]};
  }

  // A TS day starts at 08:00 in Taipei; no dependence on the browser's timezone.
  const pokerDay=t=>shift(t,-480).slice(0,10);
  const addDays=(day,n)=>shift(day+'T12:00',n*1440).slice(0,10);
  function period(r,today=pokerDay(clock())){
    let from='',to=today;
    if(r==='today')from=today;
    else if(r==='week')from=addDays(today,-((new Date(today+'T00:00Z').getUTCDay()+6)%7));
    else if(r==='month')from=today.slice(0,7)+'-01';
    else if(r==='prev'){to=addDays(today.slice(0,7)+'-01',-1);from=to.slice(0,7)+'-01'}
    else if(['7','30','90','180'].includes(r))from=addDays(today,1-Number(r));
    else if(/^\d{4}-\d{2}$/.test(r)){from=r+'-01';to=r+'-31'}
    else to='';
    return [from,to]
  }
  // Old PBT transfers are historical staking settlements. New deposits stay separate.
  const kindOf=e=>e.kind==='transfer'&&(e.shareWith||e.id?.startsWith('pbt-'))?'share':e.kind;
  // The stored fee includes misc. Preserve it for old ledger totals and backups.
  const miscFee=e=>canRun(e)&&Number.isSafeInteger(e.misc)&&e.misc>=0&&e.misc<=e.fee?e.misc:0;
  const adminFee=e=>e.fee-miscFee(e);
  // Legacy PBT rows keep the logged rate, including the original 300 typo for auditing.
  const defaultHph=30;
  const validHph=n=>Number.isFinite(n)&&n>0&&n<1e10;
  const handRate=e=>validHph(e.hph)?e.hph:validHph(e.rawHph)&&e.rawHph!==300?e.rawHph:defaultHph;
  const estimatedHands=e=>e.mins*handRate(e)/60;
  function setPace(e){
    e.hph=handRate(e);
    // Old readers know the interval fields. A single estimate has equal bounds.
    e.handsLo=e.handsHi=estimatedHands(e)
  }
  function totals(a){
    const games=a.filter(isGame),m=games.length;
    const byKind=kind=>sum(a.filter(x=>kindOf(x)===kind),x=>x.net);
    const net=sum(games,x=>x.net),mins=sum(games,x=>x.mins),fees=sum(games,x=>x.fee),buy=sum(games,x=>x.buy+x.rb),cash=sum(games,x=>x.cash);
    const win=games.filter(x=>x.net>0),loss=games.filter(x=>x.net<0);
    const bonus=byKind('bonus'),expense=byKind('expense'),transfer=byKind('transfer');
    const payout=sum(a.filter(x=>kindOf(x)==='transfer'&&x.net<0),x=>x.net);
    const share=byKind('share'),received=sum(a.filter(x=>kindOf(x)==='share'&&x.net>0),x=>x.net);
    const result=net+bonus+expense,personal=result+share;
    const rebuy=sum(games,x=>x.n),reGames=games.filter(x=>x.n).length;
    let top=0,peak=0,dd=0,pnl=0,from=0,to=0;
    games.forEach((x,i)=>{
      pnl+=x.net;
      if(pnl>=peak){peak=pnl;top=i+1}
      if(peak-pnl>dd){dd=peak-pnl;from=top;to=i+1}
    });
    // Only price hands for timed tables. Weight rates by minutes before rounding.
    const handTotal=m&&games.every(e=>e.kind==='cash')?sum(games,estimatedHands):null;
    return {m,net,mins,fees,handTotal,hph:handTotal?handTotal*60/mins:null,per100:handTotal?net*100/handTotal:null,
      admin:sum(games,adminFee),misc:sum(games,miscFee),buy,cash,gross:net+fees,win:win.length,loss:loss.length,tie:m-win.length-loss.length,
      avgWin:win.length?sum(win,x=>x.net)/win.length:null,avgLoss:loss.length?sum(loss,x=>x.net)/loss.length:null,
      hr:mins?net*60/mins:null,roi:buy?net/buy:null,rebuy,reGames,bonus,expense,transfer,payout,deposit:transfer-payout,
      share,received,paid:share-received,result,personal,movement:personal+transfer,peak,dd,from,to}
  }

  // Contributions are amounts put forward, never starting stacks. Dead money
  // here means extra chips eligible to the entire table (main pot only).
  function splitPots(contributions,dead=0){
    const amount=x=>Number.isSafeInteger(x)&&x>=0&&x<1e10;
    if(!Array.isArray(contributions)||contributions.length<2||contributions.length>10||
      !amount(dead)||!contributions.every(x=>amount(x)&&x>0))return null;
    const cap=contributions.slice().sort((a,b)=>b-a)[1];
    const matched=contributions.map(x=>Math.min(cap,x));
    let prev=0;
    const pots=[...new Set(matched)].sort((a,b)=>a-b).map(level=>{
      const eligible=matched.flatMap((x,i)=>x>=level?[i]:[]);
      const amount=(level-prev)*eligible.length+(prev?0:dead);
      prev=level;
      return {eligible,amount}
    });
    if(!amount(sum(pots,p=>p.amount)))return null;
    return {pots,cost:matched[0],refund:Math.max(...contributions)-cap,refundSeat:contributions.findIndex(x=>x>cap)}
  }
  // Dead money belongs to the main pot and is not a cost to any seat here.
  // Keep fractional tie shares until the final display rounding.
  function playerEV(pots,dead=0){
    return pots[0].equities.map((_,i)=>{
      let expected=0,paid=0;
      const cells=pots.map((p,k)=>{
        if(!p.eligible.includes(i))return null;
        const share=p.equities[i],payout=share*p.amount,contribution=(p.amount-(k?0:dead))/p.eligible.length;
        expected+=payout;paid+=contribution;
        return {share,payout,contribution,net:payout-contribution}
      });
      return {cells,expected,paid,net:expected-paid}
    })
  }
  // Seat 0 is Hero. Each successive pot loses at least one shorter stack.
  function validLayers(layers,n,boardLength){
    if(!Array.isArray(layers)||layers.length<1||layers.length>=n)return false;
    let prev=Array.from({length:n},(_,i)=>i),last=0;
    for(const [i,p] of layers.entries()){
      const a=p?.eligible;
      if(!Array.isArray(a)||a.length<2||new Set(a).size!==a.length||
        (i?a.length>=prev.length:a.length!==n)||!a.every(x=>prev.includes(x)))return false;
      if(![0,3,4,5].includes(p.boardCount)||p.boardCount<last||p.boardCount>boardLength)return false;
      prev=a;last=p.boardCount
    }
    return last===boardLength
  }
  function potTotals(pots){
    let pot=0,expected=0;
    for(const p of pots)if(p.eligible.includes(0)){
      pot+=p.amount;expected+=p.amount*p.equities[0]
    }
    return {pot,expected,eq:pot?expected/pot:0}
  }
  function validPots(h){
    if(h.pots==null)return true;
    const n=h.opponents?.length+1;
    if(!Array.isArray(h.opponents)||!validLayers(h.pots,n,cards(h.board).length)||h.pots.length<2)return false;
    if(!h.pots.every(p=>Number.isSafeInteger(p.amount)&&p.amount>0&&p.amount<1e10&&
       Array.isArray(p.equities)&&p.equities.length===n&&
       p.equities.every((eq,i)=>p.eligible.includes(i)?Number.isFinite(eq)&&eq>=0&&eq<=1:eq===null)&&
       Math.abs(sum(p.equities,x=>x||0)-1)<1e-7))return false;
    const t=potTotals(h.pots);
    return h.pot===t.pot&&h.cost<=t.pot&&h.got<=t.pot&&Math.abs(h.eq-t.eq)<1e-9
  }
  // Adjust recorded pots only. The chip-to-TWD rate is a nominal buy-in ratio, not an ICM payout.
  function handResult(h,stake){
    const expected=h.pots?potTotals(h.pots).expected:h.eq*h.pot,chips=expected-h.got,r=priceRule(stake);
    return {expected,actualNet:h.got-h.cost,expectedNet:expected-h.cost,chips,
      delta:r?chips*r.buy/r.chips:null}
  }
  function adjustment(e){
    const rule=canRun(e)&&priceRule(e),hands=e.hands||[];
    if(!rule)return {delta:0,used:0,unpriced:hands.length};
    const delta=sum(hands,h=>handResult(h,e).delta);
    return {delta,used:hands.length,unpriced:0}
  }
  // A backfilled hand counts in its original session, regardless of entry date.
  function evSummary(games){
    let delta=0,used=0,unpriced=0;
    const sessions=[];
    for(const e of games){
      if(!e.hands?.length)continue;
      const run=adjustment(e);
      if(run.used)sessions.push(e);
      delta+=run.delta;used+=run.used;unpriced+=run.unpriced
    }
    return {delta,used,unpriced,sessions}
  }
  function series(a,axis,curve){
    const data=[];
    let n=0,mins=0,net=0,fees=0,admin=0,adjust=0,used=0,unpriced=0;
    for(const e of a){
      n++;mins+=e.mins;net+=e.net;fees+=e.fee;admin+=adminFee(e);
      const day=pokerDay(e.start),run=adjustment(e);
      adjust+=run.delta;used+=run.used;unpriced+=run.unpriced;
      if(axis==='day'&&data.at(-1)?.day===day)data.pop();
      const scale=curve==='hour'?60/mins:1;
      const value=(curve==='gross'?net+fees:net)*scale;
      data.push({n,day,start:e.start,v:value,cost:admin*scale,ev:used?value+adjust*scale:null,used,unpriced});
    }
    return data
  }
  // Reverse direction only after a meaningful move. This also finds
  // local peaks on recoveries that have not set a new high.
  function turns(points){
    if(points.length<3)return [];
    let high=0,low=0;
    for(const p of points){high=Math.max(high,p.v);low=Math.min(low,p.v)}
    const threshold=(high-low)*.04;
    if(!threshold)return [];
    const swing=[0];
    let dir=0,pivot=0;
    for(let i=1;i<points.length;i++){
      const delta=points[i].v-points[pivot].v;
      if(!dir&&Math.abs(delta)>=threshold)dir=Math.sign(delta);
      if(dir*delta>=0&&dir)pivot=i;
      else if(dir*delta<=-threshold){swing.push(pivot);pivot=i;dir=-dir}
    }
    if(pivot!==swing.at(-1))swing.push(pivot);
    return swing.slice(1,-1).map((i,j)=>{
      const v=points[i].v,prev=points[swing[j]].v,next=points[swing[j+2]].v;
      return {i,above:v>prev,size:Math.min(Math.abs(v-prev),Math.abs(v-next))}
    }).sort((a,b)=>b.size-a.size)
  }
  function drops(points){
    const runs=[];
    let top=0,bottom=0;
    function close(){if(points[top].v>points[bottom].v)runs.push({top,bottom,amount:points[top].v-points[bottom].v})}
    for(let i=1;i<points.length;i++){
      if(points[i].v>=points[top].v){close();top=bottom=i}
      else if(points[i].v<points[bottom].v)bottom=i;
    }
    close();
    return runs.sort((a,b)=>b.amount-a.amount)
  }
  return {isGame,canRun,priceRule,playerEV,splitPots,validLayers,validPots,potTotals,defaultHph,validHph,handRate,estimatedHands,setPace,evSummary,adminFee,miscFee,kindOf,pokerDay,addDays,period,totals,cashQuote,payoutDetail,handResult,adjustment,series,turns,drops,rules,sum,clock,ms,shift,isLevel3,fee,estimateCash,payoutCheck,calc,settlementDiff,settlementAmounts,tableAt,meanCount,dealAt,opening,seatPosition,lateEntry,inPlay,orbits,equity,cards,rank};
})();
if(typeof module!=='undefined')module.exports=TS;
