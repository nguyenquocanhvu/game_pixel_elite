/* Pixel World — Autonomous Player-Bots & Party Companion Module (js/bot.js)
   Uses the directional _a (left) / _b (right) player sprite sheets cleanly without horizontal flip distortion. */
(function(){
'use strict';
const PW=window.PW=window.PW||{};

const NAME_PREFIXES=[
  'Kael','Lyra','Rowan','Talia','Bram','Sora','Milo','Pippa','Orion','Wren',
  'Cedric','Nova','Finn','Iris','Jasper','Hazel','Leo','Mira','Theo','Freya',
  'Ash','Nora','Jude','Cora','Finnick','Sylvi','Drake','Anya','Corin','Vesper'
];
const NAME_SUFFIXES=[
  '','','','_Fox','Mist','Leaf','Vale','Wood','Brook','Stone',
  'Star','Wind','Oak','fin','walker','7','99','_GG','Craft','Light'
];

const SHIRT_ACCENTS=[
  {name:'Blue',main:'#3b6fc4',dark:'#27478a',badge:'#60a5fa'},
  {name:'Green',main:'#468c3c',dark:'#2f6b35',badge:'#4ade80'},
  {name:'Crimson',main:'#c2413b',dark:'#882924',badge:'#f87171'},
  {name:'Amber',main:'#c4832b',dark:'#8a5617',badge:'#fbbf24'},
  {name:'Teal',main:'#2b8a8a',dark:'#1b5c5c',badge:'#2dd4bf'},
  {name:'Violet',main:'#7c4dff',dark:'#512da8',badge:'#c084fc'}
];

const BOT_COUNT=6;

function seededRng(seed){
  let a=seed>>>0;
  return()=>{
    a=(a+0x6D2B79F5)|0;
    let t=a;
    t=Math.imul(t^(t>>>15),t|1);
    t^=t+Math.imul(t^(t>>>7),t|61);
    return((t^(t>>>14))>>>0)/4294967296;
  };
}

class BotManager{
  constructor(){
    this.bots=[];
    this.seedCounter=9001;
    this.companionId=null;
  }

  getCompanion(){
    if(this.companionId===null)return null;
    return this.bots.find(b=>b.id===this.companionId)||null;
  }

  inviteCompanion(id){
    const bot=this.bots.find(b=>b.id===id);
    if(!bot)return false;
    this.companionId=id;
    bot.waypoints=[];
    bot.state='FOLLOW';
    bot.status='Party Companion';
    this.say(bot,'Joined your party! Lead the way!',3.0);
    return true;
  }

  dismissCompanion(){
    const bot=this.getCompanion();
    if(bot){
      this.say(bot,'Heading back to explore solo!',2.5);
      bot.state='THINK';
      bot.stateTimer=0.5;
    }
    this.companionId=null;
  }

  generateUniqueName(rng,taken){
    for(let attempt=0;attempt<60;attempt++){
      const p=NAME_PREFIXES[Math.floor(rng()*NAME_PREFIXES.length)];
      const s=NAME_SUFFIXES[Math.floor(rng()*NAME_SUFFIXES.length)];
      const candidate=(p+s).slice(0,14);
      if(!taken.has(candidate.toLowerCase())){
        taken.add(candidate.toLowerCase());
        return candidate;
      }
    }
    const fallback='Traveler_'+(taken.size+1);
    taken.add(fallback.toLowerCase());
    return fallback;
  }

  reset(playerName){
    const api=PW.worldApi;
    if(!api)return;
    this.companionId=null;
    const rng=seededRng(this.seedCounter++);
    const taken=new Set();
    if(playerName)taken.add(String(playerName).trim().toLowerCase());

    const spawnSpots=[
      {x:66.6,y:71.6,lake:'west'},
      {x:73.4,y:71.6,lake:'east'},
      {x:67.2,y:66.0,lake:'west'},
      {x:73.2,y:67.4,lake:'east'},
      {x:64.6,y:70.0,lake:'west'},
      {x:75.2,y:70.0,lake:'east'}
    ];

    this.bots=[];
    for(let i=0;i<BOT_COUNT;i++){
      const spot=spawnSpots[i%spawnSpots.length];
      const name=this.generateUniqueName(rng,taken);
      const shirtIdx=i%SHIRT_ACCENTS.length;
      const startStage=i%3;
      this.bots.push({
        id:i,
        name,
        shirt:SHIRT_ACCENTS[shirtIdx],
        x:spot.x,
        y:spot.y,
        face:'down',
        sideDir:'right',
        walk:0,
        wphase:rng()*4,
        animId:'player_walk_down',
        animT0:0,
        preferredLake:spot.lake,
        questStage:startStage,
        inv:{wood:startStage>=2?3:0,stone:2,berries:startStage>=2?2:0,crystal:0,fish:0},
        tools:{axe:startStage>=2,pick:startStage>=2,rod:startStage>=4},
        state:'THINK',
        stateTimer:0.3+rng()*1.2,
        actionDur:1.5,
        actionKind:null,
        targetObj:null,
        waypoints:[],
        bubble:'',
        bubbleTimer:0,
        status:'Idle',
        stuckTimer:0,
        lastX:spot.x,
        lastY:spot.y,
        fishState:'NONE',
        fishTimer:0,
        fishTarget:null,
        rng
      });
    }
  }

  say(bot,text,dur=2.6){
    bot.bubble=text;
    bot.bubbleTimer=dur;
  }

  planRoute(bot,tx,ty){
    const pts=[];
    let cx=bot.x,cy=bot.y;

    // East Brook bridge on the East-West road (x 97.6 <-> 106.4 at y=70)
    if((cx<97.6&&tx>106.4)||(cx>106.4&&tx<97.6)){
      if(cx<97.6){pts.push({x:97.4,y:70.0},{x:106.6,y:70.0});cx=106.6;cy=70.0;}
      else{pts.push({x:106.6,y:70.0},{x:97.4,y:70.0});cx=97.4;cy=70.0;}
    }
    // South Main Bridge over the Crystal River (x=70, y 98.4 <-> 105.6)
    if((cy<98.4&&ty>105.6)||(cy>105.6&&ty<98.4)){
      if(cy<98.4){pts.push({x:70.0,y:98.2},{x:70.0,y:105.8});cx=70.0;cy=105.8;}
      else{pts.push({x:70.0,y:105.8},{x:70.0,y:98.2});cx=70.0;cy=98.2;}
    }
    // West River Bridge (x=44, y 96.3 <-> 102.7)
    if((cy<96.3&&ty>102.7)||(cy>102.7&&ty<96.3)){
      if(cy<96.3){pts.push({x:44.0,y:96.1},{x:44.0,y:102.9});cx=44.0;cy=102.9;}
      else{pts.push({x:44.0,y:102.9},{x:44.0,y:96.1});cx=44.0;cy=96.1;}
    }
    // East River Bridge (x=110, y 99.5 <-> 106.3)
    if((cy<99.5&&ty>106.3)||(cy>106.3&&ty<99.5)){
      if(cy<99.5){pts.push({x:110.0,y:99.3},{x:110.0,y:106.5});cx=110.0;cy=106.5;}
      else{pts.push({x:110.0,y:106.5},{x:110.0,y:99.3});cx=110.0;cy=99.3;}
    }

    pts.push({x:tx,y:ty});
    bot.waypoints=pts;
  }

  findNearestResource(bot,kind){
    const api=PW.worldApi;
    if(!api||!api.resources)return null;
    let best=null,bestD=Infinity;
    for(const r of api.resources){
      if(r.kind!==kind||r.charges<=0)continue;
      const d=Math.hypot(r.x-bot.x,r.y-bot.y);
      if(d<bestD){bestD=d;best=r;}
    }
    return best;
  }

  pickNextObjective(bot){
    const api=PW.worldApi;
    if(!api)return;

    if(bot.questStage===0){
      bot.status='Seeking Elder Moss';
      bot.targetObj=api.npc;
      this.planRoute(bot,api.npc.x+1.3,api.npc.y+0.8);
      bot.state='MOVE';
      return;
    }

    if(bot.questStage===1){
      if(bot.inv.wood<3){
        const tree=this.findNearestResource(bot,'tree');
        if(tree){
          bot.status='Chopping Oak';
          bot.targetObj=tree;
          this.planRoute(bot,tree.x,tree.y+1.1);
          bot.state='MOVE';
          return;
        }
      }
      if(bot.inv.berries<2){
        const bush=this.findNearestResource(bot,'bush');
        if(bush){
          bot.status='Picking Berries';
          bot.targetObj=bush;
          this.planRoute(bot,bush.x,bush.y+1.0);
          bot.state='MOVE';
          return;
        }
      }
      bot.status='Turning in Quest';
      bot.targetObj=api.npc;
      this.planRoute(bot,api.npc.x+1.3,api.npc.y+0.8);
      bot.state='MOVE';
      return;
    }

    if(bot.questStage===2){
      if(bot.inv.crystal<2){
        const cry=this.findNearestResource(bot,'crystal');
        if(cry){
          bot.status='Mining Crystal';
          bot.targetObj=cry;
          this.planRoute(bot,cry.x,cry.y+1.1);
          bot.state='MOVE';
          return;
        }
      }
      bot.status='To Northern Shrine';
      bot.targetObj={kind:'shrine',x:70,y:20};
      this.planRoute(bot,70+(bot.id%2===0?-1.5:1.5),21.4);
      bot.state='MOVE';
      return;
    }

    if(bot.questStage===3){
      bot.status='Reporting to Elder';
      bot.targetObj=api.npc;
      this.planRoute(bot,api.npc.x-1.2,api.npc.y+1.0);
      bot.state='MOVE';
      return;
    }

    const doFish=bot.questStage===4||bot.rng()<0.55;
    if(doFish){
      const spots=bot.preferredLake==='west'
        ?[{x:32.5,y:75.5,wx:32.5,wy:78.8,face:'down'},{x:32.5,y:76.5,wx:32.5,wy:78.8,face:'down'}]
        :[{x:105.5,y:50.5,wx:108.4,wy:50.5,face:'right'},{x:106.5,y:50.5,wx:108.4,wy:50.5,face:'right'}];
      const sp=spots[bot.id%spots.length];
      bot.status='Lake Fishing';
      bot.targetObj={kind:'fish_spot',wx:sp.wx,wy:sp.wy,face:sp.face};
      this.planRoute(bot,sp.x,sp.y);
      bot.state='MOVE';
      return;
    }

    const kinds=['tree','rock','bush'];
    const k=kinds[Math.floor(bot.rng()*kinds.length)];
    const res=this.findNearestResource(bot,k);
    if(res){
      bot.status=k==='tree'?'Gathering Wood':k==='rock'?'Mining Stone':'Foraging Berries';
      bot.targetObj=res;
      this.planRoute(bot,res.x,res.y+1.1);
      bot.state='MOVE';
    }else{
      bot.state='THINK';
      bot.stateTimer=1.5;
    }
  }

  onArrive(bot){
    const api=PW.worldApi;
    const t=bot.targetObj;
    bot.walk=0;

    if(!t){bot.state='THINK';bot.stateTimer=0.8;return;}

    if(t===api.npc){
      bot.face='up';
      bot.state='CHAT';
      bot.stateTimer=2.0;
      if(bot.questStage===0){
        bot.questStage=1;
        this.say(bot,'Got my quest from Elder Moss!');
      }else if(bot.questStage===1&&bot.inv.wood>=3&&bot.inv.berries>=2){
        bot.inv.wood-=3;bot.inv.berries-=2;
        bot.tools.axe=true;bot.tools.pick=true;
        bot.questStage=2;
        this.say(bot,'Tools crafted! Off to Crystal Bank!');
      }else if(bot.questStage===3){
        bot.tools.rod=true;
        bot.questStage=4;
        this.say(bot,'Shrine blessed! Time to fish!');
      }else{
        this.say(bot,'Greetings, Elder Moss!');
      }
      return;
    }

    if(t.kind==='shrine'){
      bot.face='up';
      bot.state='CHAT';
      bot.stateTimer=2.2;
      if(bot.inv.crystal>=2)bot.inv.crystal-=2;
      bot.questStage=3;
      api.fx.push({x:70,y:20.2,t:0,big:true});
      this.say(bot,'Offered crystals at the Shrine!');
      return;
    }

    if(t.kind==='fish_spot'){
      bot.face=t.face||'right';
      bot.sideDir=bot.face==='left'?'left':'right';
      bot.state='FISHING';
      bot.fishState='CAST';
      bot.fishTimer=2.5+bot.rng()*2.5;
      bot.fishTarget={x:t.wx,y:t.wy};
      bot.status='Fishing…';
      this.say(bot,'Casting line…',1.6);
      return;
    }

    if(t.charges>0){
      bot.state='ACTION';
      bot.actionKind=t.kind;
      bot.stateTimer=0;
      bot.actionDur=t.kind==='tree'?1.4:t.kind==='rock'?1.8:t.kind==='crystal'?2.2:1.0;
      const dx=((t.x-t.y)-(bot.x-bot.y))*32;
      bot.face=dx<0?'left':'right';
      bot.sideDir=bot.face;
    }else{
      bot.state='THINK';
      bot.stateTimer=0.6;
    }
  }

  update(dt){
    const api=PW.worldApi;
    if(!api)return;
    const pl=api.getPlayer();
    const inDungeon=PW.dungeon&&PW.dungeon.active;

    for(const bot of this.bots){
      if(bot.bubbleTimer>0){
        bot.bubbleTimer=Math.max(0,bot.bubbleTimer-dt);
        if(bot.bubbleTimer===0)bot.bubble='';
      }

      if(bot.id===this.companionId&&pl){
        bot.status=inDungeon?'Dungeon Ally':'Party Companion';
        bot.atkCd=Math.max(0,(bot.atkCd||0)-dt);

        if(inDungeon&&PW.dungeon.DungeonEnemy){
          const enemy=PW.dungeon.DungeonEnemy.findNearestEnemy(bot.x,bot.y,3.2);
          if(enemy){
            const d=Math.hypot(enemy.x-bot.x,enemy.y-bot.y);
            if(d>1.0){
              const sp=3.1*dt,nx=bot.x+((enemy.x-bot.x)/d)*sp,ny=bot.y+((enemy.y-bot.y)/d)*sp;
              if(!PW.dungeon.DungeonManager.blockedAt(nx,ny)){bot.x=nx;bot.y=ny;bot.walk+=dt;bot.wphase+=dt;}
            }else if(bot.atkCd<=0){
              bot.atkCd=1.1;
              PW.dungeon.DungeonEnemy.damageEnemy(enemy,14,bot.x,bot.y);
              this.say(bot,'Take that!',1.1);
            }
            continue;
          }
        }

        const dx=pl.x-bot.x,dy=pl.y-bot.y,dist=Math.hypot(dx,dy);
        if(dist>12){
          bot.x=pl.x;bot.y=pl.y;bot.walk=0;
        }else if(dist>1.6){
          const sp=3.35*dt;
          let nx=bot.x+(dx/dist)*sp,ny=bot.y+(dy/dist)*sp;
          const isBlocked=inDungeon?PW.dungeon.DungeonManager.blockedAt(nx,ny):api.blockedAt(nx,ny);
          if(!isBlocked){
            bot.x=nx;bot.y=ny;bot.walk+=dt;bot.wphase+=dt;
            const sx=(dx-dy),sy=(dx+dy);
            if(sx<-0.05)bot.sideDir='left';else if(sx>0.05)bot.sideDir='right';
            if(Math.abs(sy)>Math.abs(sx))bot.face=sy<0?'up':'down';
            else bot.face=sx<0?'left':'right';
          }
        }else{
          bot.walk=0;
        }
        continue;
      }

      if(inDungeon)continue;

      if(bot.state==='THINK'){
        bot.walk=0;
        bot.stateTimer-=dt;
        if(bot.stateTimer<=0)this.pickNextObjective(bot);
        continue;
      }

      if(bot.state==='CHAT'){
        bot.walk=0;
        bot.stateTimer-=dt;
        if(bot.stateTimer<=0){
          bot.state='THINK';
          bot.stateTimer=0.5+bot.rng()*0.8;
        }
        continue;
      }

      if(bot.state==='ACTION'){
        bot.walk=0;
        bot.stateTimer+=dt;
        if(bot.stateTimer>=bot.actionDur){
          const t=bot.targetObj;
          if(t&&t.charges>0){
            t.charges--;
            if(t.charges===0)t.respawn=t.kind==='tree'?30:t.kind==='rock'?40:t.kind==='crystal'?60:20;
            const itemMap={tree:'wood',rock:'stone',bush:'berries',crystal:'crystal'};
            const got=itemMap[t.kind]||'wood';
            bot.inv[got]=(bot.inv[got]||0)+1;
            api.fx.push({x:t.x,y:t.y,t:0});
            this.say(bot,`+1 ${got}`,1.6);
          }
          bot.actionKind=null;
          bot.state='THINK';
          bot.stateTimer=0.4+bot.rng()*0.6;
        }
        continue;
      }

      if(bot.state==='FISHING'){
        bot.walk=0;
        bot.fishTimer-=dt;
        if(bot.fishState==='CAST'&&bot.fishTimer<=1.0){
          bot.fishState='BITE';
          this.say(bot,'! Fish on!',1.1);
        }else if(bot.fishTimer<=0){
          const pool=api.FISH_TABLE.filter(f=>!f.monster&&f.weight>0);
          const pick=pool.length?pool[Math.floor(bot.rng()*pool.length)]:api.FISH_TABLE[0];
          bot.inv.fish=(bot.inv.fish||0)+1;
          if(bot.questStage===4&&bot.inv.fish>=3)bot.questStage=5;
          api.fx.push({x:bot.fishTarget.x,y:bot.fishTarget.y,t:0,big:pick.rarity!=='common'});
          this.say(bot,`Caught ${pick.name}!`,2.4);
          bot.fishState='NONE';
          bot.state='THINK';
          bot.stateTimer=1.2+bot.rng()*1.5;
        }
        continue;
      }

      if(bot.state==='MOVE'){
        const wp=bot.waypoints[0];
        if(!wp){this.onArrive(bot);continue;}
        const dx=wp.x-bot.x,dy=wp.y-bot.y,dist=Math.hypot(dx,dy);
        if(dist<0.38){
          bot.waypoints.shift();
          if(bot.waypoints.length===0)this.onArrive(bot);
          continue;
        }

        const speed=2.65*dt;
        let nx=bot.x+(dx/dist)*speed;
        let ny=bot.y+(dy/dist)*speed;

        if(pl&&Math.hypot(nx-pl.x,ny-pl.y)<1.05){
          nx=bot.x-(dy/dist)*speed*0.8;
          ny=bot.y+(dx/dist)*speed*0.8;
        }

        if(api.blockedAt(nx,ny)){
          if(!api.blockedAt(nx,bot.y))ny=bot.y;
          else if(!api.blockedAt(bot.x,ny))nx=bot.x;
          else{
            const px=bot.x-(dy/dist)*speed;
            const py=bot.y+(dx/dist)*speed;
            if(!api.blockedAt(px,py)){nx=px;ny=py;}
            else{nx=bot.x;ny=bot.y;}
          }
        }

        bot.x=Math.max(1.2,Math.min(api.MAP-2.2,nx));
        bot.y=Math.max(1.2,Math.min(api.MAP-2.2,ny));
        bot.walk+=dt;
        bot.wphase+=dt;

        const sx=(dx-dy),sy=(dx+dy);
        if(sx<-0.05)bot.sideDir='left';else if(sx>0.05)bot.sideDir='right';
        if(Math.abs(sy)>Math.abs(sx))bot.face=sy<0?'up':'down';
        else bot.face=sx<0?'left':'right';

        bot.stuckTimer+=dt;
        if(bot.stuckTimer>=1.2){
          if(Math.hypot(bot.x-bot.lastX,bot.y-bot.lastY)<0.22){
            bot.waypoints=[];
            bot.state='THINK';
            bot.stateTimer=0.4;
          }
          bot.lastX=bot.x;bot.lastY=bot.y;bot.stuckTimer=0;
        }
      }
    }
  }

  drawBot(ctx,bot){
    const api=PW.worldApi,SP=PW.sprites,AS=PW.assets;
    if(!api||!SP)return;
    const p=api.screenPos(bot.x,bot.y);
    const elapsed=api.elapsed;

    SP.shadow(ctx,p.x,p.y,14);

    // same sheets as the player (assets/sheets/player_*.webp); flip = "look LEFT", sprites.js mirrors faces:'left' sheets
    const isLeft=(bot.face==='left'||(bot.face!=='right'&&bot.sideDir==='left'));
    let id='player_idle_down',flip=false,vert=false,idle=false,renderScale=0.25;

    if(bot.state==='CHAT'){
      id='player_walk_down';
      flip=isLeft;
      idle=true;
    }else if(bot.state==='ACTION'){
      const map={tree:isLeft?'player_chop_left':'player_chop_right',rock:isLeft?'player_mine_left':'player_mine_right',crystal:isLeft?'player_mine_left':'player_mine_right',bush:'player_gather_berry'};
      const cand=map[bot.actionKind]||'player_gather_berry';
      id=AS&&AS.anim(cand)?cand:'player_walk_down';
      renderScale=AS&&AS.anim(id)?64/AS.anim(id).e.fw:0.25;
      flip=isLeft;
    }else if(bot.state==='FISHING'){
      id='player_fish_loop';
      renderScale=AS&&AS.anim(id)?64/AS.anim(id).e.fw:0.25;
      flip=isLeft;
    }else if(bot.walk>0){
      const dir8=bot.dir8|| (bot.face==='up'?'up':bot.face==='down'?'down':isLeft?'left':'right');
      id='player_walk_'+dir8;
      vert=true;
      renderScale=0.25;
    }else{
      const dir8=bot.dir8|| (bot.face==='up'?'up':bot.face==='down'?'down':isLeft?'left':'right');
      id='player_idle_'+dir8;
      renderScale=0.25;
    }

    if(id!==bot.animId){bot.animId=id;bot.animT0=elapsed;}
    const t=idle?0:(vert?bot.wphase:elapsed-bot.animT0);

    if(!SP.anim(ctx,id,t,p.x,p.y,{flip,scale:renderScale})){
      const cx=Math.round(p.x),b=Math.round(p.y),bob=bot.walk>0?Math.floor(elapsed*10)%2:0;
      ctx.fillStyle=bot.shirt.dark;
      ctx.fillRect(cx-4,b-13-bob,3,12);ctx.fillRect(cx+1,b-13+bob,3,12);
      ctx.fillStyle=bot.shirt.main;
      ctx.fillRect(cx-5,b-27-bob,10,13+bob);
      ctx.fillStyle='#e8b98a';
      ctx.fillRect(cx-4,b-36-bob,8,9);
    }

    if(bot.state==='FISHING'&&bot.fishTarget){
      const bp=api.screenPos(bot.fishTarget.x,bot.fishTarget.y);
      const sx=p.x+(isLeft?-11:11),sy=p.y-26;
      ctx.save();
      ctx.strokeStyle='rgba(244,241,222,0.8)';ctx.lineWidth=1.2;
      ctx.beginPath();ctx.moveTo(sx,sy);
      ctx.quadraticCurveTo((sx+bp.x)*0.5,Math.max(sy,bp.y)+5,bp.x,bp.y);
      ctx.stroke();
      ctx.fillStyle=bot.fishState==='BITE'?'#fbbf24':'#ef4444';
      ctx.beginPath();ctx.arc(bp.x,bp.y+Math.sin(elapsed*5)*1.5,3,0,Math.PI*2);ctx.fill();
      ctx.restore();
    }

    const nx=Math.round(p.x),ny=Math.round(p.y)-68;
    ctx.font='bold 9px ui-monospace,monospace';
    ctx.textAlign='center';
    ctx.lineWidth=3;
    ctx.strokeStyle='#121621';
    const label=`${bot.name} · Q${bot.questStage}`;
    ctx.strokeText(label,nx,ny);
    ctx.fillStyle=bot.shirt.badge;
    ctx.fillText(label,nx,ny);

    if(bot.bubble){
      const by=ny-13;
      const w=ctx.measureText(bot.bubble).width+10;
      ctx.fillStyle='rgba(18,22,33,0.88)';
      ctx.fillRect(nx-w/2,by-10,w,13);
      ctx.strokeStyle=bot.shirt.badge;
      ctx.lineWidth=1;
      ctx.strokeRect(nx-w/2,by-10,w,13);
      ctx.fillStyle='#f4f1de';
      ctx.fillText(bot.bubble,nx,by);
    }
    ctx.textAlign='left';
  }

  drawMinimap(mc){
    const s=(mc.canvas?mc.canvas.width:140)/140;
    for(const bot of this.bots){
      mc.fillStyle=bot.shirt.badge;
      mc.fillRect(Math.round(bot.x*s)-1,Math.round(bot.y*s)-1,3,3);
    }
  }
}

PW.bots=new BotManager();
})();