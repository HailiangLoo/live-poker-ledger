'use strict';
// Text describes a hand, never a ledger patch. Interpret positions and amounts
// locally and pass a single checked draft to the regular graphical editor.
const HandText=(()=>{
 const L=I18n.word;
 // The optional parser receives one hand only. No provider-specific data enters the app.
 const endpoint=()=>ctx?.seed?.venueId?null:document.querySelector('meta[name="hand-endpoint"]')?.content;
 const modelName=()=>endpoint()&&document.querySelector('meta[name="hand-model"]')?.content;
 function chatTitle(){
   const model=modelName();
   return T('文字对话')+(model?' · '+model:'')
 }
 function dictationTip(){
   return L('想省事，建议用手机键盘的语音输入，也可以直接打字。说个大概就好，我来整理行动线，缺的再问你。',
     '想省事，建議用手機鍵盤的語音輸入，也可以直接打字。說個大概就好，我來整理行動線，缺的再問你。',
     'For a quick start, try dictation on your phone’s keyboard or type directly. Tell me what you remember. I’ll put the actions in order and ask about missing details.','Dùng nhập giọng nói trên bàn phím điện thoại cho nhanh hoặc gõ trực tiếp. Cứ kể những gì bạn nhớ, tôi sẽ sắp xếp và hỏi thêm nếu cần.')
 }
 function retentionNote(){
   const model=esc(modelName()||L('模型','模型','the model','Mô hình'));
   return L(`测试期间，服务器会保留已发送的手牌对话、桌况和模型回复，用于调整 ${model} 的系统提示词，改善手牌转写与追问。请用代称。`,
     `測試期間，伺服器會保留已傳送的手牌對話、桌況與模型回覆，用來調整 ${model} 的系統提示詞，改善手牌轉寫與追問。請用代稱。`,
     `During testing, the server keeps submitted messages, table context and model replies to refine the system prompt for ${model} and improve hand transcription and follow-ups. Use aliases.`,
     `Trong giai đoạn thử nghiệm, máy chủ lưu nội dung bạn gửi, thông tin bàn và phản hồi của mô hình để điều chỉnh hướng dẫn cho ${model}, cải thiện việc ghi ván bài và hỏi thêm. Hãy dùng biệt danh.`)
 }
 let seq=0,job,ctx,watcher;
 const bad=()=>L('请补充位置和行动，例如 LJ open 2.5BB，HJ call。','請補充位置和行動，例如 LJ open 2.5BB，HJ call。','Add positions and actions, e.g. LJ open 2.5BB, HJ call.','Thêm vị trí và hành động, ví dụ LJ open 2.5BB, HJ call.');
 const unavailable=code=>code===429?L('本小时解析已满，原文已保留。','本小時解析已滿，原文已保留。','Hourly limit reached. Text retained.','Đã đạt giới hạn giờ này. Vẫn giữ nội dung.'):
   code===422?L('这次没整理成功，原文还在，可以重试。','這次沒整理成功，原文還在，可以重試。','Could not parse. Text retained for retry.','Chưa xử lý được. Nội dung vẫn còn, bạn có thể thử lại.'):
   L('在线解析暂时不可用，原文已保留。','線上解析暫時無法使用，原文已保留。','Online parsing unavailable. Text retained.','Tạm ngưng xử lý trực tuyến. Vẫn giữ nội dung.');
 // Send only nicknames already present in this hand. No ids or profiles.
 function mentions(messages){
   const text=messages.filter(m=>typeof m==='string').join('\n').trim(),result=[],folded=nicknameKey(text);
   for(const {name} of db.players){
     const key=nicknameKey(name);
     if(isSeatLabel(key)||key.length<2||key.length>32||/^(?:UTG(?:\+\d)?|HJ|LJ|CO|SB|BTN|BB|Hero|All.in|Call|Raise|Fold|Check|Bet|大盲|小盲|本人|玩家|\d+)$/i.test(key))continue;
     const token=key.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
     const hit=folded.match(new RegExp('(?:^|[^a-z0-9])('+token+')(?=$|[^a-z0-9])','i'));
     if(hit)result.push(text.slice(hit.index+hit[0].length-hit[1].length,hit.index+hit[0].length))
   }
   return [...new Set(result)].sort((a,b)=>b.length-a.length).filter((s,i,all)=>!all.slice(0,i).some(long=>long.includes(s))).slice(0,10)
 }
 // Only a pending transcription is stored here. It never enters the ledger or backups.
 const pendingKey='live-poker-ledger.pending-hand.v1';
 const ticket=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
 function storeRequest(r){
   try{
     const value=r?JSON.stringify(r):'';
     if(native)return !!native.savePendingHand(value);
     if(r)localStorage.setItem(pendingKey,value);else localStorage.removeItem(pendingKey);
     return true
   }catch{return false}
 }
 function pending(){
   try{
     const value=native?native.loadPendingHand():localStorage.getItem(pendingKey);
     if(!value)return;
     const r=JSON.parse(value);
     if(!/^[0-9a-f]{32}$/.test(r.task)||!Number.isFinite(r.started)||!Array.isArray(r.messages)||
        !r.messages.every(s=>typeof s==='string')||!r.messages.length||r.seed?.seats?.length!==10)return;
     if(Date.now()-r.started>86400000){storeRequest(null);return}
     if(r.previous)check(r.previous);
     return r
   }catch{}
 }
 function forget(task){
   if(pending()?.task===task)storeRequest(null);
   if(!pending())$('htResume')?.remove()
 }
 function payload(seed,messages){
   const me=meIndex(seed.seats);
   const table={stake:seed.stake,level:seed.level,count:activeCount(seed.seats),sb:seed.sb,bb:seed.bb,ante:seed.ante,
     anteMode:seed.anteMode||'bba',anteEach:seed.anteEach??null,hero:me>=0&&seed.button!=null?ctx.position(seed,me):''};
   const names=mentions(messages);
   if(names.length)table.mentionedNames=names;
   return {language:I18n.current,messages:[{table},...messages]}
 }
 // One short exchange per poll. An old native callback cannot satisfy a newer exchange.
 async function exchange(body,state){
   if(native){
     return new Promise(resolve=>{
       const id=++seq;
       const timer=setTimeout(()=>window.handAnswer(id,0,''),15000);
       job={id,timer,resolve};
       try{native.describeHand(id,body)}catch{window.handAnswer(id,0,'')}
     })
   }
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
   state.abort=()=>controller.abort();
   try{
     const res=await fetch(endpoint(),{method:'POST',body,credentials:'omit',referrerPolicy:'strict-origin',redirect:'error',cache:'no-store',signal:controller.signal,
       headers:{'Content-Type':'application/json'}});
     return {code:res.status??(res.ok?200:0),data:res.ok?await res.json():res.status===503?await res.json().catch(()=>null):null}
   }catch{return {code:0}}
   finally{clearTimeout(timer);state.abort=null}
 }
 window.handAnswer=(id,code,data)=>{
   if(job?.id!==id)return;
   const done=job;job=null;clearTimeout(done.timer);
   try{done.resolve({code,data:code===200||(code===202||code===503)&&data?JSON.parse(data):null})}
   catch{done.resolve({code:0})}
 };
 function delay(state,ms){
   return new Promise(resolve=>{
     const timer=setTimeout(()=>state.wake?.(),ms);
     state.wake=()=>{clearTimeout(timer);state.wake=null;resolve()}
   })
 }
 window.resumeHand=()=>{ctx?.wake?.();watcher?.wake?.()};
 window.addEventListener('pageshow',window.resumeHand);
 window.addEventListener('online',window.resumeHand);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)window.resumeHand()});
 const failedLabel=()=>L('转写未完成，点此取回原文','轉寫未完成，點此取回原文','Transcription failed · Retrieve text','Chưa xong. Chạm để lấy lại nội dung');
 const readyLabel=()=>L('手牌已整理好，点此核对','手牌已整理好，點此核對','Hand ready · Review','Đã xong. Chạm để kiểm tra');
 function stopWatching(){
   if(!watcher)return;
   watcher.wake?.();watcher.abort?.();watcher=null;
   if(job)window.handAnswer(job.id,0,'')
 }
 // "View later" only checks an existing ticket. Never submit text from a background event.
 async function watchLater(){
   const r=pending();
   if(ctx||watcher||!r||r.ready||r.failed||!r.accepted||!endpoint())return;
   const state=watcher={};
   try{
     while(watcher===state&&Date.now()-r.started<900000){
       await delay(state,document.hidden?30000:5000);
       if(watcher!==state||pending()?.task!==r.task)return;
       if(document.hidden)continue;
       const {code,data}=await exchange(JSON.stringify({task:r.task}),state);
       if(watcher!==state||pending()?.task!==r.task)return;
       if([400,403,404,422,429].includes(code)||data?.state==='failed'){
         storeRequest({...r,failed:code,accepted:false});
         if($('htResume'))$('htResume').textContent=failedLabel();
         return
       }
       if(code!==200)continue;
       if(!storeRequest({...r,ready:data}))return;
       if($('htResume'))$('htResume').textContent=readyLabel();
       if(!document.hidden&&!document.querySelector('dialog[open]'))
         toast(L('手牌已整理好，请到「手牌」核对','手牌已整理好，請到「手牌」核對','Ready to review in Hands','Đã xong. Kiểm tra ở «Ván bài»'));
       return
     }
   }finally{if(watcher===state)watcher=null}
 }
 async function describe(state,r,recover){
   if(r.ready){state.savedId=r.task;return r.ready}
   const messages=r.messages.slice();
   if(r.previous)messages.splice(-1,0,{previous:r.previous});
   const submit=JSON.stringify({...payload(r.seed,messages),task:r.task,previousTask:r.previousTask});
   const poll=JSON.stringify({task:r.task});
   let failures=0,query=recover||r.accepted;
   let processing=L('已接收，正在整理行动线','已接收，正在整理行動線','Received · Parsing actions','Đã nhận, đang sắp xếp hành động');
   const keep=()=>{state.savedId=r.task;state.stored=storeRequest(r)};
   keep();
   for(;;){
     if(ctx!==state)return;
     if(document.hidden){await delay(state,30000);continue}
     state.stage=failures?L('连接中断，正在重连','連線中斷，正在重連','Reconnecting','Mất kết nối, đang nối lại'):
       r.accepted?processing:
       query?L('正在找回上次结果','正在找回上次結果','Retrieving result','Đang lấy kết quả trước'):L('正在发送','正在傳送','Sending','Đang gửi');
     state.progress();
     const {code,data}=await exchange(query?poll:submit,state);
     if(ctx!==state)return;
     if(code===200){
       while(ctx===state&&document.hidden)await delay(state,30000);
       if(ctx!==state)return;
       state.stage=L('正在核对牌面和行动','正在核對牌面和行動','Checking cards and actions','Đang kiểm tra bài và hành động');
       state.progress();return data
     }
     if(code===202){
       if(!r.accepted){r.accepted=true;keep()}
       failures=0;query=true;
       processing=data?.state==='retrying'?L('笔电正在重试','筆電正在重試','Server retrying','Máy chủ đang thử lại')+' · '+data.attempt+'/2':
         L('已接收，正在整理行动线','已接收，正在整理行動線','Received · Parsing actions','Đã nhận, đang sắp xếp hành động');
       state.stage=processing;
       state.progress();
       await delay(state,2500);continue
     }
     // If the first acknowledgement was lost, look up the ticket before retrying.
     if(code===404&&query){
       if(!recover&&!r.accepted&&failures<3){query=false;continue}
       state.request=null;
       throw Error(L('未找到上次结果，原文已保留，请重新发送。','未找到上次結果，原文已保留，請重新傳送。','Result unavailable. Text retained. Send again.','Không tìm thấy kết quả trước. Vẫn giữ nội dung, vui lòng gửi lại.'))
     }
     if([0,408,502,503,504].includes(code)&&data?.state!=='failed'){
       query=true;
       if(++failures<=4||r.accepted&&Date.now()-r.started<900000){
         state.stage=L('连接中断，正在重连','連線中斷，正在重連','Reconnecting','Mất kết nối, đang nối lại');
         state.progress();await delay(state,Math.min(15000,failures*1500));continue
       }
       throw Error(L('连接中断，恢复网络后点发送再试。','連線中斷，恢復網路後點傳送再試。','Connection interrupted. Reconnect and tap Send.','Mất kết nối. Có mạng thì nhấn Gửi để thử lại.'))
     }
     state.request=null;
     throw Error(unavailable(code))
   }
 }
 const cleanPos=s=>String(s||'').toUpperCase().replace(/\s+/g,'').replace(/^BU$/,'BTN');
 const seatPos='UTG(?:\\+[1-4])?|LJ|HJ|CO|BTN|SB|BB';
 const pos=seatPos+'|HERO|我';
 const spokenPositions=t=>t.replace(/(?:UTG|[槍枪]口)(?:\s*(?:加|\+)\s*([1-4一二三四]))?/ig,
   (_,k)=>k?'UTG+'+(+k||' 一二三四'.indexOf(k)):'UTG');
 const card='(?:10|[2-9TJQKA])[SHDC♠♥♦♣]';
 const size='[~≈]?(?:半池|\\d+(?:\\.\\d+)?(?:(?:\\s*\\/\\s*\\d+|\\s*%)(?:\\s*(?:pot|池))?|BB?|\\s*(?:K|千|w|万|萬|码|碼))?)(?!\\d|\\.\\d|\\s*[%/])';
 const noAnte=/(?:沒有?|没有?|無|无|取消|\bno)\s*(?:前注|ante|anti|BBA)/i;
 const moves={open:'Raise',raise:'Raise',r:'Raise',squeeze:'Raise',sqz:'Raise',加注:'Raise',開到:'Raise',开到:'Raise',
  check:'Check',x:'Check',过牌:'Check',過牌:'Check',call:'Call',cc:'Call',flat:'Call',core:'Call',c:'Call',跟注:'Call',跟:'Call',
  theo:'Call',bỏ:'Fold',cược:'Bet',tố:'Raise',fold:'Fold',fo:'Fold',f:'Fold',弃牌:'Fold',棄牌:'Fold',bet:'Bet',b:'Bet',下注:'Bet',allin:'All-in',jam:'All-in',shove:'All-in',全下:'All-in',limp:'Limp'};
 const priorRaises=a=>a.facing?a.facing-1:a.raiseNo?a.raiseNo-2:0;
 // Only the selected tier can disambiguate e.g. 100/200 with or without BBA.
 function presetFor(stake,sb,bb){
   return ctx.presets[stake]?.find(([a,b])=>a===sb&&b===bb)
 }
 function local(input){
   const [body,...notes]=input.normalize('NFKC').split(/(?:备注|備註|笔记|筆記|note|ghi chú)\s*[:：]?/i);
   const src=spokenPositions(body).split(/(\([^)]*\))/).map((part,i)=>i%2?part:part
     .replace(/(^|[\s,，;])(?:tôi|mình)(?:\s+ở)?(?=\s+(?:UTG|LJ|HJ|CO|BTN|SB|BB)\b)/ig,'$1Hero')
     .replace(/(?:cold[\s-]*call|cc|冷跟(?:注)?)\s*([3-9])\s*[- ]?b(?:et)?(?![a-z])/gi,'cc$1b')
     .replace(/cold[\s-]*call|冷跟(?:注)?/gi,'cc').replace(/([3-9])[- ]bet\b/gi,'$1b')
     .replace(/(^|[\s,，。:;、])C(?=\s+(?:open|r(?:aise)?|[3-9]b|cc|call|flat|x|f(?:o|old)?|bet|b|jam|limp|c)(?![a-z]))/gi,'$1CO')
     .replace(new RegExp('(^|[\\s,，。;、])F(?=\\s*:?\\s*(?:'+card+'\\s*){3})','ig'),'$1 Flop ')
     .replace(/cutoff/gi,'CO').replace(/button|莊位|庄位/gi,'BTN')
     .replace(/(\d),(?=\d{3}(?!\d))/g,'$1').replace(/low\s*(jack|drag)/gi,'LJ').replace(/hi(?:gh)?\s*(jack|drag)/gi,'HJ').replace(/all[ -]in/gi,'allin')
     .replace(/^(?:一千二百?|12(?=場|场|限[时時]))(?=\s|場|场|第|限[时時]|[,，]|L\d)/i,'1200')
     .replace(/^(一[萬万]一|六六|二三)(?=\s|場|场|第)/,s=>s==='六六'?'6600':s==='二三'?'2300':'11000')).join('');
   // Postflop bet fractions must not overwrite the blinds from the model.
   const pre=src.replace(/^\s*(?:\d{4}\/)?(?:0?[1-9]|1[0-2])\/(?:0?[1-9]|[12]\d|3[01])(?=[\s,，]+(?:1200|2300|6600|11000|\d+\s*\/|[Ll]\d|級別|级别))/,'')
     .split(/flop|turn|river|翻牌(?!前)|[轉转河]牌|(?:\bb|bet|下注|打了?)\s*\d+\s*\//i)[0];
   const blinds=pre.replace(/\d+\s*\/\s*\d+\s*(?:号|號|日|月|池|pot\b)/ig,' ').match(/(\d+)\s*\/\s*(\d+)(?:\s*(?:BBA|ante|前注|A)\s*(\d+))?/i);
   const claims=[...src.matchAll(new RegExp('(?:我|本人|hero)\\s*(?:在|是|:)?\\s*('+seatPos+')(?![a-z0-9+])','ig'))];
   const hero=cleanPos(claims.at(-1)?.[1]);
   const d={hero,count:explicitCount(src),stake:+(pre.match(/^(?:\s*|\s*(?:級別|级别)\s*)(1200|2300|6600|11000)(?!\d|\s*\/)/)?.[1]||0),
     sb:+(blinds?.[1]||0),bb:+(blinds?.[2]||0),ante:blinds?.[3]==null?-1:+blinds[3],players:[],actions:[],board:'',questions:[],assumptions:[],note:notes.join(' ').trim()};
   const lv=src.match(/(?:\bL(?:v\.?|evel)?\s*|第\s*)([1-9]\d?|[一二三])(?:\s*[级級])?/i)?.[1];
   const pair=ctx.presets[ctx.seed.stake||d.stake]?.[(+lv||' 一二三'.indexOf(lv))-1];
   if(!blinds&&pair)[d.sb,d.bb,d.ante]=pair;
   if(blinds&&d.sb===0)d.onlyBB=true;
   const each=src.match(/(?:每人\s*(?:前注|ante)|(?:ante\s+)?each)\s*(\d+)/i);
   if(noAnte.test(pre))d.ante=0;
   if(blinds?.[3]!=null||noAnte.test(pre))d.explicitBBA=true;
   if(each){d.each=true;d.ante=+each[1]}
   const streets=src.replace(/\bpreflop\b|翻牌前/gi,' ').replace(/(?:我|hero)\s*(?:在|是|:)?\s*(?=UTG|LJ|HJ|CO|BTN|SB|BB)/ig,' ')
     .replace(/(\d)\s+(BB?)(?=\s*[,，。;、]|$)/gi,'$1$2').split(/(\b(?:flop|turn|river)\b|翻牌|轉牌|转牌|河牌)/gi);
   const exp=new RegExp('(?:^|[\\s,，。:;、\\/])('+pos+')(?:\\s*\\(([^)]+)\\))?\\s*((?:'+card+'\\s*){2}|(?:10|[2-9TJQKA]){2}[so]?(?![a-z0-9]))?\\s*(?:(?:stack|码量|碼量)\\s*('+size+'))?\\s*(?:(cc[3-9]b|[3-9]b(?:et)?|'+Object.keys(moves).join('|')+')(?![a-z])\\s*(?:to|到)?\\s*('+size+')?)?','gi');
   for(let n=0;n<streets.length;n+=2){
     const chunk=streets[n],street=n===0?0:/flop|翻牌/i.test(streets[n-1])?1:/turn|轉牌|转牌/i.test(streets[n-1])?2:3;
     if(street){
       const board=chunk.match(new RegExp('^\\s*:?\\s*((?:'+card+'\\s*){1,3})','i'));
       if(board)d.board+=board[1]+' ';
       d.lastStreet=street
     }
     exp.lastIndex=0;
     let m;
     while((m=exp.exec(chunk))){
       exp.lastIndex-=m[0].length-m[0].trimEnd().length;
       if(!m[2]&&!m[3]&&!m[4]&&!m[5])continue;
       let position=cleanPos(m[1]);
       if(position==='我'||position==='HERO')position=hero||'HERO';
       let p=d.players.find(p=>p.position===position);
       if(!p)d.players.push(p={position,name:'',cards:'',stack:''});
       if(m[2])p.name=m[2];if(m[3])p.cards=m[3];if(m[4])p.stack=m[4];
       if(m[5]){
         const a={position,street,move:moves[m[5].toLowerCase()]||'Raise',amount:m[6]||''};
         if(/^cc[3-9]b/i.test(m[5])){a.move="Call";a.facing=+m[5][2]}
         if(!street&&/^[3-9]b|^sq/i.test(m[5]))a.raiseNo=parseInt(m[5])||3;
         d.actions.push(a)
       }
     }
   }
   return d
 }
 function chips(raw,bb){
   if(raw==null||raw==='')return null;
   const m=String(raw).trim().replace(/[,\s]/g,'').match(/^(\d+(?:\.\d+)?)(bb?|k|千|w|万|萬|码|碼)?$/i);
   if(!m)throw Error(T('请核对码量'));
   const n=Number(m[1])*({bb,b:bb,k:1000,千:1000,w:10000,万:10000,萬:10000}[m[2]?.toLowerCase()]??1);
   if(!Number.isSafeInteger(n)||n<=0||n>=1e10)throw Error(T('请核对码量'));
   return n
 }
 function potRatio(raw){
   const compact=raw.replace(/\s/g,'');
   if(/^(?:pot|fullpot|[满滿全](?:池|pot)?)$/i.test(compact))return 1;
   const multiple=compact.match(/^(\d+(?:\.\d+)?)(?:x|倍)?(?:pot|池)$/i);
   if(multiple&&+multiple[1]>0)return +multiple[1];
   const text=compact.replace(/(?:pot|池)$/i,'').replace(/^半$/,'1/2');
   const m=text.match(/^(\d+(?:\.\d+)?)(?:\/(\d+)|%)$/);
   if(!m)return null;
   const ratio=Number(m[1])/Number(m[2]??100);
   if(!Number.isFinite(ratio)||ratio<=0)throw Error(T('请核对码量'));
   return ratio
 }
 function potBet(raw,h,st){
   const ratio=potRatio(raw);
   if(ratio==null)return null;
   const total=ctx.potState(h,st).total;
   const amount=Math.round(total*ratio);
   if(!total||!(amount>0&&amount<1e10))throw Error(T('请核对码量'));
   return amount
 }
 // A remembered effective stack is enough to price an all-in. Only read phrases
 // that name the starting or effective stack, so chips left on a later street never count.
 function spokenStack(text){
   const t=text.normalize('NFKC').replace(/(\d)[,，](?=\d{3}(?!\d))/g,'$1');
   const n='(\\d+(?:\\.\\d+)?)\\s*(万|萬|w|k|千|BB)?',span=n+'(?:\\s*(?:[-–—~至到]|to)\\s*'+n+')?(?![\\d.%/])';
   const lead='(?:(?:有效|起始|起手|開局|开局|初始)的?(?:籌碼|筹码|碼量|码量|後手|后手|碼|码|stack)?|[總总](?:籌碼|筹码|碼量|码量)|(?:effective|starting)(?:\\s+stacks?)?|(?:hiệu dụng|ban đầu))';
   const m=[...t.matchAll(new RegExp(lead+'[^\\d,，。;；\\n]{0,14}'+span,'ig'))].at(-1)||
     [...t.matchAll(new RegExp('(?:^|[^\\d.])'+span+'\\s*(?:chips?\\s*)?(?:effective|eff\\b)','ig'))].at(-1);
   if(!m)return '';
   const scale=u=>({万:10000,萬:10000,w:10000,k:1000,千:1000}[u?.toLowerCase()]||1);
   const unit=m[2]||m[4],inBB=/^bb$/i.test(unit||'');
   const low=+m[1]*(inBB?1:scale(unit)),high=m[3]?+m[3]*(inBB?1:scale(m[4]||unit)):low;
   const mid=(low+high)/2;
   // A range that runs backwards is a transcription slip, not a stack.
   if(!(low>0)||high<low||high>low*3||!inBB&&mid<1000)return '';
   return inBB?'~'+mid+'BB':'~'+Math.round(mid)
 }
 function spokenJam(text){
   const m=[...text.normalize('NFKC').matchAll(/(?:all[ -]?in|全下|全押|推[了全]?|jam|shove)[^,，。;；\n]{0,10}?(半池|[满滿]池|\d+\s*\/\s*\d+|\d+\s*%)/ig)].at(-1);
   return m?'~'+m[1].replace(/\s/g,''):''
 }
 // Fill only an all-in without a size. The field stays editable and is always marked as an estimate.
 function rememberSizes(d){
   ctx.jam=null;
   const same=x=>['HERO','我'].includes(cleanPos(x))?d.hero||'HERO':cleanPos(x);
   const open=d.actions.flatMap((a,i)=>a.move==='All-in'&&!a.amount?[i]:[]);
   if(!open.length)return;
   const words=[d.note,ctx.messages.join('\n')],find=fn=>words.map(fn).find(Boolean)||'';
   const stack=d.players.some(p=>p.stack)?'':find(spokenStack);
   const share=open.length===1&&d.actions[open[0]].street>0?find(spokenJam):'';
   const owners=d.players.flatMap((p,i)=>open.some(j=>same(d.actions[j].position)===same(p.position))?[i]:[]);
   if(stack)for(const i of owners)d.players[i].stack=stack;
   else if(share&&!d.players[owners[0]]?.stack)d.actions[open[0]].amount=share;
   if(stack||share)ctx.jam={action:open[0],owners,stack,share}
 }
 // Two remembered sizes can disagree. Show both and let the player pick.
 function jamChoice(){
   const j=ctx.jam;
   if(!j?.stack||!j.share)return '';
   const depth=/BB$/.test(j.stack)?j.stack.slice(1):fmt(+j.stack.slice(1)),part=j.share.slice(1);
   return `<div class="htChoices" id="htJam">${btn(L('按总码量 ','按總碼量 ','From stack ','Theo stack ')+esc(depth),'ht:jamStack','smallbtn')}${btn('All-in ≈ '+esc(part)+(/池$/.test(part)?'':L(' 池',' 池',' pot',' pot')),'ht:jamShare','smallbtn')}</div>`
 }
 function setJam(useShare){
   const j=ctx.jam;
   $('htAmount'+j.action).value=useShare?j.share:'';
   for(const i of j.owners){
     const el=$('htstack'+i);
     if(useShare&&el.value===j.stack)el.value='';
     else if(!useShare&&!el.value)el.value=j.stack
   }
 }
 // A size typed by hand replaces the remembered stack.
 function syncJam(id){
   const j=ctx.jam;
   if(!j?.stack||id!=='htAmount'+j.action)return;
   const typed=!!$(id).value.trim();
   for(const i of j.owners){
     const el=$('htstack'+i);
     if(typed&&el.value===j.stack)el.value='';
     else if(!typed&&!el.value)el.value=j.stack
   }
 }
 function check(d){
   if(!d||!Array.isArray(d.players)||!Array.isArray(d.actions)||d.players.length>10||d.actions.length>120||
      ![d.sb,d.bb,d.count,d.stake,d.ante].every(Number.isSafeInteger)||typeof d.hero!=='string'||typeof d.board!=='string'||typeof d.note!=='string'||
      ![d.questions,d.assumptions].every(a=>Array.isArray(a)&&a.length<=30&&a.every(t=>typeof t==='string'&&t.length<=500))||
      !d.players.every(p=>p&&[p.position,p.name,p.cards,p.stack].every(s=>typeof s==='string'&&s.length<=80))||
      !d.actions.every(a=>a&&Number.isInteger(a.street)&&a.street>=0&&a.street<=3&&typeof a.position==='string'&&typeof a.amount==='string'&&typeof a.move==='string')||
      JSON.stringify(d).length>24000)throw Error(bad());
   return d
 }
 function positions(count,onlyBB=false){
   const h={button:0,sb:onlyBB?0:1,bb:2,seats:Array.from({length:10},(_,i)=>i<count?ctx.unnamed():ctx.empty())};
   return h.seats.slice(0,count).map((_,i)=>ctx.position(h,i))
 }
 // Project a model's relative replay onto the same correction controls as local
 // shorthand. Never accept a model-supplied identity, date or ledger link.
 function unpack(reply){
   if(!reply?.hand)return check(reply); // Earlier extraction endpoint.
   const h=reply.hand,{seats,lines,board,pots}=h,fail=()=>{throw Error(bad())};
   const qty=x=>x===null||Number.isSafeInteger(x)&&x>=0&&x<1e10;
   const cards=xs=>Array.isArray(xs)&&xs.every(x=>Number.isInteger(x)&&x>=0&&x<52);
   if(h.button!==0||!Array.isArray(seats)||seats.length!==10||!cards(board)||board.length>5||
      !Array.isArray(lines)||lines.length!==4||!lines.every(Array.isArray)||
      !Array.isArray(pots)||pots.length!==4||!pots.every(qty)||
      ![h.sb,h.bb,h.ante,h.stake,h.level].every(qty)||!Array.isArray(reply.pendingSizes))fail();
   const count=seats.filter(s=>s?.type!=='out').length;
   if(!numbers.includes(count)||seats.filter(s=>s.type==='me').length>1)fail();
   const onlyBB=h.sb===0,each=h.anteMode==='each';
   if(each&&!qty(h.anteEach))fail();
   // A provider can keep gaps between active seats. Walk clockwise from
   // button 0 without renumbering indices used by actions or pending sizes.
   const order=positions(count,onlyBB);
   const labels=seats.map(s=>s.type==='out'?'':order.shift()),players=[],actions=[],sizes=new Map();
   if(!labels[0])fail();
   for(const {street,index,size} of reply.pendingSizes){
     if(Number.isInteger(index)&&Number.isInteger(street)&&['Call','Check','Limp','Fold'].includes(lines[street]?.[index]?.move))continue;
     if(!Number.isInteger(index)||!Number.isInteger(street)||typeof size!=='string'||
       !size.trim()||sizes.has(street+':'+index)||
       !(street===-1?labels[index]:['Bet','Raise','All-in'].includes(lines[street]?.[index]?.move)))fail();
     sizes.set(street+':'+index,size)
   }
   for(const [i,s] of seats.entries()){
     if(!['me','unknown','out'].includes(s.type)||!qty(s.stack)||
        !cards(s.cards)||![0,2].includes(s.cards.length)||typeof s.name!=='string')fail();
     const stack=sizes.get('-1:'+i)??String(s.stack??'');
     if(s.name||s.cards.length||stack||s.type==='me'){
       if(!labels[i])fail();
       players.push({position:labels[i],name:s.name,cards:H.describe(s.cards),stack})
     }
   }
   lines.forEach((rows,street)=>rows.forEach(({seat,move,amount},i)=>{
     if(!Number.isInteger(seat)||!labels[seat]||!qty(amount))fail();
     actions.push({street,position:labels[seat],move,amount:sizes.get(street+':'+i)??String(amount??'')})
   }));
   const pair=ctx.presets[h.stake||ctx.seed.stake]?.[h.level-1];
   return check({count,hero:labels[meIndex(seats)]||'',stake:h.stake||0,sb:h.sb??pair?.[0]??0,bb:h.bb??pair?.[1]??0,onlyBB,each,
     ante:each?h.anteEach??-1:h.ante??(pair&&!onlyBB&&(!h.sb||h.sb===pair[0])&&(!h.bb||h.bb===pair[1])?pair[2]:-1),players,actions,board:H.describe(board),pots,note:h.note,
     suitCheck:[...board,...seats.flatMap(s=>s.cards)],guessedCards:Array.isArray(reply.guessedCards)?reply.guessedCards.filter(c=>Number.isInteger(c)&&c>=0&&c<52).slice(0,25):[],questions:reply.questions,assumptions:reply.assumptions})
 }
 // Manual corrections and offline shorthand can contain ranks without
 // suits. Reserve all exact cards first, including later seats and board.
 function assignExampleSuits(h,pending){
   const taken=new Set(h.board.concat(h.seats.flatMap(s=>s.cards)));
   const options=pending.map(({seat,code})=>{
     const [a,b,mode]=code;
     const combos=Holdem.cells.filter(c=>{
       const [x,y,s]=c.label.toUpperCase();
       return (a===x&&b===y||a===y&&b===x)&&(!mode||s===mode)
     }).flatMap(c=>c.combos);
     const score=([x,y])=>(x%4===y%4?10:0)+h.board.filter(v=>v%4===x%4||v%4===y%4).length;
     return {seat,choices:combos.filter(cs=>cs.every(c=>!taken.has(c))).sort((x,y)=>score(x)-score(y))}
   }).sort((a,b)=>a.choices.length-b.choices.length);
   let budget=4096;
   function deal(i){
     if(i===options.length)return true;
     if(--budget<0)return false;
     const {seat,choices}=options[i];
     for(const pair of choices){
       if(pair.some(c=>taken.has(c)))continue;
       for(const c of pair)taken.add(c);
       if(deal(i+1)){seat.cards=pair.slice();return true}
       for(const c of pair)taken.delete(c)
     }
     return false
   }
   if(!deal(0))throw Error(T('核对底牌')+' · '+pending.map(p=>p.label+' '+p.code).join(' / '))
 }
 // Exact cards in the player's own words: AsKh, ♠A, 黑桃 AK, AK 黑桃 or 五六黑桃.
 // One suit covers at most the two ranks it touches, so "黑桃 877" settles only one card.
 function statedCards(text){
   const found=new Set(),letter={'♠':'s','♥':'h','♦':'d','♣':'c'},spoken='二三四五六七八九十';
   const t=text.normalize('NFKC').replace(/黑桃/g,'♠').replace(/[紅红][心桃]/g,'♥').replace(/方[片塊块]/g,'♦').replace(/梅花/g,'♣').replace(/10/g,'T');
   for(const [,run] of t.matchAll(/(?:^|[^a-z0-9])((?:[2-9TJQKA][shdc]\s*)+)(?![a-z0-9])/ig))
     for(const code of run.toLowerCase().match(/[2-9tjqka][shdc]/g))found.add(code);
   // Positions and bet sizes also contain rank characters. Drop them before pairing ranks with suits.
   const plain=t.replace(/(?:UTG(?:\+\d)?|LJ|HJ|CO|BTN|SB|BB)(?![a-z])/ig,'|').replace(/\d+(?:[.,/]\d+)+|\d{4,}/g,'|');
   for(const [run] of plain.matchAll(new RegExp('[2-9TJQKA'+spoken+'♠♥♦♣][2-9TJQKA'+spoken+'♠♥♦♣\\s]*','ig'))){
     const marks=[...run.replace(/\s/g,'')],before=!!letter[marks[0]];
     if(!before&&!letter[marks.at(-1)])continue; // "Q♥7♠2" could be read either way.
     let suit='',ranks=[];
     const close=mark=>{
       for(const r of ranks.length<3?ranks:[before?ranks[0]:ranks.at(-1)])found.add(r+letter[mark]);
       ranks=[]
     };
     for(const x of marks){
       if(!letter[x])ranks.push(x==='十'?'t':spoken.includes(x)?String(spoken.indexOf(x)+2):x.toLowerCase());
       else if(!before)close(x);
       else{if(suit)close(suit);suit=x}
     }
     if(suit)close(suit)
   }
   return found
 }
 // Keep the field beside the message so the form can point at it.
 const at=(field,message,extra)=>Object.assign(Error(message),{field},extra);
 const trace=(info,fn)=>{
   try{return fn()}catch(e){for(const k in info)e[k]??=info[k];throw e}
 };
 const streetNames=['PF','Flop','Turn','River'];
 function build(d){
   const count=d.count||8;
   let labels=positions(count,d.onlyBB),me=labels.indexOf(d.hero);
   if(me<0)throw at('htHero',T('我坐哪'));
   const stake=ctx.seed.stake||d.stake||null;
   const preset=presetFor(stake,d.sb,d.bb);
   const h={...ctx.seed,button:0,positionOnly:true,stake,sb:d.sb,bb:d.bb,ante:d.ante<0?(preset?.[2]??d.bb):d.ante,
     seats:Array.from({length:10},(_,i)=>i===me?{type:'me',cards:[],stack:null}:i<count?ctx.unnamed():ctx.empty()),
     board:trace({field:'htBoard'},()=>TS.cards(d.board)),lines:[[],[],[],[]],pots:d.pots?.slice()||[null,null,null,null],note:d.note.trim()};
   delete h.pendingCount;delete h.pendingHero;delete h.pendingSeats;
   // Map relative positions to the actual lineup only when Hero anchors it.
   const seats=ctx.seed.seats,hero=meIndex(seats);
   if(hero>=0&&activeCount(seats)===count){
     const button=seats.findIndex((s,i)=>TS.inPlay(s)&&ctx.position({...h,seats,button:i},hero)===d.hero);
     if(button>=0){
       h.seats=clone(seats);h.button=button;me=hero;delete h.positionOnly;
       labels=seats.map((s,i)=>ctx.position(h,i))
     }
   }
   delete h.anteMode;delete h.anteEach;
   if(d.each){h.anteMode='each';h.anteEach=d.ante;h.ante=d.ante*count}
   if(!numbers.includes(count)||!valid(h.bb)||!valid(h.sb)||h.bb<=h.sb||!h.sb&&!d.onlyBB||!valid(h.ante)||h.stake!=null&&!valid(h.stake))throw at(!valid(h.ante)?'htAnte':!valid(h.bb)?'htBB':'htSB',T('盲注级别'));
   if(d.ante< -1)throw at('htAnte',T('盲注级别'));
   h.level=preset&&!d.each&&h.ante===preset[2]?ctx.presets[stake].indexOf(preset)+1:null;
   const assumptions=d.assumptions.slice(),pending=[];
   // Even a valid model response may omit the suit disclaimer. Only explicit
   // card notation in the player's words is evidence for an exact suit.
   if(Array.isArray(d.suitCheck)&&ctx.messages.length){
     const stated=statedCards(ctx.messages.join('\n')),supplied=c=>stated.has(H.notation(c).toLowerCase().replace('10','t'));
     const uncertain=d.suitCheck.some(c=>!supplied(c)||d.guessedCards?.includes(c));
     if(uncertain&&!assumptions.some(t=>/花色|suit|chất/i.test(t)))assumptions.push(L('花色未确认，按示意牌回放','花色未確認，按示意牌回放','Unconfirmed suits shown for replay','Chất chưa rõ, dùng chất minh họa'))
   }
   if(d.stake&&ctx.seed.stake&&d.stake!==ctx.seed.stake)assumptions.push(T('级别')+' '+ctx.seed.stake);
   if(ctx.messages.some(x=>/\bstraddle\b|抓盲|抓[头頭]/i.test(x)&&!/(?:no |沒有|没有|不打|無|无)\s*(?:straddle|抓盲|抓[头頭])/i.test(x)))
     assumptions.push(L('暂不支持 Straddle，请核对底池','暫不支援 Straddle，請核對底池','Straddle unsupported. Check pot.','Chưa hỗ trợ straddle. Kiểm tra pot'));
   if(!d.count)assumptions.push(T('在桌人数')+' 8');
   if(d.ante<0&&h.level==null)assumptions.push('BBA = '+h.bb);
   if(activeCount(seats)>1&&activeCount(seats)!==count)assumptions.push(L('人数不同，未套用原座位','人數不同，未套用原座位','Different player count, lineup omitted','Số người khác, không dùng lại ghế cũ'));
   const index=p=>{
     const x=cleanPos(p),i=['HERO','我'].includes(x)?me:labels.indexOf(x);
     if(i<0)throw Error(T('请核对位置')+' · '+x);
     return i
   };
   // Explicit names win over the inherited lineup. Remove only inherited
   // identities first, so a swap works in either order without losing cards.
   const named=new Set(d.players.filter(p=>p.name.trim()&&index(p.position)!==me).map(p=>playerNameKey(personByName(p.name)?.name||p.name)));
   for(const [i,s] of h.seats.entries()){
     if(i!==me&&s.name&&named.has(playerNameKey(s.name)))h.seats[i]=ctx.unnamed()
   }
   const used=new Set();
   for(const p of d.players)trace({player:p},()=>{
     const i=index(p.position),s=h.seats[i],name=p.name.trim();
     if(used.has(i))throw Error(T('请核对位置')+' · '+p.position);
     used.add(i);
     if(name&&i!==me){
       const existing=personByName(name);
       Object.assign(s,{name:existing?.name||name,type:existing?.type||'unknown'});delete s.anonymous;delete s.playerId;
       if(existing)s.playerId=existing.id
     }
     s.stack=trace({part:'stack'},()=>chips(p.stack.replace(/^[~≈]\s*/,''),h.bb));
     if(s.stack&&/^[~≈]/.test(p.stack))assumptions.push(labels[i]+' '+T('总码量')+' '+fmt(s.stack));
     const code=p.cards.toUpperCase().replace(/\s/g,'').replace(/10/g,'T');
     if(/^[2-9TJQKA]{2}[SO]?$/.test(code)){
       s.cards=[];
       pending.push({seat:s,label:labels[i],code})
     }else s.cards=trace({part:'cards'},()=>TS.cards(p.cards));
     if(s.cards.length&&s.cards.length!==2)throw Object.assign(Error(T('核对底牌')+' · '+labels[i]),{part:'cards'})
   });
   if(pending.length){
     assignExampleSuits(h,pending);
     assumptions.push(L('底牌花色为示意','底牌花色為示意','Estimated hole card suits','Chất bài tẩy chỉ để minh họa'))
   }
   const all=h.board.concat(h.seats.flatMap(s=>s.cards));
   if(new Set(all).size!==all.length)throw at('htBoard',T('有重复的牌'));
   const endStreet=Math.max(d.lastStreet||0,...d.actions.map(a=>a.street));
   if(![0,3,4,5].includes(h.board.length)||h.board.length<[0,3,4,5][endStreet])throw at('htBoard',T('请补全公共牌和花色'));
   if(!d.actions.length)throw Error(T('请补充至少一个行动'));
   // Short all-ins change the price but do not reduce the last full raise.
   let st=0,fullRaise=h.bb;
   const amounts=new Map();
   const append=(i,move,amount,auto=false)=>{
     const rs=ctx.roundState(h,st),cap=ctx.streetStack(h,st,i);
     if(['Limp','Call'].includes(move)){
       amount=rs.high==null||rs.paid[i]==null?null:rs.high-rs.paid[i];
       if(cap!=null&&rs.high!=null&&cap<=rs.high){move='All-in';amount=cap}
     }
     if(move==='All-in'&&amount==null)amount=cap;
     if(['Bet','Raise','All-in'].includes(move)&&amount==null)throw Error(labels[i]+' '+move+' · '+T('请核对码量'));
     if(move==='Check'||move==='Fold')amount=null;
     if(!['Fold','Check','Call','Bet','Raise','All-in','Limp'].includes(move))throw Error(bad());
     if(cap!=null&&amount!=null&&['All-in','Bet','Raise'].includes(move)&&amount>cap)throw Error(labels[i]+' · '+L('本街上限','本街上限','Street maximum','Tối đa vòng này')+' '+fmt(cap)+(st===0&&h.ante?' · '+(d.each?'Ante ':'BBA ')+fmt(d.each?d.ante:h.ante):''));
     const a={seat:i,move,amount,...(auto?{auto:true}:{})};
     const err=ctx.legalMoveError(h,st,h.lines[st],a);
     if(err)throw Error(labels[i]+' · '+err);
     if(['Bet','Raise','All-in'].includes(move)&&rs.high!=null&&amount>rs.high){
       const increment=amount-rs.high;
       if(increment>=fullRaise)fullRaise=increment;
       else if(move!=='All-in'&&amount!==cap)assumptions.push(streetNames[st]+' '+labels[i]+' '+move+' '+fmt(amount)+' · '+L('低于常规最小值，请核对','低於一般最小值，請核對','Below normal minimum, check size','Dưới mức tối thiểu, vui lòng kiểm tra')+' '+fmt(rs.high+fullRaise))
     }
     h.lines[st].push(a)
   };
   const last=Math.max(endStreet,[0,3,4,5].indexOf(h.board.length));
   for(const [j,a] of [...d.actions,{street:last}].entries()){
     if(a.street<st)throw Error(T('请核对行动顺序'));
     while(st<a.street){
       const rs=ctx.roundState(h,st);
       if(rs.live.size<=1)throw Error(T('请核对行动顺序'));
       if(!h.lines[st].length&&!rs.runout)throw Error(['Preflop','Flop','Turn'][st]+' · '+T('请补充至少一个行动'));
       // A player who appears later cannot have folded on an earlier street.
       if(!rs.closed){
         const prev=h.lines[st].at(-1)?.seat??(st===0?TS.dealAt(h.seats,h.button,d.onlyBB).bb:h.button);
         for(let k=1;k<=10;k++){
           const i=(prev+k)%10;
           if(!rs.due.has(i)||ctx.roundState(h,st).closed)continue;
           const later=d.actions.slice(j).some(x=>index(x.position)===i);
           const act=rs.high===rs.paid[i]&&rs.high!=null?'Check':later?'Call':'Fold';
           if(act!=='Fold'||st>0||h.lines[st].some(x=>x.seat===i))assumptions.push(streetNames[st]+' '+labels[i]+' '+act);
           append(i,act,null,act==='Fold')
         }
       }
       if(ctx.roundState(h,st).live.size<2)throw Error(['PF','Flop','Turn'][st]+' · '+L('谁跟到了下一街？','誰跟到了下一街？','Who continued?','Ai theo đến vòng sau?'));
       st++;fullRaise=h.bb
     }
     if(j===d.actions.length)break;
     const target=index(a.position);
     if(priorRaises(a)&&h.lines[st].filter(x=>['Raise','All-in'].includes(x.move)).length<priorRaises(a))
       throw Error((a.raiseNo||a.facing)+'B · '+L('请补前面的加注','請補前面的加注','Add the earlier raise','Bổ sung lần tố trước'));
     for(const {seat:i,move:inferred} of ctx.skipped(h,st,target)){
       const actsAgain=d.actions.slice(j+1).some(x=>index(x.position)===i);
       const move=inferred==='Fold'&&actsAgain?'Call':inferred;
       if(move!=='Fold'||st>0||h.lines[st].some(x=>x.seat===i))assumptions.push(streetNames[st]+' '+labels[i]+' '+move);
       append(i,move,null,move==='Fold')
     }
     const priced=['Bet','Raise','All-in'].includes(a.move);
     const approx=priced&&/^[~≈]/.test(a.amount);
     const size=a.amount.replace(/^[~≈]\s*/,'');
     const relative=trace({action:a},()=>st>0&&(a.move==='Bet'||a.move==='All-in'&&!ctx.roundState(h,st).high)?potBet(size,h,st):null);
     const value=priced?trace({action:a},()=>relative??chips(size,h.bb)):null;
     if(approx&&value)assumptions.push(streetNames[st]+' '+labels[target]+' '+a.move+' '+fmt(value));
     trace(priced?{action:a,street:st}:{street:st},()=>append(target,a.move,value));
     if(priced){
       const done=h.lines[st].at(-1).amount,player=d.players.find(p=>index(p.position)===target);
       amounts.set(a,done);
       if(value==null&&/^[~≈]/.test(player?.stack||''))assumptions.push(streetNames[st]+' '+labels[target]+' All-in '+fmt(done))
     }
   }
   const names=h.seats.filter(s=>s.name).map(s=>playerNameKey(s.name));
   if(new Set(names).size!==names.length)throw Error(T('这位玩家已在其他座位'));
   if(!ctx.validRecord(h))throw Error(T('请核对独立手牌记录'));
   return {h,amounts,assumptions:[...new Set(assumptions)]}
 }
 const estimate=()=>L('推算','推算','Estimated','Ước tính');
 const example=()=>L('8人 200/400 我 LJ AsKh open 2.5BB，HJ 3B 9BB，LJ C。Flop Qh7s2c，LJ X，HJ B 6BB，LJ F。备注：翻牌下注偏大。',
   '8人 200/400 我 LJ AsKh open 2.5BB，HJ 3B 9BB，LJ C。Flop Qh7s2c，LJ X，HJ B 6BB，LJ F。備註：翻牌下注偏大。',
   '8 handed 200/400 Hero LJ AsKh open 2.5BB, HJ 3B 9BB, LJ C. Flop Qh7s2c LJ X HJ B 6BB LJ F. Note: Large flop bet.','8 người 200/400 tôi LJ AsKh open 2.5BB, HJ 3B 9BB, LJ C. Flop Qh7s2c, LJ X, HJ B 6BB, LJ F. Ghi chú: Cược flop hơi lớn.');
 const field=(label,id,value,ph='',mode='text')=>`<label>${label}<input id="${id}" inputmode="${mode}" autocomplete="off" placeholder="${esc(ph)}" value="${esc(value)}"></label>`;
 const options=(list,value)=>list.map(x=>`<option value="${x}" ${x===value?'selected':''}>${x||'—'}</option>`).join('');
 function hints(){
   const rows=[
     [L('桌况','桌況','Table','Bàn'),L('几人桌、买入级别、第几级或盲注','幾人桌、買入級別、第幾級或盲注','Players, buy-in, level or blinds','Số người, mức mua, cấp hoặc blind')],
     [L('玩家','玩家','Players','Người'),L('我和对手的位置、昵称、总码量','我和對手的位置、暱稱、總碼量','Positions, nicknames and starting stacks','Vị trí, tên và stack của từng người')],
     [L('牌面','牌面','Cards','Bài'),L('底牌、公共牌，花色记不清也可以','底牌、公共牌，花色記不清也可以','Hole cards, board, suits if known','Bài tẩy, bài chung, không cần nhớ rõ chất')],
     [L('行动','行動','Action','Cược'),L('每街谁做了什么，大小可用码、BB 或几成池','每街誰做了什麼，大小可用碼、BB 或幾成池','Who did what on each street, in chips, BB or pot fractions','Ai làm gì ở mỗi vòng, cỡ cược tính bằng chip, BB hoặc phần pot')]
   ];
   return `<strong>${dictationTip()}</strong>
     <ul class="htHints">${rows.map(([title,tip])=>`<li><b>${title}</b><span>${tip}</span></li>`).join('')}</ul>`
 }
 function quickAnswers(q,i){
   const choices=[];
   if(/(?:起手|翻前|初始|開局|开局|starting|preflop)/i.test(q)&&/(?:河牌|river)/i.test(q)&&
      /[碼码組组剩]|後手|后手|stack|behind/i.test(q)){
     choices.push(L('起手总码量','起手總碼量','Starting stack','Stack đầu'),L('河牌剩余','河牌剩餘','Left on river','Còn ở river'))
   }
   if(/花色|暫用|暂用|牌面|suit|board/i.test(q)&&/(?:[2-9TJQKA][shdc♠♥♦♣][ ,、，]*){3}/i.test(q))
     choices.push(L('用建议花色，标为估算','用建議花色，標為估算','Use suggested suits as estimates','Dùng chất gợi ý và đánh dấu ước tính'));
   return choices.length?`<div class="htChoices">${choices.map((label,j)=>btn(label,'ht:answer'+i+'-'+j,'sub smallbtn')).join('')}</div>`:''
 }
 function outline(d,amounts=null){
   if(!d.actions.length)return '';
   const moves={Check:'X',Call:'C',Bet:'B',Raise:'R',Fold:'F',Limp:'L', 'All-in':'AI'};
   const rows=['PF','Flop','Turn','River'].map((street,st)=>{
     const line=d.actions.filter(a=>a.street===st).map(a=>{
       if(!['Raise','Bet','All-in'].includes(a.move))return esc(a.position+' '+(moves[a.move]||a.move));
       const known=a.amount||(amounts?.has(a)?'≈'+fmt(amounts.get(a)):''),i=ctx.source?.get(a);
       return esc(a.position+' '+(moves[a.move]||a.move)+' ')+(known?esc(known):i==null?'?':btn('?','ht:goAmount'+i,'htMiss',`aria-label="${T('下注尺寸')}"`))
     });
     return line.length?`<div><b>${street}</b><span>${line.join(' · ')}</span></div>`:''
   }).join('');
   return rows?`<div class="htOutline"><strong>${L('已整理 · 待核对','已整理 · 待核對','Draft · Check details','Đã sắp xếp · Chờ kiểm tra')}</strong>${rows}</div>`:''
 }
 function resumeButton(){
   const r=endpoint()&&pending();
   if(!r)return '';
   return btn(r.failed?failedLabel():r.ready?readyLabel():T('继续上次的文字记牌'),'hb:resumeText','outline full accent','id="htResume"')
 }
 function open(config,recovery){
   stopWatching();
   ctx={...config,messages:[],busy:false};
   sheet(endpoint()?chatTitle():L('文字记录 · 本机简写','文字記錄 · 本機簡寫','Text · Offline shorthand','Ghi tắt trên máy'),`<div id="handChat">
    <div id="htHistory"></div><div id="htResult"></div>
    <div id="htIntro">${endpoint()?hints():`<small>${L('用位置和行动简写就能记。没参与的座位可以跳过。','用位置和行動簡寫就能記。沒參與的座位可以跳過。','Use positions and actions. Skip uninvolved seats.','Ghi tắt vị trí và hành động. Bỏ qua người không tham gia.')}</small>
    ${btn(esc(example()),'ht:example','htSample')}`}</div>
    ${endpoint()?`<small>${retentionNote()}</small>
    <small class="accent">${L('整理通常需要几十秒。显示「已接收」后就能切到后台。','整理通常需要幾十秒。顯示「已接收」後就能切到背景。','Usually takes tens of seconds. Switch apps once you see “Received”.','Thường mất vài chục giây. Có thể chuyển ứng dụng khi hiện «Đã nhận».')}</small>`:''}
    <div class="htCompose"><textarea rows="3" id="htInput" maxlength="6000" placeholder="${L('描述这手牌或补充细节…','描述這手牌或補充細節…','Describe a hand or add details…','Kể lại ván bài hoặc bổ sung…')}"></textarea>
    ${btn(L('发送','傳送','Send','Gửi'),'ht:send','primary','id="htSend"')}</div>
    <div id="htProgress" hidden><div class="spread"><b id="htStage" role="status"></b><small id="htElapsed"></small></div><small id="htHint"></small></div>
    <small role="status" id="htStatus"></small>${endpoint()?btn(L('改用本机简写','改用本機簡寫','Use offline shorthand','Ghi tắt trên máy'),'ht:offline','sub accent','id="htLocal" hidden'):''}${btn(T('改存为自由记录'),'ht:keep','sub accent','id="htKeep" hidden')}</div>`);
   $('handChat').addEventListener('input',e=>{
     if(e.target.closest('#htResult')&&ctx?.data){
       if(e.target.id==='htLevel'&&e.target.value){
         const [sb,bb]=$('htLevel').value.split('/');
         $('htSB').value=sb;$('htBB').value=bb;
         if(!ctx.data.each)$('htAnte').value=presetFor(ctx.seed.stake||ctx.data.stake,+sb,+bb)?.[2]??bb
       }else if(['htSB','htBB','htAnte'].includes(e.target.id)&&$('htLevel'))$('htLevel').value='';
       if(e.target.id==='htHero')moveHero(e.target);
       syncJam(e.target.id);
       if(['htCount','htSB','htLevel'].includes(e.target.id))
         $('htHero').innerHTML=options(['',...positions(+$('htCount').value||8,$('htSB').value.trim()==='0')],$('htHero').value);
       preview()
     }
   });
   if(recovery){
     ctx.messages=recovery.messages.slice(0,-1);
     if(recovery.previous){
       display(clone(recovery.previous));
       recovery.previous.questions.forEach((q,i)=>{
         const el=$('htQ'+i);
         if(el)el.value=recovery.answers.find(([key])=>key===q)?.[1]||''
       })
     }
     $('htInput').value=recovery.text;
     if(recovery.failed){
       forget(recovery.task);ctx.lastTask=recovery.previousTask;
       $('htStatus').textContent=unavailable(recovery.failed);return
     }
     return send(recovery)
   }
 }
 // If transcription dropped a literal seat assignment, use only a unique
 // local match. Never assign the only name just because it was mentioned.
 function linkNames(d){
   const messages=ctx.messages,text=nicknameKey(messages.join('\n'));
   const seats={大盲:'BB',大忙:'BB',大芒:'BB',小盲:'SB',小忙:'SB',按钮:'BTN',庄位:'BTN',庄家:'BTN',枪口:'UTG'};
   const assigned=new Map(),seen=new Set();
   for(const p of d.players){
     if(!p.name)continue;
     if(cleanPos(p.position)===d.hero||isSeatLabel(p.name)){p.name='';continue}
     p.name=personByName(p.name)?.name||p.name;
     seen.add(nicknameKey(p.name))
   }
   for(const raw of mentions(messages)){
     const match=personByName(raw);
     if(!match||seen.has(nicknameKey(raw)))continue;
     const label=nicknameKey(raw).replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
     const seat='(大盲|大忙|大芒|小盲|小忙|按钮|庄位|庄家|枪口|bb|sb|btn|co|hj|lj|utg(?:\\+[1-4])?)';
     const re=new RegExp('(?:^|[^a-z0-9])'+seat+'\\s*(?:位)?(?:是|叫|为|[:：])\\s*'+label+'(?=$|[，,。;；、\\s]|跟|过|弃|加|打|推|盖|他|也|然后)','g');
     const reversed=new RegExp('(?:^|[^a-z0-9])'+label+'\\s*(?:在|坐|是)\\s*'+seat+'(?![a-z0-9+])','g');
     for(const m of [...text.matchAll(re),...text.matchAll(reversed)]){
       const pos=seats[m[1]]||cleanPos(m[1]);
       if(!assigned.has(pos))assigned.set(pos,new Set());
       assigned.get(pos).add(match)
     }
   }
   for(const [pos,options] of assigned){
     if(pos===d.hero||options.size!==1)continue;
     const [match]=options,p=d.players.find(x=>cleanPos(x.position)===pos);
     if(!p||p.name||[...assigned.values()].filter(group=>group.has(match)).length!==1)continue;
     p.name=match.name
   }
 }
 function display(d){
   const seed=ctx.seed;
   // Optional details must not block a hand that can already be replayed.
   // Keep questions about ambiguous actors, sizing and effective all-ins.
   const needsStack=d.actions.some(a=>a.move==='All-in');
   // The default is shown beside the editable ante field and again in the
   // estimates. Don't make someone confirm a standard blind twice.
   const defaultBBA=!d.each&&d.ante<0&&Object.values(ctx.presets).some(levels=>
     levels.some(([sb,bb])=>sb===d.sb&&bb===d.bb))&&
     !ctx.messages.some(t=>/前注|安[提替]|BBA|ante/i.test(t));
   d.questions=d.questions.filter(q=>{
     if(/位置|座位|哪[位個个一]|行[動动]|下注|加注|跟注|全下|\b(?:seat|position|which|action|bet|raise|call|all.in)\b/i.test(q))return true;
     if(defaultBBA&&/BBA|前注|ante/i.test(q)&&!/[每各]人|per player|each/i.test(q))return false;
     if(/姓名|名[稱称字]|[暱昵綽绰][稱称]|\b(?:nick)?name\b/i.test(q))return false;
     if(!needsStack&&/(?:起始|起手|開局|开局|初始|總|总)(?:籌|筹)?[碼码]|\b(?:initial|starting) stack/i.test(q))return false;
     return true
   });
   d.count=numbers.includes(d.count)?d.count:activeCount(seed.seats)||0;
   d.hero=cleanPos(d.hero);
   for(const a of d.actions){
     if(a.move==='Fold'||d.players.length>=10)continue;
     const same=x=>['HERO','我'].includes(cleanPos(x))?d.hero||'HERO':cleanPos(x);
     if(!d.players.some(p=>same(p.position)===same(a.position)))d.players.push({position:a.position,name:'',stack:'',cards:''})
   }
   if(!d.hero&&seed.button!=null&&meIndex(seed.seats)>=0)d.hero=ctx.position(seed,meIndex(seed.seats));
   linkNames(d);
   rememberSizes(d);
   if(!d.bb&&!d.sb&&seed.bb){
     d.bb=seed.bb;d.sb=seed.sb;d.onlyBB=seed.sb===0;
     if(d.ante<0){
       d.each=seed.anteMode==='each';
       d.ante=d.each?seed.anteEach??-1:seed.ante??-1
     }
   }
   const stake=seed.stake||d.stake;
   const levels=ctx.presets[stake]||[];
   const noBBA=levels.length>0&&levels.every(level=>level[2]===0);
   if(!d.each&&d.ante<0&&presetFor(stake,d.sb,d.bb)?.[2]===0)d.ante=0;
   // A bare 3B has an omitted opener. A turn-only note has a path to fill
   // unless a previous all-in may already have closed the betting.
   const last=Math.max(d.lastStreet||0,...d.actions.map(a=>a.street));
   ctx.gaps=[0,1,2].filter(st=>st<last&&!d.actions.some(a=>a.street===st||a.street<st&&a.move==='All-in'));
   const gap=d.actions.findIndex((a,i)=>priorRaises(a)&&d.actions.slice(0,i).filter(x=>x.street===0&&['Raise','All-in'].includes(x.move)).length<priorRaises(a));
   if((!d.actions.length&&!last||gap>=0)&&!ctx.gaps.includes(0))ctx.gaps.unshift(0);
   ctx.before=gap;
   const noSize=d.actions.map((a,i)=>[a,i]).filter(([a])=>['Bet','Raise','All-in'].includes(a.move));
   ctx.noSize=noSize;
   ctx.data=d;ctx.heroAnchor=d.hero;
   ctx.source=new Map(d.actions.map((a,i)=>[a,i]));
   $('htIntro').hidden=true;
   $('htHistory').innerHTML=ctx.messages.map(m=>`<div class="htBubble">${esc(m)}</div>`).join('');
   $('htResult').innerHTML=`<div id="htSummary"></div><div id="htNeed" hidden></div><div id="htLine">${outline(d)}</div>
   ${ctx.countConflict?`<div class="htQuestions" id="htCountCheck"><strong>${L('请确认在桌人数','請確認在桌人數','Confirm table size','Xác nhận số người')}</strong><div class="two">${[ctx.countConflict,d.count].map(n=>btn(n+' '+T('人'),'ht:count'+n,'outline')).join('')}</div></div>`:''}${ctx.conflict?`<div class="htQuestions">
    <b class="gold">${L('两条行动线有出入，请核对','兩條行動線有出入，請核對','Check these different lines','Hai diễn biến khác nhau. Vui lòng kiểm tra')}</b>
    <small>${L('原文简写','原文簡寫','Shorthand','Bản ghi tắt')} · ${esc(ctx.conflict.raw)}</small>
    <small>${L('模型整理','模型整理','Model','Bản đã xử lý')} · ${esc(ctx.conflict.model)||'—'}</small>
    <div class="two">${btn(L('用原文简写','用原文簡寫','Use shorthand','Dùng ghi tắt'),'ht:raw','outline accent')}${btn(L('用模型结果','用模型結果','Use model','Dùng bản đã xử lý'),'ht:model','outline')}</div></div>`:''}${d.questions.length?`<div class="htQuestions">
   <div class="spread"><b>${L('补充细节','補充細節','Clarify','Bổ sung')} · ${d.questions.length}</b><small id="htAnswered"></small></div>
   ${d.questions.map((q,i)=>`<div>${field((i+1)+'. '+esc(q),'htQ'+i,'')}
     ${btn(L('帮我估','幫我估','Estimate','Ước giúp tôi'),'ht:guess'+i,'sub accent smallbtn')}${quickAnswers(q,i)}</div>`).join('')}
   ${btn(L('发送补充','傳送補充','Send answers','Gửi bổ sung'),'ht:reply','outline accent full','id="htReply"')}</div>`:''}
   <div class="two"><label>${T('在桌人数')}<select id="htCount">${options(['',...numbers],d.count||'')}</select></label>
   <label>${T('我坐哪')}<select id="htHero">${options(['',...positions(d.count||8,d.onlyBB)],d.hero)}</select></label></div>
   ${(!d.sb||!d.bb)&&levels.length?`<label>${T('盲注级别')}<select id="htLevel">${options(['',...levels.map(([a,b])=>a+'/'+b)],'')}</select></label>`:''}
   <div class="htBlinds">${field('SB','htSB',d.onlyBB?0:d.sb||'','','numeric')+field('BB','htBB',d.bb||'','','numeric')+field(d.each?T('每人 Ante'):'BBA','htAnte',d.ante<0?'':d.ante,d.each?'':noBBA?'0':'= BB','numeric')}</div>
       <div class="htBoardEdit">${field(T('公共牌'),'htBoard',d.board.trim(),'Qh 7s 2c …')}${btn(T('选牌'),'ht:pickBoard','outline accent')}</div>
   ${ctx.gaps.map(st=>field(['Preflop','Flop','Turn'][st]+' · '+(st===0&&gap>=0?L('补前面的行动','補前面的行動','Earlier actions','Thêm hành động trước'):T('行动简写')),'htGap'+st,'',st?'LJ x HJ x':'LJ open 2.5BB HJ call')).join('')}
   ${noSize.length?`<details id="htSizes" ${ctx.jam||noSize.some(([a])=>!a.amount)?'open':''}><summary>${T('下注尺寸')} · ${noSize.length}</summary><div class="two">${noSize.map(([a,i])=>field(streetNames[a.street]+' · '+esc(a.position)+' '+esc(a.move),'htAmount'+i,a.amount,'2.5BB / 1000')).join('')}</div>${jamChoice()}
      <small>${L('估计值前加 ~，如 ~3BB。全下可用总码量推算。','估計值前加 ~，如 ~3BB。全下可用總碼量推算。','Use ~3BB for estimates. All-in can use the known stack.','Thêm ~ trước số ước tính, VD ~3BB. Có thể suy ra all-in từ stack.')}</small></details>`:''}
   ${d.players.length?`<div class="htPlayers"><small>${T('位置')}</small><small>${T('昵称')}</small><small>${T('总码量')}</small><small>${T('底牌')}</small>
         ${d.players.map((p,i)=>`<b id="htPos${i}">${esc(p.position)}</b>${['name','stack','cards'].map((k,j)=>`${k==='cards'?'<div class="htHoles">':''}<input id="ht${k}${i}" aria-label="${esc(p.position)} ${[T('昵称'),T('总码量'),T('底牌')][j]}" placeholder="—" value="${esc(p[k].trim())}">${k==='cards'?btn('♠','ht:pick'+i,'sub accent','aria-label="'+T('选牌')+'"')+'</div>':''}`).join('')}`).join('')}</div>`:''}
   <label>${T('备注')}<textarea id="htNote" rows="2">${esc(d.note)}</textarea></label>
   <div id="htPreview" aria-live="polite"></div>
   ${btn(L('回放核对','回放核對','Review replay','Xem lại'),'ht:use','primary full','id="htUse"')}
   <div class="two">${btn(L('修改原文','修改原文','Revise text','Sửa mô tả'),'ht:revise','sub smallbtn')}${btn(T('改存为自由记录'),'ht:keep','sub smallbtn')}</div>`;
   preview();
   $('htInput').blur();
   $('htResult').scrollIntoView({block:'start'})
 }
 function moveHero(el){
   const d=ctx.data,from=ctx.heroAnchor,to=el.value;
   if(!from||!to||from===to){if(to)ctx.heroAnchor=to;return}
   const affected=[...d.actions,...d.players];
   if(affected.some(x=>x.position===to)){
     el.value=from;toast(L('该位置已有对手，请在原文中更正','該位置已有對手，請在原文中更正','Seat occupied. Correct the position in your description.','Vị trí đã có đối thủ. Sửa mô tả ban đầu'));return
   }
   for(const row of affected)if(row.position===from)row.position=to;
   ctx.heroAnchor=to;
   for(const [a,i] of ctx.noSize)$('htAmount'+i).parentNode.firstChild.textContent=streetNames[a.street]+' · '+a.position+' '+a.move;
   d.players.forEach((p,i)=>{$('htPos'+i).textContent=p.position})
 }
 function collectFields(){
   const d=ctx.data;
   d.count=+$('htCount').value;d.hero=$('htHero').value;
   d.onlyBB=$('htSB').value.trim()==='0';
   d.sb=Number($('htSB').value);d.bb=Number($('htBB').value);d.ante=$('htAnte').value.trim()===''?-1:Number($('htAnte').value);
   d.board=$('htBoard').value;d.note=$('htNote').value;
   for(const [a,i] of ctx.noSize)a.amount=$('htAmount'+i).value.trim();
   d.players.forEach((p,i)=>{for(const k of ['name','stack','cards'])p[k]=$('ht'+k+i).value.trim()});
   ctx.source=new Map(d.actions.map((a,i)=>[a,i]));
   if(!ctx.gaps.length)return d;
   const filled=clone(d);
   ctx.source=new Map(filled.actions.map((a,i)=>[a,i]));
   for(const st of ctx.gaps){
     const fragment=local($('htGap'+st).value.trim());
     const rows=fragment.actions.map(a=>({...a,street:st}));
     const at=st===0&&ctx.before>=0?ctx.before:filled.actions.findIndex(a=>a.street>st);
     filled.actions.splice(at<0?filled.actions.length:at,0,...rows);
     for(const p of fragment.players){
       if(p.position==='HERO')p.position=d.hero||'HERO';
       if(!filled.players.some(v=>v.position===p.position))filled.players.push(p)
     }
   }
   return filled
 }
 // Every blank that blocks the replay gets the same red dot. The list above the
 // lines and the one beside the button both jump to the field.
 function markNeeds(needs){
   for(const el of $('htResult').querySelectorAll('.need')){el.classList.remove('need');el.removeAttribute('aria-invalid')}
   const open=needs.filter(n=>$(n.id));
   for(const {id} of open){$(id).classList.add('need');$(id).setAttribute('aria-invalid','true')}
   if($('htSizes')&&open.some(n=>$('htSizes').contains($(n.id))))$('htSizes').open=true;
   const top=$('htNeed');
   top.hidden=!needs.length;
   top.innerHTML=needs.length?needLink(needs[0],L('还差 {0} 处','還差 {0} 處','{0} to fill','Còn thiếu {0}').replace('{0}',needs.length)+' · '):''
 }
 const needLink=({id,text},lead='')=>$(id)?btn(`<span>${lead}${esc(text)}</span><b>${L('去填','去填','Fill in','Điền')} ›</b>`,'ht:go'+id.slice(2),'htNeedLink'):
   `<small class="neg">${lead}${esc(text)}</small>`;
 function goField(id){
   const el=$(id);
   if(!el)return;
   const box=el.closest('details');
   if(box)box.open=true;
   el.scrollIntoView({block:'center'});el.focus({preventScroll:true})
 }
 function errorField(e,d){
   if(e.field)return e.field;
   if(e.player){
     const i=d.players.indexOf(e.player);
     return i<0||i>=ctx.data.players.length?'':'ht'+(e.part||'name')+i
   }
   const i=ctx.source.get(e.action);
   return i==null?e.action&&ctx.gaps.includes(e.action.street)?'htGap'+e.action.street:'':'htAmount'+i
 }
 function preview(){
   const box=$('htPreview'),d=collectFields();
   $('htUse').disabled=true;
   const self=d.players.find(p=>p.position===d.hero||p.position==='HERO');
   const summary=est=>{
     $('htSummary').innerHTML=`<div class="spread"><b class="accent">${T('本人')} · ${esc(d.hero||'—')} ${esc(self?.cards||'')}</b><small>${d.count||8} ${T('人')}</small></div>
       ${est.length?`<div class="htEstimates"><b>${estimate()}</b> ${est.map(esc).join(' · ')}</div>`:''}`
   };
   summary(d.assumptions);
   $('htLine').innerHTML=outline(d);
   for(const [,i] of ctx.noSize)$('htAmount'+i).placeholder='2.5BB / 1000';
   if($('htJam')){
     const value=$('htAmount'+ctx.jam.action).value;
     for(const [k,on] of [['jamStack',!value],['jamShare',value===ctx.jam.share]])$('htJam').querySelector('[data-do="ht:'+k+'"]').setAttribute('aria-pressed',String(on))
   }
   const asked=d.questions.flatMap((q,i)=>$('htQ'+i).value.trim()?[]:[{id:'htQ'+i,text:(i+1)+'. '+q}]);
   if(d.questions.length){
     const n=d.questions.length-asked.length;
     $('htAnswered').textContent=n+' / '+d.questions.length;
     $('htReply').disabled=!n||ctx.busy
   }
   const missing=[],need=(id,text)=>missing.push({id,text});
   if(!d.hero)need('htHero',T('我坐哪'));
   if(!d.sb&&!d.onlyBB||!d.bb){
     if($('htLevel'))need('htLevel',T('盲注级别'));
     else need(!d.sb&&!d.onlyBB?'htSB':'htBB',T('盲注级别'))
   }
   if(d.each&&d.ante<0)need('htAnte',T('每人 Ante'));
   if(!d.board.trim()&&d.actions.some(a=>a.street>0)&&!d.questions.some(q=>/花色|牌面|公共牌|suit|board/i.test(q)))need('htBoard',T('请补全公共牌和花色'));
   for(const st of ctx.gaps)if(!$('htGap'+st).value.trim())need('htGap'+st,st===0&&ctx.before>=0?
     priorRaises(ctx.data.actions[ctx.before])+1+'B · '+L('请补前面的加注','請補前面的加注','Add the earlier raise','Bổ sung lần tố trước'):['Preflop','Flop','Turn'][st]+' · '+T('请补充至少一个行动'));
   if(!d.actions.length&&!ctx.gaps.length)need('htInput',T('请补充至少一个行动'));
   // The remembered stack can price an all-in. Otherwise either field will do.
   const same=x=>['HERO','我'].includes(cleanPos(x))?d.hero:cleanPos(x);
   for(const [a,i] of ctx.noSize)if(!a.amount&&(a.move!=='All-in'||!d.players.some(p=>p.stack&&same(p.position)===same(a.position))))
     need('htAmount'+i,streetNames[a.street]+' · '+a.position+' '+a.move+' · '+T('码量'));
   if(missing.length){
     markNeeds([...asked,...missing]);
     box.innerHTML=missing.map(n=>needLink(n)).join('');
     return
   }
   try{
     const {h,assumptions,amounts}=build(check(d));
     summary(assumptions);markNeeds(asked);
     box.innerHTML=`<div id="htImage"></div>`;
     for(const [a,n] of amounts){
       const i=ctx.source.get(a);
       if(!a.amount&&$('htAmount'+i))$('htAmount'+i).placeholder='≈ '+fmt(n)
     }
     $('htLine').innerHTML=d.questions.length?outline(d,amounts):`<div class="spread"><b>${T('行动简写')}</b>${btn(T('行动线图'),'ht:diagram','accent sub smallbtn')}</div><div class="hbText">${esc(ctx.shortLines(h))}</div>`;
     $('htUse').textContent=assumptions.length?L('接受推算并核对牌桌','接受推算並核對牌桌','Accept estimates and review','Chấp nhận ước tính và xem lại'):L('回放核对','回放核對','Review replay','Xem lại');
     if(d.questions.length){
       box.innerHTML+=`<small>${L('请先回答上面的问题，记不清的可选「帮我估」。','請先回答上面的問題，記不清的可選「幫我估」。','Send the answers above, or choose Estimate.','Trả lời câu hỏi trên. Nếu không nhớ, chọn «Ước giúp tôi».')}</small>`
     }
     else $('htUse').disabled=ctx.busy||!!ctx.conflict||!!ctx.countConflict;
     return {h,assumptions}
   }catch(e){
     const text=T(e.message),st=e.action?.street??e.street;
     const row={id:errorField(e,d),text:st==null||/PF|Preflop|Flop|Turn|River/.test(text)?text:streetNames[st]+' · '+text};
     markNeeds([...asked,row]);
     box.innerHTML=needLink(row)
   }
 }
 // A model can overlook a street or change a written blind. Never silently
 // discard a complete, explicit shorthand line. Keep both for the user to check.
 function compareText(d,text){
   const a=local(text);
   if(a.bb&&!d.bb){d.bb=a.bb;d.sb=a.sb;d.onlyBB=!!a.onlyBB}
   if(!d.each&&(d.ante<0||a.explicitBBA)&&a.ante>=0){d.each=!!a.each;d.ante=a.ante}
   if(a.stake&&!d.stake)d.stake=a.stake;
   if(a.hero&&!d.hero)d.hero=a.hero;
   // Conversational descriptions often contain just a few recognizable
   // fragments. A shorter partial parse is not a competing hand.
   if(a.actions.length<2||a.actions.length<d.actions.length||a.actions.some(x=>x.position==='HERO')||
      new Set(a.actions.map(x=>x.position)).size<2)return;
   const different=a.actions.some((x,i)=>{
     const y=d.actions[i];
     if(!y||x.move!==y.move||x.street!==y.street||x.position!==y.position)return true;
     if(!x.amount||!['Bet','Raise','All-in'].includes(x.move)||!d.bb)return false;
     try{
       const raw=x.amount.replace(/^[~≈]/,''),model=y.amount.replace(/^[~≈]/,'');
       const rx=potRatio(raw),ry=potRatio(model);
       if(rx!=null&&ry!=null)return rx!==ry;
       if((rx!=null||ry!=null)&&x.street>0&&['Bet','All-in'].includes(x.move)){
         const pot=ctx.potState(build(d).h,x.street).opening;
         if(pot==null)return true;
         return (rx==null?chips(raw,d.bb):Math.round(rx*pot))!==(ry==null?chips(model,d.bb):Math.round(ry*pot))
       }
       return chips(raw,d.bb)!==chips(model,d.bb)
     }catch{return true}
   });
   if(!different){
     a.actions.forEach((x,i)=>{if(x.facing)d.actions[i].facing=x.facing;if(x.raiseNo)d.actions[i].raiseNo=x.raiseNo});
     return
   }
   const label=rows=>rows.map((x,i)=>(i&&x.street!==rows[i-1].street?' / ':'')+x.position+' '+x.move+(x.amount?' '+x.amount:'')).join(' · ');
   ctx.conflict={raw:label(a.actions),model:label(d.actions)};
 }
 // Two callers or two players seeing a flop do not resize the table.
 // Apply the count after unpacking model seat indices to relative positions.
 function explicitCount(text){
   const t=text.normalize('NFKC');
   const num='(10|[2-9二兩两三四五六七八九十])';
   const pattern=new RegExp('(?:^|[^0-9])'+num+'\\s*(?:人[桌台臺座]|人滿桌|人满桌|[ -]?(?:handed|max|người|players)\\b)|(?:在桌|共坐|滿桌|满桌|桌上|桌型|全桌|人數|人数)\\s*(?:是|有|改成|[:：])?\\s*'+num+'(?![0-9])\\s*人?|(?:其實|其实|更正|改成|改為|改为|原來|原来|不[是對对].{0,9}?[,，])\\s*是?\\s*'+num+'\\s*人(?![跟入看底])','ig');
   const m=[...t.matchAll(pattern)].at(-1);
   const v=m?.slice(1).find(Boolean)||t.match(new RegExp('^\\s*(?:(?:1200|2300|6600|11000|L(?:v\\.?|evel)?\\s*\\d{1,2}|\\d+\\s*\\/\\s*\\d+)[\\s,，]+)*'+num+'\\s*人(?=\\s*[,，。;；、]?\\s*(?:$|\\d+\\s*\\/|1200|2300|6600|11000|我|hero\\b|L\\d|UTG|LJ|HJ|CO|BTN|SB|BB))','i'))?.[1];
   return !v?0:+v||'〇一二三四五六七八九十'.indexOf(v.replace(/[兩两]/,'二'))
 }
 function maintainTable(d,previous,text,answers){
   const countQ=/在桌|桌上|[幾几多][個个]?人桌|人數|人数|桌.{0,3}(?:有|坐)?\s*(?:[幾几]|多少)\s*[個个]?\s*[人位]|table size|seated|how many (?:players|people)[^?]*\btable\b|bàn[^?]*(?:mấy|bao nhiêu)|số người[^?]*bàn/i;
   const sizes=answers.map(([q,a])=>!countQ.test(q)&&/^(10|[2-9])\s*人$/.test(a)?0:
     explicitCount(a)||(countQ.test(q)&&/^(10|[2-9])$/.test(a)?+a:0));
   const named=explicitCount(text)||sizes.filter(Boolean).at(-1);
   const change=answers.some(([q])=>countQ.test(q))||/(?:是|改為|改为|原來|原来)(?:單挑桌|单挑桌|heads[ -]?up table)/i.test(text);
   const target=named||(!change&&previous?.count);
   if(!target||target===d.count)return;
   // A follow-up about the remaining players must not shrink the table.
   if(!d.count||(!named&&!change&&previous?.count&&[d.hero,...d.players.map(p=>p.position),...d.actions.map(a=>a.position)]
     .every(p=>!p||positions(target,d.onlyBB).includes(p)))){d.count=target;return}
   // A count changes the seat map. Keep the returned roles and require review.
   ctx.countConflict=target
 }
 // Drop a stale position question only when the reply names one seat
 // unambiguously and the returned line actually uses that seat for this role.
 function answeredPosition(q,d,reply){
   if(!/(位置|哪一?位|哪[个個]座|position|seat)/i.test(q))return false;
   const who=/(開[池注]|开[池注]|率先加注|opener|opened)/i.test(q)?
     d.actions.find(x=>x.street===0&&x.move==='Raise')?.position:
     /我|本人|hero|your/i.test(q)?d.hero:'';
   if(!who)return false;
   const text=spokenPositions(reply).replace(/按[鈕钮]位?|[莊庄]位/gi,' BTN ').replace(/大盲位?/g,' BB ').replace(/小盲位?/g,' SB ');
   const named=new Set((text.match(/\b(?:BTN|SB|BB|CO|HJ|LJ|UTG(?:\+\d)?)\b/gi)||[]).map(cleanPos));
   return named.size===1&&named.has(who)&&!/[?？]|可能|不[是確确]|也[許许]|maybe|not\b/i.test(reply)
 }
 async function send(recovery=null){
   const state=ctx,input=$('htInput'),text=input.value.trim(),status=$('htStatus');
   const answers=recovery?.answers||state.data?.questions.map((q,i)=>[q,$('htQ'+i).value.trim()]).filter(([,a])=>a)||[];
   const message=recovery?.messages.at(-1)||[...answers.map(([q,a])=>q+' '+a),text].filter(Boolean).join('\n');
   if(!message){input.focus();return}
   const messages=recovery?.messages||(state.revising?[message]:[...state.messages,message]);
   if(messages.join('').length>16000)throw Error(L('请缩短描述','請縮短描述','Shorten the description','Rút ngắn mô tả'));
   state.busy=true;$('htSend').disabled=true;$('htResult').inert=true;input.readOnly=true;
   status.textContent='';input.blur();
   const panel=$('htProgress');
   state.progress=()=>{
     if(ctx!==state||!state.request)return;
     const seconds=Math.max(0,Math.floor((Date.now()-state.request.started)/1000));
     $('htStage').textContent=state.stage;
     $('htElapsed').textContent=seconds+'s';
     const hint=!state.stored?L('本机无法暂存，请保持窗口打开。','本機無法暫存，請保持視窗開啟。','Local storage unavailable. Keep this window open.','Không lưu tạm được. Giữ cửa sổ này mở.'):
       state.request.accepted?L('可以切到后台，回来会继续取结果。','可以切到背景，回來會繼續取結果。','You can switch apps. Return to retrieve the result.','Có thể chuyển ứng dụng. Sẽ lấy kết quả khi bạn quay lại.'):
       L('原文已暂存，正在确认接收。','原文已暫存，正在確認接收。','Text retained. Waiting for confirmation.','Đã lưu tạm, chờ xác nhận.');
     $('htHint').textContent=hint;
     if($('htReply'))$('htReply').textContent=state.stage+' · '+seconds+'s'
   };
   const timer=setInterval(state.progress,1000);
   try{
     let data;
     const previous=recovery?.previous||(state.data&&!state.revising?clone(collectFields()):null);
     if(endpoint()&&!state.offline){
       const old=state.request;
       const retry=old&&JSON.stringify([messages,previous])===JSON.stringify([old.messages,old.previous]);
       state.request=recovery||(retry?old:{task:ticket(),started:Date.now(),seed:state.seed,profile:state.profile,messages,previous,text,answers,
         previousTask:previous?state.lastTask:undefined});
       panel.hidden=false;
       const response=describe(state,state.request,!!recovery);
       panel.scrollIntoView({block:'nearest'});
       const reply=await response;
       if(ctx!==state)return;
       try{data=unpack(reply)}catch(err){state.request=null;throw err}
     }
     if(ctx!==state)return;
     state.conflict=null;state.countConflict=null;
     if(data)maintainTable(data,previous,text,answers);
     if(data&&!previous)compareText(data,message);
     if(data&&previous)data.questions=data.questions.filter(q=>!answeredPosition(q,data,answers.find(([key])=>key===q)?.[1]||text));
     if(!data){
       if(previous&&previous.questions.length)throw Error(bad());
       data=local(message);
       if(!data.actions.length&&!data.players.length&&!data.board&&!data.sb&&!data.stake&&!data.hero&&!data.count&&!data.note)
         throw Error(bad());
       if(previous)data=extend(previous,data);
     }
     check(data);
     state.messages=messages;state.revising=false;
     display(data);input.value='';
     state.lastTask=state.offline?undefined:state.request?.task;
     if($('htLocal'))$('htLocal').hidden=true;
     $('htKeep').hidden=true;
     status.textContent=state.offline?L('本机简写','本機簡寫','Offline shorthand','Ghi tắt trên máy'):'';
     if(state.savedId)forget(state.savedId);
     state.request=null
   }catch(err){if(ctx===state){
     if(!state.request&&state.savedId){forget(state.savedId);state.savedId=null;state.stored=false}
     status.textContent=err.message;
     if($('htLocal')&&!state.data&&!state.offline)$('htLocal').hidden=false;
     if(!state.data)$('htKeep').hidden=false;
     status.scrollIntoView({block:'nearest'})
   }}
   finally{
     clearInterval(timer);
     if(ctx===state){
       panel.hidden=true;
       state.busy=false;$('htSend').disabled=false;$('htResult').inert=false;input.readOnly=false;
       if($('htReply'))$('htReply').textContent=L('发送补充','傳送補充','Send answers','Gửi bổ sung');
       if(state.data)preview()
     }
   }
 }
 function extend(d,addition){
   for(const k of ['hero','count','stake','sb','bb'])if(addition[k])d[k]=addition[k];
   if(addition.onlyBB){d.sb=0;d.onlyBB=true}
   else if(addition.sb)d.onlyBB=false;
   if(addition.each)d.each=true;
   if(addition.ante>=0)d.ante=addition.ante;
   if(addition.note)d.note=[d.note,addition.note].filter(Boolean).join('\n');
   if(addition.board){
     const b=TS.cards(addition.board);
     d.board=b.length>=3?addition.board:d.board+' '+addition.board
   }
   for(const player of addition.players){
     if(player.position==='HERO'&&d.hero)player.position=d.hero;
     const before=d.players.find(p=>p.position===player.position);
     if(!before)d.players.push(player);
     else for(const k of ['stack','name','cards'])if(player[k])before[k]=player[k]
   }
   for(const a of addition.actions){
     if(!addition.lastStreet)a.street=d.lastStreet||0;
     const hole=d.actions.find(x=>x.street===a.street&&x.position===a.position&&x.move===a.move&&!x.amount&&['Raise','Bet','All-in'].includes(x.move));
     if(hole&&a.amount)hole.amount=a.amount;
     else d.actions.push(a)
   }
   d.actions.sort((a,b)=>a.street-b.street);
   d.lastStreet=Math.max(d.lastStreet||0,addition.lastStreet||0);
   return d
 }
 function clear(){
   if(ctx?.savedId)forget(ctx.savedId);
   ctx?.wake?.();ctx?.abort?.();
   ctx=null;
   if(job)window.handAnswer(job.id,0,'');
   if($('handChat'))$('handChat').remove()
 }
 async function leave(){
   if(ctx?.stored&&ctx?.savedId&&pending()?.task===ctx.savedId){
     const choice=await askChoice(T('文字对话'),L('可以先离开，之后从「手牌」取回结果。','可以先離開，之後從「手牌」取回結果。','You can retrieve the result later from Hands.','Có thể rời và xem kết quả sau ở «Ván bài».'),[
       {id:'keep',label:L('稍后查看','稍後查看','View later','Xem sau'),cls:'primary full'},
       {id:'discard',label:T('放弃修改'),cls:'outline full neg'},
       {id:'cancel',label:T('取消')}]);
     if(!ctx||!choice||choice==='cancel'||pending()?.task!==ctx.savedId)return false;
     if(choice==='keep'){
       ctx.savedId=null;clear();
       if($('hbList')&&!$('htResume'))$('hbList').insertAdjacentHTML('beforebegin',resumeButton());
       watchLater();
       return true
     }
     clear();return true
   }
   if((ctx?.messages.length||$('htInput')?.value.trim())&&!await ask(T('放弃修改？'),T('未保存的更改会丢失。'),T('放弃修改'),true))return false;
   clear();return true
 }
 function handle(k){
   if(!ctx||ctx.busy)return;
   if(/^count\d+$/.test(k)){
     ctx.countConflict=null;$('htCountCheck')?.remove();$('htCount').value=k.slice(5);
     $('htCount').dispatchEvent(new Event('input',{bubbles:true}));return
   }
   if(/^pick(Board|\d+)$/.test(k)){
     const i=k==='pickBoard'?-1:Number(k.slice(4)),el=$(i<0?'htBoard':'htcards'+i);
     const parse=v=>{try{return TS.cards(v)}catch{return []}};
     const used=[$('htBoard'),...ctx.data.players.map((_,j)=>$('htcards'+j))].filter(o=>o!==el).flatMap(o=>parse(o.value));
     picking={i,cards:parse(el.value),used,max:i<0?5:2,title:i<0?T('公共牌'):ctx.data.players[i].position+' · '+T('底牌'),
       done:cards=>{el.value=H.describe(cards);preview()}};
     drawPicker();aux.showModal();aux.scrollTop=0;return
   }
   const choice=k.match(/^answer(\d+)-(\d+)$/);
   if(choice){
     const el=$('htQ'+choice[1]),key=$('htResult').querySelector('[data-do="ht:'+k+'"]');
     if(el&&key){el.value=key.textContent;preview()}
     return
   }
   if(/^guess\d+$/.test(k)){
     const el=$('htQ'+k.slice(5));
     if(el){el.value=L('记不清，请估计并标注','記不清，請估計並標註','Estimate and mark as uncertain','Tôi không nhớ, hãy ước tính và ghi rõ');preview()}
     return
   }
   if(/^go[A-Z]\w*$/.test(k))return goField('ht'+k.slice(2));
   if(/^go(?:name|stack|cards)\d+$/.test(k))return goField('ht'+k.slice(2));
   switch(k){
     case 'jamStack':case 'jamShare':setJam(k==='jamShare');preview();break;
     case 'raw':case 'model':{
       const d=k==='raw'?local(ctx.messages[0]):clone(collectFields());
       if(k==='raw'){
         for(const key of ['count','hero','sb','bb','stake'])if(!d[key]&&!(key==='sb'&&d.onlyBB))d[key]=ctx.data[key];
         if(!d.note)d.note=ctx.data.note;
       }
       ctx.conflict=null;display(check(d));break
     }
     case 'offline':ctx.offline=true;$('htStatus').textContent=L('本机简写','本機簡寫','Offline shorthand','Ghi tắt trên máy');$('htLocal').hidden=true;return send();
     case 'example':if(!$('htInput').value)$('htInput').value=example();$('htInput').focus();break;
     case 'revise':ctx.revising=true;$('htInput').value=ctx.messages.join('\n');$('htInput').focus();break;
     // The hand can always be kept as plain text, however little of it was understood.
     case 'keep':{
       const text=[...ctx.messages,$('htInput').value.trim()].filter(Boolean).join('\n'),keep=ctx.keepText;
       clear();return keep(text)
     }
     case 'reply':case 'send':return send();
     case 'diagram':{
       const candidate=preview();
       if(candidate){
         const box=$('htImage');
         box.append(ctx.diagram(candidate.h,candidate.assumptions.length>0,true));
         box.scrollIntoView({block:'nearest'})
       }
       break
     }
     case 'use':{
       if(ctx.conflict)return;
       if($('htInput').value.trim())return toast(L('还有未发送的补充，请先发送或清空。','還有未傳送的補充，請先傳送或清空。','Send or clear the remaining text first.','Còn nội dung chưa gửi. Hãy gửi hoặc xóa trước.'));
       const candidate=preview();
       if(!candidate||ctx.data.questions.length||ctx.conflict||ctx.countConflict)return;
       const {h,assumptions}=candidate;
       if(assumptions.length)h.note=[h.note,'['+estimate()+'] '+assumptions.join(' · ')].filter(Boolean).join('\n');
       ctx.commit(h);clear();break
     }
   }
 }
 return {open,leave,handle,mentions,pending,resumeButton,forget,watchLater,chatTitle,dictationTip,retentionNote,online:()=>!!endpoint()}
})();
