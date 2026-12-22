'use strict';
// Local, read-only companion to hand-history.schema.json. Uses no network or dependencies.
const fs = require('node:fs');
const path = require('node:path');
const fail = (at, why) => { throw new Error(`${at} — ${why}`); };
const check = (ok, at, why) => { if (!ok) fail(at,why); };
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const id = v => typeof v === 'string' && /^[a-z0-9-]+$/.test(v);
const natural = x => Number.isSafeInteger(x) && x >= 0 && x < 1e10;
const chips = x => x === null || natural(x);
const seat = i => Number.isInteger(i) && i>=0 && i<10;
const date = t => typeof t === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(t)
    && Number.isFinite(Date.parse(t+'Z')) && new Date(t+'Z').toISOString().slice(0,16)===t;
function unique(set,v,at) {
  check(!set.has(v),at,'重複的值');
  set.add(v);
}
function fields(v,at,required,optional='') {
  check(isObject(v),at,'應為物件');
  const allowed=new Set((required+' '+optional).trim().split(' '));
  for (const k of required.split(' ')) check(Object.hasOwn(v,k),at+'.'+k,'缺少欄位');
  for (const k of Object.keys(v)) check(allowed.has(k),at+'.'+k,'匯入專用格式沒有此欄位');
}
function validate(book) {
  fields(book,'$','version events players pokerHands');
  check(book.version===2 && Array.isArray(book.events) && !book.events.length,'$','僅接受 v2 獨立手牌包，events 必須是空陣列');
  check(Array.isArray(book.players),'players','應為陣列');
  check(Array.isArray(book.pokerHands)&&book.pokerHands.length,'pokerHands','至少要有一手');
  const people=new Set(),names=new Set(),hands=new Set();
  for(const [i,p] of book.players.entries()){
    const w=`players[${i}]`;
    fields(p,w,'id name type tone tags traits actions examples','handNotes preflopRanges');
    check(id(p.id),w+'.id','識別碼格式錯誤');
    unique(people,p.id,w+'.id');
    check(typeof p.name==='string'&&p.name.trim(),w+'.name','需填寫暱稱');
    unique(names,p.name.trim().toLowerCase(),w+'.name');
    check(['reg','fun','unknown'].includes(p.type)&&natural(p.tone)&&p.tone<=16,w,'分類或顏色錯誤');
    for(const k of ['traits','actions','tags','examples'])check(typeof p[k]==='string',w+'.'+k,'應為字串');
    if(Object.hasOwn(p,'preflopRanges')){
      const labels=new Set(),rank='AKQJT98765432';
      for(const a of rank)for(const b of rank)labels.add(a===b?a+b:rank.indexOf(a)<rank.indexOf(b)?a+b+'s':b+a+'o');
      const at=w+'.preflopRanges';
      check(Array.isArray(p.preflopRanges),at,'應為陣列');
      for (const r of p.preflopRanges){
        fields(r,at,'name tag size hands','excluded');
        check(typeof r.name==='string'&&r.name.trim()&&r.name.length<=40&&typeof r.tag==='string'&&r.tag.length<=24&&typeof r.size==='string'&&r.size.length<=32,at,'請核對範圍名稱、標籤與尺寸');
        check(isObject(r.hands)&&Object.entries(r.hands).every(([k,n])=>labels.has(k)&&natural(n)&&n<=999999),at,'請核對牌型與次數');
        if(Object.hasOwn(r,'excluded'))check(Array.isArray(r.excluded)&&new Set(r.excluded).size===r.excluded.length&&
          r.excluded.every(k=>labels.has(k)&&!Object.hasOwn(r.hands,k)),at,'排除的牌型不可重複或在範圍內');
      }
    }
    if(Object.hasOwn(p,'handNotes')){
      check(Array.isArray(p.handNotes),w+'.handNotes','應為陣列');
      for(const m of p.handNotes) {
        fields(m,w+'.handNotes','day body');
        check(typeof m.body==='string'&&typeof m.day==='string'&&(m.day===''||date(m.day+'T00:00')),w+'.handNotes','檢查日期與內文');
      }
    }
  }
  for(const [i,h] of book.pokerHands.entries()){
    const w=`pokerHands[${i}]`,seen=new Set(),aliases=new Set(),done=new Set();
    fields(h,w,'id at level stake sb bb ante button seats board pots lines note','sessionId anteMode anteEach');
    check(id(h.id),w+'.id','識別碼格式錯誤');unique(hands,h.id,w+'.id');
    if('sessionId' in h)check(id(h.sessionId),w+'.sessionId','識別碼格式錯誤');
    if('anteMode' in h)check(['bba','each'].includes(h.anteMode),w+'.anteMode','應為 bba 或 each');
    if('anteEach' in h)check(chips(h.anteEach),w+'.anteEach','應為非負整數或 null');
    check(date(h.at),w+'.at','日期或時間錯誤');
    check(typeof h.note==='string',w+'.note','應為字串');
    check(h.level===null||natural(h.level)&&h.level>0&&h.level<=999,w+'.level','請用 1 到 999 或 null');
    check(h.button===null||seat(h.button),w+'.button','座位應為 0 到 9 或 null');
    for(const k of ['stake','sb','bb','ante'])check(chips(h[k]),w+'.'+k,'應為非負整數或 null');
    check(Array.isArray(h.pots)&&h.pots.length===4&&h.pots.every(chips),w+'.pots','應填四街起始底池');
    const cards=(list,lengths,loc)=>{
      check(Array.isArray(list)&&lengths.includes(list.length),loc,'張數不正確');
      for(const c of list){check(natural(c)&&c<=51,loc,'牌碼應為 0 到 51');unique(seen,c,loc)}
    };
    cards(h.board,[0,3,4,5],w+'.board');
    check(Array.isArray(h.seats)&&h.seats.length===10,w+'.seats','固定十個座位');
    for(const [j,s] of h.seats.entries()){
      const v=`${w}.seats[${j}]`;
      fields(s,v,'type stack cards','playerId name anonymous');
      check(['reg','fun','unknown','me','out'].includes(s.type)&&chips(s.stack),v,'分類或碼量錯誤');
      cards(s.cards,[0,2],v+'.cards');
      if(s.type==='out')check(!s.cards.length&&s.stack===null&&s.playerId===undefined,v,'空位不可有牌、碼量或玩家 ID');
      if('name' in s)check(typeof s.name==='string',v+'.name','應為字串');
      if('anonymous' in s)check(typeof s.anonymous==='boolean',v+'.anonymous','應為布林值');
      if('playerId' in s){check(people.has(s.playerId),v+'.playerId','缺少對應的玩家');unique(aliases,s.playerId,v+'.playerId')}
    }
    check(h.seats.filter(s=>s.type==='me').length===1&&h.seats.filter(s=>s.type!=='out').length>=2,w+'.seats','本人只能有一位，至少兩人在桌');
    if(h.anteMode==='each'&&h.anteEach!=null&&h.ante!=null){
      check(h.ante===h.anteEach*h.seats.filter(s=>s.type!=='out').length,w+'.ante','anteMode 為 each 時，ante 應等於 anteEach × 在桌人數');
    }
    check(Array.isArray(h.lines)&&h.lines.length===4&&h.lines.every(Array.isArray),w+'.lines','應為四街陣列');
    for(const [st,rows] of h.lines.entries())for(const [j,a] of rows.entries()){
      const v=`${w}.lines[${st}][${j}]`;
      fields(a,v,'seat move amount','auto');
      check(seat(a.seat)&&h.seats[a.seat].type!=='out'&&!done.has(a.seat),v+'.seat','不可由空位或已棄牌、全下的玩家行動');
      check(['Check','Fold','Call','Limp','Bet','Raise','All-in'].includes(a.move)&&chips(a.amount),v,'行動或碼量錯誤');
      if(['Check','Fold'].includes(a.move))check(a.amount===null,v+'.amount','此行動必須填 null');
      if('auto' in a)check(a.move==='Fold'&&a.auto===true,v+'.auto','只有跳過的 Fold 能加 auto:true');
      if(a.move==='Fold'||a.move==='All-in')done.add(a.seat);
    }
  }
  return `檢查通過，${hands.size} 手、${people.size} 位玩家、0 筆帳目。`;
}
if (require.main===module) {
  try{
    const file=process.argv[2]||path.join(__dirname,'example.json');
    const bytes=fs.readFileSync(file);
    check(bytes.length<=12000000,'$','超過 12,000,000 位元組，請拆批');
    const src=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    let data;
    try{data=JSON.parse(src)}catch{fail('$','JSON 語法錯誤')}
    console.log(validate(data))
  }catch(e){console.error(e.message);process.exitCode=1}
}
module.exports=validate;
