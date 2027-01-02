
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
 // A range is a list of hand classes. `weights` names only the ones filled below 100%.
 const weightOf=(r,i)=>r.weights?.[i]??100;
 const size=(range,weights)=>range.reduce((n,i)=>n+cells[i].combos.length*weightOf({weights},i)/100,0);
 const gcd=(a,b)=>b?gcd(b,a%b):a;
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
 // Parts filled to the same share are listed together, the fullest first.
 function rangeText(range,weights){
   const levels=[...new Set(range.map(i=>weightOf({weights},i)))].sort((a,b)=>b-a);
   return levels.flatMap(w=>rangeParts(range.filter(i=>weightOf({weights},i)===w)).map(x=>w===100?x:x+' '+w+'%'))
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
 function prepare(rows,community,holeCount){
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
     const picked=[...new Set(r.range)].map(j=>[j,weightOf(r,j)]);
     if(picked.some(([,w])=>!Number.isInteger(w)||w<1||w>100))throw Error('请检查牌面');
     // Only the proportions matter: everything at 50% is the same range as everything at 100%.
     const unit=picked.reduce((n,[,w])=>gcd(n,w),0);
     const choices=picked.flatMap(([j,w])=>cells[j].combos.map(([a,b])=>[a,b,w/unit])).filter(([a,b])=>!blocked.has(a)&&!blocked.has(b));
     if(!choices.length)throw Error('已知牌挡住了整个范围，请调整选牌');
     // Dealing stays one draw: a combination appears as often as its share.
     const pool=choices.flatMap(c=>c[2]===1?[c]:Array(c[2]).fill(c));
     ranges.push({i,choices,pool})
   });
   ranges.sort((a,b)=>a.choices.length-b.choices.length);
   // Short decks with few possible runouts can also be enumerated before the flop.
   const fixed=hands.every(h=>h.length===holeCount)&&(!omaha||board.length>0||52-blocked.size<=15);
   return {omaha,board,hands,blocked,ranges,fixed}
 }
 async function calculate(rows,community,iterations=10000,progress=()=>{},rand=Math.random,sideSeats=[],holeCount=2){
   const {omaha,board,hands,blocked,ranges,fixed}=prepare(rows,community,holeCount);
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
       for(const {i,pool} of ranges){
         const [a,b]=pool[Math.floor(rand()*pool.length)];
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
 // Calculator only. Ledger pricing stays on calculate() and TS.rank, so stored EV never moves.
 // Table lookups give the same values as TS.rank. Cards shared by every seat are read once.
 let tables;
 function rankTables(){
   const size=1<<15,top2=new Int32Array(size),top3=new Int32Array(size),top5=new Int32Array(size),line=new Int32Array(size),flush=new Int32Array(size);
   for(let mask=4;mask<size;mask+=4){
     const high=[];
     for(let i=14;i>1;i--)if(mask&1<<i)high.push(i);
     const top=n=>high.slice(0,n).reduce((v,i)=>v*15+i,0),low=mask&1<<14?mask|2:mask;
     top2[mask]=top(2);top3[mask]=top(3);top5[mask]=top(5);
     let straight=0;
     for(let i=14;i>4&&!straight;i--)if((low>>i-4&31)===31)straight=i;
     if(straight)line[mask]=4*unit+straight;
     if(high.length>4)flush[mask]=straight?8*unit+straight:5*unit+top5[mask]
   }
   return {top2,top3,top5,line,flush}
 }
 const unit=15**5;
 function ranker(){
   const {top2,top3,top5,line,flush}=tables||=rankTables(),clz=Math.clz32;
   const one=new Int32Array(10),two=new Int32Array(10),three=new Int32Array(10),four=new Int32Array(10);
   const suit=new Int32Array(10),held=new Int32Array(10);
   // Keep the shared cards ready at index k. `counts` packs four suit counters.
   function load(k,cards,picks){
     let o=0,w=0,t=0,q=0,counts=0,suited=-1,mask=0;
     for(let i=0;i<picks.length;i++){
       const card=cards[picks[i]],bit=4<<(card>>2),s=card&3;
       q|=t&bit;t|=w&bit;w|=o&bit;o|=bit;
       counts+=1<<4*s;
       if((counts>>4*s&15)===3)suited=s
     }
     if(suited>=0)for(let i=0;i<picks.length;i++){const card=cards[picks[i]];if((card&3)===suited)mask|=4<<(card>>2)}
     one[k]=o;two[k]=w;three[k]=t;four[k]=q;suit[k]=suited;held[k]=mask
   }
   function rank(k,a,b){
     const x=4<<(a>>2),y=4<<(b>>2),s=suit[k];
     if(s>=0){
       const v=flush[held[k]|((a&3)===s?x:0)|((b&3)===s?y:0)];
       if(v)return v
     }
     let o=one[k],w=two[k],t=three[k],q=four[k];
     q|=t&x;t|=w&x;w|=o&x;o|=x;
     q|=t&y;t|=w&y;w|=o&y;o|=y;
     if(!w)return line[o]||top5[o];
     if(q)return 7*unit+(31-clz(q))*15+31-clz(o^q);
     if(t){
       const i=31-clz(t),pairs=w^1<<i;
       return pairs?6*unit+i*15+31-clz(pairs):line[o]||3*unit+i*225+top2[o^1<<i]
     }
     if(line[o])return line[o];
     const i=31-clz(w),other=w^1<<i;
     if(!other)return unit+i*3375+top3[o^w];
     const j=31-clz(other);
     return 2*unit+i*225+j*15+31-clz(o^1<<i^1<<j)
   }
   return {load,rank}
 }
 // Without a flush, Omaha depends only on the ranks. Fill each board's entries when first
 // needed, and keep them: 6,188 rank boards by 169 pairs of hole ranks.
 let omahaPlain;
 function omahaRanker(holeCount){
   const {load,rank}=ranker(),{flush}=tables,{ids,plain}=omahaPlain||={ids:new Int16Array(13**5),plain:new Int32Array(6189*169),boards:0};
   const first=[],second=[],suited=[],picks=[0,1,2],board=[0,0,0,0,0];
   for(let i=0;i<holeCount-1;i++)for(let j=i+1;j<holeCount;j++){first.push(i);second.push(j)}
   let base=0,suit=-1;
   const key=a=>a.reduce((v,c)=>v*13+(c>>2),0);
   function load5(cards,at=0){
     let k=0,n=0;
     for(let i=0;i<5;i++){board[i]=cards[at+i];k=k*13+(board[i]>>2)}
     if(!ids[k]){
       const sorted=key(board.slice().sort((a,b)=>a-b));
       ids[k]=ids[sorted]||=++omahaPlain.boards
     }
     base=ids[k]*169;suit=-1;
     for(let s=0;s<4;s++){
       n=0;for(let i=0;i<5;i++)if((board[i]&3)===s)n++;
       if(n>2){suit=s;suited.length=0;for(let i=0;i<5;i++)if((board[i]&3)===s)suited.push(4<<(board[i]>>2));break}
     }
   }
   function fill(x,y){
     let best=0;
     for(const t of triples){
       // Mixed suits, so only the ranks count.
       load(0,t.map((i,k)=>(board[i]>>2)*4+k),picks);
       best=Math.max(best,rank(0,x*4,y*4+1))
     }
     return plain[base+x*13+y]=plain[base+y*13+x]=best
   }
   function best(cards,at=0){
     let out=0;
     for(let i=0;i<first.length;i++){
       const a=cards[at+first[i]],b=cards[at+second[i]],x=a>>2,y=b>>2,v=plain[base+x*13+y]||fill(x,y);
       if(v>out)out=v;
       if((a&3)!==suit||(b&3)!==suit)continue;
       const two=4<<x|4<<y;
       for(let p=0;p<suited.length-2;p++)for(let q=p+1;q<suited.length-1;q++)for(let r=q+1;r<suited.length;r++){
         const f=flush[two|suited[p]|suited[q]|suited[r]];
         if(f>out)out=f
       }
     }
     return out
   }
   return {load:load5,best}
 }
 // sfc32. A fixed seed gives the same question the same answer on every device. All 16
 // seeds tried were unbiased; this one sits closest to long runs of eight common spots.
 function dealer(){
   let a=0x9e3779b9,b=0x243f6a88,c=0xb7e15162,d=12;
   const next=()=>{
     const t=(a+b|0)+d|0;
     d=d+1|0;a=b^b>>>9;b=c+(c<<3)|0;c=(c<<21|c>>>11)+t|0;
     return t>>>0
   };
   for(let i=0;i<20;i++)next();
   return n=>Math.floor(next()/4294967296*n)
 }
 // Browsers stretch repeated zero timers to 4 ms or more. A message lets taps and
 // drawing in between slices without idling.
 const resting=[];
 let port;
 function rest(){
   if(typeof document==='undefined')return sleep();
   if(!port){
     const channel=new MessageChannel();
     channel.port1.onmessage=()=>resting.shift()();
     port=channel.port2
   }
   return new Promise(resolve=>{resting.push(resolve);port.postMessage(0)})
 }
 const choose=(n,k)=>{let v=1;for(let i=0;i<k;i++)v=v*(n-i)/(i+1);return v};
 const everyHand=r=>r.range&&new Set(r.range).size===cells.length&&cells.every(c=>weightOf(r,c.i)===weightOf(r,0));
 // Count every deal when there are few enough. Otherwise deal until each share is
 // within `goal` at 95% confidence. update(result, progress) may throw to cancel.
 async function solve(rows,community,update=()=>{},holeCount=2,goal=holeCount===2?.0005:.001,limit=1200000){
   // A full range and blank cards are the same random hand.
   const seats=rows.map(r=>everyHand(r)?{cards:[]}:r);
   const {omaha,board,hands,blocked,ranges,fixed}=prepare(seats,community,holeCount);
   if(fixed)return {...await calculate(seats,community,1,p=>update(null,p),undefined,[],holeCount),margin:0};
   const n=rows.length,remaining=Int32Array.from(deck.filter(c=>!blocked.has(c)));
   // Seats first, then the board, in one flat list.
   const cards=new Int32Array(n*holeCount+5),boardAt=n*holeCount,whole=[0,1,2,3,4].map(k=>boardAt+k);
   hands.forEach((h,i)=>cards.set(h,i*holeCount));cards.set(board,boardAt);
   const eq=new Float64Array(n),win=new Float64Array(n),tie=new Float64Array(n),scores=new Int32Array(n);
   const {load,rank}=ranker(),plo=omaha&&omahaRanker(holeCount);
   // `mass` is the weight of the deals counted so far. It equals `count` until a range is filled in part.
   let count=0,mass=0,weight=1;
   function score(){
     if(plo)plo.load(cards,boardAt);else load(0,cards,whole);
     let best=-1,winners=0;
     for(let i=0;i<n;i++){
       const at=i*holeCount,r=scores[i]=plo?plo.best(cards,at):rank(0,cards[at],cards[at+1]);
       if(r>best){best=r;winners=1}else if(r===best)winners++
     }
     for(let i=0;i<n;i++)if(scores[i]===best){
       eq[i]+=weight/winners;
       if(winners===1)win[i]+=weight;else tie[i]+=weight
     }
     count++;mass+=weight
   }
   // Seats holding the same unknown hand have the same true share.
   const kinds=new Map();
   seats.forEach((r,i)=>{
     const list=r.range&&[...new Set(r.range)].sort((a,b)=>a-b),unit=list?.reduce((v,j)=>gcd(v,weightOf(r,j)),0);
     const key=list?'r'+list.map(j=>j+':'+weightOf(r,j)/unit):hands[i].length?'c'+i:'random';
     kinds.set(key,[...kinds.get(key)||[],i])
   });
   function margin(){
     let spread=0;
     for(let i=0;i<n;i++)for(const a of [eq,win,tie]){const p=a[i]/count;spread=Math.max(spread,p*(1-p))}
     return 1.96*Math.sqrt((spread+1/count)/count)
   }
   function summary(exact){
     const results=rows.map(()=>null);
     for(const same of kinds.values()){
       const mean=a=>same.reduce((v,i)=>v+a[i],0)/same.length/mass;
       for(const i of same)results[i]={eq:mean(eq),win:mean(win),tie:mean(tie)}
     }
     return {exact,count,margin:exact?0:margin(),results}
   }
   const clash='范围互相冲突或可用组合太少，请调整选择';
   const draws=hands.map((h,i)=>({at:i*holeCount+h.length,need:seats[i].range?0:holeCount-h.length}));
   draws.push({at:boardAt+board.length,need:5-board.length});
   let left=remaining.length-2*ranges.length,size=ranges.reduce((v,r)=>v*r.choices.length,1);
   for(const {need} of draws){size*=choose(left,need);left-=need}
   const used=new Uint32Array(52),now=()=>performance.now();
   let until=now()+10;
   if(size<=limit){
     const steps=[...ranges.map(r=>({at:r.i*holeCount,choices:r.choices})),...draws.filter(x=>x.need)];
     // Yield between slices so the page stays responsive. The last card of a deal is a plain loop.
     function* walk(g,k,start){
       const step=steps[g],last=g===steps.length-1;
       if(step.choices){
         const before=weight;
         for(const [a,b,w] of step.choices){
           if(used[a]||used[b])continue;
           cards[step.at]=a;cards[step.at+1]=b;weight=before*w;
           if(last){score();continue}
           used[a]=used[b]=1;
           yield* walk(g+1,0,0);
           used[a]=used[b]=0
         }
         weight=before
       }else for(let j=start;j<remaining.length;j++){
         const card=remaining[j],full=k===step.need-1;
         if(used[card])continue;
         cards[step.at+k]=card;
         if(last&&full){score();continue}
         used[card]=1;
         yield* full?walk(g+1,0,0):walk(g,k+1,j+1);
         used[card]=0
       }
       if(now()>=until)yield
     }
     for(const _ of walk(0,0,0)){
       update(null,Math.min(1,count/size));await rest();until=now()+10
     }
     if(!count)throw Error(clash);
     return summary(true)
   }
   const pick=dealer(),open=draws.flatMap(({at,need})=>Array.from({length:need},(_,k)=>at+k));
   let attempt=0;
   function deal(){
     attempt++;
     // Reject the whole deal when ranges collide, as in calculate().
     for(const {i,pool} of ranges){
       const [a,b]=pool[pick(pool.length)];
       if(used[a]===attempt||used[b]===attempt)return;
       used[a]=used[b]=attempt;cards[i*2]=a;cards[i*2+1]=b
     }
     if(ranges.length)for(let k=0;k<open.length;k++){
       let card;
       do card=remaining[pick(remaining.length)];while(used[card]===attempt);
       used[card]=attempt;cards[open[k]]=card
     }else for(let k=0;k<open.length;k++){
       // Shuffle only the cards this deal needs.
       const j=k+pick(remaining.length-k),card=remaining[j];
       remaining[j]=remaining[k];remaining[k]=card;cards[open[k]]=card
     }
     score()
   }
   // Stop only at fixed deal counts. Device speed must not change the answer.
   for(;;){
     for(let k=0;k<256;k++)deal();
     if(!count&&attempt>=200000)throw Error(clash);
     if(count>=20000&&margin()<=goal||attempt>=12000000)return summary(false);
     if(now()>=until){
       const r=count&&summary(false);
       update(r||null,r?Math.min(1,(goal/r.margin)**2):0);await rest();until=now()+10
     }
   }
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
 return {cells,classIndex,notation,describe,size,weightOf,rangeParts,rangeText,preset,maxSeats,calculate,calculatePots,solve,ranker,omahaRanker,omahaRank}
})(typeof module!=='undefined'?require('./core.js'):TS);
if(typeof module!=='undefined')module.exports=Holdem;

const Odds=typeof document==='undefined'?null:(()=>{
 const el=document.getElementById('odds'),H=Holdem;
 const get=id=>el.querySelector('#'+id);
 const variants=new Map([[2,'NLH'],[4,'PLO4'],[5,'PLO5']]);
 let holeCount=2;
 const spots=new Map();
 const ranks='23456789TJQKA',blank=()=>({cards:Array(holeCount).fill(null)});
 // A simulated second decimal would only be noise.
 const pct=x=>(100*x).toFixed(result?.exact===false?1:2)+'%';
 const within=r=>`${T('误差')} ±${Math.ceil(r.margin*1e4-1e-6)/100}%`;
 const button=(text,key,cls='',attr='')=>`<button type="button" class="${cls}" data-od="${key}" ${attr}>${text}</button>`;
 const suitClass=c=>['spades','hearts','diamonds','clubs'][c&3];
 // Keep T in stored notation. Unified 4-color pure-rank card face across all sizes.
 const face=c=>{
   const rank=ranks[c>>2].replace('T','10'),ten=rank==='10';
   return `<svg class="pip miniPip" viewBox="0 0 24 30" aria-hidden="true"><text x="${ten?11.6:12}" y="${ten?20.9:21.8}" text-anchor="middle" font-size="${ten?16.5:19.5}" font-weight="800" letter-spacing="${ten?-1.2:0}">${rank}</text></svg>`
 };
 const miniFace=face;
 const title=i=>i<0?T('公共牌'):i===0?T('我'):`${T('对手')} `+i;
 // `iterations` is no longer used. It is kept because older versions require it in the ledger.
 let board,rows,player,slot,share=100,sliding=null,iterations=10000,display='eq',result,revision=0,timer,apply,settings=false,statusText='';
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
   apply=onUse;share=100;settings=false;result=null;statusText='';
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
 // The share to fill in, used by both range editors. One narrow row above the hands.
 const shares=[20,50,80,100];
 function shareBar(now,key,id){
   const typed=!shares.includes(now);
   return `<div class="shareBar" role="group" aria-label="${T('填入比例')}"><small>${T('比例')}</small>${shares.map(n=>`<button type="button" ${key}${n}" data-share="${n}" aria-pressed="${n===now}">${n}%</button>`).join('')}<label class="${typed?'on':''}"><input id="${id}" inputmode="numeric" maxlength="3" autocomplete="off" enterkeyhint="done" placeholder="0–100" aria-label="${T('自填比例，0 至 100')}" value="${typed?now:''}">%</label></div>`
 }
 function showShare(bar,now,typing){
   bar.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.share===now)));
   const input=bar.querySelector('input'),own=!shares.includes(now);
   input.parentNode.classList.toggle('on',own);
   if(!typing)input.value=own?now:''
 }
 // Anything typed is a whole number from 0 to 100. An emptied field goes back to 100%.
 function typedShare(input){
   const digits=input.value.normalize('NFKC').replace(/\D/g,''),n=digits?Math.min(100,+digits):100,text=digits?String(n):'';
   if(input.value!==text)input.value=text;
   showShare(input.closest('.shareBar'),n,true);
   return n
 }
 document.addEventListener('keydown',e=>{
   if(e.key==='Enter'&&e.target.closest?.('.shareBar input')){e.preventDefault();e.target.blur()}
 });
 const combos=n=>(Math.round(n*10)/10).toLocaleString('en-US');
 const held=(r,i)=>r.range.includes(i)?H.weightOf(r,i):0;
 // 0 takes the hand out of the range.
 function put(r,i,n){
   const at=r.range.indexOf(i);
   if(!n){if(at>=0)r.range.splice(at,1)}else if(at<0)r.range.push(i);
   r.weights??={};delete r.weights[i];
   if(n&&n<100)r.weights[i]=n
 }
 function rangeSummary({range,weights},i){
   const n=H.size(range,weights),pct=(n/13.26).toFixed(1)+'%',parts=H.rangeText(range,weights);
   const label=parts.join(', '),caption=`${combos(n)} ${T('组合')}`;
   let preview=`<span class="rangeLabel">${label||'—'}</span>`;
   if(parts.length>3||label.length>12){
     const square=(j,w=100)=>`<rect x="${j%13*6}" y="${+(Math.floor(j/13)*4+3.6*(1-w/100)).toFixed(2)}" width="5.5" height="${+(3.6*w/100).toFixed(2)}" rx="${w<100?0:.55}"/>`;
     const diagonal=Array.from({length:13},(_,k)=>14*k).filter(j=>!range.includes(j));
     preview=`<svg class="rangeMini" viewBox="0 0 77.5 51.6" preserveAspectRatio="none" aria-hidden="true"><g fill="#465164">${diagonal.map(j=>square(j)).join('')}</g><g fill="#ffd25c">${range.map(j=>square(j,H.weightOf({weights},j))).join('')}</g></svg>`
   }
   return button(`${preview}<small>${caption}</small>`,'focus:'+i,'odRange',
     `title="${label}" aria-label="${title(i)} ${T('范围')} ${label} · ${pct} · ${caption}"`)
 }
 function hand(r,i){
   const n=r.cards.filter(c=>c!=null).length;
   const hint=r.range?(H.size(r.range,r.weights)/13.26).toFixed(1)+'%':!n?T('随机'):n===holeCount?T('手牌'):holeCount===2?T('另 1 张随机'):n+'/'+holeCount;
   return `<div class="odHand ${player===i?'picked':''}" data-seat="${i}">
     ${button(`${title(i)}<small>${hint}</small>`,'focus:'+i,'odName')}
     <div class="odSlots">${r.range?rangeSummary(r,i):slots(r.cards,i)}</div>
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
 // A hand filled in part shows its share as a level, and in figures.
 const cellText=(c,n)=>c.label+(n&&n<100?`<small>${n}%</small>`:'');
 const cellClass=(c,n)=>(c.pair?'pair':c.suited?'suited':'off')+(n?' chosen':'')+(n&&n<100?' part':'');
 function matrix(){
   const r=rows[player],percent=(H.size(r.range,r.weights)/13.26).toFixed(1);
   return `${shareBar(share,'data-od="share:','odShare')}<div class="odGrid matrix">${H.cells.map(c=>{
     const n=held(r,c.i);
     return button(cellText(c,n),'cell:'+c.i,cellClass(c,n),`aria-pressed="${!!n}" style="--w:${n}%"`)
   }).join('')}</div>
     <div class="spread odSlider"><b id="rangePct">${percent}%</b><input type="range" id="odSlide" min="0" max="100" step="0.5" value="${(H.size(r.range)/13.26).toFixed(1)}" aria-label="${T('按近似强度选范围')}">
     ${button(T('全选'),'full','sub')}</div>
     <small>${T('先选比例再点牌，同一比例再点一次取消。滑动按近似强度填入，按 1,326 种组合计占比，计算时排除已知牌。')}</small>`
 }

 function draw(){
   const y=el.scrollTop,range=!!rows[player]?.range;
   sliding=null;
   const plo=holeCount>2,limit=rows.length>=H.maxSeats(holeCount)?'disabled':'';
   const games=apply?`<small>${variants.get(holeCount)}</small>`:
     `<div class="seg odGames" role="group" aria-label="${T('玩法')}">${[...variants].map(([n,label])=>button(label,'game:'+n,n===holeCount?'on':'',`aria-pressed="${n===holeCount}"`)).join('')}</div>`;
   el.innerHTML=`<div class="spread odHeader"><h2 id="oddsTitle">${T('算牌')}</h2>${games}
   <div class="row">${button(T('重置'),'reset','sub')}${button(T('设置'),'options','sub '+(settings?'accent':''))}${button(T('关闭'),'close','sub')}</div></div>
   ${settings?`<div class="odSettings">
    <div class="spread"><small>${T('主要显示')}</small><div>${[['eq',T('权益')],['win',T('独赢')],['tie',T('平分')]].map(([k,v])=>button(v,'mode:'+k,display===k?'on':'')).join('')}</div></div>
    <small>${T('权益按平分人数折算，留空的底牌随机发。组合不多时逐一精确计算，其余用模拟，误差会一起显示。试算不写入账本。')}</small></div>`:''}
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
   get('odStatus').textContent=!result?statusText:result.partial?`${metric} · ${within(result)} · ${T('计算中')}`:
     `${metric} · ${result.exact?T('精确枚举'):T('模拟估算')} ${result.count.toLocaleString('en-US')} ${T('次')}${result.exact?'':' · '+within(result)}`
 }
 function schedule(){
   const id=++revision;
   clearTimeout(timer);result=null;
   const ready=occupied().length||rows.some(r=>r.range?.length);
   statusText=rows.length<2?T(holeCount===2?'请再添加一手牌或范围':'请再添加一位对手'):!ready?T('点下方选牌，空白底牌按随机计算'):T('计算中…');paint();
   if(rows.length<2||!ready)return;
   timer=setTimeout(async()=>{
     let painted=0;
     try{
       const data=await H.solve(rows,board,(part,p)=>{
         if(id!==revision||!el.open)throw Error(T('已取消'));
         if(!part){get('odStatus').textContent=`${T('计算中')} `+Math.round(100*p)+'%';return}
         // Show a usable answer at once, then let it settle without flicker.
         if(painted&&performance.now()-painted<250)return;
         painted=performance.now();result={...part,partial:true};paint()
       },holeCount);
       if(id===revision){result=data;paint()}
     }catch(e){if(id===revision){result=null;statusText=T(e.message);paint()}}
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
     case 'run':break;
     case 'game':
       if(apply||!variants.has(i)||holeCount===i)return;
       switchGame(i);break;
     case 'reset':resetSpot();share=100;settings=false;break;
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
     case 'clear':if(rows[player]?.range){rows[player].range=[];rows[player].weights={}}else selected()[slot]=null;break;
     case 'card':if(occupied().includes(i))return;selected()[slot]=i;advance();break;
     case 'exact':if(!rows[player].range)return;rows[player]={...blank(),origin:rows[player].origin};slot=0;break;
     case 'range':if(holeCount!==2||rows[player].range)return;rows[player]={...blank(),range:[],origin:rows[player].origin};break;
     case 'share':share=i;changed=false;break;
     case 'full':for(const j of H.preset(100))put(rows[player],j,share);break;
     case 'cell':put(rows[player],i,held(rows[player],i)===share?0:share);break;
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
   if(e.target.id==='odShare'){share=typedShare(e.target);return}
   if(e.target.id!=='odSlide')return;
   // Hands already in the range keep their share. The slider adds the next ones at the chosen share,
   // so a full core with a thinner edge takes two drags. Dragging back within one drag restores everything.
   const r=rows[player],base=sliding??={range:r.range,weights:r.weights};
   r.range=[];r.weights={};
   for(const i of H.preset(Number(e.target.value)))put(r,i,held(base,i)||share);
   const pct=(H.size(r.range,r.weights)/13.26).toFixed(1)+'%';
   get('rangePct').textContent=pct;
   el.querySelector('.picked .odSlots').innerHTML=rangeSummary(r,player);
   el.querySelector('.picked .odName small').textContent=pct;
   el.querySelectorAll('.matrix button').forEach((b,i)=>{
     const n=held(r,i),c=H.cells[i];
     b.className=cellClass(c,n);b.innerHTML=cellText(c,n);b.style.setProperty('--w',n+'%');b.setAttribute('aria-pressed',String(!!n))
   });
   schedule()
 });
 el.addEventListener('change',e=>{if(e.target.id==='odSlide')sliding=null});

 return {open,configure,validState,keyboard,face,miniFace,suitClass,shareBar,showShare,typedShare,combos}
})();
