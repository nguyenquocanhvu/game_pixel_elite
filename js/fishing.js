/* Pixel World — Native Atlas Fishing System & Fish Shadow Engine (js/fishing.js).
   Player rod poses are registered from measured player_character_sheet_03.webp frames in assets/atlas.js. */
(function(){
'use strict';
const PW=window.PW=window.PW||{};

const FISH_TABLE=[
  {id:'fish_minnow',name:'Silver Minnow',tier:'Common',rarity:'common',size:'small',weight:20,icon:'🐟',stamina:45,aggro:0.85},
  {id:'fish_carp',name:'River Carp',tier:'Common',rarity:'common',size:'medium',weight:18,icon:'🐠',stamina:60,aggro:1.0},
  {id:'fish_perch',name:'Golden Perch',tier:'Common',rarity:'common',size:'small',weight:12,icon:'🐡',stamina:52,aggro:0.95},
  {id:'fish_catfish',name:'Mud Catfish',tier:'Common',rarity:'common',size:'large',weight:10,icon:'🐋',stamina:78,aggro:1.15},
  {id:'fish_trout',name:'Brook Trout',tier:'Rare',rarity:'rare',size:'medium',weight:13,icon:'🦈',stamina:92,aggro:1.3},
  {id:'fish_eel',name:'Electric Eel',tier:'Rare',rarity:'rare',size:'large',weight:10,icon:'🐍',stamina:105,aggro:1.45},
  {id:'fish_koi',name:'Sunburst Koi',tier:'Rare',rarity:'rare',size:'medium',weight:7,icon:'🎏',stamina:98,aggro:1.35},
  {id:'fish_crystal',name:'Crystal Pike',tier:'Legendary',rarity:'legendary',size:'rare',weight:7,icon:'💎',stamina:130,aggro:1.65},
  {id:'fish_spirit',name:'Spirit Leviathan',tier:'Legendary',rarity:'legendary',size:'rare',weight:0,icon:'🐉',stamina:155,aggro:1.85,monster:true,anim:'animal_aquatic_01_swim'}
];

// The Spirit Leviathan can never be caught. It appears with 0.01% odds when a fish is hooked.
const LEVIATHAN_CHANCE=0.0001;
const LEVIATHAN_ANIM='animal_aquatic_01_swim';

const SHADOW_PROFILES={
  small:{len:11,wid:4.2,speed:0.75,alpha:0.34,color:'#091826',finGlow:null},
  medium:{len:16,wid:5.8,speed:0.62,alpha:0.40,color:'#07131f',finGlow:null},
  large:{len:23,wid:8.0,speed:0.48,alpha:0.46,color:'#050e17',finGlow:null},
  rare:{len:21,wid:7.2,speed:0.82,alpha:0.52,color:'#0b192c',finGlow:'rgba(56,189,248,0.65)'}
};

const CAST_TIME=1.2;
// Rod-tip anchor measured from the art, as [x,y] source pixels relative to the frame's draw anchor
// (the same anchor S.anim uses: frame pivot for sheet 03, fax/fay for the 704px cast frames of sheet 08).
// player_fish_idle / player_idle_staff: held rod pose (player_character_sheet_03.webp frame 0).
// player_fish_loop: the eight cast frames (player_character_sheet_08.webp).
const ROD_TIP_OFFSETS={
  player_fish_idle:[[249,-573]],
  player_idle_staff:[[249,-573]],
  player_fish_rod:[[249,-573]],
  player_fish_loop:[[265,-509],[-336,-567],[-59,-650],[310,-487],[319,-389],[287,-469],[166.5,-564],[254,-510]]
};

class FishShadowPool{
  constructor(){
    this.shadows=[];
    this.seeded=false;
  }

  seedWorld(){
    const api=PW.worldApi;
    if(!api||this.seeded)return;
    this.seeded=true;
    this.shadows=[];

    const zones=[
      {cx:30,cy:84,rx:9.6,ry:7.8,count:12},   // Mirror Lake (big, south-west)
      {cx:110,cy:50,rx:4.4,ry:3.4,count:6},   // Sunny Pond (north-east)
      {cx:70,cy:102,rx:26.0,ry:0.7,count:9},  // Crystal River (south)
      {cx:14,cy:116,rx:2.6,ry:2.0,count:3},   // Lily Pond (south-west woods)
      {cx:124,cy:30,rx:2.4,ry:1.8,count:3}    // Hidden Pond (north-east woods)
    ];
    const sizeOrder=['small','medium','small','large','medium','rare','small','medium'];
    let id=1;
    for(const z of zones){
      for(let i=0;i<z.count;i++){
        const ang=(i/z.count)*Math.PI*2+id*0.7;
        const rad=0.35+((id*37)%60)/100;
        const x=z.cx+Math.cos(ang)*z.rx*rad;
        const y=z.cy+Math.sin(ang)*z.ry*rad;
        if(!api.inWater(x,y))continue;
        const sizeKey=sizeOrder[(id+i)%sizeOrder.length];
        this.shadows.push({
          id:id++,
          x,y,
          homeX:z.cx,homeY:z.cy,rx:z.rx,ry:z.ry,
          size:sizeKey,
          heading:ang+Math.PI*0.5,
          turnTimer:1.5+(id%4),
          wagPhase:id*1.3
        });
      }
    }
  }

  update(dt,bobber,isWaiting){
    const api=PW.worldApi;
    if(!api)return;
    if(!this.seeded)this.seedWorld();

    for(const s of this.shadows){
      const prof=SHADOW_PROFILES[s.size]||SHADOW_PROFILES.medium;
      s.wagPhase+=dt*(5.5+prof.speed*4);
      s.turnTimer-=dt;

      if(isWaiting&&bobber&&Math.hypot(bobber.x-s.x,bobber.y-s.y)<5.2){
        const desired=Math.atan2(bobber.y-s.y,bobber.x-s.x);
        let diff=desired-s.heading;
        while(diff>Math.PI)diff-=Math.PI*2;
        while(diff<-Math.PI)diff+=Math.PI*2;
        s.heading+=diff*Math.min(1,dt*2.4);
      }else if(s.turnTimer<=0){
        s.turnTimer=1.8+Math.random()*3.2;
        s.heading+=(Math.random()-0.5)*1.8;
      }

      const nx=s.x+Math.cos(s.heading)*prof.speed*dt;
      const ny=s.y+Math.sin(s.heading)*prof.speed*dt;
      if(api.inWater(nx,ny)&&Math.hypot((nx-s.homeX)/Math.max(1,s.rx),(ny-s.homeY)/Math.max(1,s.ry))<=1.05){
        s.x=nx;
        s.y=ny;
      }else{
        s.heading+=Math.PI*0.75;
        s.turnTimer=1.2;
      }
    }
  }

  drawShadowEntity(ctx,sx,sy,heading,sizeKey,elapsed,wagPhase){
    const prof=SHADOW_PROFILES[sizeKey]||SHADOW_PROFILES.medium;
    const wag=Math.sin(wagPhase)*0.32;

    ctx.save();
    ctx.translate(Math.round(sx),Math.round(sy));
    ctx.scale(1,0.56);
    ctx.rotate(heading);

    if(prof.finGlow){
      ctx.save();
      ctx.globalAlpha=0.35+0.2*Math.sin(elapsed*5);
      ctx.fillStyle=prof.finGlow;
      ctx.beginPath();ctx.ellipse(0,0,prof.len*0.85,prof.wid*0.95,0,0,Math.PI*2);ctx.fill();
      ctx.restore();
    }

    ctx.globalAlpha=prof.alpha;
    ctx.fillStyle=prof.color;
    ctx.beginPath();
    ctx.ellipse(0,0,prof.len*0.55,prof.wid*0.5,0,0,Math.PI*2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(1,-prof.wid*0.35);ctx.lineTo(-3,-prof.wid*0.95);ctx.lineTo(-4,-prof.wid*0.35);
    ctx.moveTo(1,prof.wid*0.35);ctx.lineTo(-3,prof.wid*0.95);ctx.lineTo(-4,prof.wid*0.35);
    ctx.fill();

    ctx.save();
    ctx.translate(-prof.len*0.48,0);
    ctx.rotate(wag);
    ctx.beginPath();
    ctx.moveTo(0,0);
    ctx.lineTo(-prof.len*0.42,-prof.wid*0.62);
    ctx.lineTo(-prof.len*0.28,0);
    ctx.lineTo(-prof.len*0.42,prof.wid*0.62);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  drawAll(ctx,elapsed){
    const api=PW.worldApi;
    if(!api)return;
    for(const s of this.shadows){
      const p=api.screenPos(s.x,s.y);
      if(p.x<-80||p.x>api.W+80||p.y<-80||p.y>api.H+80)continue;
      this.drawShadowEntity(ctx,p.x,p.y,s.heading,s.size,elapsed,s.wagPhase);
    }
  }
}

class FishingSystem{
  constructor(){
    this.state='IDLE';
    this.timer=0;
    this.stateElapsed=0;
    this.bobber={x:0,y:0};
    this.previewSpot=null;
    this.ripple=0;
    this.shadows=new FishShadowPool();

    this.targetFish=null;
    this.leviathan=null;
    this.cursor=0.5;
    this.cursorVel=0.65;
    this.greenStart=0.36;
    this.greenWidth=0.28;
    this.progress=0.28;
    this.tension=0.22;
    this.fightTimer=16.0;
    this.fightMax=16.0;
    this.strugglePulse=0;
  }

  rollFish(){
    if(Math.random()<LEVIATHAN_CHANCE){
      const lev=FISH_TABLE.find(f=>f.monster);
      if(lev)return lev;
    }
    const total=FISH_TABLE.reduce((s,f)=>s+(f.monster?0:f.weight),0);
    let r=Math.random()*total;
    for(const f of FISH_TABLE){
      if(f.monster)continue;
      r-=f.weight;
      if(r<=0)return f;
    }
    return FISH_TABLE[0];
  }

  findWaterSpots(player){
    const api=PW.worldApi;
    if(!api)return[];
    const dirMap={
      up:[{dx:0,dy:-1.8},{dx:-1.2,dy:-1.8},{dx:1.2,dy:-1.8},{dx:0,dy:-2.6}],
      down:[{dx:0,dy:1.8},{dx:-1.2,dy:1.8},{dx:1.2,dy:1.8},{dx:0,dy:2.6}],
      left:[{dx:-1.8,dy:0},{dx:-1.8,dy:-1.1},{dx:-1.8,dy:1.1},{dx:-2.6,dy:0}],
      right:[{dx:1.8,dy:0},{dx:1.8,dy:-1.1},{dx:1.8,dy:1.1},{dx:2.6,dy:0}]
    };
    const list=dirMap[player.face]||dirMap.down;
    const valid=[];
    for(const o of list){
      const wx=player.x+o.dx,wy=player.y+o.dy;
      if(api.inWater(wx,wy))valid.push({x:wx,y:wy});
    }
    return valid;
  }

  getActiveSpot(player){
    const spots=this.findWaterSpots(player);
    if(spots.length===0){this.previewSpot=null;return null;}
    if(!this.previewSpot||!spots.some(s=>Math.hypot(s.x-this.previewSpot.x,s.y-this.previewSpot.y)<0.5)){
      this.previewSpot=spots[0];
    }
    return this.previewSpot;
  }

  cycleSpot(player){
    const spots=this.findWaterSpots(player);
    if(spots.length<=1)return false;
    const idx=this.previewSpot?spots.findIndex(s=>Math.hypot(s.x-this.previewSpot.x,s.y-this.previewSpot.y)<0.5):0;
    this.previewSpot=spots[(idx+1)%spots.length];
    return true;
  }

  setState(next){
    this.state=next;
    this.stateElapsed=0;
    const hud=document.getElementById('fishHud');
    const actBtn=document.getElementById('act');
    if(hud)hud.hidden=(next!=='FIGHT');
    if(actBtn){
      if(next==='BITE'){actBtn.classList.add('bite');actBtn.textContent='HOOK!';}
      else if(next==='FIGHT'){actBtn.classList.add('bite');actBtn.textContent='PULL!';}
      else{actBtn.classList.remove('bite');actBtn.textContent='ACT';}
    }
  }

  cast(player,hasRod){
    const api=PW.worldApi;
    if(!api)return false;
    const spot=this.getActiveSpot(player);
    if(!spot)return false;
    if(!hasRod){
      api.toast('Craft a Fishing Rod at the campfire first (2 Wood + 1 Stone)!',3200,true);
      api.AU.sfx('error');
      return true;
    }
    const dx=((spot.x-spot.y)-(player.x-player.y))*32;
    if(Math.abs(dx)>4){
      player.face=dx<0?'left':'right';
      player.sideDir=player.face;
    }

    this.bobber={x:spot.x,y:spot.y};
    this.ripple=0;
    this.timer=CAST_TIME;
    player.walk=0;
    this.setState('CAST');
    api.AU.sfx('rustle');
    api.toast('Casting fishing line…',1200);
    return true;
  }

  startFight(){
    const api=PW.worldApi;
    const fish=this.rollFish();
    if(fish.monster){this.startLeviathan(fish);return;}
    this.targetFish=fish;
    this.cursor=0.5;
    this.cursorVel=0.62*fish.aggro;
    this.greenWidth=Math.max(0.16,0.34-fish.aggro*0.08);
    this.greenStart=0.5-this.greenWidth*0.5;
    this.progress=0.26;
    this.tension=0.22;
    this.fightMax=16.0;
    this.fightTimer=16.0;
    this.strugglePulse=0;
    this.setState('FIGHT');
    if(api){
      api.AU.sfx('quest');
      api.toast(`Hooked [${fish.tier}] ${fish.name}! Press E / Space / Pull inside the green zone!`,2600);
    }
  }

  // Leviathan encounter: the line snaps at once, the monster rises at 2x player size,
  // bites the player for 50 HP, then sinks back into the lake. It drops no item.
  startLeviathan(fish){
    const api=PW.worldApi;
    this.targetFish=fish;
    this.leviathan={x:this.bobber.x,y:this.bobber.y,t:0,hit:false};
    this.setState('LEVIATHAN');
    if(api){
      api.AU.sfx('error');
      api.toast('SNAP! The line breaks — Spirit Leviathan rises from the lake!',2600,true);
    }
  }

  updateLeviathan(dt){
    const api=PW.worldApi,L=this.leviathan;
    if(!L)return;
    L.t+=dt;
    if(!L.hit&&L.t>=0.75){
      L.hit=true;
      if(api)api.damagePlayer(50,'Spirit Leviathan');
    }
    if(L.t>=2.4){
      this.leviathan=null;
      this.targetFish=null;
      this.setState('IDLE');
      this.timer=0;
    }
  }

  pullAction(){
    const api=PW.worldApi;
    if(this.state==='LEVIATHAN')return;
    if(this.state==='BITE'){
      this.startFight();
      return;
    }
    if(this.state==='FIGHT'){
      const inGreen=this.cursor>=this.greenStart&&this.cursor<=(this.greenStart+this.greenWidth);
      if(inGreen){
        this.progress=Math.min(1,this.progress+0.19);
        this.tension=Math.max(0.05,this.tension-0.08);
        if(api){
          api.AU.sfx('pickup');
          api.fx.push({x:this.bobber.x,y:this.bobber.y,t:0});
        }
        if(this.progress>=1){
          this.completeCatch();
        }
      }else{
        this.tension=Math.min(1,this.tension+0.24);
        this.progress=Math.max(0,this.progress-0.05);
        if(api)api.AU.sfx('error');
        if(this.tension>=1){
          this.cancel('Line snapped! Too much tension!');
        }
      }
      return;
    }
    if(this.state==='CAST'||this.state==='FISHING_IDLE'){
      this.cancel('Reeled in too early!');
    }
  }

  completeCatch(){
    const api=PW.worldApi;
    const caught=this.targetFish||this.rollFish();
    this.setState('CATCH');
    this.timer=0.65;
    if(api){
      api.addItem(caught.id,1);
      api.game.stats.fishCaught=(api.game.stats.fishCaught||0)+1;
      if(caught.rarity==='rare'||caught.rarity==='legendary'){
        api.game.stats.rareFishCaught=(api.game.stats.rareFishCaught||0)+1;
      }
      api.fx.push({x:this.bobber.x,y:this.bobber.y,t:0,big:caught.rarity!=='common'});
      api.AU.sfx(caught.rarity==='legendary'?'shrine':'pickup');
      api.toast(`Caught [${caught.tier}] ${caught.name}!`,3200);
      api.autosave();
    }
  }

  cancel(msg){
    if(this.state==='LEVIATHAN')return;   // the leviathan cutscene always plays out
    const api=PW.worldApi;
    this.targetFish=null;
    this.setState('IDLE');
    this.timer=0;
    if(msg&&api){
      api.toast(msg,2000,true);
      api.AU.sfx('error');
    }
  }

  update(dt,player){
    this.shadows.update(dt,this.bobber,this.state==='FISHING_IDLE'||this.state==='BITE');
    if(this.state==='IDLE')return;
    if(this.state==='LEVIATHAN'){this.stateElapsed+=dt;this.updateLeviathan(dt);return;}

    this.stateElapsed+=dt;
    this.timer-=dt;
    this.ripple+=dt*3.6;

    if(this.state==='CAST'&&this.timer<=0){
      this.timer=2.2+Math.random()*3.0;
      this.setState('FISHING_IDLE');
    }else if(this.state==='FISHING_IDLE'&&this.timer<=0){
      this.timer=2.2;
      this.setState('BITE');
      if(PW.worldApi)PW.worldApi.AU.sfx('quest');
    }else if(this.state==='BITE'&&this.timer<=0){
      this.cancel('The fish got away!');
    }else if(this.state==='FIGHT'){
      this.fightTimer-=dt;
      this.strugglePulse+=dt*3.2;
      const fish=this.targetFish||FISH_TABLE[0];

      this.cursor+=this.cursorVel*dt;
      if(this.cursor>=0.98){this.cursor=0.98;this.cursorVel=-Math.abs(this.cursorVel);}
      else if(this.cursor<=0.02){this.cursor=0.02;this.cursorVel=Math.abs(this.cursorVel);}

      const wave=Math.sin(this.strugglePulse)*0.12;
      this.greenStart=Math.max(0.06,Math.min(0.94-this.greenWidth,0.5-this.greenWidth*0.5+wave));

      const struggling=Math.sin(this.strugglePulse)>0.45;
      if(struggling){
        this.tension=Math.min(1,this.tension+0.11*fish.aggro*dt);
        this.progress=Math.max(0,this.progress-0.06*dt);
      }else{
        this.tension=Math.max(0.05,this.tension-0.05*dt);
      }

      this.syncFightHud();

      if(this.tension>=1){
        this.cancel('The fish broke free! Tension maxed out!');
      }else if(this.fightTimer<=0){
        this.cancel('Time ran out! The fish escaped!');
      }
    }else if(this.state==='CATCH'&&this.timer<=0){
      this.targetFish=null;
      this.setState('IDLE');
    }
  }

  syncFightHud(){
    const z=document.getElementById('fhZone');
    const c=document.getElementById('fhCursor');
    const pb=document.getElementById('fhProgBar');
    const pt=document.getElementById('fhProgTxt');
    const tb=document.getElementById('fhTensBar');
    const tt=document.getElementById('fhTensTxt');
    const tmb=document.getElementById('fhTimeBar');
    const tmt=document.getElementById('fhTimeTxt');
    const title=document.getElementById('fhTitle');

    if(title&&this.targetFish)title.textContent=`🎣 ${this.targetFish.icon} ${this.targetFish.name} [${this.targetFish.tier}]`;
    if(z){z.style.left=(this.greenStart*100)+'%';z.style.width=(this.greenWidth*100)+'%';}
    if(c)c.style.left=(this.cursor*100)+'%';
    if(pb)pb.style.width=Math.round(this.progress*100)+'%';
    if(pt)pt.textContent=Math.round(this.progress*100)+'%';
    if(tb){
      tb.style.width=Math.round(this.tension*100)+'%';
      tb.style.background=this.tension>0.75?'#ef4444':'#f59e0b';
    }
    if(tt)tt.textContent=Math.round(this.tension*100)+'%';
    const tr=Math.max(0,this.fightTimer/this.fightMax);
    if(tmb)tmb.style.width=Math.round(tr*100)+'%';
    if(tmt)tmt.textContent=Math.ceil(Math.max(0,this.fightTimer))+'s';
  }

  getAtlasAnim(player){
    if(this.state==='IDLE'||this.state==='CATCH')return null;
    const AS=PW.assets,api=PW.worldApi;
    const flip=api
      ?(api.screenPos(this.bobber.x,this.bobber.y).x<api.screenPos(player.x,player.y).x)
      :(player.sideDir==='left');

    if(this.state==='CAST'&&AS&&AS.anim('player_fish_loop')){
      return{id:'player_fish_loop',once:false,t:this.stateElapsed,fps:10,flip,scale:0.15,clock:'elapsed'};
    }
    // FISHING_IDLE, BITE, FIGHT and LEVIATHAN share the steady rod pose so the drawn line always leaves the rod tip.
    if(AS&&AS.anim('player_fish_idle')){
      return{id:'player_fish_idle',once:false,t:0,flip,scale:0.15};
    }
    return null;
  }

  getRodTipScreen(player,elapsed){
    const api=PW.worldApi,AS=PW.assets,SP=PW.sprites;
    if(!api)return{x:0,y:0};
    const pp=api.screenPos(player.x,player.y);
    const bp=api.screenPos(this.bobber.x,this.bobber.y);
    const flip=bp.x<pp.x;
    const pa=this.getAtlasAnim(player);
    const animId=pa?pa.id:'player_idle_staff';
    const animAsset=AS&&AS.anim(animId);
    const table=ROD_TIP_OFFSETS[animId]||ROD_TIP_OFFSETS.player_idle_staff;
    // Use the same frame time and fps that drawPlayer passes to S.anim.
    const t=pa?(pa.clock==='elapsed'?pa.t:(pa.once?pa.t:(player.wphase||0))):0;
    const frame=animAsset&&SP?SP.frame(animId,t,pa&&pa.fps?pa.fps:undefined):null;
    const off=table[frame?frame.i%table.length:0];
    const scale=(pa&&pa.scale?pa.scale:0.15)/(animAsset&&animAsset.e.scale?animAsset.e.scale:1);
    const mirror=animAsset&&animAsset.e.faces==='left'?!flip:flip;   // sheets tagged faces:'left' are mirrored the other way round (see sprites.js)
    return{
      x:pp.x+(mirror?-off[0]:off[0])*scale,
      y:pp.y+off[1]*scale+(this.state==='FIGHT'?Math.sin(elapsed*18)*0.6:0)
    };
  }

  drawPreviewReticle(ctx,player,hasRod,elapsed){
    const api=PW.worldApi;
    if(!api||this.state!=='IDLE'||!hasRod)return;
    const spot=this.getActiveSpot(player);
    if(!spot)return;
    const p=api.screenPos(spot.x,spot.y);
    const pulse=1+Math.sin(elapsed*5)*0.12;
    ctx.save();
    ctx.strokeStyle='rgba(56,189,248,0.85)';
    ctx.lineWidth=1.5;
    ctx.setLineDash([4,3]);
    ctx.beginPath();
    ctx.ellipse(p.x,p.y,13*pulse,6.5*pulse,0,0,Math.PI*2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle='rgba(186,230,253,0.9)';
    ctx.beginPath();ctx.arc(p.x,p.y,2.2,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }

  drawLeviathan(ctx,elapsed){
    const api=PW.worldApi,SP=PW.sprites,L=this.leviathan;
    if(!api||!L)return;
    const pl=api.getPlayer?api.getPlayer():{x:L.x,y:L.y};
    const p=api.screenPos(L.x,L.y),pp=api.screenPos(pl.x,pl.y);
    const t=L.t;
    // Scale 0.82 draws animal_aquatic_01_swim about 96 px tall = 2x the 48 px player body.
    let scale,dy,alpha=1;
    if(t<0.75){const k=t/0.75;scale=0.5+0.32*k;dy=16*(1-k);}
    else if(t<1.5){scale=0.82;dy=Math.sin((t-0.75)*24)*1.8;}
    else{const k=Math.min(1,(t-1.5)/0.9);scale=0.82-0.5*k;dy=28*k;alpha=Math.max(0,1-k*0.85);}

    // Expanding water rings around the monster.
    ctx.save();
    ctx.strokeStyle='rgba(224,242,254,0.75)';
    ctx.lineWidth=1.6;
    for(let i=0;i<3;i++){
      const k=(t*0.9+i*0.33)%1;
      ctx.globalAlpha=(1-k)*0.65;
      ctx.beginPath();ctx.ellipse(p.x,p.y+3,14+34*k,6+15*k,0,0,Math.PI*2);ctx.stroke();
    }
    ctx.restore();

    if(!SP)return;
    SP.shadow(ctx,p.x,p.y+3,34*(scale/0.82),0.22*alpha);
    SP.anim(ctx,this.leviathanAnim||LEVIATHAN_ANIM,t+0.4,p.x,p.y+dy,{flip:p.x<pp.x,scale,alpha});
    if(t>=0.6&&t<1.35){
      const k=Math.min(1,(t-0.6)/0.35);
      SP.glow(ctx,p.x,p.y-34*k,58,0.26*(1-Math.abs(t-0.95)*0.8),'rgba(56,189,248,1)');
    }
  }

  drawWorldLineAndBobber(ctx,player,elapsed){
    const api=PW.worldApi;
    if(!api||this.state==='IDLE'||this.state==='CAST')return;
    if(this.state==='LEVIATHAN'){this.drawLeviathan(ctx,elapsed);return;}
    const pp=api.screenPos(player.x,player.y);
    const bp=api.screenPos(this.bobber.x,this.bobber.y);
    const tip=this.getRodTipScreen(player,elapsed);

    ctx.save();
    const tension=this.state==='BITE'||this.state==='FIGHT'||this.state==='CATCH';
    const dist=Math.hypot(bp.x-tip.x,bp.y-tip.y);
    const sag=tension?Math.sin(elapsed*20)*1.2:Math.min(16,Math.max(3,dist*0.12))+Math.sin(elapsed*4)*1.5;
    // Line leaves the rod tip, then bends under its own weight down to the bobber.
    const c1x=tip.x+(bp.x-tip.x)*0.33,c1y=tip.y+(bp.y-tip.y)*0.30;
    const c2x=tip.x+(bp.x-tip.x)*0.74,c2y=tip.y+(bp.y-tip.y)*0.74+sag;
    const traceLine=()=>{ctx.beginPath();ctx.moveTo(tip.x,tip.y);ctx.bezierCurveTo(c1x,c1y,c2x,c2y,bp.x,bp.y);ctx.stroke();};

    ctx.lineCap='round';
    ctx.strokeStyle='rgba(9,28,42,0.55)';
    ctx.lineWidth=1.9;
    traceLine();

    ctx.strokeStyle=this.state==='FIGHT'&&this.tension>0.75?'#fca5a5':'rgba(244,248,255,0.94)';
    ctx.lineWidth=0.9;
    traceLine();

    const r1=((this.ripple%1)*16)+4;
    ctx.strokeStyle=(this.state==='BITE'||this.state==='FIGHT')?'rgba(254,240,138,0.88)':'rgba(224,242,254,0.58)';
    ctx.lineWidth=1.4;
    ctx.beginPath();ctx.ellipse(bp.x,bp.y,r1,r1*0.5,0,0,Math.PI*2);ctx.stroke();

    const jitterX=this.state==='FIGHT'?Math.sin(elapsed*22)*4:0;
    const bobY=bp.y+((this.state==='BITE'||this.state==='FIGHT')?Math.sin(elapsed*28)*3:Math.sin(elapsed*4)*1.5);
    ctx.fillStyle='#ef4444';ctx.beginPath();ctx.arc(bp.x+jitterX,bobY-2,3.6,Math.PI,0);ctx.fill();
    ctx.fillStyle='#f8fafc';ctx.beginPath();ctx.arc(bp.x+jitterX,bobY-2,3.6,0,Math.PI);ctx.fill();

    if(this.state==='BITE'){
      const ay=Math.round(pp.y)-68;
      ctx.fillStyle='#f59e0b';ctx.strokeStyle='#121621';ctx.lineWidth=3;
      ctx.font='bold 18px ui-monospace,monospace';ctx.textAlign='center';
      ctx.strokeText('!',Math.round(pp.x),ay);ctx.fillText('!',Math.round(pp.x),ay);
      ctx.textAlign='left';
    }
    ctx.restore();
  }

  renderReviewBoard(canvas,animIndex,elapsed){
    if(!canvas)return;
    const c=canvas.getContext('2d');
    const SP=PW.sprites;
    const w=canvas.width,h=canvas.height;
    c.clearRect(0,0,w,h);

    c.fillStyle='#162231';c.fillRect(0,0,w*0.44,h);
    const wg=c.createLinearGradient(w*0.44,0,w,h);
    wg.addColorStop(0,'#2b8bb3');wg.addColorStop(1,'#1e6082');
    c.fillStyle=wg;c.fillRect(w*0.44,0,w*0.56,h);
    c.fillStyle='#5ec8e5';c.fillRect(w*0.44-4,0,8,h);

    const states=['player_idle_staff','player_fish_rod','player_idle_staff','player_fish_rod'];
    const activeAnim=states[animIndex%states.length];
    const pxX=74,pxY=136;
    if(SP){
      SP.shadow(c,pxX,pxY,15);
      SP.anim(c,activeAnim,elapsed,pxX,pxY,{flip:false,scale:.15});
    }
    c.fillStyle='#4ade80';c.font='bold 10px ui-monospace,monospace';
    c.fillText(activeAnim,16,158);
    c.fillStyle='#94a3b8';
    c.fillText('Auto-calibrated WebP sheet',16,172);

    const revTip=((ROD_TIP_OFFSETS[activeAnim]||ROD_TIP_OFFSETS.player_idle_staff)[0]);
    const revScale=0.15/((PW.assets&&PW.assets.anim(activeAnim)&&PW.assets.anim(activeAnim).e.scale)||1);
    const tipX=pxX+revTip[0]*revScale,tipY=pxY+revTip[1]*revScale,bx=220,by=96;
    c.strokeStyle='rgba(244,241,222,0.9)';c.lineWidth=1.2;
    c.beginPath();c.moveTo(tipX,tipY);
    c.quadraticCurveTo((tipX+bx)*0.5,Math.max(tipY,by)+10,bx,by);c.stroke();
    c.fillStyle='#ef4444';c.beginPath();c.arc(bx,by,3.5,0,Math.PI*2);c.fill();

    const demos=[
      {key:'small',label:'Small Shadow',x:265,y:45,h:0.2},
      {key:'medium',label:'Medium Shadow',x:335,y:82,h:2.8},
      {key:'large',label:'Large Shadow',x:270,y:125,h:-0.3},
      {key:'rare',label:'Rare Shadow',x:340,y:160,h:2.6}
    ];
    for(let i=0;i<demos.length;i++){
      const d=demos[i];
      const swimX=d.x+Math.sin(elapsed*1.5+i)*12;
      this.shadows.drawShadowEntity(c,swimX,d.y,d.h+Math.sin(elapsed*2+i)*0.25,d.key,elapsed,elapsed*7+i);
      c.fillStyle=d.key==='rare'?'#7dd3fc':'#e2e8f0';
      c.font='9px ui-monospace,monospace';
      c.fillText(d.label,d.x-34,d.y-12);
    }
  }
}

PW.fishing={
  FISH_TABLE,
  SHADOW_PROFILES,
  LEVIATHAN_CHANCE,
  LEVIATHAN_ANIM,
  system:new FishingSystem()
};
})();