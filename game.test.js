const {test}=require('node:test');const assert=require('node:assert/strict');const {create,add,start,legal,auto,view,play}=require('./server');
test('deal, opening and private hands',()=>{let g=create(false);let id=add(g,'A');add(g,'B');add(g,'C');start(g);assert.equal(g.players.reduce((n,p)=>n+p.hand.length,0),52);assert.deepEqual(legal(g,g.players[g.turn]),[{s:'♠',r:14}]);assert.equal(view(g,id).players[1].hand,undefined);assert.throws(()=>play(g,(g.turn+1)%3,{s:'♠',r:14}));});
test('simulated games preserve cards and reach a loser',()=>{for(let n=3;n<=6;n++){for(let j=0;j<20;j++){let g=create(false);for(let i=0;i<n;i++)add(g,'P'+i);start(g);for(let k=0;k<10000&&g.phase==='playing';k++){auto(g);let cards=[...g.players.flatMap(p=>p.hand),...g.trick.map(t=>t.c)];assert.equal(new Set(cards.map(c=>c.s+c.r)).size,cards.length)}assert.equal(g.phase,'ended');assert.ok(g.loser)}}});
const {action,sweep,server}=require('./server')
test('cut immediately restores a finished leader',()=>{
 const g=create(false)
 for(const name of ['A','B','C'])add(g,name)
 Object.assign(g,{phase:'playing',finished:[],turn:0})
 const [a,b,c]=g.players
 a.hand=[{s:'♥',r:14}]
 b.hand=[{s:'♠',r:3},{s:'♥',r:3}]
 c.hand=[{s:'♦',r:2}]
 play(g,0,a.hand[0])
 assert.throws(()=>play(g,1,b.hand[0]),/Illegal/)
 play(g,1,b.hand[1]);play(g,2,c.hand[0])
 assert.equal(a.hand.length,3);assert.equal(g.turn,0)
 assert.deepEqual(g.finished,[2]);assert.equal(view(g,b.id).pickup,0)
})
test('public matching, moderation, host transfer and expiry',()=>{
 const a=action({action:'match',name:'Alex'})
 const b=action({action:'match',name:'Alex'})
 assert.equal(a.code,b.code)
 assert.throws(()=>action({...b,action:'bot'}),/Host/)
 action({...a,action:'remove',target:b.players[1].name})
 assert.throws(()=>action({...b,action:'state'}))
 const c=action({action:'match'})
 action({...a,action:'leave'})
 assert.ok(action({...c,action:'state'}).host)
 sweep(Date.now()+150000)
 assert.throws(()=>action({...c,action:'state'}),/not found/)
})
test('browser script and full HTTP multiplayer round',async t=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 t.after(()=>server.close())
 const fetch=process.env.IN_PROCESS ? async (url,options={})=>{
   const req=require('node:stream').Readable.from([options.body||''])
   Object.assign(req,{url:new URL(url).pathname,headers:options.headers,method:options.method,socket:{remoteAddress:'local'}})
   return new Promise(resolve=>server.emit('request',req,{statusCode:200,setHeader(){},end(body){
     resolve({ok:this.statusCode===200,text:()=>String(body),json:()=>JSON.parse(body)})
   }}))
 }:global.fetch
 const url='http://127.0.0.1:'+server.address().port
 assert.equal(await (await fetch(url+'/health')).text(),'ok')
 new Function((await (await fetch(url)).text()).split('<script>')[1].split('</script>')[0])
 async function call(action,p={},extra={}){
   const r=await fetch(url+'/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,id:p.id,code:p.code,...extra})})
   const data=await r.json()
   if(!r.ok)throw Error(data.error)
   return data
 }
 const a=await call('create'),b=await call('join',a),c=await call('join',a)
 await assert.rejects(call('state',{code:a.code,id:'fake'}))
 let s=await call('start',a)
 for(let i=0;i<2000&&s.phase==='playing';i++){
   const p=[a,b,c][s.turn]
   const v=await call('state',p)
   assert.ok(v.players.every(x=>!x.id&&!x.hand))
   s=await call('play',p,{card:v.legal[0]})
 }
 assert.equal(s.phase,'ended')
 assert.equal(s.players.reduce((n,x)=>n+x.losses,0),1)
 assert.equal((await call('restart',a)).round,2)
 await call('leave',a)
 assert.ok((await call('state',b)).host)
 await call('leave',b);await call('leave',c)
 await assert.rejects(call('state',c))
})

test('client practice, reload and leave with simulated DOM',async()=>{
 const src=require('node:fs').readFileSync('index.html','utf8').split('<script>')[1].split('</script>')[0]
 const slots=new Map()
 function element(){return {style:{},value:'',textContent:'',children:[],replaceChildren(...items){this.children=items},append(item){this.children.push(item)}}}
 const page={
   document:{createElement:element,getElementById(id){if(!slots.has(id))slots.set(id,element());return slots.get(id)}},
   URLSearchParams,AbortSignal,setTimeout,clearTimeout,location:{search:''},setInterval(){},
   sessionStorage:{setItem(k,v){this[k]=v},getItem(k){return this[k]},removeItem(k){delete this[k]}},
   fetch:async (url,opts)=>({json:()=>action(JSON.parse(opts.body))})
 }
 const run=()=>require('node:vm').runInNewContext(src+';({api,ready:pending})',{...page})
 const app=run()
 await app.api('practice')
 assert.equal(slots.get('hand').children.length,13)
 assert.equal(slots.get('players').children.length,4)
 const restored=run()
 await restored.ready
 await new Promise(resolve=>setImmediate(resolve))
 await restored.api('leave')
 assert.equal(slots.get('game').style.display,'none')
 assert.equal(page.sessionStorage.thulla,undefined)
})

function fixture(){
 const g=create(false)
 for(const name of ['A','B','C'])add(g,name)
 start(g)
 g.turn=0
 return g
}
test('opening cut goes to pile, not the ace holder',()=>{
 const g=fixture()
 g.players[0].hand=[{s:'♠',r:14},{s:'♠',r:2}]
 g.players[1].hand=[{s:'♥',r:3},{s:'♥',r:4}]
 for(let i=0;i<2;i++)play(g,i,g.players[i].hand[0])
 assert.equal(g.pile.length,2);assert.equal(view(g,g.players[0].id).pickup,null)
 assert.equal(g.players[0].hand.length,1)
 assert.equal(g.turn,0)
 assert.equal(g.opening,false)
})
test('last-card winner draws, penalty totals end and reset the match',()=>{
 const g=fixture()
 for(let round=1;round<=2;round++){
   g.first=g.opening=false
   g.players.forEach((p,i)=>p.hand=[{s:'♥',r:10-i}])
   for(let i=0;i<3;i++)play(g,i,g.players[i].hand[0])
   assert.equal(g.players[0].hand.length,1)
   assert.equal(g.pile.length,2)
   assert.deepEqual(g.players.map(p=>p.points),[3*round,0,round])
   assert.equal(g.matchOver,round===2)
   if(round===2)assert.match(g.log,/Winner — B/)
   start(g);g.turn=0
 }
 assert.equal(g.round,1)
 assert.deepEqual(g.players.map(p=>p.points),[0,0,0])
})
test('six seats preserve all cards and score middle finishers',()=>{
 const g=create(false)
 for(let i=0;i<6;i++)add(g,'Seat '+i)
 start(g)
 for(let j=0;j<5000&&g.phase==='playing';j++){
   auto(g)
   const cards=[...g.pile,...g.trick.map(t=>t.c),...g.players.flatMap(p=>p.hand)]
   assert.equal(cards.length,52)
   assert.equal(new Set(cards.map(c=>c.s+c.r)).size,52)
 }
 assert.deepEqual(g.players.map(p=>p.points).sort(),[0,1,2,2,2,3])
})
test('dealer rotates and spare cards move evenly around the table',()=>{
 for(const size of [3,4,5,6]){
   const g=create(false)
   for(let i=0;i<size;i++)add(g,'Player '+i)
   const totals=Array(size).fill(0)
   for(let round=0;round<size;round++){
     const previous=g.dealer
     start(g)
     assert.ok(g.dealer>=0&&g.dealer<size)
     if(round)assert.equal(g.dealer,(previous+1)%size)
     assert.equal(view(g,g.players[0].id).dealer,g.dealer)
     const cards=g.players.flatMap(p=>p.hand)
     assert.equal(new Set(cards.map(c=>c.s+c.r)).size,52)
     assert.deepEqual(legal(g,g.players[g.turn]),[{s:'♠',r:14}])
     for(let j=0;j<size;j++){
       const i=(g.dealer+1+j)%size
       assert.equal(g.players[i].hand.length,Math.floor(52/size)+Number(j<52%size))
       totals[i]+=g.players[i].hand.length
     }
   }
   assert.deepEqual(totals,Array(size).fill(52))
 }
})
test('responsive rows fit the table and keep visible tap targets',()=>{
 const src=require('node:fs').readFileSync('index.html','utf8')
 const {layout,ordered}=new Function(src.slice(src.indexOf('const suitOrder'),src.indexOf('function drawHand'))+';return {layout,ordered}')()
 for(const w of [300,320,366,390,640,710,1024,1160]){
   for(let n=1;n<=52;n++){
     const {lengths,cw,step}=layout(n,w)
     assert.equal(lengths.reduce((a,b)=>a+b),n)
     assert.ok(Math.max(...lengths)-Math.min(...lengths)<=1)
     assert.ok(cw+(lengths[0]-1)*step<=w)
     assert.ok(step>=29)
   }
 }
 const hand=[{s:'♥',r:9},{s:'♠',r:5},{s:'♠',r:14}]
 assert.deepEqual(ordered(hand,'suit').map(c=>c.r),[5,14,9])
 assert.deepEqual(ordered(hand,'high').map(c=>c.r),[14,5,9])
 assert.deepEqual(ordered(hand,'rank').map(c=>c.r),[14,9,5])
 assert.deepEqual(ordered(hand,'dealt').map(c=>c.r),[9,5,14])
})
test('all table sizes put the viewer below unique opponent positions',()=>{
 const src=require('node:fs').readFileSync('index.html','utf8')
 const {positionSeat,fanAngles}=new Function(src.slice(src.indexOf('const seatMap'),src.indexOf('let soundContext'))+';return {positionSeat,fanAngles}')()
 for(let size=3;size<=6;size++){
   for(let me=0;me<size;me++){
     const seats=new Set()
     for(let i=0;i<size;i++){
       const seat={style:{},className:''}
       positionSeat(seat,{},i,{phase:'playing',players:Array(size),me})
       assert.equal(seat.className.includes('self'),i===me)
       if(i===me)assert.match(seat.style.cssText,/--x:50%;--y:91%/)
       seats.add(seat.style.cssText.split('--tone')[0])
     }
     assert.equal(seats.size,size)
   }
 }
 for(let n=1;n<=52;n++){
   const a=fanAngles(0,n,40),b=fanAngles(n-1,n,40)
   assert.ok(a.angle+b.angle===0&&a.rise===b.rise&&b.angle<=6)
 }
})
test('completed tricks clear without another move and cannot erase a new lead',()=>{
 const src=require('node:fs').readFileSync('index.html','utf8')
 const script=src.slice(src.indexOf('function newFinish'),src.indexOf('function faceArt'))
 let called,delay
 const nodes={trick:{replaceChildren(){this.empty=true}},caption:{}}
 const s={code:'TABLE',phase:'playing',round:1,trick:[],last:[{i:1}],pileCount:4}
 const prev={...s,last:[],trick:[{i:0}]}
 const ui=new Function('state','$','setTimeout','clearTimeout',script+';return {scheduleClear,visibleTrick}')(s,k=>nodes[k],(fn,ms)=>{called=fn;delay=ms},()=>{})
 assert.deepEqual(ui.visibleTrick(s,prev),s.last)
 ui.scheduleClear(s,prev)
 assert.ok(delay>0&&delay<700)
 called()
 assert.ok(nodes.trick.empty)
 assert.equal(nodes.caption.textContent,'Pile 4')
 assert.deepEqual(ui.visibleTrick(s,s),[])
 assert.deepEqual(ui.visibleTrick(s,undefined),[])
 nodes.trick.empty=false
 s.trick=[{i:2}]
 called()
 assert.equal(nodes.trick.empty,false)
 assert.deepEqual(ui.visibleTrick(s,prev),s.trick)
})
test('every numeric card displays the correct number of suit marks',()=>{
 const src=require('node:fs').readFileSync('index.html','utf8')
 const make=new Function('el',src.slice(src.indexOf('function faceArt'),src.indexOf('function collectCards'))+';return faceArt')((tag,text)=>({text,style:{},children:[],append(x){this.children.push(x)}}))
 for(const s of ['♠','♥','♣','♦'])for(let r=2;r<=10;r++){
   const face=make({s,r})
   assert.equal(face.children.length,r)
   assert.ok(face.children.every(x=>x.text===s))
 }
})
test('roasts fire only for fresh pickups and choose suitable voice scripts',()=>{
 const src=require('node:fs').readFileSync('index.html','utf8')
 const calls=[]
 const code=src.slice(src.indexOf('const jokes='),src.indexOf('function silenceRoast'))+
 src.slice(src.indexOf('function reactionFor'),src.indexOf('if(typeof window',src.indexOf('function reactionFor')))+
 src.slice(src.indexOf('function newFinish'),src.indexOf('function visibleTrick'))
 const {reactionFor,voiceLine,jokes}=new Function('showRoast',code+';return {reactionFor,voiceLine,jokes}')((...args)=>calls.push(args))
 const prev={round:1,phase:'playing',last:[]}
 const s={...prev,last:[{i:0,c:{s:'♥',r:7}},{i:1,c:{s:'♦',r:3}}],players:[{name:'Host'},{name:'Guest'}],pickup:null}
 reactionFor(s,prev)
 s.pickup=0
 reactionFor(s,s)
 reactionFor(s,undefined)
 assert.equal(calls.length,0)
 reactionFor(s,prev)
 assert.equal(calls.length,1)
 assert.equal(calls[0][1],'Host')
 for(const line of jokes){
   assert.equal(voiceLine(line,[{lang:'en-US'},{lang:'hi-IN'},{lang:'pa-IN'}]).text,line[3])
   assert.equal(voiceLine(line,[{lang:'hi_IN'}]).text,line[4])
   assert.equal(voiceLine(line,[]).text,line[2])
 }
})
test('local meme clips rotate one per thulla and fall back when empty',()=>{
 const src=require('node:fs').readFileSync('index.html','utf8')
 const bank=new Function(src.slice(src.indexOf('let recordings='),src.indexOf('function useRecording'))+';return {recordings,nextRecording}')()
 assert.equal(bank.nextRecording(),null)
 bank.recordings.push('one','two','three')
 assert.deepEqual(Array.from({length:5},()=>bank.nextRecording()),['one','two','three','one','two'])
 bank.recordings.length=0
 assert.equal(bank.nextRecording(),null)
})
test('CID reactions are opt-in and loop through three separate Shorts',()=>{
 const src=require('node:fs').readFileSync('index.html','utf8')
 const api=new Function(src.slice(src.indexOf('const cidClips'),src.indexOf('function stopCID'))+';return {nextCID,cidOn}')()
 assert.equal(api.cidOn,false)
 const seq=Array.from({length:4},api.nextCID)
 assert.equal(new Set(seq).size,3)
 assert.equal(seq[0],seq[3])
 assert.ok(seq.every(id=>/^[A-Za-z0-9_-]{11}$/.test(id)))
})
