/* Pixel World P4 - lazy asset loader for low-RAM machines.
   Single source of truth for sprite paths/sizes/anchors is assets/atlas.js.
   A.start() loads only the core gameplay set (terrain, player, NPC, animals, trees, resources).
   Every other sprite sheet (buildings, furniture, interactive props, items, structures, VFX, monsters)
   is requested on first use from A.still()/A.anim() and stays cached afterwards.
   Missing/invalid assets never throw: get() returns null and the renderer falls back to procedural sprites. */
(function(){
'use strict';
const PW=window.PW=window.PW||{};
const atlas=window.PW_ATLAS||{stills:{},anims:{}};
const A={_srcs:{},_jobs:{},atlas,terrain:window.PW_ATLAS&&window.PW_ATLAS.terrain,images:{},animEntries:{},failed:[],total:0,done:0,pending:0,ready:false,base:'assets/'};
// Core set = only what the first town screen draws (terrain, flora, trees, the player's idle/walk rows and Elder Moss).
// Every other sheet (houses, fences, props, items, VFX, animals, the other NPCs, action rows) loads on first use.
const CORE_STILL=/^(terrain_|flora_|tree_oak$|tree_ancient$)/;
const CORE_ANIM=/^(?:tree_(?:small|medium|large)_sway|player_idle_(?:down|up|left|right|down_left|down_right|up_left|up_right)|player_walk_(?:down|up|left|right|down_left|down_right|up_left|up_right|side)|moss_)/;
function finish(id,im,entry,key){
  if(!im){A.failed.push(id);console.warn('[assets] failed to load',id,entry.src);return;}
  // Resolve horizontal sprite strips and declared multi-row grids to concrete frame geometry.
  let e=entry;
  if(entry.autoGrid||(!entry.fw&&entry.cols&&entry.rows&&entry.n)){
    const cols=Number(entry.cols||1),rows=Number(entry.rows||1);
    if(!Number.isInteger(cols)||cols<1||!Number.isInteger(rows)||rows<1||im.naturalWidth<cols||im.naturalHeight<rows){
      A.failed.push(id+' (invalid autoGrid)');
      console.warn('[assets] invalid autoGrid',id,{cols,rows,width:im.naturalWidth,height:im.naturalHeight});
      return;
    }
    const fw=Math.floor(im.naturalWidth/cols),fh=Math.floor(im.naturalHeight/rows);
    const n=Number(entry.n||cols*rows),targetH=Number(entry.targetH||fh);
    e=Object.assign({},entry,{fw,fh,n,cols,scale:fh/targetH,ax:fw/2,ay:entry.footY!=null?entry.footY:fh}); // footY = sole row inside the cell (default: bottom edge)
    delete e.autoGrid;delete e.targetH;delete e.deMatte;
  }
  // Animation entries reference a region INSIDE a complete source sheet.
  // Validate that the required frame rectangle fits; do not require the
  // source image to equal the dimensions of one animation row.
  const isAnim=Number.isInteger(e.fw)&&Number.isInteger(e.fh)&&Number.isInteger(e.cols)&&Number.isInteger(e.n);
  const requiredW=isAnim?e.fw*e.cols:e.w;
  const requiredH=isAnim?e.fh*((e.row0||0)+Math.ceil(e.n/e.cols)):e.h;
  const isCrop=Number.isInteger(e.sx)&&Number.isInteger(e.sy)&&Number.isInteger(e.sw)&&Number.isInteger(e.sh);
  const badW=isCrop?(e.sx<0||e.sw<=0||e.sx+e.sw>im.naturalWidth):(isAnim?requiredW>im.naturalWidth:e.w?im.naturalWidth!==e.w:false);
  const badH=isCrop?(e.sy<0||e.sh<=0||e.sy+e.sh>im.naturalHeight):(isAnim?requiredH>im.naturalHeight:e.h?im.naturalHeight!==e.h:false);
  const badFrames=Array.isArray(e.frames)&&e.frames.some(fr=>{
    const [sx,sy,sw,sh]=Array.isArray(fr)?fr:[fr.sx,fr.sy,fr.sw,fr.sh];
    const hasAnchor=Array.isArray(fr)
      ?fr.length>=6&&Number.isFinite(fr[4])&&Number.isFinite(fr[5])
      :Number.isFinite(fr.offsetX)&&Number.isFinite(fr.offsetY)&&fr.pivotX===0.5&&fr.pivotY===1;
    return !hasAnchor||![sx,sy,sw,sh].every(Number.isFinite)||sx<0||sy<0||sw<=0||sh<=0||sx+sw>im.naturalWidth||sy+sh>im.naturalHeight;
  });
  if(!im.naturalWidth||!im.naturalHeight||badW||badH||badFrames){
    A.failed.push(id+' (size mismatch)');
    console.warn('[assets] invalid size',id,{required:[requiredW,requiredH],actual:[im.naturalWidth,im.naturalHeight]});
  } else {
    A.images[key]=im;
    if(id.startsWith('a:'))A.animEntries[id.slice(2)]=e;
  }
}
// Start loading one entry (idempotent). One Image per source file, shared by all entries on that sheet.
function job(key,entry){
  let j=A._jobs[key];
  if(j)return j;
  A.total++;A.pending++;
  let p=A._srcs[entry.src];
  if(!p){p=A._srcs[entry.src]=new Promise(res=>{
    const im=new Image();
    im.onload=()=>res(im);
    im.onerror=()=>res(null);
    im.src=A.base+entry.src;
  });}
  j=A._jobs[key]=p.then(im=>{finish(key,im,entry,key);A.done++;A.pending--;});
  return j;
}
A.start=function(){
  if(A._started)return A._startPromise;
  A._started=true;
  const jobs=[];
  for(const [id,e] of Object.entries(atlas.stills))if(CORE_STILL.test(id))jobs.push(job('s:'+id,e));
  for(const [id,e] of Object.entries(atlas.anims))if(CORE_ANIM.test(id))jobs.push(job('a:'+id,e));
  A._startPromise=Promise.all(jobs).then(()=>{A.ready=true;});
  return A._startPromise;
};
A.still=id=>{const e=atlas.stills[id];if(!e)return null;const im=A.images['s:'+id];if(!im){job('s:'+id,e);return null;}return{e,im};};
A.anim=id=>{const im=A.images['a:'+id];if(!im){const e=atlas.anims[id];if(!e)return null;job('a:'+id,e);return null;}const e=A.animEntries[id]||atlas.anims[id];return e?{e,im}:null;};
A.url=id=>{const e=atlas.stills[id];return e?A.base+e.src:'';};
A.status=()=>A.total?`${A.done-A.failed.length}/${A.total} assets${A.failed.length?' ('+A.failed.length+' failed)':''}`:'no assets';
PW.assets=A;
})();
