/* The names of this session at the round table.
   Everything about it is in this file. The table page calls draw() once it is on the screen, and a seat calls
   suggest() when it opens. With the Sessions page off, on iPhone and on the web, both return at once.
   The club shows only how a name begins, with nothing to tell two people apart. So a name on a seat is a label,
   kept on this phone for this table. The ledger changes only when the owner picks a player. */
const ClubTable=typeof document==='undefined'?null:(()=>{
 const word=I18n.word,fill=(s,x)=>s.replace('{0}',x);
 const dressed=new Map();
 let held='',drag=null,late=false,quiet=false,asked=null,shut='';
 const table=()=>page==='table'&&ClubSync.tab()?draft():null;
 const begins=(name,key)=>!!key&&nicknameKey(name).startsWith(nicknameKey(key));
 const same=(a,b)=>Club.startOf(a).id===Club.startOf(b).id;
 const seats=()=>[...root.querySelectorAll('.felt button.seat')];
 function labels(d){
   const x=Vault.memo('table');
   return x?.id===d.id&&x.at&&typeof x.at==='object'?Object.fromEntries(Object.entries(x.at).filter(([i,v])=>/^\d$/.test(i)&&typeof v?.n==='string'&&v.n&&v.n.length<=40).map(([i,v])=>[i,{...v}])):{}
 }
 const keep=(d,at)=>Vault.keepMemo('table',Object.keys(at).length?{id:d.id,at}:null);
 // Who the ledger has on each seat, in the order they sat down.
 function ledger(d){
   const quick=isQuick(d),base=quick?sessionBaseSeats(d):seated(),me=meIndex(base);
   const people=quick?sessionSeatLists(d):base.map((s,i)=>i!==me&&(s.playerId||s.name)?[s]:[]);
   return {quick,me,out:i=>base[i].type==='out',names:people.map(l=>l.map(s=>personAt(s)?.name||s.name)),ids:new Set(people.flat().map(s=>s.playerId).filter(Boolean))}
 }
 // A label stays behind the player picked for it, so the name counts as seated. It goes when that player leaves.
 function current(d,now){
   const at=labels(d),before=JSON.stringify(at);
   for(const [i,x] of Object.entries(at)){
     const who=now.names[i].at(-1)||'';
     if(+i===now.me||x.w&&x.w!==who)delete at[i];
     else if(who)x.w=who
   }
   if(JSON.stringify(at)!==before)keep(d,at);
   return at
 }
 // Everyone in the session, less those already at this table. With two tables the rest simply stays here.
 const waiting=(now,at,names)=>names.map(x=>({...x,left:x.count-Object.values(at).filter(v=>same(v.n,x.label)).length-
   now.names.reduce((n,list,i)=>n+list.filter(name=>begins(name,x.key)&&!(at[i]?.w===name&&same(at[i].n,x.label))).length,0)})).filter(x=>x.left>0);
 function undress(){
   for(const [b,x] of dressed){b.innerHTML=x.html;b.className=x.cls;b.setAttribute('aria-label',x.label)}
   dressed.clear()
 }
 function dress(b,i,label){
   dressed.set(b,{html:b.innerHTML,cls:b.className,label:b.getAttribute('aria-label')});
   b.className='seat unknown tagged';b.querySelector('span').textContent=label;
   b.setAttribute('aria-label',`${I18n.seat(i+1)} ${label} · ${word('还没确认是谁','還沒確認是誰','not identified yet','chưa xác nhận là ai')}`)
 }
 function draw(){
   if(page!=='table')return;
   if(drag){late=true;return}
   undress();document.getElementById('clubTray')?.remove();
   const d=table();
   if(!d){if(!draft()&&Vault.memo('table'))Vault.keepMemo('table',null);return}
   const felt=root.querySelector('.felt'),list=seats();
   if(!felt||list.length!==10)return;
   const now=ledger(d),at=current(d,now),names=ClubSync.tonight(d)||[],left=waiting(now,at,names);
   for(const [i,x] of Object.entries(at))if(!x.w)dress(list[i],+i,x.n);
   if(!names.length&&!Object.keys(at).length)return;
   const fold=felt.closest('details');
   if(fold){fold.open=shut!==d.id;fold.ontoggle=()=>{shut=fold.open?'':d.id}}
   if(!names.length)return;
   if(!left.some(x=>x.label===held))held='';
   felt.insertAdjacentHTML('afterend',`<div id="clubTray" class="clubTray"><div class="spread"><b>${word('本场名单','本場名單','This session','Ván này')}</b><small>${
     !left.length?word('名单上的人都放好了','名單上的人都放好了','Everyone is seated','Đã xếp hết'):
     held?fill(word('点一个位置放「{0}」','點一個位置放「{0}」','Tap a seat for {0}','Chạm một ghế cho {0}'),esc(held)):word('拖到位置上，再点位置选是谁','拖到位置上，再點位置選是誰','Drag to a seat, then tap it to say who','Kéo vào ghế, rồi chạm để chọn người')}</small></div>
     <div class="clubChips">${left.map(x=>`<button type="button" data-tag="${esc(x.label)}" aria-pressed="${x.label===held}" class="${x.label===held?'on':x.in?'':'away'}">${esc(x.label)}${x.left>1?`<i>×${x.left}</i>`:''}</button>`).join('')}</div></div>`)
 }
 function open(d,i){isQuick(d)?openSessionSeat(d.id,i):seatSheet(i)}
 // Put a label on a seat, move it, or take it off when it was dropped elsewhere.
 function put(i,label,from=-1){
   const d=table();
   held='';
   if(!d||!label||i===from)return draw();
   const now=ledger(d),at=current(d,now);
   if(i===now.me||i>=0&&now.names[i].length){
     draw();
     // Someone is there already, so nothing is replaced before a player is chosen.
     if(i!==now.me&&from<0){asked={i,label};open(d,i)}
     return
   }
   if(from>=0){const other=at[i];delete at[from];if(other)at[from]=other}
   if(i>=0)at[i]={n:label};
   keep(d,at);
   // The tracked table counts who is in play. This is the same as tapping "someone is here".
   if(i>=0&&!now.quick&&now.out(i)){seatNo=i;setSeat('anon')}else draw()
 }
 const attempt=f=>{try{f()}catch(err){toast(T(err.message));draw()}};
 // The label travels above the finger and lands on the nearest seat.
 function nearest(x,y){
   let best=-1,gap=1/0;
   seats().forEach((b,i)=>{
     const r=b.getBoundingClientRect(),n=Math.hypot((r.left+r.right)/2-x,(r.top+r.bottom)/2-y);
     if(!b.classList.contains('me')&&n<gap&&n<Math.max(r.width,48)*.8){gap=n;best=i}
   });
   return best
 }
 function aim(i){for(const [j,b] of seats().entries())b.classList.toggle('aim',j===i)}
 document.addEventListener('pointerdown',e=>{
   quiet=false;
   if(!e.isPrimary||e.button||drag)return;
   const b=e.target.closest?.('#clubTray [data-tag],#root .seat.tagged'),d=b&&table();
   if(!d)return;
   const from=b.classList.contains('seat')?seats().indexOf(b):-1;
   drag={id:e.pointerId,from,label:from<0?b.dataset.tag:labels(d)[from]?.n,x:e.clientX,y:e.clientY,to:-1,ghost:null}
 },true);
 document.addEventListener('pointermove',e=>{
   if(!drag||e.pointerId!==drag.id)return;
   if(!drag.ghost){
     if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<8)return;
     drag.ghost=document.createElement('div');drag.ghost.className='clubGhost';drag.ghost.textContent=drag.label;
     document.body.append(drag.ghost)
   }
   const x=e.clientX,y=e.clientY-30;
   drag.ghost.style.transform=`translate(${x}px,${y}px) translate(-50%,-50%)`;
   aim(drag.to=nearest(x,y))
 },true);
 function drop(e){
   if(!drag||e.pointerId!==drag.id)return;
   const g=drag;drag=null;
   if(!g.ghost){if(late)setTimeout(draw);late=false;return}
   late=false;g.ghost.remove();aim(-1);quiet=true;
   attempt(()=>e.type==='pointerup'?put(g.to,g.label,g.from):draw())
 }
 document.addEventListener('pointerup',drop,true);
 document.addEventListener('pointercancel',drop,true);
 // Without dragging: tap a name, then a seat.
 document.addEventListener('click',e=>{
   const stop=()=>{e.preventDefault();e.stopImmediatePropagation()};
   if(quiet&&e.detail){quiet=false;return stop()}
   const chip=e.target.closest?.('#clubTray [data-tag]');
   if(chip){held=held===chip.dataset.tag?'':chip.dataset.tag;return draw()}
   if(e.target.closest?.('[data-untag]')){
     const d=table(),at=d&&labels(d);
     if(d){delete at[e.target.closest('[data-untag]').dataset.untag];keep(d,at)}
     aux.open?aux.close():closeSheet();return draw()
   }
   const seat=held&&table()&&e.target.closest?.('#root .felt button.seat');
   if(seat){stop();attempt(()=>put(seats().indexOf(seat),held))}
 },true);
 // In the picker of a labelled seat: the players whose names begin the same, whoever was met most first.
 function suggest(i){
   const d=table(),was=asked;asked=null;
   if(!d)return;
   const now=ledger(d),x=labels(d)[i],mine=!!x&&!now.names[i].length,label=was?.i===i?was.label:mine?x.n:'';
   const place=document.getElementById(now.quick?'ssList':'seatLibrary'),field=document.getElementById(now.quick?'ssQuery':'nickname');
   if(!label||!place)return;
   const key=Club.startOf(label).key,met=key?playerSessionCounts():new Map();
   const list=db.players.filter(p=>begins(p.name,key)&&!now.ids.has(p.id)).sort((a,b)=>(met.get(b.id)||0)-(met.get(a.id)||0)||a.name.localeCompare(b.name,'zh-Hant',{numeric:true}));
   place.insertAdjacentHTML('beforebegin',`<div id="clubLike" class="seatGroup"><div class="spread"><small>${!key?word('协会没有显示这个人的名字。','協會沒有顯示這個人的名字。','The club does not show this name.','CLB không hiện tên người này.'):
     esc(fill(list.length?word('玩家库里「{0}」开头的人','玩家庫裡「{0}」開頭的人','Players beginning with “{0}”','Người chơi bắt đầu bằng “{0}”'):word('玩家库里没有「{0}」开头的人，输入昵称就能新增。','玩家庫裡沒有「{0}」開頭的人，輸入暱稱就能新增。','Nobody begins with “{0}”. Type a nickname to add one.','Không có ai bắt đầu bằng “{0}”. Nhập biệt danh để thêm.'),key))}</small>${mine?`<button type="button" class="sub small" data-untag="${i}">${word('拿掉','拿掉','Take off','Bỏ ra')} ${esc(label)}</button>`:''}</div>
     ${list.length?`<div class="seatGrid">${list.map(p=>`<button type="button" class="seatPick" ${now.quick?'data-ss="pick:':'data-do="player:'}${p.id}"><i aria-hidden="true" style="background:${tones[p.tone]}"></i><span>${esc(p.name)}</span>${met.get(p.id)?`<small>${fill(word('{0} 场','{0} 場','{0}×','{0} ván'),met.get(p.id))}</small>`:''}</button>`).join('')}</div>`:''}</div>`);
   field?.addEventListener('input',()=>{const box=document.getElementById('clubLike');if(box)box.hidden=!!field.value.trim()})
 }
 return {draw,suggest}
})();
