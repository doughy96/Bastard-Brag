// Tidebreak combination + balance test.
// Plays many all-bot games of the one game mode (sea map, Chieftains, every Trails & Raiders
// module, 5 seats, fixed beginner setup), checks rule invariants after every move, and prints
// balance stats. RULES / MODS env vars are kept for old reports but the game now ignores them.
//
//   node tests/combos.js [gamesPerCombo=20] [report.md]
//
// Needs Playwright with Chromium (require('playwright')). Runs island.html from this repo
// offline, so the PeerJS connection errors in the console are expected and ignored.
const {chromium}=require('playwright');
const path=require('path'),fs=require('fs');
const N=+(process.argv[2]||20),OUT=process.argv[3]||null;
const BOARDS=(process.env.BOARDS||"voyages").split(","),RULES=(process.env.RULES||"1").split(",").map(x=>x==="1"),PLAYERS=(process.env.PLAYERS||"5").split(",").map(Number);
const MODSETS=(process.env.MODS||"all").split(",");

(async()=>{
  const b=await chromium.launch();const p=await b.newPage();
  const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto('file://'+path.resolve(__dirname,'..','island.html'));await p.waitForTimeout(400);
  await p.fill('#nm','Tester');await p.fill('#pin','1234');await p.click('#host');await p.waitForTimeout(300);
  await p.evaluate(()=>{const t=window.__tb;t.act('remove',{target:t.me.pid});t.stopBots()});
  const results=[];
  for(const board of BOARDS)for(const chiefs of RULES)for(const np of PLAYERS)for(const ms of MODSETS){
    const r=await p.evaluate(({board,chiefs,np,N,ms})=>{
      const t=window.__tb,H=t.H;
      const set=g=>{H.game=g};
      // lobby: exactly np bots
      let g=window.__lob||(window.__lob=H.game);
      g={...g,players:[]};
      for(let i=1;i<=np;i++)g=t.reduce(g,{type:'join',pid:'bot-'+i,name:'Bot '+i});
      g=t.reduce(g,{type:'settings',pid:g.host,board,chiefs});
      for(const k of ms==='all'?t.MODS:ms==='none'?[]:ms.split('+'))g=t.reduce(g,{type:'settings',pid:g.host,mod:k,on:true});set(g);const LOBBY=g;
      const target=g.settings.target;
      const out={games:0,fails:[],seatWins:Array(np).fill(0),turns:[],steps:[],src:{},cards:{},winCards:{},attacks:0,lodgesLost:0,heroes:0,halls:0,sevens:0,ext:{}};
      const add=(o,k,n=1)=>{o[k]=(o[k]||0)+n};
      for(let gi=0;gi<N;gi++){
        let g=t.reduce(LOBBY,{type:'start',pid:LOBBY.host});
        if(!g){out.fails.push('start refused');break}set(g);
        let steps=0,refused=0,bad=null;const played={};
        const check=g=>{
          t.useMap(g.map);const{V}=t.geo;
          for(const p of g.order){const h=g.hands[p];for(const k in h)if(h[k]<0||!Number.isInteger(h[k]))return'negative or broken hand '+p+' '+k;
            const c=t.count(g,p);if(c.lodge>t.LIMIT.lodge||c.hut+c.lodge>t.LIMIT.hut+t.LIMIT.lodge||c.bridge>t.LIMIT.bridge||c.ship>t.LIMIT.ship)return'piece limit '+p+' '+JSON.stringify(c);
            if(g.chiefs){for(const lv of[1,2,3])if(t.guardsOf(g,p).filter(v=>g.guards[v].lv===lv).length>2)return'guardian limit';if(t.wallsOf(g,p)>3)return'palisade limit';
              for(const tr of t.TRACKS)if(g.lv[p][tr]<0||g.lv[p][tr]>5)return'track level';if(g.totems[p].length>4&&g.step!=="cards")return"card hand over 4"}}
          for(const r of t.RES){const held=g.order.reduce((s,p)=>s+g.hands[p][r],0);if(held>19)return'bank overdrawn '+r+' '+held}
          for(const k in g.huts){for(const u of V[k].adj)if(g.huts[u])return'huts adjacent '+k+'/'+u;if(g.guards&&g.guards[k])return'guardian on a hut'}
          if(g.chiefs&&(g.kraken<0||g.kraken>=7))return'kraken track '+g.kraken;
          if(g.pearls)for(const p of g.order)if(g.pearls[p].some(x=>!(x>=1&&x<=3)))return'bad pearl';
          if(g.coins)for(const p of g.order)if(!(g.coins[p]>=0))return'negative coins';
          if(g.warriors){for(const p of g.order)if(Object.values(g.warriors).filter(w=>w.p===p).length>5)return'warrior limit';for(const k in g.raid)if(g.raid[k]<0||g.raid[k]>3)return'raid count';for(const k in g.warriors)if(g.huts[k])return'warrior on a hut'}
          if(g.pil&&(g.pil.length>18||new Set(g.pil).size!==g.pil.length))return'pilgrim count';
          if(g.carts)for(const p of g.order){const c=g.carts[p];if(c&&(c.spd<3||c.spd>6))return'cart speed'}
          return null};
        while(g.phase!=='over'&&steps<8000){
          steps++;const j=t.botJob(g);let a=null,pid=null;
          if(j){pid=j.pid;try{a=j.go()}catch(e){bad='bot crash: '+e.message;break}if(!a&&g.offer&&g.offer.from===pid)a={type:'cancel'}}
          if(!a){refused++;if(refused>60){bad='stuck at '+g.phase+'/'+g.step;break}
            if(g.offer){const o=g.offer;const nx=t.reduce(g,{type:'cancel',pid:o.from});if(nx){g=nx;set(g)}}continue}
          let nx=null;try{nx=t.reduce(g,{...a,pid})}catch(e){bad='reduce crash: '+e.message+' on '+JSON.stringify(a);break}
          if(!nx){refused++;if(refused>60){bad='bot move refused repeatedly: '+JSON.stringify(a)+' at '+g.step;break}
            const e=t.reduce(g,{type:'end',pid})||(g.step==='roll'?t.reduce(g,{type:'roll',pid}):null);if(e){g=e;set(g)}continue}
          refused=0;
          if(a.type==='play'){add(played,pid+'|'+a.k);add(out.cards,a.k)}
          if(a.type==='pillage')out.lodgesLost++;
          if(['pearl','coinbuy','fight','warrior','cart','passblack','vote','trail','cartup'].includes(a.type))add(out.ext,a.type+(a.type==='pearl'?':'+a.use:''));
          if(a.type==='roll'&&nx.dice&&nx.dice[0]+nx.dice[1]===7)out.sevens++;
          if(g.chiefs){const lb=Object.values(g.huts).filter(h=>h.l).length,la=Object.values(nx.huts).filter(h=>h.l).length;
            if(nx.kraken===0&&g.kraken===6&&a.type==='roll'){out.attacks++;if(la<lb)out.lodgesLost+=lb-la}}
          g=nx;set(g);const why=check(g);if(why){bad=why;break}
        }
        if(!bad&&g.phase!=='over')bad='no winner after '+steps+' moves (turn '+g.turnNo+', step '+g.step+', log: '+g.log.slice(0,3).join(' / ')+')';
        if(!bad){const w=g.winner,v=t.vp(g,w,true);if(v<target)bad='winner below target: '+v;
          for(const p of g.order)if(p!==w&&t.vp(g,p,true)>=target+5)bad=bad||'another player far past target ('+t.vp(g,p,true)+' vs '+target+', winner '+v+', last: '+g.log.slice(0,6).join(' / ')+')';}
        if(bad){out.fails.push(bad);continue}
        out.games++;const w=g.winner,seat=g.order.indexOf(w);out.seatWins[seat]++;out.turns.push(Math.ceil(g.turnNo/g.order.length));out.steps.push(steps);
        const c=t.count(g,w);add(out.src,'huts',c.hut);add(out.src,'lodges',2*c.lodge);if(g.longest===w)add(out.src,'causeway',2);if(g.lord===w)add(out.src,'storm lord',2);
        add(out.src,'idols',(g.totems[w]||[]).filter(x=>x.k==='idol').length);add(out.src,'islands',2*((g.isles||{})[w]||[]).length);
        if(g.chiefs){const hs=t.TRACKS.filter(tr=>g.hall[tr]&&g.hall[tr].p===w).length;add(out.src,'great halls',2*hs);add(out.src,'reef hero',(g.hero||{})[w]||0);add(out.src,'point cards',(g.vpc||{})[w]||0);
          out.heroes+=Object.values(g.hero||{}).reduce((a,b)=>a+b,0);out.halls+=Object.keys(g.hall||{}).length}
        if(g.mods){add(out.ext,'twVP of winner',t.twVP(g,w));add(out.ext,'pilgrims placed',(g.pil||[]).length);add(out.ext,'deliveries',Object.values(g.deliv||{}).reduce((a,b)=>a+b,0));add(out.ext,'captives',Object.values(g.captives||{}).reduce((a,b)=>a+b,0));add(out.ext,'raiders left ashore',Object.values(g.raid||{}).reduce((a,b)=>a+b,0));if(g.harbour===w)add(out.ext,'winner is Harbour chief');if(g.black===w)add(out.ext,'winner holds black pearl')}
        for(const k in played){const[p,card]=k.split('|');if(p===w)add(out.winCards,card,played[k])}
      }
      return out;
    },{board,chiefs,np,N,ms});
    results.push({board,chiefs,np,ms,...r});
    process.stdout.write(`${board.padEnd(8)} ${chiefs?'chieftains':'classic   '} ${np}p ${ms.padEnd(8)}  ${r.games}/${N} ok${r.fails.length?'  FAIL: '+[...new Set(r.fails)].slice(0,3).join(' | '):''}\n`);
  }
  await b.close();

  // ---------- report ----------
  const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
  const L=[];const flags=[];
  L.push(`# Tidebreak combination and balance report`,'',`${N} all-bot games per combination. Seat 1 moves first.`,'');
  L.push('| Board | Rules | Players | Modules | Passed | Rounds (avg) | Win share by seat | Failures |','|---|---|---|---|---|---|---|---|');
  for(const r of results){const share=r.seatWins.map(x=>r.games?Math.round(100*x/r.games)+'%':'-').join(' / ');
    L.push(`| ${r.board} | ${r.chiefs?'Chieftains':'Classic'} | ${r.np} | ${r.ms} | ${r.games}/${N} | ${avg(r.turns).toFixed(1)} | ${share} | ${[...new Set(r.fails)].join('; ')||'none'} |`);
    if(r.games>=10){const fair=1/r.np;r.seatWins.forEach((x,i)=>{const sh=x/r.games;if(sh>fair*1.6&&sh-fair>0.15)flags.push(`${r.board}/${r.chiefs?'Chieftains':'Classic'}/${r.np}p/${r.ms}: seat ${i+1} wins ${Math.round(sh*100)}% (fair share ${Math.round(fair*100)}%)`)})}}
  L.push('','## Where the winner\'s points came from (average per win)','','| Board | Rules | Players | Modules | Sources |','|---|---|---|---|---|');
  for(const r of results)if(r.games)L.push(`| ${r.board} | ${r.chiefs?'Chieftains':'Classic'} | ${r.np} | ${r.ms} | ${Object.entries(r.src).filter(([,v])=>v).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k} ${(v/r.games).toFixed(1)}`).join(', ')} |`);
  L.push('','## Cards played (all games) and by the eventual winner','');
  for(const ch of[false,true]){const tot={},win={};let games=0;for(const r of results)if(r.chiefs===ch){games+=r.games;for(const k in r.cards)tot[k]=(tot[k]||0)+r.cards[k];for(const k in r.winCards)win[k]=(win[k]||0)+r.winCards[k]}
    L.push(`**${ch?'Chieftains':'Classic'}** (${games} games): `+Object.keys(tot).sort((a,b)=>tot[b]-tot[a]).map(k=>`${k} ${tot[k]} (winner ${win[k]||0})`).join(', '),'')}
  const ck=results.filter(r=>r.chiefs);const at=ck.reduce((a,r)=>a+r.attacks,0),lost=ck.reduce((a,r)=>a+r.lodgesLost,0),gm=ck.reduce((a,r)=>a+r.games,0);
  L.push(`Chieftains: ${at} kraken attacks in ${gm} games (${(at/Math.max(1,gm)).toFixed(1)} a game), ${lost} lodges smashed, ${ck.reduce((a,r)=>a+r.heroes,0)} Reef hero points, ${ck.reduce((a,r)=>a+r.halls,0)} Great halls raised.`,'');
  L.push('## Trails & Raiders activity (average per game)','','| Rules | Modules | Activity |','|---|---|---|');
  for(const r of results)if(r.games&&Object.keys(r.ext).length)L.push(`| ${r.chiefs?'Chieftains':'Classic'} | ${r.ms} | ${Object.entries(r.ext).sort((a,b)=>a[0]<b[0]?-1:1).map(([k,v])=>`${k} ${(v/r.games).toFixed(1)}`).join(', ')} |`);
  L.push('');
  L.push('## Flags','',flags.length?flags.map(f=>'- '+f).join('\n'):'- No seat wins much more than its fair share.','');
  const failing=results.filter(r=>r.fails.length);L.push(failing.length?`**${failing.length} combinations had failures.**`:'**All combinations passed every check.**');
  if(errs.length)L.push('','Page errors: '+[...new Set(errs)].slice(0,5).join(' | '));
  const md=L.join('\n');console.log('\n'+md);if(OUT)fs.writeFileSync(OUT,md);
  process.exit(failing.length||errs.length?1:0);
})();
