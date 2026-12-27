
'use strict';
// Hold'em hand classes. Each physical combination has equal weight after blockers.
const Holdem=(P=>{
 const faces='23456789TJQKA',suits='shdc',deck=Array.from({length:52},(_,i)=>i);
 const notation=n=>faces[n>>2]+suits[n&3];
 const describe=a=>a.filter(n=>n!=null).map(notation).join(' ');
 const cells=Array.from({length:169},(_,i)=>{
   const x=12-Math.floor(i/13),y=12-i%13,hi=Math.max(x,y),lo=Math.min(x,y),pair=x===y,suited=x>y;
   const label=faces[hi]+faces[lo]+(pair?'':suited?'s':'o'),combos=[];
   for(let a=0;a<4;a++)for(let b=0;b<4;b++){
     if(pair?a<b:suited===(a===b))combos.push([hi*4+a,lo*4+b])
   }
   // Convenience ordering for the slider, no inferred opponent model.
   const score=pair?18+hi*1.55:hi*1.55+lo*.83+(suited?2.2:0)+Math.max(0,4-hi+lo)*.72;
   return {i,label,combos,score,pair,suited}
 });
 // Match the same 1,326 physical combinations used by the range editor, in either order.
 const classByCards=new Int16Array(52*52).fill(-1);
 for(const c of cells)for(const [a,b] of c.combos)classByCards[a*52+b]=classByCards[b*52+a]=c.i;
 const classIndex=cards=>Array.isArray(cards)&&cards.length===2&&cards.every(c=>Number.isInteger(c)&&c>=0&&c<52)
   ?classByCards[cards[0]*52+cards[1]]:-1;
 const ordered=[...cells].sort((a,b)=>b.score-a.score);
 const weakestFirst=ordered.slice().reverse();
 const size=range=>range.reduce((n,i)=>n+cells[i].combos.length,0);
 // Group the pair diagonal and each fixed high card separately. Never bridge gaps.
 function rangeParts(range){
   const selected=new Set(range),parts=[];
   function group(indices){
     for(let i=0;i<indices.length;i++){
       if(!selected.has(indices[i]))continue;
       const start=i;
       while(selected.has(indices[i+1]))i++;
       const high=cells[indices[start]].label,low=cells[indices[i]].label;
       parts.push(start===i?high:start===0?low+'+':high+'-'+low)
     }
   }
   group(Array.from({length:13},(_,i)=>14*i));
   for(const suited of [true,false]){
     for(let hi=0;hi<12;hi++){
       group(Array.from({length:12-hi},(_,j)=>{
         const lo=hi+j+1;
         return suited?hi*13+lo:lo*13+hi
       }))
     }
   }
   return parts
 }
 function preset(percent,{exclude=false,seen=null}={}){
   // A sighting is always in range, never eligible for exclusion.
   const out=seen&&!exclude?[...seen]:[];
   let remaining=percent*1326/100-size(out);
   for(const c of exclude?weakestFirst:ordered){
     if(seen?.has(c.i))continue;
     if(remaining<c.combos.length/2)break;
     out.push(c.i);remaining-=c.combos.length
   }
   return out
 }
 const sleep=()=>new Promise(resolve=>setTimeout(resolve,0));
 // Omaha high. Only the 2-hole / 3-board combinations are legal.
 const triples=[[0,1,2],[0,1,3],[0,1,4],[0,2,3],[0,2,4],[0,3,4],[1,2,3],[1,2,4],[1,3,4],[2,3,4]];
 function omahaRank(hole,board,five){
   let best=-1;
   for(let i=0;i<hole.length-1;i++){
     five[0]=hole[i];
     for(let j=i+1;j<hole.length;j++){
       five[1]=hole[j];
       for(const t of triples){
         five[2]=board[t[0]];five[3]=board[t[1]];five[4]=board[t[2]];
         const value=P.rank(five);
         if(value>best)best=value
       }
     }
   }
   return best
 }
 // Repeatable Monte Carlo keeps the EV stable when only a note or nickname changes.
 function simulationRandom(){
   let x=0x239dab51;
   return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296}
 }
 const maxSeats=holeCount=>Math.min(10,Math.floor((52-5)/holeCount));
 async function calculate(rows,community,iterations=10000,progress=()=>{},rand=Math.random,sideSeats=[],holeCount=2){
   const omaha=holeCount===4||holeCount===5;
   if(!omaha&&holeCount!==2||omaha&&rows.some(r=>r.range)||rows.length>maxSeats(holeCount))throw Error('请检查牌面');
   if(rows.length<2||rows.length>10)throw Error('请保留 2 至 10 位玩家');
   const board=community.filter(n=>n!=null);
   if(![0,3,4,5].includes(board.length))throw Error('请补齐翻牌，或清空公共牌算翻前');
   const hands=rows.map(h=>h.range?[]:h.cards.filter(n=>n!=null));
   const known=hands.flat().concat(board),blocked=new Set(known);
   if(known.some(n=>!Number.isInteger(n)||n<0||n>51)||hands.some(h=>h.length>holeCount))throw Error('请检查牌面');
   if(known.length!==blocked.size)throw Error('有重复牌，请核对花色');
   const ranges=[];
   rows.forEach((r,i)=>{
     if(!r.range)return;
     if(!r.range.length)throw Error('请在下方选择手牌范围');
     const choices=[...new Set(r.range)].flatMap(j=>cells[j].combos).filter(([a,b])=>!blocked.has(a)&&!blocked.has(b));
     if(!choices.length)throw Error('已知牌挡住了整个范围，请调整选牌');
     ranges.push({i,choices})
   });
   ranges.sort((a,b)=>a.choices.length-b.choices.length);
   // Short decks with few possible runouts can also be enumerated before the flop.
   const fixed=hands.every(h=>h.length===holeCount)&&(!omaha||board.length>0||52-blocked.size<=15);
   if(!omaha&&fixed&&rows.length===2){
     const a=await P.equity(describe(hands[0]),describe(hands[1]),describe(board),progress);
     return {exact:true,count:a.count,results:[a.wins,a.count-a.wins-a.ties].map(w=>({
       eq:(w+a.ties/2)/a.count,win:w/a.count,tie:a.ties/a.count
     }))}
   }
   const remaining=deck.filter(n=>!blocked.has(n)),values=hands.map(h=>[...h]),scores=hands.map(()=>0);
   const results=hands.map(()=>({eq:0,win:0,tie:0}));
   const sideShares=sideSeats.map(seats=>hands.map((_,i)=>seats.includes(i)?0:null));
   const shared=[...board],five=[0,0,0,0,0];
   let count=0;
   function evaluate(){
     let best=-1,winners=0;
     for(let i=0;i<values.length;i++){
       const v=values[i];
       if(!omaha)for(let k=0;k<5;k++)v[2+k]=shared[k];
       const rank=scores[i]=omaha?omahaRank(v,shared,five):P.rank(v);
       if(rank>best){best=rank;winners=1}else if(rank===best)winners++
     }
     for(let i=0;i<values.length;i++)if(scores[i]===best){
       results[i].eq+=1/winners;
       results[i][winners===1?'win':'tie']++
     }
     // Use the same board and deck for every side pot. A short stack's
     // cards stay dead even when that seat cannot win this pot.
     for(let j=0;j<sideSeats.length;j++){
       const seats=sideSeats[j];
       let top=-1,ties=0;
       for(const i of seats){
         if(scores[i]>top){top=scores[i];ties=1}else if(scores[i]===top)ties++
       }
       for(const i of seats)if(scores[i]===top)sideShares[j][i]+=1/ties
     }
     count++
   }
   // Fully specified multiway hands have at most C(46,5) runouts.
   if(fixed){
     function visit(start,k){
       if(k===5){evaluate();return}
       for(let j=start;j<=remaining.length-5+k;j++){shared[k]=remaining[j];visit(j+1,k+1)}
     }
     if(board.length)visit(0,board.length);
     else for(let j=0;j<=remaining.length-5;j++){
       shared[0]=remaining[j];visit(j+1,1);
       progress((j+1)/(remaining.length-4));await sleep()
     }
   }else{
     if(!Number.isInteger(iterations)||iterations<1||iterations>100000)throw Error('模拟次数超出限制');
     const used=new Uint32Array(52);
     let attempt=0;
     // Reject the entire draw on range collisions. Resampling only the last seat
     // would overweight early combinations that block most later hands.
     function sample(){
       attempt++;
       for(const {i,choices} of ranges){
         const [a,b]=choices[Math.floor(rand()*choices.length)];
         if(used[a]===attempt||used[b]===attempt)return;
         used[a]=used[b]=attempt;values[i][0]=a;values[i][1]=b
       }
       function draw(){
         let card;
         do{card=remaining[Math.floor(rand()*remaining.length)]}while(used[card]===attempt);
         used[card]=attempt;return card
       }
       for(let i=0;i<rows.length;i++)if(!rows[i].range)
         for(let k=hands[i].length;k<holeCount;k++)values[i][k]=draw();
       for(let k=board.length;k<5;k++)shared[k]=draw();
       evaluate()
     }
     while(count<iterations){
       const stop=attempt+(omaha?Math.max(64,Math.floor(1000/rows.length)):4000);
       while(count<iterations&&attempt<stop)sample();
       if(!count&&attempt>=20000||attempt>iterations*150)throw Error('范围互相冲突或可用组合太少，请调整选择');
       progress(count/iterations);await sleep()
     }
   }
   for(const r of results){r.eq/=count;r.win/=count;r.tie/=count}
   if(!sideSeats.length)return {exact:fixed,count,results};
   for(const [j,seats] of sideSeats.entries())for(const i of seats)sideShares[j][i]/=count;
   return {exact:fixed,count,results,sideShares}
 }
 async function calculatePots(rows,board,layers,progress=()=>{},holeCount=2){
   if(!P.validLayers(layers,rows.length,board.length)||rows.some(r=>r.range||r.cards.length!==holeCount||r.cards.some(c=>c==null))||board.some(c=>c==null))
     throw Error('请核对各池玩家和锁定街道');
   const pots=layers.map(p=>({...p})),streets=[...new Set(pots.map(p=>p.boardCount))];
   let main;
   for(const [j,k] of streets.entries()){
     // Later board cards must remain unknown when pricing an earlier all-in.
     const sides=pots.slice(1).filter(p=>p.boardCount===k);
     const r=await calculate(rows,board.slice(0,k),holeCount===2?10000:20000,x=>progress((j+x)/streets.length),
       holeCount===2?Math.random:simulationRandom(),sides.map(p=>p.eligible),holeCount);
     if(!j){main=r;pots[0].equities=r.results.map(x=>x.eq)}
     sides.forEach((p,i)=>p.equities=r.sideShares[i])
   }
   return {...main,pots}
 }
 return {cells,classIndex,notation,describe,size,rangeParts,preset,maxSeats,calculate,calculatePots}
})(typeof module!=='undefined'?require('./core.js'):TS);
if(typeof module!=='undefined')module.exports=Holdem;

const Odds=typeof document==='undefined'?null:(()=>{
 const el=document.getElementById('odds'),H=Holdem;
 const get=id=>el.querySelector('#'+id);
 const variants=new Map([[2,'NLH'],[4,'PLO4'],[5,'PLO5']]);
 let holeCount=2;
 const spots=new Map();
 const ranks='23456789TJQKA',blank=()=>({cards:Array(holeCount).fill(null)});
 const pct=x=>(100*x).toFixed(2)+'%';
 const button=(text,key,cls='',attr='')=>`<button type="button" class="${cls}" data-od="${key}" ${attr}>${text}</button>`;
 const suitClass=c=>['spades','hearts','diamonds','clubs'][c&3];
 // Keep T in stored notation. Unified 4-color pure-rank card face across all sizes.
 const face=c=>{
   const rank=ranks[c>>2].replace('T','10'),ten=rank==='10';
   return `<svg class="pip miniPip" viewBox="0 0 24 30" aria-hidden="true"><text x="${ten?11.6:12}" y="${ten?20.9:21.8}" text-anchor="middle" font-size="${ten?16.5:19.5}" font-weight="800" letter-spacing="${ten?-1.2:0}">${rank}</text></svg>`
 };
 const miniFace=face;
 const title=i=>i<0?T('公共牌'):i===0?T('我'):`${T('对手')} `+i;
 let board,rows,player,slot,iterations=10000,display='eq',result,revision=0,timer,apply,settings=false,statusText='';
 const selected=()=>player===-1?board:rows[player].cards;
 const occupied=()=>[...board,...rows.flatMap(h=>h.cards)].filter(n=>n!=null);
 const filled=()=>board.filter(n=>n!=null);
 const canUse=()=>rows.length>=2&&rows.every(r=>!r.range&&r.cards.every(c=>c!=null))&&[0,3,4,5].includes(filled().length);

 let save;
 function validState(s){
   if(!s||!['eq','win','tie'].includes(s.display)||![1000,10000,50000].includes(s.iterations))return false;
   if(!s.spot)return true;
   const {board,rows,result}=s.spot;
   const validCards=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(c=>c===null||Number.isInteger(c)&&c>=0&&c<52);
   if(!validCards(board,5)||!Array.isArray(rows)||!rows.length||rows.length>10||
     rows.some(r=>!r||!validCards(r.cards,2)||r.range&&(!Array.isArray(r.range)||r.range.length>169||
     new Set(r.range).size!==r.range.length||!r.range.every(i=>Number.isInteger(i)&&i>=0&&i<169)||r.cards.some(c=>c!==null))))return false;
   const cards=board.concat(rows.flatMap(r=>r.cards)).filter(n=>n!=null);
   return cards.length===new Set(cards).size&&(!result||(Number.isSafeInteger(result.count)&&result.count>0&&
     typeof result.exact==='boolean'&&Array.isArray(result.results)&&result.results.length===rows.length&&
     result.results.every(r=>r&&[r.eq,r.win,r.tie].every(n=>Number.isFinite(n)&&n>=0&&n<=1.000001))))
 }
 function configure(s,onSave){
   iterations=s?.iterations||10000;display=s?.display||'eq';save=onSave
 }
 function resetSpot(){
   board=Array(5).fill(null);rows=[blank(),blank()];player=slot=0
 }
 // Each game has its own temporary cards. Nothing here is saved to the ledger.
 function switchGame(next){
   spots.set(holeCount,{board,rows,player,slot});
   holeCount=next;
   if(spots.has(next))({board,rows,player,slot}=spots.get(next));
   else resetSpot();
   el.scrollTop=0
 }
 function open(inputs,onUse,count=2){
   spots.clear();
   holeCount=inputs?count:2;
   const parse=(s,n)=>{
     const a=TS.cards(s);
     if(a.length>n)throw Error(T('请核对手牌和公共牌张数'));
     return a.concat(Array(n-a.length).fill(null))
   };
   if(inputs){
     rows=inputs.slice(0,-1).map((s,index)=>({cards:parse(s,holeCount),origin:index}));board=parse(inputs.at(-1),5);
     if(new Set(occupied()).size!==occupied().length)throw Error(T('发现重复牌，请先核对花色'))
   }else resetSpot();
   apply=onUse;settings=false;result=null;statusText='';
   player=rows.findIndex(r=>!r.range&&r.cards.includes(null));slot=Math.max(0,selected().indexOf(null));
   draw();el.showModal();el.scrollTop=0;document.activeElement?.blur();schedule()
 }
 el.addEventListener('close',()=>{
   if(el.open)return;
   revision++;clearTimeout(timer);
   spots.clear();board=rows=result=apply=null;
   el.replaceChildren();
   save?.({iterations,display})
 });
 function slots(a,i){
   return a.map((c,k)=>button(c==null?'＋':face(c),'slot:'+i+':'+k,
     'odCard '+(c==null?'vacant':suitClass(c))+(i===player&&slot===k?' current':''),
     `aria-label="${title(i)} ${I18n.latin?'#'+(k+1):T('第')+(k+1)+T('张')} ${c==null?T('空'):H.notation(c)}"`)).join('')
 }
 function rangeSummary(range,i){
   const n=H.size(range),pct=(n/13.26).toFixed(1)+'%',parts=H.rangeParts(range);
   const label=parts.join(', '),caption=`${n} ${T('组合')}`;
   let preview=`<span class="rangeLabel">${label||'—'}</span>`;
   if(parts.length>3||label.length>12){
     const square=j=>`<rect x="${j%13*6}" y="${Math.floor(j/13)*4}" width="5.5" height="3.6" rx=".55"/>`;
     const diagonal=Array.from({length:13},(_,k)=>14*k).filter(j=>!range.includes(j));
     preview=`<svg class="rangeMini" viewBox="0 0 77.5 51.6" preserveAspectRatio="none" aria-hidden="true"><g fill="#465164">${diagonal.map(square).join('')}</g><g fill="#ffd25c">${range.map(square).join('')}</g></svg>`
   }
   return button(`${preview}<small>${caption}</small>`,'focus:'+i,'odRange',
     `title="${label}" aria-label="${title(i)} ${T('范围')} ${label} · ${pct} · ${caption}"`)
 }
 function hand(r,i){
   const n=r.cards.filter(c=>c!=null).length;
   const hint=r.range?(H.size(r.range)/13.26).toFixed(1)+'%':!n?T('随机'):n===holeCount?T('手牌'):holeCount===2?T('另 1 张随机'):n+'/'+holeCount;
   return `<div class="odHand ${player===i?'picked':''}" data-seat="${i}">
     ${button(`${title(i)}<small>${hint}</small>`,'focus:'+i,'odName')}
     <div class="odSlots">${r.range?rangeSummary(r.range,i):slots(r.cards,i)}</div>
     <div class="odResult" id="out${i}"></div>
     ${i===0?button(T('清空'),'empty:0','sub'):button('×','remove:'+i,'sub remove',`aria-label="${T('移除对手')} ${i}"`)}
   </div>`
 }
 function keyboard(used=occupied(),prefix='card:'){
   return `<div class="odGrid deck">${[0,1,3,2].map(s=>Array.from({length:13},(_,j)=>{
     const c=(12-j)*4+s;
     return button(face(c,true),prefix+c,suitClass(c),`aria-label="${H.notation(c)}" ${used.includes(c)?'disabled':''}`)
   }).join('')).join('')}</div>`
 }
 function matrix(){
   const range=rows[player].range,n=H.size(range),percent=(n/13.26).toFixed(1);
   return `<div class="odGrid matrix">${H.cells.map(c=>button(c.label,'cell:'+c.i,
     (c.pair?'pair':c.suited?'suited':'off')+(range.includes(c.i)?' chosen':''),`aria-pressed="${range.includes(c.i)}"`)).join('')}</div>
     <div class="spread odSlider"><b id="rangePct">${percent}%</b><input type="range" id="odSlide" min="0" max="100" step="0.5" value="${percent}" aria-label="${T('按近似强度选范围')}">
     ${button(T('全选'),'full','sub')}</div>
     <small>${T('滑动按近似强度选牌 · 上方同花，下方非同花。按 1,326 种组合计占比，计算时排除已知牌。')}</small>`
 }

 function draw(){
   const y=el.scrollTop,range=!!rows[player]?.range;
   const plo=holeCount>2,limit=rows.length>=H.maxSeats(holeCount)?'disabled':'';
   const games=apply?`<small>${variants.get(holeCount)}</small>`:
     `<div class="seg odGames" role="group" aria-label="${T('玩法')}">${[...variants].map(([n,label])=>button(label,'game:'+n,n===holeCount?'on':'',`aria-pressed="${n===holeCount}"`)).join('')}</div>`;
   el.innerHTML=`<div class="spread odHeader"><h2 id="oddsTitle">${T('算牌')}</h2>${games}
   <div class="row">${button(T('重置'),'reset','sub')}${button(T('设置'),'options','sub '+(settings?'accent':''))}${button(T('关闭'),'close','sub')}</div></div>
   ${settings?`<div class="odSettings">
    <div class="spread"><small>${T('主要显示')}</small><div>${[['eq',T('权益')],['win',T('独赢')],['tie',T('平分')]].map(([k,v])=>button(v,'mode:'+k,display===k?'on':'')).join('')}</div></div>
    <div class="spread"><small>${T('模拟次数')}</small><div>${[1000,10000,50000].map(n=>button(n/1000+'K','samples:'+n,n===iterations?'on':'')).join('')}</div></div>
    <small>${T(plo?'空白底牌随机发。底牌齐全时，翻牌后精确枚举，翻前通常用模拟估算。试算不写入账本。':'权益按平分人数折算。留空的底牌随机发，底牌全知时枚举剩余公共牌。试算不写入账本。')}</small></div>`:''}
   <div class="spread odBoard"><small>${T('公共牌')}</small><div class="odSlots">${slots(board,-1)}</div>${button(T('清空'),'empty:-1','sub')}</div>
   <div class="odRows${plo?' odPlo':''}" style="--holes:${holeCount}">${rows.map(hand).join('')}</div>
   <div class="odAdd">${button(T(plo?'＋ 添加对手':'＋ 手牌'),'add','',limit)}${plo?'':button(T('＋ 范围'),'addRange','',limit)}</div>
   <div class="spread odStatus"><small id="odStatus" role="status"></small>${button(T('重算'),'run','sub')}</div>
   ${apply?`<div class="odUse">${button(canUse()?T('带回这手牌 · 继续填底池'):T('请补齐各家明牌及当前公共牌'),'apply','primary full',canUse()?'':'disabled')}</div>`:''}
   <div class="spread odPicker"><b>${title(player)}</b>
   ${player<0?`<small>${T('翻牌 3 张 · 转牌 · 河牌')}</small>`:plo?`<small>${T('2 张底牌＋3 张公共牌')}</small>`:`<div>${button(T('手牌'),'exact',range?'':'on')}${button(T('范围'),'range',range?'on':'')}</div>`}
   ${button(range?T('清空范围'):T('清除本张'),'clear','sub')}</div>
   ${range?matrix():keyboard()}`;
   el.scrollTop=y;paint()
 }
 function paint(){
   const metric={eq:T('权益'),win:T('独赢'),tie:T('平分')}[display];
   rows.forEach((r,i)=>{
     const v=result?.results[i];
     get('out'+i).innerHTML=v?`<strong>${pct(v[display])}</strong><small>${display==='eq'?`${T('平分')} `+pct(v.tie):`${T('权益')} `+pct(v.eq)}</small>`:'<strong>—</strong>'
   });
   get('odStatus').textContent=result?`${metric} · ${result.exact?T('精确枚举'):T('模拟估算')} ${result.count.toLocaleString('en-US')} ${T('次')}`:statusText
 }
 function schedule(){
   const id=++revision;
   clearTimeout(timer);result=null;
   const ready=occupied().length||rows.some(r=>r.range?.length);
   statusText=rows.length<2?T(holeCount===2?'请再添加一手牌或范围':'请再添加一位对手'):!ready?T('点下方选牌，空白底牌按随机计算'):T('计算中…');paint();
   if(rows.length<2||!ready)return;
   timer=setTimeout(async()=>{
     try{
       const data=await H.calculate(rows,board,iterations,p=>{
         if(id!==revision||!el.open)throw Error(T('已取消'));
         get('odStatus').textContent=`${T('计算中')} `+Math.round(100*p)+'%'
       },Math.random,[],holeCount);
       if(id===revision){result=data;paint()}
     }catch(e){if(id===revision){statusText=T(e.message);paint()}}
   },150)
 }
 function advance(){
   for(const i of [player,...rows.map((r,i)=>i),-1]){
     if(rows[i]?.range)continue;
     const k=(i<0?board:rows[i].cards).indexOf(null);
     if(k>=0){player=i;slot=k;return}
   }
 }
 el.addEventListener('click',e=>{
   const b=e.target.closest('[data-od]');if(!b)return;
   const [cmd,key,k]=b.dataset.od.split(':'),i=Number(key);
   let changed=true;
   switch(cmd){
     case 'close':el.close();return;
     case 'apply':if(apply&&canUse()){apply([...rows.map(r=>H.describe(r.cards)),H.describe(board)],rows.map(r=>r.origin));el.close()}return;
     case 'options':settings=!settings;changed=false;break;
     case 'mode':display=key;changed=false;break;
     case 'samples':iterations=i;break;
     case 'run':break;
     case 'game':
       if(apply||!variants.has(i)||holeCount===i)return;
       switchGame(i);break;
     case 'reset':resetSpot();settings=false;break;
     case 'slot':player=i;slot=Number(k);changed=false;break;
     case 'focus':player=i;slot=Math.max(0,selected().indexOf(null));changed=false;break;
     case 'remove':rows.splice(i,1);player=Math.min(rows.length-1,i-1);slot=0;break;
     case 'add':case 'addRange':
       if(rows.length>=H.maxSeats(holeCount)||cmd==='addRange'&&holeCount!==2)return;
       player=rows.length;slot=0;rows.push(blank());
       if(cmd==='addRange')rows[player].range=[];break;
     case 'empty':
       player=i;slot=0;
       if(i<0)board.fill(null);else rows[i]=blank();
       break;
     case 'clear':if(rows[player]?.range)rows[player].range=[];else selected()[slot]=null;break;
     case 'card':if(occupied().includes(i))return;selected()[slot]=i;advance();break;
     case 'exact':if(!rows[player].range)return;rows[player]={...blank(),origin:rows[player].origin};slot=0;break;
     case 'range':if(holeCount!==2||rows[player].range)return;rows[player]={...blank(),range:[],origin:rows[player].origin};break;
     case 'full':rows[player].range=H.preset(100);break;
     case 'cell':{
       const a=rows[player].range;
       if(a.includes(i))a.splice(a.indexOf(i),1);else a.push(i);
       break
     }
   }
   draw();if(changed)schedule();
   if(cmd==='range'||cmd==='addRange'||(cmd==='focus'&&rows[player]?.range)){
     el.scrollTop=el.scrollHeight;
     requestAnimationFrame(()=>{if(el.open&&rows[player]?.range)el.scrollTop=el.scrollHeight})
   }else if(['focus','add'].includes(cmd)){
     el.querySelector('.odPicker').scrollIntoView({block:'nearest'})
   }
 });
 el.addEventListener('input',e=>{
   if(e.target.id!=='odSlide')return;
   const a=rows[player].range=H.preset(Number(e.target.value)),n=H.size(a);
   const pct=(n/13.26).toFixed(1)+'%';
   get('rangePct').textContent=pct;
   el.querySelector('.picked .odSlots').innerHTML=rangeSummary(a,player);
   el.querySelector('.picked .odName small').textContent=pct;
   el.querySelectorAll('.matrix button').forEach((b,i)=>{
     b.classList.toggle('chosen',a.includes(i));b.setAttribute('aria-pressed',String(a.includes(i)))
   });
   schedule()
 });

 return {open,configure,validState,keyboard,face,miniFace,suitClass}
})();
