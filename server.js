const http=require('node:http'), fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const store=process.env.DATA_DIR; const file=store&&path.join(store,'rooms.json'); const rooms=new Map(); if(file){fs.mkdirSync(store,{recursive:true});if(fs.existsSync(file))for(const g of JSON.parse(fs.readFileSync(file,'utf8')))rooms.set(g.code,g)} function save(){if(file){fs.writeFileSync(file+'.tmp',JSON.stringify([...rooms.values()]));fs.renameSync(file+'.tmp',file)}} const limits=new Map(); const suits=['♠','♥','♣','♦']; const token=()=>crypto.randomBytes(16).toString('hex');
// Fisher-Yates with unbiased OS-backed random indices.
function deck(){let d=suits.flatMap(s=>Array.from({length:13},(_,i)=>({s,r:i+2})));for(let i=d.length-1;i>0;i--){let j=crypto.randomInt(i+1);[d[i],d[j]]=[d[j],d[i]]}return d}
function start(g){
 if(g.matchOver){
   g.round=0
   for(const p of g.players)p.points=0
 }
 g.matchOver=false
 g.pile=[];g.pickup=null
 g.opening=true
 for(const p of g.players)p.penalty=0
 delete g.loser;g.phase='playing';g.round=(g.round||0)+1;g.last=[];g.trick=[];g.finished=[];g.log='Ace of spades opens';
 const size=g.players.length
 g.dealer=g.dealer==null?crypto.randomInt(size):(g.dealer+1)%size
 g.dealUntil=Date.now()+2000
 const d=deck()
 g.players.forEach(p=>p.hand=[])
 d.forEach((card,index)=>g.players[(g.dealer+1+index)%size].hand.push(card))
 g.turn=g.players.findIndex(p=>p.hand.some(c=>c.s==='♠'&&c.r===14));g.first=true;g.deadline=g.dealUntil+30000;}
function legal(g,p){if(g.first)return p.hand.filter(c=>c.s==='♠'&&c.r===14);let s=g.trick[0]?.c.s;return s&&p.hand.some(c=>c.s===s)?p.hand.filter(c=>c.s===s):p.hand}
function next(g,i){for(let k=1;k<=g.players.length;k++){let n=(i+k)%g.players.length;if(g.players[n].hand.length)return n}return i}
function play(g,i,c){if(g.phase!=='playing'||g.turn!==i)throw Error('Not your turn');let p=g.players[i];let a=legal(g,p).find(x=>x.s===c.s&&x.r===c.r);if(!a)throw Error('Illegal card');let lead=g.trick[0]?.c.s;p.hand.splice(p.hand.indexOf(a),1);g.trick.push({i,c:a});g.first=false;
 const cut=lead&&a.s!==lead
 if(!p.hand.length)g.finished.push(i)
 g.deadline=Date.now()+30000
 const n=next(g,i)
 if(!cut&&!g.trick.some(t=>t.i===n)){g.turn=n;return}
 const win=g.trick.filter(t=>t.c.s===g.trick[0].c.s).reduce((x,y)=>x.c.r>y.c.r?x:y).i
 const leader=g.players[win]
 const cards=g.trick.map(t=>t.c)
 g.last=g.trick
 g.trick=[]
 g.turn=win
 g.pickup=cut&&!g.opening?win:null
 if(cut&&!g.opening){
   leader.hand.push(...cards)
   g.log=leader.name+' takes the thulla and leads'
 }else{
   g.pile.push(...cards)
   g.log='Trick to pile · '+leader.name+' leads'
   if(!leader.hand.length){
     leader.hand.push(g.pile.splice(crypto.randomInt(g.pile.length),1)[0])
     g.log=leader.name+' draws from the pile and leads'
   }
 }
 g.opening=false
 g.finished=g.finished.filter(j=>j!==win)
 if(g.finished.length===g.players.length-1)finishRound(g,win)
}
function finishRound(g,loser){
 g.phase='ended'
 g.loser=g.players[loser].name
 g.players.forEach((p,i)=>{
   p.games=(p.games||0)+1
   if(i===loser)p.losses=(p.losses||0)+1
   p.penalty=i===loser?3:Math.min(2,g.finished.indexOf(i))
   p.points=(p.points||0)+p.penalty
 })
 g.matchOver=g.players.some(p=>p.points>=6)
 g.log=g.loser+' is the bhabhi (+3)'
 if(g.matchOver){
   const min=Math.min(...g.players.map(p=>p.points))
   const winners=g.players.filter(p=>p.points===min).map(p=>p.name)
   g.log+=' · '+(winners.length>1?'Joint winners — ':'Winner — ')+winners.join(', ')+' ('+min+' pts)'
 }
}
function auto(g){let p=g.players[g.turn];let cards=legal(g,p).slice().sort((a,b)=>a.r-b.r);let c=g.trick.length?cards[0]:cards.at(-1);if(g.trick.length&&c.s!==g.trick[0].c.s)c=cards.at(-1);if(c)play(g,g.turn,c)}
function view(g,id){let i=g.players.findIndex(p=>p.id===id);if(i<0)throw Error('Unknown player');return {pickup:g.pickup??null,dealer:g.dealer,matchOver:!!g.matchOver,pileCount:g.pile?.length||0,code:g.code,round:g.round||0,phase:g.phase,public:g.public,me:i,players:g.players.map(p=>({points:p.points||0,penalty:p.penalty||0,name:p.name,count:p.hand?.length||0,bot:p.bot,games:p.games||0,losses:p.losses||0})),hand:g.players[i].hand||[],legal:g.phase==='playing'&&g.turn===i?legal(g,g.players[i]):[],turn:g.turn,trick:g.trick,last:g.last,log:g.log,deadline:g.deadline,loser:g.loser,host:i===host(g)}}
function add(g,name,bot=false){if(g.players.length>=6||g.phase!=='lobby')throw Error('Room unavailable');let p={id:token(),name:String(name||'Guest').trim().slice(0,24)||'Guest',bot,hand:[]};let base=p.name,n=2;while(g.players.some(x=>x.name===p.name))p.name=base.slice(0,20)+' '+n++;p.seen=Date.now();g.players.push(p);return p.id}
function create(pub){let code;do{code=crypto.randomBytes(3).toString('hex').toUpperCase()}while(rooms.has(code));if(rooms.size>=1000)throw Error('Server full');let g={created:Date.now(),updated:Date.now(),code,public:pub,phase:'lobby',players:[],trick:[],last:[],log:'Waiting for players'};rooms.set(code,g);return g}

function host(g){return g.players.findIndex(p=>!p.bot)}
function depart(g,i){
  const p=g.players[i]
  if(g.phase==='lobby')g.players.splice(i,1)
  else Object.assign(p,{bot:true,id:token(),name:p.name+' (bot)'})
  if(host(g)<0)rooms.delete(g.code)
}
function action(a){
  let g,id=a.id
  if(['create','match','practice'].includes(a.action)){
    if(a.action==='match')g=[...rooms.values()].find(r=>r.public&&r.phase==='lobby'&&r.players.length<6)
    g=g||create(a.action==='match')
    id=add(g,a.name)
    if(a.action==='practice'){
      for(let j=1;j<4;j++)add(g,'Bot '+j,true)
      start(g)
    }
  }else{
    g=rooms.get(String(a.code||'').toUpperCase())
    if(!g)throw Error('Room not found')
    if(a.action==='join')id=add(g,a.name)
    else{
      const i=g.players.findIndex(p=>p.id===id&&!p.bot)
      if(i<0)throw Error('Unknown player')
      g.players[i].seen=Date.now()
      if(['start','restart','bot','remove'].includes(a.action)&&i!==host(g))throw Error('Host only')
      switch(a.action){
        case 'state':return {id,...view(g,id)}
        case 'leave':depart(g,i);save();return {left:true}
        case 'remove':{
          const j=g.players.findIndex(p=>p.name===a.target)
          if(g.phase!=='lobby'||j<0||j===i)throw Error('Seat unavailable')
          depart(g,j);break
        }
        case 'bot':add(g,'Bot '+g.players.length,true);break
        case 'start':
          if(g.phase!=='lobby'||g.players.length<3)throw Error('Need 3 to 6 players')
          start(g);break
        case 'restart':
          if(g.phase!=='ended')throw Error('Finish this round first')
          start(g);break
        case 'play':play(g,i,a.card||{});break
        default:throw Error('Unknown action')
      }
    }
  }
  g.updated=Date.now()
  save()
  return {id,...view(g,id)}
}
const html=fs.readFileSync(path.join(__dirname,'index.html'))
const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Cache-Control','no-store')
  try{
    const url=new URL(req.url,'http://localhost')
    if(url.pathname==='/health')return res.end('ok')
    if(url.pathname==='/'){
      res.setHeader('Content-Type','text/html; charset=utf-8')
      return res.end(html)
    }
    if(url.pathname!=='/api'){res.statusCode=404;return res.end()}
    res.setHeader('Content-Type','application/json')
    if(req.method!=='POST'||req.headers['content-type']?.split(';')[0]!=='application/json')throw Error('JSON POST required')
    const key=(process.env.RENDER&&req.headers['x-forwarded-for']?.split(',').at(-1).trim())||req.socket.remoteAddress
    let rate=limits.get(key)
    if(!rate||Date.now()>rate.until){
      rate={n:0,creates:0,until:Date.now()+60000}
      limits.set(key,rate)
    }
    if(++rate.n>1200){res.statusCode=429;throw Error('Too many requests')}
    let b=''
    req.setEncoding('utf8')
    for await(const chunk of req){b+=chunk;if(b.length>4096)throw Error('Request too large')}
    const a=JSON.parse(b)
    if(!a||typeof a.action!=='string')throw Error('Invalid request')
    if(['match','practice','create','join'].includes(a.action)&&++rate.creates>30){
      res.statusCode=429;throw Error('Please wait a minute before joining')
    }
    res.end(JSON.stringify(action(a)))
  }catch(e){
    if(res.statusCode===200)res.statusCode=400
    res.end(JSON.stringify({error:e instanceof SyntaxError?'Invalid JSON':e.message}))
  }
})
function sweep(now){
  for(const [key,v] of limits)if(v.until<now)limits.delete(key)
  for(const g of rooms.values()){
    for(let i=g.players.length-1;i>=0;i--){
      const p=g.players[i]
      if(!p.bot&&now-(p.seen||g.updated)>120000)depart(g,i)
    }
  }
  save()
}
setInterval(()=>{
  for(const g of rooms.values())if(g.phase==='playing'&&Date.now()>=g.dealUntil&&(g.players[g.turn].bot||Date.now()>g.deadline)){
    auto(g);g.updated=Date.now();save()
  }
},1000).unref()
setInterval(()=>sweep(Date.now()),15000).unref()
if(require.main===module)server.listen(process.env.PORT||3000,'0.0.0.0')
module.exports={deck,start,legal,play,create,add,view,auto,server,action,sweep}

