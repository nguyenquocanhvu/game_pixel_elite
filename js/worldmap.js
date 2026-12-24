/* Pixel World — Modular World Map, Terrain, Landmarks, Farm Garden & NPC Patrols (js/worldmap.js)
   140x140 world: Central Town (plaza, shops, services), Willow Village (NW), Brookside Farm (SW),
   New Hope Settlement (player building plots, E), Mirror Lake (big, SW), Sunny/Lily/Hidden Ponds,
   Crystal River (south) and East Brook, Sacred Grove + Shrine (north), quarries (south). */
(function(){
'use strict';
const PW=window.PW=window.PW||{};

const MAP=140,SEED=1337;
const SPAWN={x:70,y:72.5};

// ---- Water geography (single source of truth for terrain, fishing, bots, minimap) ----
const LAKE={x:30,y:84,rx:11.5,ry:9.5};
const PONDS=[
  {x:110,y:50,rx:5.5,ry:4.5,name:'Sunny Pond'},
  {x:14,y:116,rx:3.6,ry:3.0,name:'Lily Pond'},
  {x:124,y:30,rx:3.4,ry:2.8,name:'Hidden Pond'}
];
const riverY=x=>102+Math.sin((x-70)*0.07)*2.6;
const brookX=y=>104+Math.sin((y-46)*0.18)*2.4;
const RIVER_HALF=1.7,BROOK_HALF=1.35;

function isLakeOrRiver(x,y){
  const dl=((x-LAKE.x)/LAKE.rx)**2+((y-LAKE.y)/LAKE.ry)**2;
  if(dl<=1.0)return true;
  for(const p of PONDS){const dp=((x-p.x)/p.rx)**2+((y-p.y)/p.ry)**2;if(dp<=1.0)return true;}
  if(x>=6&&x<=134&&Math.abs(y-riverY(x))<=RIVER_HALF)return true;
  if(y>=44&&y<=104&&Math.abs(x-brookX(y))<=BROOK_HALF)return true;
  return false;
}
function whichWater(x,y){
  if(((x-LAKE.x)/LAKE.rx)**2+((y-LAKE.y)/LAKE.ry)**2<=1.0)return'Mirror Lake';
  for(const p of PONDS)if(((x-p.x)/p.rx)**2+((y-p.y)/p.ry)**2<=1.0)return p.name;
  if(x>=6&&x<=134&&Math.abs(y-riverY(x))<=RIVER_HALF)return'Crystal River';
  if(y>=44&&y<=104&&Math.abs(x-brookX(y))<=BROOK_HALF)return'East Brook';
  return'';
}

// Bridges: tile-aligned rects, exactly 2 tiles wide everywhere (x0..x1 / y0..y1 on tile edges).
// All bridges are drawn procedurally in the 2:1 iso direction of the road they carry (see drawBridges in game.js).
const BRIDGES=[
  {x0:69,x1:71,y0:99,y1:105,dir:'ns'},   // South Main Bridge (x 69..71, y 99..105)
  {x0:43,x1:45,y0:96,y1:103,dir:'ns'},   // West trail bridge (x 43..45, y 96..103)
  {x0:109,x1:111,y0:101,y1:106,dir:'ns'}, // East trail bridge (x 109..111, y 101..106)
  {x0:99,x1:105,y0:69,y1:71,dir:'ew'}     // East Brook bridge on the East-West road
];
for(const b of BRIDGES){b.x=(b.x0+b.x1)/2;b.y=(b.y0+b.y1)/2;b.hw=(b.x1-b.x0)/2;b.hh=(b.y1-b.y0)/2;}

// Wooden fishing piers: small walkable plank jetties over the water at the two main fishing spots.
// One tile wide, about two tiles long, starting slightly over the bank so they join the shore.
const DOCKS=[
  {x0:32.05,x1:32.95,y0:74.75,y1:77.05,dir:'ns'},  // Mirror Lake north shore (Angler Finn's lake)
  {x0:104.2,x1:107.05,y0:50.05,y1:50.95,dir:'ew'} // Sunny Pond west shore
];
function onDock(x,y){
  for(const d of DOCKS)if(x>=d.x0&&x<d.x1&&y>=d.y0&&y<d.y1)return d;
  return null;
}

function hash(x,y){
  let n=(x*374761393+y*668265263+SEED*1442695041)|0;
  n=(n^(n>>>13))*1274126177;
  return(n^(n>>>16))>>>0;
}

function randGen(seed){
  let a=seed>>>0;
  return()=>{
    a=(a+0x6D2B79F5)|0;
    let t=a;
    t=Math.imul(t^(t>>>15),t|1);
    t^=t+Math.imul(t^(t>>>7),t|61);
    return((t^(t>>>14))>>>0)/4294967296;
  };
}

const iso=(x,y)=>({x:(x-y)*32,y:(x+y)*16});
const distIso=(a,b)=>{const p=iso(a.x-b.x,a.y-b.y);return Math.hypot(p.x,p.y);};

function onBridge(x,y){
  for(const b of BRIDGES){
    if(x>=b.x0&&x<b.x1&&y>=b.y0&&y<b.y1)return b;
  }
  return null;
}

function nearBridgeApproach(x,y){
  for(const b of BRIDGES){
    if(x>=b.x0-2.4&&x<=b.x1+2.4&&y>=b.y0-2.4&&y<=b.y1+2.4)return true;
  }
  return false;
}

const inWater=(x,y)=>isLakeOrRiver(x,y)&&!onBridge(x,y)&&!onDock(x,y);

// ---- Layout zones (single source of truth for terrain, buildings, NPCs, gates) ----
const PLAZA={x0:62,x1:78,y0:62,y1:78};          // Central Town paving
const TOWN={x0:62,x1:78,y0:62,y1:78,name:'Central Town'};
const VILLAGE={x0:44,x1:60,y0:56,y1:67,name:'Willow Village'};
const FARM={x0:46,x1:57,y0:78,y1:90,name:'Brookside Farm'};
const SETTLE={x0:81,x1:97,y0:77,y1:95,name:'New Hope Settlement'};
const PEN={x0:41,x1:45,y0:76,y1:80};
const CAMPFIRE={x:70.0,y:68.5};
const SHRINE_PLATEAU={x0:64,x1:76,y0:12,y1:24,level:1};
const SHRINE={x:70,y:20};
const MOSS_PATROL={x0:66.2,x1:75.2,y0:65.6,y1:74.6};

// Player-owned settlement plots: each plot has a fixed building plan and cost.
const BUILDINGS={
  garden:{label:'Herb Planter',still:'interactive_world_022',scale:1.15,shadow:18,cost:{wood:2,stone:2}},
  cabin:{label:'Log Cabin',still:'house_variants_001',scale:1,shadow:46,cost:{wood:8,stone:2}},
  cottage:{label:'Town Cottage',still:'house_variants_004',scale:1,shadow:56,cost:{wood:12,stone:6}},
  workshop:{label:'Workshop',still:'house_variants_008',scale:1,shadow:50,cost:{wood:14,stone:8}},
  barn:{label:'Stone Barn',still:'house_variants_011',scale:1,shadow:56,cost:{wood:16,stone:4}},
  tower:{label:'Watchtower',still:'house_variants_016',scale:1,shadow:48,cost:{wood:18,stone:12}}
};
const PLOT_PLANS=['cabin','cottage','garden','workshop','barn','tower','cabin','cottage'];
const PLOT_COORDS=[[84.2,79.6],[91.8,79.6],[84.2,82.6],[91.8,82.6],[84.2,88.0],[91.8,88.0],[84.2,91.2],[91.8,91.2]];

// Named regions: a full partition of the 140x140 world. Drives the HUD zone label and the minimap borders/names.
// lx,ly = label centre in tile coords; short = 2-line minimap label; tint = minimap wash.
const ZONES=[
  {name:'Whispering Woods',x0:0,x1:42,y0:0,y1:56,lx:21,ly:26,short:['Whispering','Woods'],tint:'rgba(16,58,34,.30)'},
  {name:'Sacred Grove',x0:42,x1:88,y0:0,y1:28,lx:70,ly:4,short:['Sacred Grove'],tint:'rgba(54,104,76,.26)'},
  {name:'Northern Woods',x0:88,x1:140,y0:0,y1:28,lx:115,ly:14,short:['Northern','Woods'],tint:'rgba(16,58,34,.30)'},
  {name:'Hidden Pond Grove',x0:104,x1:140,y0:28,y1:40,lx:124,ly:35.5,short:['Hidden','Pond'],tint:'rgba(30,86,74,.24)'},
  {name:'Central Plains',x0:42,x1:62,y0:28,y1:56,lx:52,ly:45,short:['Central','Plains'],tint:'rgba(150,190,80,.12)'},
  {name:"Pilgrim's Way",x0:62,x1:78,y0:28,y1:62,lx:74,ly:43,short:["Pilgrim's",'Way'],tint:'rgba(205,180,110,.12)'},
  {name:'Eastern Woods',x0:78,x1:104,y0:28,y1:72,lx:88,ly:56,short:['Eastern','Woods'],tint:'rgba(16,58,34,.30)'},
  {name:'Sunny Meadow',x0:104,x1:140,y0:40,y1:95,lx:122,ly:63,short:['Sunny','Meadow'],tint:'rgba(214,196,74,.20)'},
  {name:'Willow Village',x0:42,x1:62,y0:56,y1:70,lx:52,ly:60.5,short:['Willow','Village'],tint:'rgba(200,150,90,.18)'},
  {name:'Mirror Lake Woods',x0:0,x1:42,y0:56,y1:95,lx:21,ly:69.5,short:['Mirror Lake','Woods'],tint:'rgba(20,74,62,.22)'},
  {name:'Brookside Farm',x0:42,x1:62,y0:70,y1:95,lx:49,ly:74.5,short:['Brookside','Farm'],tint:'rgba(190,150,70,.16)'},
  {name:'Central Town',x0:62,x1:78,y0:62,y1:78,lx:70,ly:71.5,short:['Central','Town'],tint:'rgba(190,200,215,.22)'},
  {name:'Southgate Fields',x0:62,x1:78,y0:78,y1:95,lx:71,ly:91,short:['Southgate','Fields'],tint:'rgba(150,180,90,.14)'},
  {name:'New Hope Settlement',x0:78,x1:104,y0:72,y1:95,lx:95,ly:79.5,short:['New Hope','Settlement'],tint:'rgba(210,170,110,.16)'},
  {name:'Crystal River Bank',x0:0,x1:140,y0:95,y1:110,lx:20,ly:107.8,short:['Crystal River'],tint:'rgba(70,150,200,.14)'},
  {name:'Lily Pond Wilds',x0:0,x1:42,y0:110,y1:140,lx:32,ly:124,short:['Lily Pond','Wilds'],tint:'rgba(30,90,80,.22)'},
  {name:'Southern Quarries',x0:42,x1:110,y0:110,y1:140,lx:78,ly:119,short:['Southern','Quarries'],tint:'rgba(150,140,120,.22)'},
  {name:'Southeast Woods',x0:110,x1:140,y0:110,y1:140,lx:125,ly:119,short:['Southeast','Woods'],tint:'rgba(16,58,34,.30)'}
];
// Water names printed smaller on the minimap.
const WATER_LABELS=[[30,84.6,'Mirror Lake'],[111.5,55.6,'Sunny Pond'],[14,117.6,'Lily Pond']];
// Clearings kept free of spawned trees, rocks and animals for the wilderness landmarks.
const WILD_RESERVED=[[47,37,58,48],[62,81,68,90],[113,84,123,92]];

function reservedAt(x,y){
  if(isLakeOrRiver(x,y)||onBridge(x,y)||nearBridgeApproach(x,y))return true;
  // Roads and trails (3 tiles wide)
  if(Math.abs(x-70)<=3&&y>=17&&y<=128)return true;          // main N-S road + south trail
  if(Math.abs(y-70)<=3&&x>=39&&x<=123)return true;          // main E-W road
  if(x>=41&&x<=47&&y>=81&&y<=121)return true;               // west river trail (south of the pen)
  if(x>=107&&x<=113&&y>=68&&y<=128)return true;             // east brook/river trail
  // Districts
  if(x>=60&&x<=80&&y>=60&&y<=80)return true;                // town + ring
  if(x>=42&&x<=62&&y>=53&&y<=69)return true;                // village
  if(x>=41&&x<=62&&y>=75&&y<=94)return true;                // farm + farmyard + pen
  if(x>=79&&x<=99&&y>=74&&y<=97)return true;                // player settlement
  if(x>=62&&x<=78&&y>=10&&y<=25)return true;                // shrine plateau + court
  for(const r of WILD_RESERVED)if(x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3])return true;
  return false;
}

function grid(n,r){
  const c=[];
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)c.push([i-(n-1)/2,j-(n-1)/2,r]);
  return c;
}

// Smooth value-noise (0..1) used to build large coherent terrain patches instead of per-tile salt-and-pepper.
function vnoise(x,y,scale,salt){
  const gx=x/scale,gy=y/scale,x0=Math.floor(gx),y0=Math.floor(gy),fx=gx-x0,fy=gy-y0;
  const r=(i,j)=>(hash(i+salt*131,j+salt*977)%1000)/1000;
  const sm=t=>t*t*(3-2*t),u=sm(fx),v=sm(fy);
  return (r(x0,y0)*(1-u)+r(x0+1,y0)*u)*(1-v)+(r(x0,y0+1)*(1-u)+r(x0+1,y0+1)*u)*v;
}

class WorldMap{
  constructor(){
    this.MAP=MAP;
    this.SEED=SEED;
    this.SPAWN=SPAWN;
    this.BRIDGES=BRIDGES;

    this.world=[];
    this.tileGrid=[];
    this.waterDepth=new Uint8Array(MAP*MAP);
    this.waterTiles=[];
    this.resources=[];
    this.decor=[];
    this.farmPlots=[];
    this.structs=[];
    this.deer=[];
    this.animals=[];
    this.flies=[];
    this.colGrid=null;
    this.resGrid=null;
    this.minimapCache=null;
    // Explicit map layers (documented render order): ground -> elevation -> water -> bridge -> props (y-sorted by the renderer).
    this.groundLayer=new Uint8Array(MAP*MAP);     // 0 grass,1 dark grass,2 dirt,3 stone,4 water bed,5 sand shore,6 gravel quarry
    this.elevationLayer=new Uint8Array(MAP*MAP);  // 0 flat; >0 raised plateau (smoothly sampled by elevAt)
    this.bridgeLayer=new Uint8Array(MAP*MAP);     // bridge index + 1, 0 = none
    this.ELEV_PX=9;

    // 1. Elder Moss — Central Town Plaza
    this.npc={
      x:72.4,y:69.6,homeX:72.4,homeY:69.6,name:'Elder Moss',
      face:'down',walk:0,talking:false,state:'idle',timer:2.2,tx:72.4,ty:69.6,stuck:0,rng:randGen(SEED+404),
      lines:[
        'Welcome to Central Town, traveler! Visit the market stalls, the well, or the fountain on the square.',
        'Willow Village lies north-west, Brookside Farm and Mirror Lake to the south-west, and the New Hope Settlement plots to the east.',
        'Chop oaks, mine stone and crystals south of the Crystal River, or fish in Mirror Lake, Sunny Pond and the ponds in the woods.'
      ]
    };

    // 2. Angler Finn — Mirror Lake north shore (under the East-West road)
    this.anglerNpc={
      x:30.0,y:73.2,name:'Angler Finn',walk:0,talking:false,
      lines:[
        'Ahoy! Mirror Lake is the big lake west of here. Sunny Pond lies north-east, past East Brook, and small ponds hide in the woods.',
        'Craft a Fishing Rod at the town campfire (2 Wood + 1 Stone), face the shoreline, and press E or Space to cast!',
        'When a fish bites, keep the marker in the green zone and reel it in!'
      ]
    };

    // 3. Villager Clara — Brookside Farm caretaker (patrols between farm gate, field and lane)
    this.femaleNpc={
      id:'female',
      x:61.4,y:81.2,homeX:61.4,homeY:81.2,
      face:'left',walk:0,running:false,talkTimer:0,
      waypoints:[{x:61.4,y:81.2},{x:52.6,y:77.2},{x:52.6,y:74.2},{x:52.6,y:77.2}],
      wpIdx:0,waitTimer:2.5,
      name:'Villager Clara',
      lines:[
        'Hello traveler! This is Brookside Farm, south of Willow Village and west of Central Town.',
        'Use Wild Berries as seeds on the tilled soil plots (Empty -> Plowed -> Watered -> Seeds -> Sprout -> Mature -> Harvest)!',
        'Freshly harvested Golden Crops restore +38 HP and grant a speed boost!'
      ]
    };

    // 4. Forester Bram — patrols the north road gate between Central Town and the Sacred Grove
    this.maleNpc={
      id:'male',
      x:68.4,y:60.4,homeX:68.4,homeY:60.4,
      face:'down',walk:0,running:false,talkTimer:0,
      waypoints:[{x:68.4,y:60.4},{x:68.4,y:56.6},{x:71.6,y:56.6},{x:71.6,y:60.4}],
      wpIdx:0,waitTimer:2.8,
      name:'Forester Bram',
      lines:[
        'Good day! I patrol the north road from Central Town up to the Sacred World Tree and Shrine.',
        'North of the Crystal River you find oaks and berry bushes. Ore rocks and crystal veins lie on the south banks.',
        'Cross the South Main Bridge to reach the southern quarries and the small ponds in the woods.'
      ]
    };
  }

  getNpcs(){
    return[this.npc,this.anglerNpc,this.femaleNpc,this.maleNpc];
  }

  // Read-only terrain queries used by dungeon gate placement (js/dungeon.js).
  terrainAt(x,y){
    const gx=Math.floor(x),gy=Math.floor(y);
    const t=(gx>=0&&gy>=0&&gx<MAP&&gy<MAP)?this.tileGrid[gy*MAP+gx]:null;
    return t?t.type:'water';
  }

  reserved(x,y){return reservedAt(x,y);}

  getZoneLabel(x,y){
    const w=whichWater(x,y);if(w)return w;
    if(y<25&&x>=58&&x<=82)return'World Tree & Shrine';
    for(const z of ZONES)if(x>=z.x0&&x<z.x1&&y>=z.y0&&y<z.y1)return z.name;
    return'Central Plains';
  }

  clearOf(x,y,r){
    if(reservedAt(x,y))return false;
    for(const o of this.resources)if(Math.hypot(o.x-x,o.y-y)<r)return false;
    for(const s of this.structs)if(Math.hypot(s.x-x,s.y-y)<(s.clear||2)+r-2)return false;
    if(Math.hypot(x-SPAWN.x,y-SPAWN.y)<3.5)return false;
    for(const n of this.getNpcs()){
      if(Math.hypot(x-n.x,y-n.y)<3.5)return false;
    }
    return true;
  }

  blockedAt(x,y,ignore){
    if(inWater(x,y))return true;
    const gx=Math.floor(x),gy=Math.floor(y);
    if(gx>=0&&gy>=0&&gx<MAP&&gy<MAP&&this.colGrid&&this.resGrid){
      const idx=gy*MAP+gx;
      const statics=this.colGrid[idx];
      for(let i=0;i<statics.length;i++){const c=statics[i];if(distIso({x,y},c)<c.r)return true;}
      const resList=this.resGrid[idx];
      for(let i=0;i<resList.length;i++){const o=resList[i];if(o.kind!=='bush'&&o.charges>0&&distIso({x,y},o)<13)return true;}
    }
    for(const n of this.getNpcs()){
      if(n!==ignore&&distIso({x,y},n)<13)return true;
    }
    return false;
  }

  // Smooth elevation (tiles) at a world position: bilinear sample of elevationLayer so slopes/steps blend over one tile.
  elevAt(x,y){
    const E=this.elevationLayer;
    const cx=Math.max(0,Math.min(MAP-1.001,x)),cy=Math.max(0,Math.min(MAP-1.001,y));
    const x0=Math.floor(cx),y0=Math.floor(cy),fx=cx-x0,fy=cy-y0;
    const a=E[y0*MAP+x0],b=E[y0*MAP+x0+1],c=E[(y0+1)*MAP+x0],d=E[(y0+1)*MAP+x0+1];
    return (a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy;
  }

  rebuildSpatialGrids(){
    this.colGrid=Array.from({length:MAP*MAP},()=>[]);
    this.resGrid=Array.from({length:MAP*MAP},()=>[]);
    const addStatic=(gx,gy,cx,cy,rad)=>{
      const x0=Math.max(0,Math.floor(gx-1)),x1=Math.min(MAP-1,Math.ceil(gx+1));
      const y0=Math.max(0,Math.floor(gy-1)),y1=Math.min(MAP-1,Math.ceil(gy+1));
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)this.colGrid[y*MAP+x].push({x:cx,y:cy,r:rad});
    };
    for(const o of this.decor)addStatic(o.x,o.y,o.x,o.y,13);
    for(const s of this.structs)for(const c of s.col)addStatic(s.x+c[0],s.y+c[1],s.x+c[0],s.y+c[1],c[2]);
    for(const r of this.resources){
      const x0=Math.max(0,Math.floor(r.x-1)),x1=Math.min(MAP-1,Math.ceil(r.x+1));
      const y0=Math.max(0,Math.floor(r.y-1)),y1=Math.min(MAP-1,Math.ceil(r.y+1));
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)this.resGrid[y*MAP+x].push(r);
    }
  }

  buildMinimapCache(){
    const cv=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(MAP,MAP):document.createElement('canvas');
    cv.width=MAP;cv.height=MAP;
    const c=cv.getContext('2d');
    for(let y=0;y<MAP;y++){
      for(let x=0;x<MAP;x++){
        const idx=y*MAP+x,t=this.tileGrid[idx];
        if(!t)continue;
        if(t.type==='water')c.fillStyle=this.waterDepth[idx]===1?'#5ec8e5':'#247ba0';
        else if(t.road)c.fillStyle='#c2925a';
        else if(t.type==='dirt')c.fillStyle='#a8774a';
        else if(t.type==='stone')c.fillStyle='#78828e';
        else if(t.type==='gravel')c.fillStyle='#8f8676';
        else if(t.type==='sand')c.fillStyle='#d9c28a';
        else if(t.type==='savanna')c.fillStyle='#a8a04f';
        else if(t.type==='mud')c.fillStyle='#6f5a3c';
        else if(t.type==='moss')c.fillStyle='#3c6b3a';
        else if(t.type==='grass2')c.fillStyle='#2f6b35';
        else c.fillStyle=(x+y)%2===0?'#4c9441':'#428439';
        c.fillRect(x,y,1,1);
      }
    }
    c.fillStyle='#c47d3b';
    for(const b of BRIDGES)c.fillRect(b.x0,b.y0,b.x1-b.x0,b.y1-b.y0);
    c.fillStyle='#b07a46';
    for(const d of DOCKS)c.fillRect(d.x0,d.y0,d.x1-d.x0,d.y1-d.y0);
    for(const s of this.structs){
      if(s.kind==='house'){c.fillStyle='#e2e8f0';c.fillRect(Math.round(s.x)-1,Math.round(s.y)-1,3,3);}
      else if(s.kind==='plot'){c.fillStyle=s.built?'#fde68a':'#94a3b8';c.fillRect(Math.round(s.x)-1,Math.round(s.y)-1,2,2);}
    }
    c.fillStyle='#1f4d26';
    for(const o of this.resources)if(o.kind==='tree')c.fillRect(Math.round(o.x),Math.round(o.y),1,1);
    this.minimapCache=cv;
  }

  // Minimap overlay (3x backing store): region wash + borders + region names drawn above the terrain cache.
  buildZoneOverlay(){
    const S=3;
    const cv=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(MAP*S,MAP*S):document.createElement('canvas');
    cv.width=MAP*S;cv.height=MAP*S;
    const c=cv.getContext('2d');
    for(const z of ZONES){
      const x=z.x0*S+1,y=z.y0*S+1,w=(z.x1-z.x0)*S-2,h=(z.y1-z.y0)*S-2;
      c.fillStyle=z.tint;c.fillRect(x,y,w,h);
      c.strokeStyle='rgba(10,18,26,.7)';c.lineWidth=4;c.strokeRect(x,y,w,h);
      c.strokeStyle='rgba(255,240,204,.55)';c.lineWidth=2;c.strokeRect(x,y,w,h);
    }
    c.textAlign='center';c.textBaseline='middle';c.lineJoin='round';
    c.font='bold 16px ui-monospace,"Courier New",monospace';
    for(const z of ZONES){
      const lines=z.short||[z.name],lx=Math.round(z.lx*S),ly=Math.round(z.ly*S),lh=17;
      for(let i=0;i<lines.length;i++){
        const y=ly+(i-(lines.length-1)/2)*lh;
        c.strokeStyle='rgba(6,12,18,.92)';c.lineWidth=5;c.strokeText(lines[i],lx,y);
        c.fillStyle='#fff4d6';c.fillText(lines[i],lx,y);
      }
    }
    c.font='bold 12px ui-monospace,"Courier New",monospace';
    for(const [wx,wy,txt] of WATER_LABELS){
      c.strokeStyle='rgba(4,22,34,.92)';c.lineWidth=4;c.strokeText(txt,Math.round(wx*S),Math.round(wy*S));
      c.fillStyle='#d8f4ff';c.fillText(txt,Math.round(wx*S),Math.round(wy*S));
    }
    this.zoneOverlay=cv;
  }

  initFarmPlots(){
    this.farmPlots=[];
    const coords=[];
    for(const y of [80.2,82.8,85.4,88.0])for(const x of [48.4,51.2,54.0])coords.push([x,y]);
    const initialStates=[
      {soil:'watered',stage:4,grow:0},{soil:'watered',stage:3,grow:4},{soil:'watered',stage:2,grow:5},
      {soil:'watered',stage:1,grow:6},{soil:'plowed',stage:0,grow:0},{soil:'empty',stage:0,grow:0},
      {soil:'watered',stage:4,grow:0},{soil:'plowed',stage:0,grow:0},{soil:'empty',stage:0,grow:0},
      {soil:'watered',stage:3,grow:2},{soil:'plowed',stage:0,grow:0},{soil:'empty',stage:0,grow:0}
    ];
    coords.forEach(([x,y],i)=>{
      const st=initialStates[i]||{soil:'empty',stage:0,grow:0};
      this.farmPlots.push({id:i,x,y,soil:st.soil,stage:st.stage,grow:st.grow,reach:34});
    });
  }

  placeScenery(rng,callbacks){
    this.structs=[];this.deer=[];this.animals=[];this.flies=[];
    const add=s=>{
      this.structs.push(s);
      this.decor=this.decor.filter(d=>Math.hypot(d.x-s.x,d.y-s.y)>(s.clear||2));
      return s;
    };
    const houseCol=()=>grid(3,17);
    // ---- Central Town (62..78 x 62..78): paved square with houses, shops, lamps and street props ----
    const townHouse=(x,y,still,o={})=>add({kind:'house',x,y,still,bias:.9,shadow:o.shadow||52,clear:3.4,col:houseCol(),...o});
    townHouse(64.4,64.6,'house_variants_002');                                   // blue-roof town cottage (NW)
    townHouse(75.8,64.6,'house_variants_003');                                   // stone house (NE)
    townHouse(64.4,75.6,'house_variants_004');                                   // red-roof timber house (SW)
    townHouse(75.8,75.6,'house_variants_008',{shadow:48});                       // craftsman workshop (SE)
    townHouse(73.2,62.7,'house_variants_007',{shadow:50});                       // tavern & bakery on the north side
    townHouse(78.9,61.4,'house_variants_016',{shadow:38,clear:2.6,col:grid(2,13)}); // stone watchtower at the NE corner
    add({kind:'campfire',x:CAMPFIRE.x,y:CAMPFIRE.y,clear:1.2,col:[[0,0,16]],prompt:'Craft at campfire',reach:48,onUse:callbacks.openCraft});
    this.flies.push({x:CAMPFIRE.x+1.0,y:CAMPFIRE.y-0.9});
    // Town services and street props (all existing atlas stills)
    add({kind:'prop',x:67.0,y:66.6,still:'interactive_lamps_015',shadow:26,clear:1.4,col:[[0,0,13]],prompt:'Town well',lines:['The town well is deep and cold. Fresh water for every villager.']});
    add({kind:'prop',x:73.4,y:66.9,still:'interactive_world_039',shadow:34,clear:1.8,col:[[0,0,16]],prompt:'Town fountain',lines:['Clear water sparkles in the stone fountain.']});
    add({kind:'prop',x:67.6,y:73.6,still:'interactive_lamps_021',shadow:30,clear:1.9,col:grid(2,12),prompt:'Market stall',lines:['A trader sells travel goods here. "Fresh supplies arrive every morning!"']});
    add({kind:'prop',x:73.2,y:73.8,still:'interactive_lamps_022',shadow:30,clear:1.9,col:grid(2,12),prompt:'Lantern stall',lines:['Warm lanterns glow under the canvas. "A light for the dark roads!"']});
    add({kind:'prop',x:66.2,y:72.2,still:'interactive_world_012',shadow:16,clear:1.0,col:[[0,0,11]],prompt:'Supply crates',lines:['Stacked crates of tools and rope.']});
    add({kind:'prop',x:67.9,y:72.7,still:'interactive_world_009',shadow:10,clear:.7,col:[[0,0,10]]});
    add({kind:'prop',x:74.6,y:72.3,still:'interactive_world_010',shadow:14,clear:.9,col:[[0,0,11]]});
    add({kind:'prop',x:67.8,y:64.4,still:'interactive_world_014',flip:true,shadow:16,clear:1.1,col:[[0,0,12]],prompt:'Town bench',lines:['A sturdy bench. Take a short rest.']});
    add({kind:'prop',x:72.4,y:76.4,still:'interactive_world_014',shadow:16,clear:1.1,col:[[0,0,12]],prompt:'Town bench',lines:['A sturdy bench. Take a short rest.']});
    add({kind:'prop',x:67.4,y:65.3,still:'interactive_world_001',shadow:8,clear:.5,col:[[0,0,9]]});
    add({kind:'prop',x:72.9,y:65.3,still:'interactive_world_001',shadow:8,clear:.5,col:[[0,0,9]]});
    add({kind:'prop',x:67.4,y:75.1,still:'interactive_world_001',shadow:8,clear:.5,col:[[0,0,9]]});
    add({kind:'prop',x:72.9,y:75.1,still:'interactive_world_001',shadow:8,clear:.5,col:[[0,0,9]]});
    add({kind:'prop',x:63.2,y:67.4,still:'interactive_world_022',shadow:10,clear:.7,col:[[0,0,10]]});
    add({kind:'prop',x:76.9,y:67.6,still:'interactive_world_021',shadow:10,clear:.7,col:[[0,0,10]]});
    add({kind:'prop',x:71.9,y:64.4,still:'interactive_lamps_028',shadow:14,clear:1.0,col:[[0,0,11]],prompt:'Notice board',lines:['Notices: "Settlement plots are open east of town — build your home!" · "Rift gates glow in the wilds."']});
    add({kind:'prop',x:71.9,y:71.9,still:'interactive_world_006',shadow:8,clear:.6,col:[[0,0,9]],prompt:'Town signpost',lines:['North: Shrine. West: Willow Village & Farm. East: Settlement. South: River & Quarries.']});
    add({kind:'prop',x:66.7,y:68.3,still:'interactive_lamps_031',shadow:18,clear:1.2,col:[[0,0,12]],prompt:'Founder statue',lines:['An old stone statue of a traveler who founded Central Town.']});

    // ---- Willow Village (44..60 x 56..67): cottages, stable, well, lamps ----
    townHouse(47.0,58.2,'house_variants_001',{shadow:44});
    townHouse(53.2,58.0,'house_variants_010',{shadow:48});
    townHouse(57.8,63.4,'house_variants_002',{shadow:48});
    townHouse(46.4,64.2,'house_variants_005',{shadow:48});
    add({kind:'prop',x:50.4,y:64.4,still:'interactive_lamps_015',shadow:26,clear:1.4,col:[[0,0,13]],prompt:'Village well',lines:['The village well is cool and clear.']});
    add({kind:'prop',x:49.2,y:66.4,still:'interactive_world_001',shadow:8,clear:.5,col:[[0,0,9]]});
    add({kind:'prop',x:55.4,y:66.4,still:'interactive_world_001',shadow:8,clear:.5,col:[[0,0,9]]});
    add({kind:'prop',x:50.6,y:59.6,still:'interactive_world_022',shadow:10,clear:.7,col:[[0,0,10]]});
    add({kind:'prop',x:62.4,y:58.2,still:'house_variants_015',shadow:46,clear:3.0,col:grid(3,16)});  // wooden watchtower north-west of town

    // ---- Brookside Farm (field 46..57 x 78..90) ----
    townHouse(58.8,79.6,'house_variants_010',{shadow:46,clear:3.0});             // farmhouse
    townHouse(58.9,85.6,'house_variants_011',{shadow:52,clear:3.0});             // barn
    townHouse(59.0,89.8,'house_variants_013',{shadow:46,clear:2.8});             // greenhouse
    add({kind:'prop',x:60.6,y:82.4,still:'interactive_lamps_013',shadow:24,clear:1.3,col:[[0,0,13]],prompt:'Farm well',lines:['Fresh water for the crops.']});

    // Fence rows follow the real sprite size and the tile grid of each enclosure.
    // Rail piece structure_prop_021 covers ~1.57 tiles between its end posts and is anchored at its low post:
    // unflipped it runs along -Y (west/east sides), flipped it runs along -X (north/south sides).
    // Corner structure_prop_023 has +X/+Y arms (top corner); structure_prop_025 has -X/-Y arms (bottom corner).
    // Left and right corners share the end posts of the two straight runs.
    const FENCE_PIECE=1.57,FENCE_ARM=1.05;
    const splitGaps=(a,b,gaps)=>{
      let segs=[[a,b]];
      for(const [g0,g1] of gaps){
        const next=[];
        for(const [s,e] of segs){
          if(g1<=s||g0>=e){next.push([s,e]);continue;}
          if(g0>s)next.push([s,g0]);
          if(g1<e)next.push([g1,e]);
        }
        segs=next;
      }
      return segs;
    };
    const fencePieces=({axis,fixed,from,to,gaps=[],still,flip})=>{
      for(const [s,e] of splitGaps(from,to,gaps)){
        const len=e-s;if(len<1.1)continue;
        const n=Math.max(1,Math.round(len/FENCE_PIECE)),step=len/n;
        const scale=Math.max(.78,Math.min(1.04,step/FENCE_PIECE));   // stretch/shrink the piece to the run so posts meet exactly
        for(let k=0;k<n;k++){
          const u=e-k*step;                                         // anchor post at the low end (larger y for Y runs, larger x for X runs)
          const col=axis==='y'?[[0,-.45,10],[0,-.95,10],[0,-1.45,10]]:[[-.45,0,10],[-.95,0,10],[-1.45,0,10]];
          add(axis==='y'
            ?{kind:'fence',x:fixed,y:u,still,flip:!!flip,scale,clear:.6,col}
            :{kind:'fence',x:u,y:fixed,still,flip:!!flip,scale,clear:.6,col});
        }
      }
    };
    // Rectangle given in tiles (x0..x1 by y0..y1); the fence perimeter sits on the outer tile corners.
    const fenceRect=(fx0,fy0,fx1,fy1,gaps={})=>{
      const X0=fx0-.5,X1=fx1+.5,Y0=fy0-.5,Y1=fy1+.5;
      add({kind:'fence',x:X0+.64,y:Y0+.58,still:'structure_prop_023',clear:.6,col:[[0,0,11],[.55,0,10],[1.0,0,9],[0,.55,10],[0,1.0,9]]});
      add({kind:'fence',x:X1,y:Y1,still:'structure_prop_025',clear:.6,col:[[0,0,11],[-.55,0,10],[-1.0,0,9],[0,-.55,10],[0,-1.0,9]]});
      fencePieces({axis:'y',fixed:X0,from:Y0+FENCE_ARM,to:Y1,gaps:gaps.w||[],still:'structure_prop_021'});
      fencePieces({axis:'y',fixed:X1,from:Y0,to:Y1-FENCE_ARM,gaps:gaps.e||[],still:'structure_prop_021'});
      fencePieces({axis:'x',fixed:Y0,from:X0+FENCE_ARM,to:X1,gaps:gaps.n||[],still:'structure_prop_021',flip:true});
      fencePieces({axis:'x',fixed:Y1,from:X0,to:X1-FENCE_ARM,gaps:gaps.s||[],still:'structure_prop_021',flip:true});
    };
    // Farm field fence (12x13 tiles): north gate on the farm path, east gate towards the farmhouse.
    fenceRect(FARM.x0,FARM.y0,FARM.x1,FARM.y1,{n:[[51.5,53.5]],e:[[83,85]]});
    // Animal pen west of the field (5x5 tiles): north gate on the pen path, one rail piece either side.
    fenceRect(PEN.x0,PEN.y0,PEN.x1,PEN.y1,{n:[[42.8,44.3]]});

    // ---- New Hope Settlement (player building plots 81..97 x 77..95) ----
    add({kind:'prop',x:88.0,y:76.2,still:'interactive_world_031',shadow:10,clear:1.0,col:[[0,0,10]],prompt:'Settlement banner',lines:['"New Hope Settlement — build your home here with wood and stone."']});
    add({kind:'prop',x:86.4,y:76.6,still:'interactive_lamps_027',shadow:8,clear:.6,col:[[0,0,9]],prompt:'Settlement mailbox',lines:['A mailbox for New Hope Settlement. No letters yet.']});
    PLOT_COORDS.forEach(([x,y],i)=>{
      const plot=add({kind:'plot',plan:PLOT_PLANS[i],x,y,still:'item_prop_018',scale:3,bias:.9,clear:3.0,col:grid(2,15),
        reach:44,built:null});
      plot.promptFn=()=>callbacks.buildPrompt(plot);
      plot.onUse=()=>callbacks.buildUse(plot);
    });

    // Northern Sacred Grove — Giant World Tree & Ancient Shrine
    add({kind:'world_tree',x:SHRINE.x,y:11.5,still:'tree_ancient',scale:1.25,shadow:66,clear:4.5,col:grid(3,24)});
    add({kind:'shrine',x:SHRINE.x,y:SHRINE.y,still:'shrine',scale:1,shadow:34,clear:3.0,col:[[0,0,18]],prompt:'Examine shrine',promptFn:callbacks.shrinePrompt,onUse:callbacks.shrineUse,reach:54,idx:0,
      lines:[
        'The crystal hums beneath the towering World Tree. Ancient roots coil around the stone altar.',
        'Faint emerald sparks drift upward, resonating with Mirror Lake, Sunny Pond and the Crystal River.',
        'Bring crystals from the southern bank and rare fish from the lakes to awaken the Shrine.'
      ]
    });
    this.flies.push({x:SHRINE.x,y:SHRINE.y-1},{x:SHRINE.x-2,y:14},{x:SHRINE.x+2,y:14});

    // Flanking Guardian Trees
    add({kind:'ancient',x:62,y:17,still:'tree_ancient',scale:1,shadow:48,clear:3,col:[[0,0,18]]});
    add({kind:'ancient',x:78,y:17,still:'tree_ancient',scale:1,shadow:48,clear:3,col:[[0,0,18]]});
    add({kind:'ancient',x:56,y:12.5,still:'tree_ancient',shadow:44,clear:3,col:[[0,0,18]]});
    add({kind:'ancient',x:84,y:12.5,still:'tree_ancient',shadow:44,clear:3,col:[[0,0,18]]});

    // ---- Planned wilderness landmarks (the open regions now have a clear purpose) ----
    // Pilgrim's Way: tall lantern posts alternate along the road from town up to the Sacred Grove.
    for(const [lx,ly] of [[71.7,31],[68.3,39],[71.7,47],[68.3,55]]){
      add({kind:'prop',x:lx,y:ly,still:'interactive_lamps_001',shadow:16,clear:.8,col:[[0,0,9]],
        prompt:'Road lantern',lines:['A tall lantern lights the pilgrim road up to the Sacred Grove.']});
    }
    // Central Plains: a ring of old standing stones with wildflowers around it.
    add({kind:'prop',x:52.6,y:42.6,still:'interactive_lamps_034',shadow:16,clear:1.3,col:[[0,0,11]],
      prompt:'Rune stone',lines:['Old rune-cut stones ring this hilltop in the Central Plains. Wind hums softly between them.']});
    add({kind:'prop',x:50.6,y:41.4,still:'interactive_world_028',shadow:14,clear:1.0,col:[[0,0,10]]});
    add({kind:'prop',x:54.6,y:41.2,still:'interactive_world_029',shadow:16,clear:1.1,col:[[0,0,11]]});
    add({kind:'prop',x:50.8,y:44.2,still:'interactive_world_029',flip:true,shadow:14,clear:1.0,col:[[0,0,10]]});
    add({kind:'prop',x:54.4,y:44.1,still:'interactive_world_030',shadow:8,clear:.8,col:[[0,0,9]]});
    for(const [fx,fy,fl] of [[51.0,40.1,'flora_purple_flower'],[53.9,39.9,'flora_yellow_flower'],[56.1,42.7,'flora_wildflowers'],[49.3,43.1,'flora_wildflowers'],[52.0,45.5,'flora_yellow_flower'],[55.2,45.0,'flora_purple_flower']])
      this.decor.push({x:fx,y:fy,kind:'flora',flora:fl,scale:1,flip:false});
    // Southgate Fields: Travelers' Rest camp on the west side of the south road.
    add({kind:'prop',x:64.9,y:85.2,still:'interactive_lamps_024',shadow:30,clear:1.8,col:[[0,0,16],[-.7,0,11],[.7,0,11]],
      prompt:"Travelers' Rest",lines:['A canvas shelter for road-weary travelers. Dry firewood is stacked under the tarp.']});
    add({kind:'prop',x:66.4,y:85.9,still:'interactive_lamps_023',shadow:10,clear:.9,col:[[0,0,10]]});
    add({kind:'prop',x:64.2,y:86.6,still:'interactive_world_010',shadow:14,clear:1.0,col:[[0,0,12]]});
    add({kind:'prop',x:67.2,y:84.9,still:'interactive_world_013',shadow:12,clear:.9,col:[[0,0,11]]});
    add({kind:'prop',x:64.2,y:83.6,still:'interactive_lamps_000',shadow:16,clear:.9,col:[[0,0,10]],
      prompt:'Camp lamp',lines:["A quiet lamp keeps the travelers' camp lit."]});
    add({kind:'prop',x:66.9,y:87.3,still:'interactive_world_005',shadow:9,clear:.7,col:[[0,0,9]],
      prompt:'Trail signpost',lines:['Faded paint: "North — Central Town. West — Brookside Farm. East — New Hope Settlement."']});
    for(const [fx,fy,fl] of [[65.6,88.2,'flora_wildflowers'],[67.8,86.2,'flora_yellow_flower'],[63.4,84.6,'flora_purple_flower'],[68.0,83.8,'flora_wildflowers'],[62.8,88.0,'flora_fern_small']])
      this.decor.push({x:fx,y:fy,kind:'flora',flora:fl,scale:1,flip:false});
    // Sunny Meadow: Shepherd's shelter among the dry grass.
    add({kind:'prop',x:117.8,y:88.2,still:'interactive_lamps_024',flip:true,shadow:30,clear:1.8,col:[[0,0,16],[-.7,0,11],[.7,0,11]],
      prompt:"Shepherd's shelter",lines:['A dry shelter for shepherds crossing the Sunny Meadow. A water skin hangs from a post.']});
    add({kind:'prop',x:119.6,y:87.6,still:'interactive_world_013',shadow:12,clear:.9,col:[[0,0,11]]});
    add({kind:'prop',x:116.2,y:86.6,still:'interactive_world_028',shadow:12,clear:.9,col:[[0,0,10]]});
    for(const [fx,fy,fl] of [[119.4,90.2,'flora_wildflowers'],[116.0,90.6,'flora_yellow_flower'],[121.2,85.4,'flora_wildflowers'],[112.4,78.5,'flora_purple_flower'],[126.0,70.4,'flora_wildflowers'],[118.6,62.4,'flora_yellow_flower'],[130.2,82.6,'flora_wildflowers'],[110.6,88.2,'flora_fern_small']])
      this.decor.push({x:fx,y:fy,kind:'flora',flora:fl,scale:1,flip:false});

    // Scenic Rock Clusters
    for(let i=0,n=0;i<420&&n<26;i++){
      const x=6+rng()*(MAP-12),y=6+rng()*(MAP-12);
      if(this.clearOf(x,y,3.2)&&this.decor.every(d=>Math.hypot(d.x-x,d.y-y)>2.5)){
        add({kind:'rocks',x,y,still:'rock_cluster',shadow:22,clear:2.5,col:[[0,0,15]],flip:rng()<.5});
        n++;
      }
    }

    // Forest Deer Herds
    const deerHomes=[[30,28],[110,28],[26,63],[118,63],[56,120],[112,120]];
    deerHomes.forEach(([hx,hy],n)=>{
      this.deer.push({x:hx,y:hy,hx,hy,species:'deer',hp:45,maxHp:45,dead:false,respawn:0,hitT:0,hpShowT:0,fleeT:0,state:'idle',timer:1+rng()*3,tx:hx,ty:hy,flip:false,id:n,rng:randGen(SEED+77+n)});
    });

    // Land fauna are spread evenly across six forest sectors; only boars are hostile.
    const landSectors=[
      {x0:8,x1:42,y0:8,y1:52}, {x0:92,x1:132,y0:8,y1:42}, {x0:82,x1:132,y0:28,y1:66},
      {x0:8,x1:40,y0:108,y1:132}, {x0:44,x1:106,y0:108,y1:132}, {x0:112,x1:134,y0:108,y1:132}
    ];
    let animalId=0;const faunaPlaced=[];
    const freeFaunaSpot=(x0,x1,y0,y1,minD)=>{
      for(let tries=0;tries<500;tries++){
        const x=x0+Math.floor(rng()*(x1-x0)),y=y0+Math.floor(rng()*(y1-y0));
        if(!this.clearOf(x,y,minD))continue;
        if(faunaPlaced.some(q=>Math.hypot(q.x-x,q.y-y)<minD))continue;
        const pt={x,y};faunaPlaced.push(pt);return pt;
      }
      return null;
    };
    const ANIMAL_HP={boar:60,rabbit:14,fox:30,chicken:12};
    const mkAnimal=(pt,species,hostile)=>({...pt,id:animalId++,species,hostile,hp:ANIMAL_HP[species]||20,maxHp:ANIMAL_HP[species]||20,
      dead:false,respawn:0,hitT:0,hpShowT:0,fleeT:0,aggroT:0,state:'idle',timer:1+rng()*4,
      tx:pt.x,ty:pt.y,homeX:pt.x,homeY:pt.y,flip:false,attackCd:rng()*.5,attackT:0,
      vx:(rng()-.5)*.5,vy:(rng()-.5)*.5,rng:randGen(SEED+9100+animalId)});
    // Land fauna spawn in natural groups: one anchor per group, members stay within ~2 tiles of it.
    const addLandAnimal=(species,sectorIndex,count,hostile=false)=>{
      const z=landSectors[sectorIndex];
      const anchor=freeFaunaSpot(z.x0,z.x1,z.y0,z.y1,hostile?5.5:2.8);
      if(!anchor)return;
      this.animals.push(mkAnimal(anchor,species,hostile));
      for(let k=1;k<count;k++){
        for(let t=0;t<30;t++){
          const a=rng()*Math.PI*2,r=1+rng()*1.2,x=Math.round(anchor.x+Math.cos(a)*r),y=Math.round(anchor.y+Math.sin(a)*r);
          if(!this.clearOf(x,y,.9)||faunaPlaced.some(q=>Math.hypot(q.x-x,q.y-y)<.9))continue;
          const pt={x,y};faunaPlaced.push(pt);this.animals.push(mkAnimal(pt,species,hostile));break;
        }
      }
    };
    landSectors.forEach((_,i)=>addLandAnimal('boar',i,1,true));
    landSectors.forEach((_,i)=>addLandAnimal('rabbit',i,2));
    landSectors.forEach((_,i)=>addLandAnimal('fox',i,1));
    landSectors.forEach((_,i)=>addLandAnimal('chicken',i,2));

    // Hens in the farm pen and in the village.
    this.animals.push(mkAnimal({x:42.4,y:77.4},'chicken',false),mkAnimal({x:43.8,y:78.6},'chicken',false),mkAnimal({x:42.9,y:79.2},'chicken',false));
    this.animals.push(mkAnimal({x:55.4,y:61.2},'chicken',false),mkAnimal({x:56.0,y:62.0},'chicken',false));

    // Fish are not drawn on the water: the lake, ponds and river show only fish shadows (js/fishing.js FishShadowPool).
    const b=this.resources.find(r=>r.kind==='bush');
    if(b)this.flies.push({x:b.x,y:b.y});
  }

  build(callbacks){
    this.world=[];
    this.resources=[];
    this.decor=[];
    this.tileGrid=new Array(MAP*MAP);
    this.waterDepth=new Uint8Array(MAP*MAP);

    // Reset NPC patrol starting points cleanly
    const resetNpc=(n,x,y,face)=>Object.assign(n,{x,y,face,walk:0,talking:false,state:'idle',timer:2.2,tx:x,ty:y,stuck:0});
    resetNpc(this.npc,this.npc.homeX,this.npc.homeY,'down');
    Object.assign(this.femaleNpc,{x:61.4,y:81.2,face:'left',walk:0,running:false,talkTimer:0,wpIdx:0,waitTimer:2.5});
    Object.assign(this.maleNpc,{x:68.4,y:60.4,face:'down',walk:0,running:false,talkTimer:0,wpIdx:0,waitTimer:2.8});
    this.anglerNpc.x=30.0;this.anglerNpc.y=73.2;

    this.groundLayer.fill(0);this.elevationLayer.fill(0);this.bridgeLayer.fill(0);
    const CODE={grass:0,grass2:1,dirt:2,stone:3,water:4,sand:5,gravel:6,moss:7,mud:8,savanna:9};
    const nearWaterRing=(x,y)=>{
      for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
        if(Math.hypot(dx,dy)<=1.5&&isLakeOrRiver(x+dx,y+dy))return true;
      }
      return false;
    };
    // Marsh ring around the small ponds: mud flats just outside the sandy shore.
    const nearPondWet=(x,y)=>{
      for(const p of PONDS){
        if(((x-p.x)/(p.rx+2.8))**2+((y-p.y)/(p.ry+2.6))**2<=1)return vnoise(x,y,5,7)>0.35;
      }
      return false;
    };
    for(let y=0;y<MAP;y++){
      for(let x=0;x<MAP;x++){
        // Terrain is built from large smooth patches (value-noise), never from a per-tile hash.
        const northGrove=(y<=54&&(x<=42||x>=92))||(y<=28&&x>=52&&x<=88);
        const eastWood=(x>=82&&x<=134&&y>=26&&y<=66);
        const southWood=(y>=107&&((x>=8&&x<=40)||(x>=110&&x<=134)));
        const southQuarry=(y>=107&&x>=44&&x<=106);
        const sunnyMeadow=(x>=104&&x<=136&&y>=38&&y<=104);   // dry wild meadow east of East Brook, around Sunny Pond
        let type='grass';
        if(sunnyMeadow){
          type=vnoise(x,y,9,3)>0.36?'savanna':'grass';     // dry grass with green pockets
        }else if(northGrove||eastWood||southWood){
          // Deep uninhabited woods: forest grass with mossy patches.
          if(vnoise(x,y,8,5)>0.64)type='moss';
          else if(vnoise(x,y,12,1)>0.52)type='grass2';
        }else if(southQuarry&&vnoise(x,y,10,2)>0.6)type='gravel';

        const inTown=x>=TOWN.x0&&x<=TOWN.x1&&y>=TOWN.y0&&y<=TOWN.y1;
        // Road network: every road is 2 tiles wide and lines up with the tile-aligned bridges.
        const onLaneNS=(x===69||x===70)&&y>=24&&y<=128;          // two parallel tracks: shrine <-> town <-> south road
        const onLaneEW=(y===69||y===70)&&x>=42&&x<=122;          // east-west road: village <-> town <-> settlement <-> brook bridge
        const onWestTrail=(x===43||x===44)&&y>=81&&y<=120;       // pen south side -> west bridge -> quarries
        const onEastTrail=(x===109||x===110)&&y>=71&&y<=126;     // east road -> east bridge -> south-east
        const onFarmPath=x>=52&&x<=53&&y>=71&&y<=78;
        const onPenPath=x>=43&&x<=44&&y>=71&&y<=75;              // road to the pen gate
        const onVillagePath=x>=51&&x<=52&&y>=66&&y<=69;
        const onSettleNS=x>=87&&x<=88&&y>=71&&y<=94;
        const onSettleEW=y>=85&&y<=86&&x>=82&&x<=96;
        const onShrineCourt=Math.hypot(x-70,y-17.5)<=6.4;
        const onVillageSquare=Math.hypot(x-51.5,y-63.0)<=2.6;
        const inFarmField=x>=FARM.x0&&x<=FARM.x1&&y>=FARM.y0&&y<=FARM.y1;

        // Packed earth: farm yard, field, pen and small side paths keep the dirt family.
        const dirtLane=onFarmPath||onPenPath||onVillagePath||onSettleNS||onSettleEW||inFarmField;
        if(dirtLane||onBridge(x,y))type='dirt';
        if(inTown||onShrineCourt||onVillageSquare)type='stone';
        if((type==='grass'||type==='grass2'||type==='savanna'||type==='moss')&&!isLakeOrRiver(x,y)){
          if(nearWaterRing(x,y))type=vnoise(x,y,5,4)>0.62?'mud':'sand';  // sand shore with occasional mud patches
          else if(nearPondWet(x,y))type='mud';                            // marshy ring around the small ponds
        }
        if(onBridge(x,y))type='dirt';
        if(isLakeOrRiver(x,y))type='water';
        // Road pieces come from the ground sheet's own path cluster: 1 = track along Y, 2 = track along X, 3 = crossroads.
        // Main roads keep the wild ground family beneath the track, so every biome shows its own road tiles.
        let road=0;
        if(type!=='water'&&!onBridge(x,y)&&!onDock(x,y)){
          const ns=onLaneNS||onWestTrail||onEastTrail||(dirtLane&&!inFarmField&&!onSettleEW);
          const ew=onLaneEW||onSettleEW;
          if(ns&&ew)road=3;else if(ns)road=1;else if(ew)road=2;
        }

        const t={x,y,type,road};
        this.world.push(t);
        this.tileGrid[y*MAP+x]=t;
        this.groundLayer[y*MAP+x]=CODE[type];
        const bi=BRIDGES.findIndex(br=>Math.abs(x-br.x)<=br.hw&&Math.abs(y-br.y)<=br.hh);
        if(bi>=0)this.bridgeLayer[y*MAP+x]=bi+1;
        if(x>=SHRINE_PLATEAU.x0&&x<=SHRINE_PLATEAU.x1&&y>=SHRINE_PLATEAU.y0&&y<=SHRINE_PLATEAU.y1)this.elevationLayer[y*MAP+x]=SHRINE_PLATEAU.level;
      }
    }

    for(let y=0;y<MAP;y++){
      for(let x=0;x<MAP;x++){
        if(this.tileGrid[y*MAP+x].type!=='water'){this.waterDepth[y*MAP+x]=0;continue;}
        let nearLand=false;
        for(let dy=-1;dy<=1;dy++){
          for(let dx=-1;dx<=1;dx++){
            const nx=x+dx,ny=y+dy;
            if(nx>=0&&ny>=0&&nx<MAP&&ny<MAP&&this.tileGrid[ny*MAP+nx].type!=='water'){
              nearLand=true;break;
            }
          }
          if(nearLand)break;
        }
        this.waterDepth[y*MAP+x]=nearLand?1:2;
      }
    }

    const rng=randGen(SEED),placed=[];
    const farFromAll=(x,y,minD)=>{
      if(reservedAt(x,y))return false;
      if(Math.hypot(x-SPAWN.x,y-SPAWN.y)<4)return false;
      for(const n of this.getNpcs()){
        if(Math.hypot(x-n.x,y-n.y)<3.8)return false;
      }
      for(const p of placed)if(Math.hypot(p.x-x,p.y-y)<minD)return false;
      return true;
    };
    const freeInZone=(xMin,xMax,yMin,yMax,minD=3.6)=>{
      for(let i=0;i<400;i++){
        const x=xMin+Math.floor(rng()*(xMax-xMin));
        const y=yMin+Math.floor(rng()*(yMax-yMin));
        if(!farFromAll(x,y,minD))continue;
        const pt={x,y};placed.push(pt);return pt;
      }
      return null;
    };

    // Natural clusters: resources are grouped around a few cluster centres with open clearings between them
    // (cluster ring radius >= 1.8 keeps a walkable glade in the middle; centres are >= 11 tiles apart).
    const cluster=(zone,wantCenters,total,minRing,maxRing,minD,make)=>{
      const [xMin,xMax,yMin,yMax]=zone,centres=[];
      for(let i=0;i<120&&centres.length<wantCenters;i++){
        const cx=xMin+3+rng()*(xMax-xMin-6),cy=yMin+3+rng()*(yMax-yMin-6);
        if(reservedAt(cx,cy))continue;
        if(centres.some(c=>Math.hypot(c.x-cx,c.y-cy)<11))continue;
        centres.push({x:cx,y:cy});
      }
      let n=0;const per=Math.ceil(total/Math.max(1,centres.length));
      for(const c of centres){
        for(let k=0;k<per&&n<total;k++){
          for(let tries=0;tries<40;tries++){
            const a=rng()*Math.PI*2,r=minRing+rng()*(maxRing-minRing);
            const x=Math.round(c.x+Math.cos(a)*r),y=Math.round(c.y+Math.sin(a)*r);
            if(x<xMin||x>xMax||y<yMin||y>yMax)continue;
            if(!farFromAll(x,y,minD))continue;
            placed.push({x,y});make({x,y},n++);break;
          }
        }
      }
    };
    const mkTree=(off)=>(p,i)=>this.resources.push({...p,kind:'tree',variant:(i+off)%3,charges:3,max:3,respawn:0,action:1.5,collider:8});
    const oreTypes=['stone','coal','copper','iron','gold'];
    const mkRock=(p,i)=>this.resources.push({...p,kind:'rock',mineral:oreTypes[i%oreTypes.length],charges:3,max:3,respawn:0,action:2,collider:8});
    // Whispering Woods: timber groves (small / medium / large oaks mixed inside each cluster)
    cluster([8,50,8,66],8,30,1.8,4.4,3.0,mkTree(0));        // Whispering Woods + western woods (north of Mirror Lake)
    cluster([44,60,30,54],2,7,1.8,4.0,3.0,mkTree(1));       // Central Plains copse
    cluster([88,134,4,26],4,11,1.8,4.4,3.0,mkTree(1));      // Northern Woods
    cluster([92,132,8,42],5,18,1.8,4.4,3.0,mkTree(1));      // north-eastern woods (around Sunny Pond)
    cluster([82,132,26,66],4,15,1.8,4.4,3.0,mkTree(2));     // eastern woods
    cluster([80,102,32,66],2,6,1.8,4.2,3.0,mkTree(0));      // Eastern Woods gap
    cluster([106,134,68,94],2,6,1.8,4.2,3.0,mkTree(2));     // Sunny Meadow oaks
    cluster([8,40,108,132],3,11,1.8,4.4,3.0,mkTree(0));     // southern woods (west of the quarries)
    cluster([110,132,108,132],2,8,1.8,4.4,3.0,mkTree(1));   // far south-east woods
    cluster([52,88,6,28],2,7,1.8,4.2,3.0,mkTree(2));        // grove around the shrine
    // Southern quarries: rocks in outcrop clusters
    cluster([46,78,108,132],4,15,1.6,3.6,3.0,mkRock);
    cluster([84,106,108,132],3,11,1.6,3.6,3.0,mkRock);
    // Berry bushes: small thickets all over the woods
    cluster([12,128,10,130],10,34,1.3,2.6,2.0,(p)=>this.resources.push({...p,kind:'bush',charges:2,max:2,respawn:0,action:1,collider:0}));
    // Perimeter scenic trees hug the outer border of the map instead of sprinkling the playable area
    cluster([5,135,4,10],4,12,1.8,4.2,3.2,(p,i)=>this.decor.push({...p,kind:'tree',variant:i%3}));
    cluster([5,135,130,136],4,12,1.8,4.2,3.2,(p,i)=>this.decor.push({...p,kind:'tree',variant:(i+1)%3}));
    cluster([4,10,11,129],4,10,1.8,4.2,3.2,(p,i)=>this.decor.push({...p,kind:'tree',variant:(i+2)%3}));
    cluster([130,136,11,129],4,10,1.8,4.2,3.2,(p,i)=>this.decor.push({...p,kind:'tree',variant:i%3}));

    // World flora from plant_and_shrub_variants_sheet.webp (measured static crops).
    const floraTypes=['flora_fern_small','flora_fern_large','flora_yellow_flower','flora_purple_flower','flora_wildflowers','flora_mushroom_red','flora_mushroom_brown','flora_mushroom_glow'];
    for(let i=0;i<120;i++){
      const p=freeInZone(6,134,7,133,1.7);
      if(p)this.decor.push({...p,kind:'flora',flora:floraTypes[i%floraTypes.length],scale:i%9===0?1.05:1,flip:(i&1)===1});
    }

    // Crystal Ore Veins (southern banks, both sides of the Crystal River + northern foothills)
    const crystalSpots=[
      [48,110],[60,112],[48,118],[62,120],[76,113],[86,114],[96,110],[96,120],[112,112],[122,118],[40,118],[92,124],
      [56,118],[66,112],[80,120],[118,110],
      [58,32],[82,32],[46,24],[94,24]
    ];
    for(const [tx,ty] of crystalSpots){
      if(!reservedAt(tx,ty)){
        this.resources.push({x:tx,y:ty,kind:'crystal',charges:3,max:3,respawn:0,action:3,collider:8});
        this.decor=this.decor.filter(d=>Math.hypot(d.x-tx,d.y-ty)>3.0);
      }
    }

    this.waterTiles=this.world.filter(t=>t.type==='water');
    this.world.sort((a,b)=>(a.x+a.y)-(b.x+b.y));
    this.initFarmPlots();
    this.placeScenery(rng,callbacks);
    this.rebuildSpatialGrids();
    this.buildMinimapCache();
    this.buildZoneOverlay();
  }

  updatePatrolNpc(n,dt,player){
    if(n.talkTimer>0){
      n.talkTimer=Math.max(0,n.talkTimer-dt);
      n.walk=0;
      const dx=player.x-n.x,dy=player.y-n.y;
      const sx=(dx-dy),sy=(dx+dy);
      if(Math.abs(sy)>Math.abs(sx))n.face=sy<0?'up':'down';
      else n.face=sx<0?'left':'right';
      return;
    }

    if(n.waitTimer>0){
      n.waitTimer-=dt;
      n.walk=0;
      return;
    }

    const wp=n.waypoints[n.wpIdx];
    const dx=wp.x-n.x,dy=wp.y-n.y,dist=Math.hypot(dx,dy);
    if(dist<0.18){
      n.x=wp.x;n.y=wp.y;
      n.walk=0;
      n.waitTimer=2.4+(n.wpIdx%2)*1.1;
      n.wpIdx=(n.wpIdx+1)%n.waypoints.length;
      return;
    }

    const spd=1.35*dt;
    const nx=n.x+(dx/dist)*spd,ny=n.y+(dy/dist)*spd;
    if(distIso({x:nx,y:ny},player)<20||this.blockedAt(nx,ny,n)){
      n.walk=0;
      return;
    }
    n.x=nx;n.y=ny;
    n.walk+=dt;

    const sx=(dx-dy),sy=(dx+dy);
    if(Math.abs(sy)>Math.abs(sx))n.face=sy<0?'up':'down';
    else n.face=sx<0?'left':'right';
  }

  // Elder Moss: idle <-> patrol state machine inside MOSS_PATROL (town square). Picks only valid, clear, water-free targets,
  // yields to the player, and freezes + turns to face the player while a dialogue/quest talk is active.
  updateElderMoss(dt,player){
    const n=this.npc,P=MOSS_PATROL;
    const faceToward=(tx,ty)=>{const dx=tx-n.x,dy=ty-n.y,sx=(dx-dy)*32,sy=(dx+dy)*16;n.face=Math.abs(sy)>Math.abs(sx)?(sy<0?'up':'down'):(sx<0?'left':'right');};
    if(n.talking){n.walk=0;n.state='talk';faceToward(player.x,player.y);return;}
    if(n.state==='talk'){n.state='idle';n.timer=1.5+n.rng()*1.5;}
    if(n.state==='idle'){
      n.walk=0;n.timer-=dt;
      if(n.timer>0)return;
      for(let i=0;i<14;i++){
        const tx=P.x0+n.rng()*(P.x1-P.x0),ty=P.y0+n.rng()*(P.y1-P.y0);
        if(Math.hypot(tx-n.x,ty-n.y)<1.2||Math.hypot(tx-CAMPFIRE.x,ty-CAMPFIRE.y)<1.9)continue;
        if(this.blockedAt(tx,ty,n)||distIso({x:tx,y:ty},player)<44)continue;
        let clear=true;const L=Math.hypot(tx-n.x,ty-n.y),steps=Math.ceil(L/.35);
        for(let k=1;k<=steps;k++){
          const px=n.x+(tx-n.x)*k/steps,py=n.y+(ty-n.y)*k/steps;
          if(this.blockedAt(px,py,n)||Math.hypot(px-CAMPFIRE.x,py-CAMPFIRE.y)<1.5){clear=false;break;}
        }
        if(!clear)continue;
        n.tx=tx;n.ty=ty;n.state='walk';n.timer=12;n.stuck=0;faceToward(tx,ty);return;
      }
      n.timer=1+n.rng()*1.5; // no valid target this time, retry soon
      return;
    }
    // walk
    n.timer-=dt;
    const dx=n.tx-n.x,dy=n.ty-n.y,l=Math.hypot(dx,dy);
    if(l<.12||n.timer<=0){n.state='idle';n.walk=0;n.timer=2.5+n.rng()*3.5;return;}
    const step=Math.min(l,.85*dt),nx=n.x+dx/l*step,ny=n.y+dy/l*step;
    if(this.blockedAt(nx,ny,n)||distIso({x:nx,y:ny},player)<24){
      n.walk=0;n.stuck+=dt;if(n.stuck>1.6){n.state='idle';n.timer=1.5;}return;
    }
    n.stuck=0;n.x=nx;n.y=ny;n.walk+=dt;faceToward(n.tx,n.ty);
  }

  // ---- Combat helpers (used by the ATK button) ----
  attackableTargets(){
    const out=[];
    for(const a of this.animals)if(a.maxHp&&!a.dead)out.push(a);
    for(const d of this.deer)if(!d.dead)out.push(d);
    return out;
  }
  // fsx,fsy: unit SCREEN-space facing vector. Anything within 26px is always hit (point-blank); otherwise it must sit inside the facing cone.
  findAttackTarget(px,py,fsx,fsy,range,minDot){
    let best=null,bd=Infinity;
    for(const t of this.attackableTargets()){
      const s=iso(t.x-px,t.y-py),d=Math.hypot(s.x,s.y);
      if(d>range)continue;
      const dot=d<1?1:(s.x*fsx+s.y*fsy)/d;
      if(d>26&&dot<minDot)continue;
      if(d<bd){bd=d;best=t;}
    }
    return best;
  }
  damageTarget(t,dmg,fromX,fromY){
    t.hp=Math.max(0,t.hp-dmg);t.hitT=.24;t.hpShowT=3;
    const dx=t.x-fromX,dy=t.y-fromY,l=Math.max(.001,Math.hypot(dx,dy)),nx=t.x+dx/l*.4,ny=t.y+dy/l*.4;
    if(!this.blockedAt(nx,ny)){t.x=nx;t.y=ny;}
    if(t.species==='boar')t.aggroT=8;else t.fleeT=2.5;
    if(t.hp<=0){t.dead=true;t.respawn=45;return true;}
    return false;
  }

  update(dt,player,onPlayerDamage){
    for(const r of this.resources){
      if(r.charges===0&&r.respawn>0){
        r.respawn-=dt;
        if(r.respawn<=0){r.charges=r.max;r.respawn=0;}
      }
    }
    for(const fp of this.farmPlots){
      if(fp.soil==='watered'&&fp.stage>=1&&fp.stage<4){
        fp.grow+=dt;
        if(fp.grow>=8.0){fp.grow=0;fp.stage++;}
      }
    }
    this.updateElderMoss(dt,player);
    this.updatePatrolNpc(this.femaleNpc,dt,player);
    this.updatePatrolNpc(this.maleNpc,dt,player);

    for(const a of this.animals){
      if(a.dead){a.respawn-=dt;if(a.respawn<=0){a.dead=false;a.hp=a.maxHp;a.x=a.homeX;a.y=a.homeY;a.state='idle';a.timer=1;a.aggroT=0;a.fleeT=0;}continue;}
      // Performance: only simulate animals near the player. Distant animals stay in place until the player approaches.
      if(Math.abs(a.x-player.x)>28||Math.abs(a.y-player.y)>28)continue;
      if(a.hitT>0)a.hitT=Math.max(0,a.hitT-dt);
      if(a.hpShowT>0)a.hpShowT=Math.max(0,a.hpShowT-dt);
      if(a.fleeT>0)a.fleeT=Math.max(0,a.fleeT-dt);
      if(a.aggroT>0)a.aggroT=Math.max(0,a.aggroT-dt);
      a.timer-=dt;
      if(a.attackCd>0)a.attackCd=Math.max(0,a.attackCd-dt);
      if(a.attackT>0)a.attackT=Math.max(0,a.attackT-dt);
      if(a.species==='boar'){
        // A boar acquires the player only inside a 2x2-tile square (±2 tiles on each axis).
        const inAggro=(Math.abs(player.x-a.x)<=2&&Math.abs(player.y-a.y)<=2)||a.aggroT>0;
        const dx=player.x-a.x,dy=player.y-a.y,dist=Math.hypot(dx,dy);
        if(inAggro&&a.attackT<=0){
          if(dist<=.78){
            if(a.state!=='attack')a.attackT=.42;
            a.state='attack';
            if(a.attackCd<=0){a.attackCd=1.45;if(typeof onPlayerDamage==='function')onPlayerDamage(8,'Wild boar');}
          }else{
            a.state='charge';
            const step=1.65*dt,nx=a.x+dx/Math.max(.001,dist)*step,ny=a.y+dy/Math.max(.001,dist)*step;
            if(!this.blockedAt(nx,ny)){a.x=nx;a.y=ny;a.flip=(dx-dy)<0;}
          }
        }else if(!inAggro&&a.state!=='attack'){
          if(a.state==='charge'){a.state='idle';a.timer=1.2;}
          if(a.state==='idle'&&a.timer<=0){
            const r=a.rng,ang=r()*Math.PI*2,rad=1+r()*2;
            a.tx=Math.max(5,Math.min(MAP-5,a.homeX+Math.cos(ang)*rad));
            a.ty=Math.max(5,Math.min(MAP-5,a.homeY+Math.sin(ang)*rad));a.state='walk';a.timer=5;
          }
          if(a.state==='walk'){
            const wx=a.tx-a.x,wy=a.ty-a.y,wl=Math.hypot(wx,wy);
            if(wl<.15||a.timer<=0){a.state='idle';a.timer=2+a.rng()*3;}
            else{const nx=a.x+wx/wl*.55*dt,ny=a.y+wy/wl*.55*dt;if(!this.blockedAt(nx,ny)){a.x=nx;a.y=ny;a.flip=(wx-wy)<0;}}
          }
        }
        if(a.state==='attack'&&a.attackT<=0)a.state='idle';
      }else{
        // Peaceful wildlife state machine: idle -> look -> walk; close approach -> run away.
        const pdx=a.x-player.x,pdy=a.y-player.y,near=(Math.abs(pdx)<=2.5&&Math.abs(pdy)<=2.5)||a.fleeT>0;
        if(near){
          const l=Math.max(.001,Math.hypot(pdx,pdy)),nx=a.x+pdx/l*1.05*dt,ny=a.y+pdy/l*1.05*dt;
          if(!this.blockedAt(nx,ny)){a.x=nx;a.y=ny;a.flip=(pdx-pdy)<0;}
          a.state='run';a.timer=.65;
        }else if(a.state==='run'){
          a.state='idle';a.timer=1.2+a.rng()*1.2;
        }else if(a.state==='idle'){
          if(a.timer<=0){a.state='look';a.timer=.55+a.rng()*.9;}
        }else if(a.state==='look'){
          if(a.timer<=0){
            if(a.rng()<.28){a.state='idle';a.timer=1.5+a.rng()*2.5;}
            else{const r=a.rng,ang=r()*Math.PI*2,rad=.6+r()*2.2;a.tx=a.homeX+Math.cos(ang)*rad;a.ty=a.homeY+Math.sin(ang)*rad;a.timer=2.5+r()*3.5;a.state='walk';}
          }
        }else if(a.state==='walk'){
          const dx=a.tx-a.x,dy=a.ty-a.y,l=Math.hypot(dx,dy);
          if(l<.12||a.timer<=0){a.state='idle';a.timer=1.5+a.rng()*3;}
          else{const nx=a.x+dx/l*.48*dt,ny=a.y+dy/l*.48*dt;if(!this.blockedAt(nx,ny)){a.x=nx;a.y=ny;a.flip=(dx-dy)<0;}}
        }
      }
    }

    for(const d of this.deer){
      if(d.dead){d.respawn-=dt;if(d.respawn<=0){d.dead=false;d.hp=d.maxHp;d.x=d.hx;d.y=d.hy;d.state='idle';d.timer=1;d.fleeT=0;}continue;}
      // Performance: only simulate deer near the player.
      if(Math.abs(d.x-player.x)>28||Math.abs(d.y-player.y)>28)continue;
      if(d.hitT>0)d.hitT=Math.max(0,d.hitT-dt);
      if(d.hpShowT>0)d.hpShowT=Math.max(0,d.hpShowT-dt);
      if(d.fleeT>0)d.fleeT=Math.max(0,d.fleeT-dt);
      d.timer-=dt;
      const pdx=d.x-player.x,pdy=d.y-player.y,near=(Math.abs(pdx)<=3&&Math.abs(pdy)<=3)||d.fleeT>0;
      if(near){
        const l=Math.max(.001,Math.hypot(pdx,pdy)),nx=d.x+pdx/l*1.35*dt,ny=d.y+pdy/l*1.35*dt;
        if(!this.blockedAt(nx,ny)){d.x=nx;d.y=ny;d.flip=(pdx-pdy)<0;}
        d.state='run';d.timer=.8;
      }else if(d.state==='run'){
        d.state='idle';d.timer=1.4+d.rng()*1.5;
      }else if(d.state==='idle'&&d.timer<=0){
        d.state='look';d.timer=.7+d.rng()*1.0;
      }else if(d.state==='look'&&d.timer<=0){
        const r=d.rng,a=r()*6.283,m=1+r()*3.0;
        d.tx=Math.max(4,Math.min(MAP-4,d.hx+Math.cos(a)*m));
        d.ty=Math.max(4,Math.min(MAP-4,d.hy+Math.sin(a)*m));d.state='walk';d.timer=5+r()*3;
      }else if(d.state==='walk'){
        const dx=d.tx-d.x,dy=d.ty-d.y,l=Math.hypot(dx,dy);
        if(l<.12||d.timer<=0){d.state='idle';d.timer=2+d.rng()*4;continue;}
        const nx=d.x+dx/l*.9*dt,ny=d.y+dy/l*.9*dt;
        if(this.blockedAt(nx,ny)){d.state='idle';d.timer=1.5+d.rng()*2;continue;}
        d.x=nx;d.y=ny;const sx=(dx-dy);if(Math.abs(sx)>.05)d.flip=sx<0;
      }
    }
  }
}

PW.worldMap=new WorldMap();
PW.worldMap.SHRINE=SHRINE;
// Lowercase alias kept for js/dungeon.js gate placement (PW.worldmap.terrainAt/reserved/SHRINE).
PW.worldmap=PW.worldMap;
PW.worldMap.LAYOUT={PLAZA,TOWN,VILLAGE,FARM,SETTLE,PEN,CAMPFIRE,SHRINE,SHRINE_PLATEAU,MOSS_PATROL,LAKE,PONDS,DOCKS,BUILDINGS,PLOT_PLANS,PLOT_COORDS};
PW.worldMap.ZONES=ZONES;PW.worldMap.DOCKS=DOCKS;
PW.mapUtils={MAP,SEED,SPAWN,BRIDGES,DOCKS,LAKE,PONDS,hash,randGen,iso,distIso,isLakeOrRiver,whichWater,riverY,brookX,onBridge,onDock,nearBridgeApproach,inWater,reservedAt,reserved:reservedAt};
})();
