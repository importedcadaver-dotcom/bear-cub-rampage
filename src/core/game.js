import { createGameState } from './state.js';
import { createSaveStore } from '../persistence/saveStore.js';
import { createFieldGuide, fieldHint } from '../ui/fieldGuide.js';
import { createAudioSystem } from '../audio/audio.js';
import { createNotificationSystem } from '../ui/notifications.js';
import { createSkillBranches, createTasks, DEN_ITEMS, quotaFor, initialSpawnCount, guardSpawnChance, xpRequired, XP_REWARDS } from '../systems/progression.js';
import { createJournalStore, JOURNAL_CATEGORIES, JOURNAL_ENTRIES, REGION_JOURNAL_IDS } from '../persistence/journalStore.js';
import { createDialogueSystem } from '../systems/dialogue.js';
import { WORLD_WIDTH, WORLD_HEIGHT, REGION_ORDER, REGION_NAMES, ZONES, ZONE_LORE, LORE_SPECS, ROLES, RARE_SPEECH, ROAD_LOOP, LOT_LOOP, CAR_COLORS, GUARD_PROFILES } from '../world/parkData.js';
import { applyHumanHit, resolveHumanDefeat } from '../systems/combat.js';
import { updateSiblings as runSiblingAI, staggerSibling } from '../systems/siblingAI.js';
import { createSpatialIndex } from '../systems/spatialIndex.js';
import { updateHumans as runHumanAI } from '../systems/humanAI.js';
import { buildTraffic as initializeTraffic, updateTraffic as advanceTraffic, vehicleContact } from '../systems/traffic.js';

export function startGame() {
'use strict';
const state = createGameState();
const testMode = window.__BCR_TEST_MODE__ === true || new URLSearchParams(location.search).has('test');
const saveStore = createSaveStore();
const snd = createAudioSystem(state);
const { toast, renderToasts, clearToasts, tickToasts } = createNotificationSystem(state, (id) => document.getElementById(id));
const journalStore = createJournalStore();
const journalKnown = new Set(journalStore.list().filter(entry => entry.discovered).map(entry => entry.id));
const journalAttempted = new Set();
const dialogue = createDialogueSystem();
let journalReturnMode = 'menu';
let journalCategory = 'regions';
let journalSelectedId = null;
function discoverJournal(id, announce = true) {
  if (journalKnown.has(id) || journalAttempted.has(id)) return false;
  journalAttempted.add(id);
  const added = journalStore.discover(id, state.wave || 1);
  if (added) journalKnown.add(id);
  if (added) {
    snd.cue?.('discovery');
    if (announce) {
      const entry = JOURNAL_ENTRIES.find(item => item.id === id);
      toast('Field journal updated · ' + (entry?.title || 'New entry'), 1);
    }
  }
  return added;
}
const $=id=>document.getElementById(id),canvas=$('game'),ctx=canvas.getContext('2d'),TAU=Math.PI*2,W=WORLD_WIDTH,H=WORLD_HEIGHT;
let renderIndex=null,renderWindowKey='',visibleRenderWindow=null;state.sw = innerWidth;
state.sh = innerHeight;
state.dpr = 1;function resize(){state.sw=innerWidth;state.sh=innerHeight;const pixelBudgetDpr=Math.sqrt(8000000/Math.max(1,state.sw*state.sh));state.dpr=Math.max(.75,Math.min(2,devicePixelRatio||1,pixelBudgetDpr));canvas.width=Math.round(state.sw*state.dpr);canvas.height=Math.round(state.sh*state.dpr);ctx.setTransform(state.dpr,0,0,state.dpr,0,0)}addEventListener('resize',resize);resize();
const rand=(a,b)=>a+Math.random()*(b-a), pick=a=>a[Math.random()*a.length|0], clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);state.siblings = [];
state.stains = [];
state.terrain = [];
state.selectedTrait = saveStore.readTrait();
state.keys = new Set();
state.mouse = {down:false,x:0,y:0,active:false};
state.mode = 'menu';
state.p = undefined;
state.humans = [];
state.bodies = [];
state.props = [];
state.trees = [];
state.grass = [];
state.particles = [];
state.texts = [];
state.wave = 1;
state.quota = 8;
state.waveKills = 0;
state.score = 0;
state.kills = 0;
state.eaten = 0;
state.time = 0;
state.spawn = 0;
state.clearDelay = 0;
state.cam = {x:W/2,y:H/2};
state.shake = 0;
state.combo = 0;
state.comboTime = 0;
state.muted = false;
state.audio = null;
state.last = performance.now();
state.toastTimer = 0;
state.best = 0;const PAL={ink:'#243b36',paper:'#f0dfb7',rust:'#b35d40',gold:'#e8b75d',spruce:'#31584a',bark:'#79563c',light:'#a6ad78'};state.hitstop = 0;
state.deathClock = 0;
state.ambient = 0;
state.footClock = 0;
state.rareQueue = null;
state.feedbackAt = -10;
state.shakeX = 0;
state.shakeY = 0;state.best = saveStore.readBest();;
state.toastCurrent = null;
state.toastQueue = [];
state.deathCause = 'combat';
state.visitedZones = new Set();
state.grassCache = null;
state.treeIndex = null;
state.motion = matchMedia('(prefers-reduced-motion: reduce)');
state.reducedMotion = state.motion.matches;state.motion.addEventListener?.('change',e=>{state.reducedMotion=e.matches});
state.muted = saveStore.readMuted();
let musicEnabled = saveStore.readMusic();
snd.setMuted(state.muted);
snd.setMusicEnabled(musicEnabled);
for(let k of ['ink','paper','rust','gold'])document.documentElement.style.setProperty('--'+k,PAL[k]);
function show(id){for(const k of ['menu','pause','end','den','skills','map','journal'])$(k).classList.toggle('hidden',k!==id)}function setMode(m){state.mode=m;if(m==='play')snd.startMusic();else snd.stopMusic();state.mouse.down=false;state.keys.clear();state.p.sneak=false;state.p.sprinting=false;if(m==='menu')renderTraits();if(m==='pause')$('restartConfirm').classList.add('hidden');show(['play','dying'].includes(m)?'':m);if(!['play','dying'].includes(m)){let el=$(m)?.querySelector('button:not(:disabled)');el?.focus()}else if(m==='play')canvas.focus();updateHUD()}function newPlayer(){return{name:'Bramble',x:W/2,y:H/2,angle:0,hp:100,maxHp:100,energy:100,food:65,speed:205,damage:1,range:75,cd:0,swipe:0,roar:0,roarMax:7,invuln:0,bite:0,step:0,level:1,heal:10,scale:1,attackRate:.38,scoreMult:1,energyRegen:15,biteFood:24,biteEnergy:20,swipeCost:8,roarRange:220,roarStun:1.8,armor:0,sprintMult:1.55,trait:"",sneak:false,mealCount:0,xp:0,skillPoints:0,talents:{},tasks:{},roadHits:0,enemyWins:0}}state.returning = false;
state.approval = 0;
state.tokens = 0;
state.activeRegion = 1;
state.roundBase = {Bramble:0,Clover:0,Biscuit:0};
state.cuddled = false;
state.rareSpawned = false;
state.rareWins = 0;
state.roundRareBase = 0;
state.denOwned = new Set();state.denOwned = saveStore.readDenOwned();;
const mama={name:'Mama',x:720,y:2200,angle:0,scale:2.25,fur:'#765038',light:'#a6774b',dark:'#4a352b',step:0,bite:0,swipe:0,roar:0,roarMax:7,pose:'sit'};
state.meta = {tokens:0,trophies:0};const savedMeta = saveStore.readMeta(); state.meta = savedMeta.meta; if (savedMeta.owned) state.denOwned = new Set(savedMeta.owned);state.tokens=state.meta.tokens;
function saveMeta(){ state.meta.tokens=state.tokens; saveStore.saveMeta(state.meta,state.denOwned,state.tokens); }
function earn(n){state.tokens+=n;saveMeta()}
const traits=[{n:'Bramble',desc:'Balanced',apply:()=>{}},{n:'Stout',desc:'+20 health',apply:()=>{state.p.maxHp+=20;state.p.hp+=20}},{n:'Swift',desc:'+10% speed',apply:()=>state.p.speed*=1.1},{n:'Forager',desc:'+6 meal healing',apply:()=>state.p.heal+=6}];
function traitAvailable(i){return i===0||state.denOwned.has(['','stout','swift','forager'][i])}
function renderTraits(){if(!traitAvailable(state.selectedTrait))state.selectedTrait=0;$('fieldTipsToggle').checked=!saveStore.readTutorial();$('traits').replaceChildren();traits.forEach((t,i)=>{let b=document.createElement('button');b.textContent=t.n+' · '+t.desc+(traitAvailable(i)?'':' · locked');b.disabled=!traitAvailable(i);b.classList.toggle('selected',i===state.selectedTrait);b.onclick=()=>{state.selectedTrait=i;saveStore.saveTrait(i);renderTraits()};$('traits').append(b)})}
function reset(){discoverJournal('family-bramble',false);state.waypoint=null;clearToasts();state.visitedZones=new Set();state.grassCache=null;state.deathCause='combat';state.returning=false;state.approval=0;state.tokens=state.meta.tokens;state.activeRegion=1;state.roundBase={Bramble:0,Clover:0,Biscuit:0};state.rareSpawned=false;state.rareWins=0;state.roundRareBase=0;state.cuddled=false;state.rareQueue=null;state.hitstop=state.deathClock=state.ambient=state.footClock=state.shakeX=state.shakeY=state.shake=0;state.feedbackAt=-10;state.p=newPlayer();state.p.guide=createFieldGuide(saveStore.readTutorial());if(!traitAvailable(state.selectedTrait))state.selectedTrait=0;traits[state.selectedTrait].apply();state.p.trait=traits[state.selectedTrait].n;state.p.x=mama.x;state.p.y=mama.y+110;state.p.pose='sit';state.stains=[];state.siblings=[{name:'Clover',scale:.88,fur:'#a87849',light:'#c69b62',dark:'#704831',speed:182},{name:'Biscuit',scale:.93,fur:'#d0a36a',light:'#e1be83',dark:'#94643b',speed:165}].map((s,i)=>({...s,x:state.p.x+(i?100:-100),y:state.p.y+35,angle:-Math.PI/2,step:0,kills:0,eaten:0,cd:0,attackCooldown:0,bite:0,swipe:0,range:63,roar:0,roarMax:7,jealousy:0,talk:0,stolen:0,stun:0,retreat:0,recovery:0,target:null,targetKind:'follow',vehicleStunUntil:0,vx:0,vy:0,pose:'sit'}));state.wave=1;state.quota=quotaFor(state.wave);state.waveKills=state.score=state.kills=state.eaten=state.time=state.combo=state.comboTime=state.clearDelay=0;state.spawn=.4;state.particles=[];state.texts=[];state.humans=[];state.bodies=[];state.cam={x:state.p.x,y:state.p.y};buildMap();applyDenBuffs();state.feed=[];state.projectiles=[];state.announcer=state.rarePing=0;state.mouse.active=true;state.mouse.x=state.sw/2;state.mouse.y=state.sh/2-200;state.p.angle=-Math.PI/2;launchHunt(initialSpawnCount(state.wave));setMode('play');toast('Mama: Stay together.',3);}
const regionOrder=REGION_ORDER,regionNames=REGION_NAMES;
function unlockWave(i){return ({2:'Cedar permit',3:'Lookout permit',6:'Visitor permit',7:'Salmon permit'})[i]||'Open'}function launchHunt(count){let z=zones[state.activeRegion];state.p.pose=null;state.p.markedUntil=0;state.p.tumble=0;state.humans=[];state.bodies=[];state.projectiles=[];state.spawn=2.8;state.props=state.props.filter(o=>o.kind!=='cameraLoot');for(let o of state.props)if(!o.lore){o.dead=false;o.flying=false;o.x=o.homeX;o.y=o.homeY}for(let j=0;j<count;j++)spawnHuman(true,z);if(state.wave>1)populateZone(zones[5],5);state.waypoint=state.activeRegion;for(let s of state.siblings){s.stun=0;s.retreat=0;s.recovery=0;s.cd=0;s.attackCooldown=0;s.target=null;s.targetKind='follow';s.vehicleStunUntil=0;s.vx=0;s.vy=0;s.pose=null}updateHUD()}function feedback(message){if(state.time-state.feedbackAt>.45){state.feedbackAt=state.time;toast(message,0)}}function speech(h,message){h.speech=message;h.speechTime=2.2}function nearbyLOSTrees(a,b){if(!state.treeIndex||state.treeIndex.source!==state.trees||state.treeIndex.count!==state.trees.length){let cells=new Map();for(let t of state.trees){let x=Math.floor(t.x/200),y=Math.floor(t.y/200),k=x+','+y;if(!cells.has(k))cells.set(k,[]);cells.get(k).push(t)}state.treeIndex={source:state.trees,count:state.trees.length,cells}}let out=[];for(let x=Math.floor((Math.min(a.x,b.x)-35)/200);x<=Math.floor((Math.max(a.x,b.x)+35)/200);x++)for(let y=Math.floor((Math.min(a.y,b.y)-35)/200);y<=Math.floor((Math.max(a.y,b.y)+35)/200);y++){let cell=state.treeIndex.cells.get(x+','+y);if(cell)out.push(...cell)}return out}function hasLOS(a,b){let dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;if(!l)return true;return !nearbyLOSTrees(a,b).some(t=>{let u=((t.x-a.x)*dx+(t.y-a.y)*dy)/l;if(u<=0||u>=1)return false;return Math.hypot(t.x-a.x-u*dx,t.y-a.y-u*dy)<t.r*.55})}function keepOut(o){for(let i=0;i<zones.length;i++){let z=zones[i];if(unlocked(i))continue;let d=dist(o,z),r=z.r*.75;if(d<r){let a=Math.atan2(o.y-z.y,o.x-z.x);o.x=z.x+Math.cos(a)*r;o.y=z.y+Math.sin(a)*r}}}function hiddenInGrass(){if(state.grassCache&&state.grassCache.grass===state.grass&&state.grassCache.x===state.p.x&&state.grassCache.y===state.p.y)return state.grassCache.value;ensureRenderIndex();let value=renderIndex.grass.query(state.p.x-32,state.p.y-32,state.p.x+32,state.p.y+32).some(g=>dist(state.p,g)<32);state.grassCache={grass:state.grass,x:state.p.x,y:state.p.y,value};return value}function detected(h,b,radius){let r=b===state.p&&state.p.sneak?(hiddenInGrass()?radius*.36:radius*.65):radius;if(b===state.p&&state.time<(state.p.markedUntil||0))r*=1.25;return dist(h,b)<r&&hasLOS(h,b)}

function unlocked(i){return [0,1,4,5,8].includes(i)||(i===2&&state.denOwned.has('cedar'))||(i===3&&state.denOwned.has('lookout'))||(i===6&&state.denOwned.has('visitor'))||(i===7&&state.denOwned.has('salmon'))}
const zones=ZONES;
const zoneTextureDots=zones.map(z=>Array.from({length:170},(_,j)=>{const a=j*2.39996,r=Math.sqrt((j+.5)/170);return [Math.cos(a)*r*z.r*.8,Math.sin(a)*r*z.r*.61]}));
const zoneLore=ZONE_LORE;
const loreSpecs=LORE_SPECS;
function rebuildRenderIndex(){renderIndex={grassSource:state.grass,terrainSource:state.terrain,treesSource:state.trees,grassLength:state.grass.length,terrainLength:state.terrain.length,treesLength:state.trees.length,grass:createSpatialIndex(state.grass,512,g=>g.s*1.5),terrain:createSpatialIndex(state.terrain,512,t=>Math.max(t.rx,t.ry)),trees:createSpatialIndex(state.trees,512,t=>t.r)};renderWindowKey='';visibleRenderWindow=null;}
function ensureRenderIndex(){if(!renderIndex||renderIndex.grassSource!==state.grass||renderIndex.terrainSource!==state.terrain||renderIndex.treesSource!==state.trees||renderIndex.grassLength!==state.grass.length||renderIndex.terrainLength!==state.terrain.length||renderIndex.treesLength!==state.trees.length)rebuildRenderIndex();}
function visibleRenderItems(){ensureRenderIndex();const cell=512,pad=450,left=Math.floor((state.cam.x-state.sw/2-pad)/cell),right=Math.floor((state.cam.x+state.sw/2+pad)/cell),top=Math.floor((state.cam.y-state.sh/2-pad)/cell),bottom=Math.floor((state.cam.y+state.sh/2+pad)/cell),key=[left,right,top,bottom].join(':');if(key!==renderWindowKey){const minX=left*cell,minY=top*cell,maxX=(right+1)*cell,maxY=(bottom+1)*cell;visibleRenderWindow={terrain:renderIndex.terrain.query(minX,minY,maxX,maxY),grass:renderIndex.grass.query(minX,minY,maxX,maxY),trees:renderIndex.trees.query(minX,minY,maxX,maxY)};renderWindowKey=key;}return visibleRenderWindow;}
function addLoreProps(){loreSpecs.forEach((spec,i)=>{const [kind,lore,dx,dy,zoneIndex,id]=spec;const loc=zones[zoneIndex??i]||zones[i%zones.length];state.props.push({kind,lore,journalId:id||`note-${i}`,x:loc.x+dx,y:loc.y+(kind==='teddy'?215:dy),r:22,dead:false})})}
function loreVisit(){let i=zones.findIndex((z,i)=>unlocked(i)&&dist(state.p,z)<z.r*.7);if(i>=0&&!state.visitedZones.has(i)){state.visitedZones.add(i);if(i!==4)gainXP(XP_REWARDS.region);if (REGION_JOURNAL_IDS[i]) discoverJournal(REGION_JOURNAL_IDS[i],false);if(i===4)discoverJournal('wildlife-bears',false);if(i===7)discoverJournal('wildlife-salmon',false);if(i===8)discoverJournal('wildlife-meadow',false);toast(zoneLore[i],1)}}
function buildMap(){
  state.props=[];state.trees=[];state.grass=[];state.terrain=[];
  for(let i=0;i<4200;i++)state.grass.push({x:rand(30,W-30),y:rand(30,H-30),s:rand(3,10),c:pick(['#50725b','#98a66a','#b9ad76']),kind:'grass',seed:rand(0,100)});
  const flora=['pine','reed','cedar','fern','moss','gravel','ornamental','reed','flower'];
  for(let zi=0;zi<zones.length;zi++){
    const z=zones[zi];
    if(zi===5)continue;
    for(let j=0;j<8;j++){
      let a=j*TAU/8,r=z.r*.88;
      for(let n=0;n<14;n++){
        let x=z.x+Math.cos(a)*r+rand(-24,24),y=z.y+Math.sin(a)*r+rand(-24,24);
        if(!onRoad({x,y},15)&&!nearTrail({x,y},4))state.grass.push({x,y,s:rand(13,22),c:PAL.spruce,tall:true,kind:flora[zi],seed:rand(0,100)});
      }
    }
  }
  for(let i=0;i<210;i++)state.terrain.push({x:rand(0,W),y:rand(0,H),rx:rand(100,380),ry:rand(65,190),c:pick(['#73865d','#809267','#a2a873','#6e855f']),seed:rand(0,TAU),texture:pick(['moss','leaf','needle','sand'])});
  for(let i=0;i<710;i++){
    let x=rand(45,W-45),y=rand(45,H-45);
    if(zones.some(z=>Math.hypot(x-z.x,y-z.y)<z.r*.78)||nearTrail({x,y},60)||onRoad({x,y},65))continue;
    const roll=Math.random(),type=roll<.68?'pine':roll<.91?'broadleaf':roll<.98?'birch':'snag';
    state.trees.push({x,y,r:rand(25,54),col:pick([PAL.spruce,'#426b53','#55775a','#68815c']),pine:type==='pine',type,seed:rand(0,TAU)});
  }
  for(let z of zones){
    for(let i=0;i<(z.n.includes('MAMA')?12:z===zones[5]?0:34);i++){
      let a=rand(0,TAU),r=rand(100,z.r*.85),x=z.x+Math.cos(a)*r,y=z.y+Math.sin(a)*r;
      if(state.trees.some(t=>dist(t,{x,y})<t.r+22)||state.props.some(o=>dist(o,{x,y})<54))continue;
      state.props.push({x,y,kind:pick(z.n.includes('MAMA')?['honey','berries']:['crate','barrel','picnic','cooler','honey','berries','tent','firepit','sign']),dead:false,r:22});
    }
  }
  addLoreProps();for(let o of state.props){o.homeX=o.x;o.homeY=o.y}buildTraffic();rebuildRenderIndex();
}
const roles=ROLES;
const guardProfiles=GUARD_PROFILES;
const rareSpeech=RARE_SPEECH;
function claimFraction(b){return clamp((b.claim||0)/(b.owner==='Bramble'?5:3),0,1)}function canEat(b){return !b.dead&&dist(state.p,b)<65&&(b.owner==='Bramble'||!(b.claim>0))}function inCone(a,b,limit=1.4){let d=dist(a,b),ang=Math.atan2(b.y-a.y,b.x-a.x);return d<30||Math.abs(Math.atan2(Math.sin(ang-a.angle),Math.cos(ang-a.angle)))<limit}
function spawnHuman(initial=false,zone=null,ordinary=false){if(state.returning||state.humans.length>=120)return;let x,y;for(let tries=0;tries<45;tries++){let a=rand(0,TAU),r=initial?rand(115,Math.min(560,(zone||zones[state.activeRegion]).r+90)):rand(200,650);let z=zone||zones[state.activeRegion];x=clamp(z.x+Math.cos(a)*r,40,W-40);y=clamp(z.y+Math.sin(a)*r,40,H-40);if(Math.hypot(x-state.p.x,y-state.p.y)>200&&!state.trees.some(t=>Math.hypot(x-t.x,y-t.y)<t.r+10)&&!zones.some((z,i)=>!unlocked(i)&&dist(z,{x,y})<z.r*.75))break;if(tries===44)return}let pool=roles.filter(r=>!r.rare&&(!r.guard||state.wave>=(r.minWave||2)));let fodder=pool.filter(r=>!r.guard),enemies=pool.filter(r=>r.guard);let role=pick(enemies.length&&Math.random()<guardSpawnChance(state.wave)?enemies:fodder);if(!ordinary&&state.wave>=2&&!state.rareSpawned&&(!initial||state.wave%2===0)){role=pick(roles.filter(r=>r.rare));state.rareSpawned=true;state.rareQueue=role.n}let enemy=role.enemy||null,profile=enemy?guardProfiles[enemy]:null;let hp=(profile?.hp??role.hp)+(role.guard?Math.floor((state.wave-2)/4):0);let speed=(profile?.speed??role.speed)+Math.min(state.wave*3,45);state.humans.push({x,y,homeX:x,homeY:y,angle:rand(0,TAU),hp,maxHp:hp,guard:!!role.guard,enemy,guardProfile:profile?.id||null,rare:!!role.rare,role:role.n,speed,color:role.color,skin:pick(['#d8a675','#a5734d','#e1ba90','#8f603e']),panic:0,stun:0,turn:rand(.4,2),step:rand(0,8),hit:0,attack:rand(.6,1.4),windupTimer:0,windupTarget:null,windupFacing:0,lastKnownBear:null,vehicleHitUntil:0,pinTime:0,pinBy:null,vx:0,vy:0,speechTime:0,alert:false,groupPanic:false})}
function siblingStagger(sibling,options={}){return staggerSibling(sibling,{...options,onStagger:()=>{if(sibling.talk<=0){const bark=dialogue.line(sibling.name,'stagger');if(bark){toast(sibling.name+': '+bark,0);sibling.talk=8}}}})}
function updateSiblings(dt){runSiblingAI(state,dt,{dist,hasLOS,inCone,hitHuman,blood,float,toast,dialogue:(name,event,context)=>dialogue.line(name,event,context),palette:PAL,resolve,worldWidth:W,worldHeight:H})}
function resolve(o,pad){o.x=clamp(o.x,25,W-25);o.y=clamp(o.y,25,H-25);keepOut(o);for(let t of nearbyLOSTrees(o,o)){let d=dist(o,t),r=t.r*.48+pad;if(d<r){let a=Math.atan2(o.y-t.y,o.x-t.x);o.x=t.x+Math.cos(a)*r;o.y=t.y+Math.sin(a)*r}}}
state.feed = [];
state.announcer = 0;
state.streakText = '';
state.rarePing = 0;
state.projectiles = [];
let feedSequence = 0;
const feedNodes = new Map();
let feedOrderKey = '';
function addFeed(actor,verb,victim){
  state.feed.unshift({id:++feedSequence,actor,verb,victim,until:state.time+5});
  state.feed=state.feed.slice(0,6);
  renderFeed();
}
function hitHuman(h,by,n,stun=.35){
  if(by?.name==='Clover')discoverJournal('family-clover',false);
  if(by?.name==='Biscuit')discoverJournal('family-biscuit',false);
  const hit = applyHumanHit(state,h,by,n,stun,{defeat});
  if (hit && by !== undefined) {
    const dx = h.x - (by.x ?? state.p.x), dy = h.y - (by.y ?? state.p.y);
    if (!state.reducedMotion) state.hitstop = Math.max(state.hitstop, h.dead ? .045 : .025);
    state.shake = Math.max(state.shake, h.dead ? 5 : 2.5);
    state.shakeX = Math.cos(Math.atan2(dy,dx)) * state.shake;
    state.shakeY = Math.sin(Math.atan2(dy,dx)) * state.shake;
    if (by === state.p) burst(h.x,h.y,'#e8b75d',h.dead?8:4);
  }
  return hit;
}
function blood(x,y){burst(x,y,'#a64436',12);burst(x,y,'#753a33',5);state.stains.push({x,y,r:rand(10,19),angle:rand(0,TAU)});if(state.stains.length>180)state.stains.shift()}

function burst(x,y,c,n=10){for(let i=0;i<n;i++){let a=rand(0,TAU),s=rand(30,160);state.particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:rand(.2,.65),max:.65,r:rand(2,5),c})}if(state.particles.length>520)state.particles.splice(0,state.particles.length-520)}function float(x,y,s,c='#fff2d2'){state.texts.push({x,y,s,c,life:1.15});if(state.texts.length>96)state.texts.splice(0,state.texts.length-96)}function award(n){state.score+=Math.round(n*state.p.scoreMult);if(state.score>state.best){state.best=state.score;saveStore.saveBest(state.best)}}function defeat(h,by=state.p){return resolveHumanDefeat(state,h,by,{addFeed,award,gainXP,earn,toast,float,burst,snd,palette:PAL})}
// Aim in world space, using the same camera origin as the canvas renderer.
function aimAtMouse(){if(!state.mouse.active)return;let dx=state.mouse.x-(state.sw/2+state.p.x-state.cam.x),dy=state.mouse.y-(state.sh/2+state.p.y-state.cam.y);if(Math.hypot(dx,dy)>8)state.p.angle=Math.atan2(dy,dx)}
function trackMouse(e){let r=canvas.getBoundingClientRect();state.mouse.x=(e.clientX-r.left)*state.sw/r.width;state.mouse.y=(e.clientY-r.top)*state.sh/r.height;state.mouse.active=true;if(state.mode==='play')aimAtMouse()}
function swipe(){if(state.mode!=='play'||state.p.cd>0||state.p.energy<state.p.swipeCost)return;if(state.p.guide)state.p.guide.attacked=true;aimAtMouse();let ambush=state.p.sneak&&hiddenInGrass()&&state.time>(state.p.ambushAt||0),reach=state.p.range+(ambush?75:0);state.p.pose=null;state.p.walking=false;state.p.cd=state.p.attackRate;state.p.swipe=.22;state.p.attackFlash=.22;state.p.energy-=state.p.swipeCost;let hit=false;if(ambush){state.p.ambushAt=state.time+3;state.p.x+=Math.cos(state.p.angle)*45;state.p.y+=Math.sin(state.p.angle)*45;resolve(state.p,15);burst(state.p.x,state.p.y,'#d2ba8a',14)}for(let h of state.humans){if(!h.dead&&dist(state.p,h)<reach+13&&inCone(state.p,h,1.23)&&hasLOS(state.p,h)){let a=Math.atan2(h.y-state.p.y,h.x-state.p.x);hitHuman(h,state.p,state.p.damage+(ambush?1:0),ambush?1.3:.35);h.x+=Math.cos(a)*20;h.y+=Math.sin(a)*20;resolve(h,8);hit=true}}for(let o of state.props){if(o.dead||o.flying||dist(state.p,o)>state.p.range+o.r||!inCone(state.p,o)||!hasLOS(state.p,o))continue;if(o.lore||o.kind==='cameraLoot'){readProp(o);hit=true;continue}if(['crate','cooler','barrel'].includes(o.kind)){let a=Math.atan2(o.y-state.p.y,o.x-state.p.x);o.flying=true;state.projectiles.push({o,vx:Math.cos(a)*530,vy:Math.sin(a)*530,life:.85,hits:new Set()});hit=true;continue}o.dead=true;award(25);burst(o.x,o.y,'#d6b179',12);if(['picnic','honey','berries'].includes(o.kind)){state.p.food=clamp(state.p.food+12,0,100);state.p.hp=Math.min(state.p.maxHp,state.p.hp+4)}hit=true}if(hit){state.hitstop=state.reducedMotion?0:.045;state.shake=Math.max(state.shake,6);snd(90,.1,'triangle',45,.045)}else snd(170,.09,'triangle',65,.025)}
function readProp(o){if(o.kind==='cameraLoot'){o.dead=true;earn(1);float(o.x,o.y-30,'+1 TOKEN',PAL.gold);discoverJournal('people-rare',false)}else if(!o.read){o.read=true;if(o.journalId)discoverJournal(o.journalId,false);toast(o.lore,2);snd.cue?.('discovery')}}
function meal(b){if(b.dead)return;if(state.p.guide)state.p.guide.ate=true;b.dead=true;state.p.bite=.38;state.p.pose=null;state.p.food=clamp(state.p.food+state.p.biteFood,0,100);state.p.hp=Math.min(state.p.maxHp,state.p.hp+state.p.heal);state.p.energy=clamp(state.p.energy+state.p.biteEnergy,0,100);state.eaten++;gainXP(XP_REWARDS.meal);award(75);blood(b.x,b.y);snd.cue?.('eat');float(state.p.x,state.p.y-35,'+75',PAL.gold);snd(200,.14,'triangle',65,.04)}
function contextTarget(){let b=state.bodies.filter(canEat).sort((a,b)=>dist(state.p,a)-dist(state.p,b))[0];if(b)return {o:b,label:'Eat',act:()=>{if(state.p.bite<=0)meal(b)}};if(dist(state.p,mama)<180)return {o:mama,label:'Visit Mama',act:enterDen};let o=state.props.filter(o=>!o.dead&&(o.kind==='cameraLoot'||o.lore&&!o.read)&&dist(state.p,o)<75).sort((a,b)=>dist(state.p,a)-dist(state.p,b))[0];if(o)return {o,label:o.lore?'Read':'Collect',act:()=>readProp(o)};let s=state.siblings.filter(s=>dist(state.p,s)<68).sort((a,b)=>dist(state.p,a)-dist(state.p,b))[0];if(s)return {o:s,label:'Nuzzle '+s.name,act:()=>{discoverJournal('family-'+s.name.toLowerCase(),false);s.jealousy=Math.max(0,s.jealousy-6);s.retreat=Math.max(0,s.retreat-1);state.p.bite=.3;float(s.x,s.y-35,'♥',PAL.gold);toast(s.name+': '+dialogue.line(s.name,'nuzzle'),0);snd.cue?.('nuzzle')}};if(!state.humans.some(h=>!h.dead&&dist(state.p,h)<230)&&(hiddenInGrass()||nearbyLOSTrees(state.p,state.p).some(t=>dist(state.p,t)<100)))return {o:state.p,label:state.p.pose==='sleep'?'Wake':'Rest',act:()=>{state.p.pose=state.p.pose==='sleep'?null:'sleep'}};return null}
function eat(){if(state.mode!=='play')return;const target=contextTarget();if(target){if(state.p.guide&&target.label!=='Eat')state.p.guide.interacted=true;target.act()}}
function roar(){if(state.mode!=='play'||state.p.roar>0)return;if(state.p.guide)state.p.guide.rallied=true;state.p.roar=state.p.roarMax;state.p.pose=null;for(let h of state.humans)if(!h.dead&&dist(state.p,h)<state.p.roarRange&&hasLOS(state.p,h)){h.stun=.25;h.panic=5;h.lastThreat=Math.atan2(state.p.y-h.y,state.p.x-h.x);h.tags??={};h.tags.Bramble=state.time;h.contributions??=[];h.contributions.push({actor:'Bramble',at:state.time,damage:0,source:'roar'});h.contributions=h.contributions.slice(-12)}for(let s of state.siblings)s.signal=state.p.talents.roar?6:4;burst(state.p.x,state.p.y,PAL.gold,24);state.shake=9;snd(90,.4,'sawtooth',35,.035)}
function updateChaos(dt){state.announcer=Math.max(0,state.announcer-dt);state.rarePing=Math.max(0,state.rarePing-dt);for(let a of state.projectiles){a.life-=dt;a.o.x+=a.vx*dt;a.o.y+=a.vy*dt;for(let h of state.humans)if(!h.dead&&!a.hits.has(h)&&dist(h,a.o)<38){a.hits.add(h);hitHuman(h,state.p,2,.7);h.x+=a.vx*.07;h.y+=a.vy*.07}if(a.life<=0||a.o.x<0||a.o.x>W||a.o.y<0||a.o.y>H||nearbyLOSTrees(a.o,a.o).some(t=>dist(t,a.o)<t.r*.5)){a.life=0;a.o.dead=true;a.o.flying=false;burst(a.o.x,a.o.y,PAL.bark,9)}}state.projectiles=state.projectiles.filter(a=>a.life>0);if(state.p.talents.aura){let radius=state.p.talents.feast?170:115;for(let b of state.bodies){if(b.dead||dist(state.p,b)>radius||b.owner!=='Bramble'&&b.claim>0||!hasLOS(state.p,b))continue;let d=dist(state.p,b);if(d<28&&state.p.bite<=0)meal(b);else if(d>28){let a=Math.atan2(state.p.y-b.y,state.p.x-b.x);b.x+=Math.cos(a)*Math.min(d-25,190*dt);b.y+=Math.sin(a)*Math.min(d-25,190*dt)}}}}
function damage(n,source){if(state.p.invuln>0||state.mode!=='play')return;n=Math.max(1,Math.round(n*(1-state.p.armor)));state.p.hp=Math.max(0,state.p.hp-n);state.p.invuln=.7;state.p.pose=null;state.shake=9;if(!state.reducedMotion)state.hitstop=Math.max(state.hitstop,.055);if(source){let a=Math.atan2(state.p.y-source.y,state.p.x-source.x);state.shakeX=Math.cos(a)*9;state.shakeY=Math.sin(a)*9}burst(state.p.x,state.p.y,'#f0a181',9);float(state.p.x,state.p.y-40,'OW! −'+n,'#ffad9a');snd(250,.14,'triangle',100,.05);if(state.p.hp<=0)killPlayer('combat')}function killPlayer(cause){if(state.mode!=='play')return;state.deathCause=cause;state.p.hp=0;state.deathClock=.8;state.p.pose='sleep';setMode('dying');if(cause==='starvation')float(state.p.x,state.p.y-40,'TOO HUNGRY',PAL.gold);toast('Mama: '+dialogue.line('Mama','death',{cause}),4)}function finishDeath(){setMode('end');$('endTitle').textContent=state.deathCause==='starvation'?'Bramble ran out of food.':'Bramble is exhausted from the fight.';$('endStats').textContent=`Score ${state.score.toLocaleString()} · Wave ${state.wave} · ${state.kills} defeated · ${state.eaten} eaten · ${state.tokens} trail tokens and ${state.meta.trophies} trophies kept`;updateHUD()}
const denItems=DEN_ITEMS;
function applyDenBuffs(){if(state.denOwned.has('honey'))state.p.food=100;if(state.denOwned.has('quilt')){state.p.maxHp+=20;state.p.hp+=20}if(state.denOwned.has('stones'))state.p.skillPoints++}
function standings(){return [{name:'Bramble',points:state.kills+state.eaten-(state.roundBase.Bramble||0)},...state.siblings.map(s=>({name:s.name,points:s.kills+s.eaten-(state.roundBase[s.name]||0)}))].sort((a,b)=>b.points-a.points)}
function beginReturn(){if(state.returning)return;state.returning=true;state.waypoint=4;toast('Hunt complete',3)}
function enterDen(){if(state.mode!=='play')return;if(dist(state.p,mama)>180){feedback('Too far from Mama · follow the map');return}if(state.waveKills<state.quota){$('denTitle').textContent='Mama’s den';$('denWords').textContent='Mama: '+dialogue.line('Mama','welcome')+' Your hunt isn’t finished. Keep close to your litter.';$('denRank').textContent=`${state.waveKills} / ${state.quota} litter defeats`;$('denSiblingLines').textContent='';$('denNext').textContent='Back to the trail';$('cuddle').disabled=true;setMode('den');renderDen();return}beginReturn();discoverJournal('family-mama',false);$('denNext').textContent='Next hunt';let rank=standings(),mine=rank.find(a=>a.name==='Bramble').points,won=mine===rank[0].points;const reward=won?3:2;if(state.p.rewardedWave!==state.wave){state.p.rewardedWave=state.wave;state.approval+=won?2:1;earn(reward);state.cuddled=false;state.p.hp=Math.min(state.p.maxHp,state.p.hp+20+(state.denOwned.has('bed')?20:0));state.p.energy=100;state.p.food=Math.max(65,state.p.food);}if(state.wave===1){saveStore.saveTutorial(true);if(state.p.guide)state.p.guide.enabled=false;}state.p.pose='sit';$('denTitle').textContent=won?'Mama’s best little hunter.':'All my babies are home.';$('denWords').textContent='Mama: '+dialogue.line('Mama','hunt',{won,rare:state.rareWins>state.roundRareBase,approval:state.approval,wave:state.wave,leader:rank[0].name,points:mine});$('denRank').textContent='1 point per defeat or meal · '+rank.map(a=>`${1+rank.filter(b=>b.points>a.points).length}. ${a.name} (${a.points})`).join('  /  ')+(rank.filter(a=>a.points===rank[0].points).length>1?' · shared first place':'')+` · Hunt reward: +${reward} trail tokens`;$('denSiblingLines').textContent=state.siblings.map(s=>s.name+': '+(dialogue.line(s.name,'home')||(s.name==='Clover'?'All three home, Mama.':'Next time I gonna win!'))).join(' · ');setMode('den');renderDen()}
function renderDen(){$('denNote').textContent=`${state.tokens} trail tokens · ${state.meta.trophies} trophies · Kept after death. Furnishings and permits are permanent; traits apply next run.`; $('cuddle').disabled=state.cuddled||!state.returning;renderMedallions($('denShop'),denItems.map(o=>({...o,state:state.denOwned.has(o.id)?'owned':state.tokens>=o.cost?'ready':'locked',detail:o.desc+' · '+o.cost+' tokens'+(state.denOwned.has(o.id)?' · Permanently owned':state.tokens<o.cost?' · Need '+(o.cost-state.tokens)+' more':' · Permanent unlock'),buy:()=>{if(state.tokens<o.cost||state.denOwned.has(o.id))return;state.tokens-=o.cost;state.denOwned.add(o.id);saveMeta();renderDen();updateHUD()}})),4)}
$('cuddle').onclick=()=>{if(state.cuddled||!state.returning)return;state.cuddled=true;state.approval++;state.p.hp=Math.min(state.p.maxHp,state.p.hp+15);state.p.jump=.8;$('denWords').textContent='Mama: '+dialogue.line('Mama','cuddle',{wave:state.wave,approval:state.approval});snd.cue?.('cuddle');for(let s of state.siblings)s.jealousy=Math.min(100,s.jealousy+10);renderDen();updateHUD()};$('denNext').onclick=()=>state.returning?nextWave():setMode('play');
function nextWave(){if(state.mode!=='den')return;state.stains=[];state.wave++;state.quota=quotaFor(state.wave);state.waveKills=0;state.clearDelay=0;state.returning=false;state.rareSpawned=false;state.rareQueue=null;state.roundRareBase=state.rareWins;state.roundBase={Bramble:state.kills+state.eaten,...Object.fromEntries(state.siblings.map(s=>[s.name,s.kills+s.eaten]))};state.p.energy=100;state.p.pose=null;state.activeRegion=regionOrder.filter(unlocked)[Math.min(regionOrder.filter(unlocked).length-1,Math.floor((state.wave-1)/2))]??1;state.combo=state.comboTime=0;launchHunt(initialSpawnCount(state.wave));setMode('play');toast('Hunt '+state.wave+' · '+regionNames[state.activeRegion],3)}
function updateHumans(dt){for(const human of state.humans){if(human.dead||dist(state.p,human)>340)continue;if(human.rare)discoverJournal('people-rare',false);else if(human.guard)discoverJournal('people-rangers',false);else discoverJournal('people-campers',false)}runHumanAI(state,dt,{rand,pick,detected,speech,dialogue:(human,event)=>dialogue.line(human.role,event,{rare:human.rare,guard:human.guard,role:human.role}),hasLOS,keepOut,nearbyTrees:nearbyLOSTrees,vehicleContact,damage,float,burst,staggerSibling:siblingStagger,palette:PAL,rareSpeech,roadLoop,lotLoop,worldWidth:W,worldHeight:H})}
function update(dt){state.time+=dt;state.p.jump=Math.max(0,(state.p.jump||0)-dt);state.p.tumble=Math.max(0,(state.p.tumble||0)-dt);state.p.cd=Math.max(0,state.p.cd-dt);state.p.swipe=Math.max(0,state.p.swipe-dt);state.p.bite=Math.max(0,state.p.bite-dt);state.p.roar=Math.max(0,state.p.roar-dt);state.p.invuln=Math.max(0,state.p.invuln-dt);state.comboTime-=dt;if(state.comboTime<=0)state.combo=0;aimAtMouse();let strafe=(state.keys.has('d')||state.keys.has('arrowright')?1:0)-(state.keys.has('a')||state.keys.has('arrowleft')?1:0),forward=(state.keys.has('w')||state.keys.has('arrowup')?1:0)-(state.keys.has('s')||state.keys.has('arrowdown')?1:0),dx=Math.cos(state.p.angle)*forward-Math.sin(state.p.angle)*strafe,dy=Math.sin(state.p.angle)*forward+Math.cos(state.p.angle)*strafe,moving=forward||strafe,sprinting=moving&&state.keys.has('shift')&&!state.keys.has('c')&&!state.p.exhausted&&state.p.energy>8;state.p.sneak=state.keys.has('c');state.p.walking=!!moving;state.p.sprinting=!!sprinting;let s=state.p.speed*(sprinting?state.p.sprintMult:1)*(state.p.food<10?.78:1)*(state.p.sneak?.55:1);if(state.p.guide){if(moving)state.p.guide.moved=true;if(state.p.sneak)state.p.guide.sneaked=true;if(dist(state.p,zones[1])<zones[1].r)state.p.guide.arrived=true}if(moving){state.p.pose=null;if(sprinting&&state.p.energy<12&&!state.p.tumble)state.p.tumble=.45;let l=Math.hypot(dx,dy);state.p.x+=dx/l*s*dt;state.p.y+=dy/l*s*dt;state.p.step+=dt*(sprinting?17:10);
if(sprinting&&!state.reducedMotion){state.p.dustClock=(state.p.dustClock||0)-dt;if(state.p.dustClock<=0){state.p.dustClock=.22;burst(state.p.x-Math.cos(state.p.angle)*22,state.p.y-Math.sin(state.p.angle)*22,'#c6b58a',3)}}}else {state.p.step=0;}state.p.x=clamp(state.p.x,25,W-25);state.p.y=clamp(state.p.y,25,H-25);for(let i=0;i<zones.length;i++){let z=zones[i],d=dist(state.p,z);if(!unlocked(i)&&d<z.r*.75){let a=Math.atan2(state.p.y-z.y,state.p.x-z.x);state.p.x=z.x+Math.cos(a)*z.r*.75;state.p.y=z.y+Math.sin(a)*z.r*.75;if(state.toastTimer<=0)toast('Locked · unlock at Mama’s den: '+unlockWave(i))}}for(let t of nearbyLOSTrees(state.p,state.p)){let d=dist(state.p,t),r=t.r*.48+15;if(d<r){let a=Math.atan2(state.p.y-t.y,state.p.x-t.x);state.p.x=t.x+Math.cos(a)*r;state.p.y=t.y+Math.sin(a)*r}}keepOut(state.p);loreVisit();state.p.energy=clamp(state.p.energy+(sprinting?-29:state.p.food>0?state.p.energyRegen:9)*dt,0,100);if(state.p.energy<8)state.p.exhausted=true;if(state.p.energy>30)state.p.exhausted=false;if(moving&&state.time>state.footClock){state.footClock=state.time+(sprinting?.19:.32);snd(55,.035,'triangle',35,.009)}if(state.time>state.ambient){state.ambient=state.time+rand(6,12);snd(950,.16,'sine',1450,.009)}if(!state.returning)state.p.food=Math.max(0,state.p.food-dt*.48);if(state.p.pose==="sleep"&&state.p.food>0){state.p.hp=Math.min(state.p.maxHp,state.p.hp+dt*(state.returning?5:1.5));if(!state.returning)state.p.food=Math.max(0,state.p.food-dt*.7)}if(!state.returning&&state.p.food===0){state.p.hp=Math.max(0,state.p.hp-dt*.7);if(state.p.hp<=0){killPlayer('starvation');return}}if((state.mouse.down||state.keys.has(' '))&&state.p.cd<=0&&state.p.energy>=state.p.swipeCost&&!state.returning)swipe();if(state.keys.has('e')&&state.p.bite<=0){let b=state.bodies.find(canEat);if(b)meal(b)}updateChaos(dt);if(state.keys.has('q')&&state.p.roar<=0)roar();updateWorld(dt);if(state.mode!=="play")return;state.spawn-=dt;if(state.spawn<=0&&!state.returning){let z=zones.filter((z,i)=>i!==4&&unlocked(i)).reduce((a,b)=>dist(state.p,a)<dist(state.p,b)?a:b);if(dist(state.p,z)<1100&&state.humans.filter(h=>dist(h,state.p)<800).length<14)spawnHuman(false,z);state.spawn=Math.max(1.1,2.8-state.wave*.15)}updateHumans(dt);if(state.mode!=="play")return;updateSiblings(dt);state.humans=state.humans.filter(h=>!h.dead);for(let b of state.bodies){b.life-=dt;b.claim=Math.max(0,(b.claim||0)-dt)}state.bodies=state.bodies.filter(b=>b.life>0&&!b.dead);for(let a of state.particles){a.x+=a.vx*dt;a.y+=a.vy*dt;a.vx*=.95;a.vy*=.95;a.life-=dt}state.particles=state.particles.filter(a=>a.life>0);for(let a of state.texts){a.y-=dt*32;a.life-=dt}state.texts=state.texts.filter(a=>a.life>0);if(state.waveKills>=state.quota&&state.mode==='play'&&!state.returning){state.clearDelay+=dt;if(state.clearDelay<dt*2){state.waypoint=4;toast('Quota met · explore or walk home',3)}}state.cam.x+=(state.p.x-state.cam.x)*Math.min(1,dt*8);state.cam.y+=(state.p.y-state.cam.y)*Math.min(1,dt*8);state.shake*=Math.pow(.01,dt);state.shakeX*=Math.pow(.002,dt);state.shakeY*=Math.pow(.002,dt);if(state.rareQueue&&!state.returning&&state.mode==="play"){let title=state.rareQueue;state.rareQueue=null;snd.cue?.('rare');state.rarePing=4;$('rareBanner').textContent='RARE VISITOR  /  '+title}updateHUD()}
function renderFeed(){
  const root=$('killFeed');
  const active=state.feed.filter(f=>f.until>state.time);
  const ids=new Set(active.map(f=>f.id));
  for(const [id,node] of feedNodes){if(!ids.has(id)){node.remove();feedNodes.delete(id);}}
  const orderKey=active.map(f=>f.id).join(',');
  if(orderKey!==feedOrderKey){
    const fragment=document.createDocumentFragment();
    for(const f of active){
      let row=feedNodes.get(f.id);
      if(!row){
        row=document.createElement('div');row.className='feedrow';row.dataset.feedId=String(f.id);
        const actor=document.createElement('b');actor.className='feed-actor';
        actor.textContent=f.actor;actor.style.color=({Bramble:'#f5cd76',Clover:'#b6d5aa',Biscuit:'#e7ac87'})[f.actor]||'#c6d8d9';
        row.append(actor,document.createTextNode(' · '+f.verb+' · '+f.victim));feedNodes.set(f.id,row);
      }
      fragment.append(row);
    }
    root.append(fragment);feedOrderKey=orderKey;
  }
  for(const f of active){const row=feedNodes.get(f.id);if(row)row.style.opacity=String(clamp((f.until-state.time)/1.25,.22,1));}
  $('rareBanner').style.opacity=Math.min(1,state.rarePing);
  const el=$('announcer');el.textContent=state.announcer>0?state.streakText:'';
  el.style.opacity=Math.min(1,state.announcer*2);el.style.fontSize=Math.min(54,23+state.combo*4)+'px';
  el.style.color=state.combo>=5?'#f09a68':state.combo>=3?'#ffe0a0':PAL.gold;
}
function renderFieldGuide(){const guide=state.p?.guide,nearMama=dist(state.p,mama)<180;const message=fieldHint(guide,{quotaMet:state.waveKills>=state.quota,nearMama,atHunt:dist(state.p,zones[1])<zones[1].r,points:state.p.skillPoints});const visible=state.mode==='play'&&state.wave===1&&!!message;$('fieldGuide').classList.toggle('hidden',!visible);if($('fieldHint').textContent!==message)$('fieldHint').textContent=message;}
function updateHUD(){const rank=standings(),rivals='<b>THIS HUNT · 1 pt per defeat or meal</b><br>'+rank.map(s=>s.name+' · '+s.points+' pt'+(s.points===1?'':'s')).join('<br>');if($('rivals').innerHTML!==rivals)$('rivals').innerHTML=rivals;renderFieldGuide();$('familyStatus').textContent=`Tokens ${state.tokens} · Trophies ${state.meta.trophies}`;let z=zones.reduce((a,b)=>dist(state.p,a)<dist(state.p,b)?a:b);document.querySelector('.center .small').textContent=dist(state.p,z)<z.r?' '+z.n:'WILDLIFE RESERVE';$('hpText').textContent=`${Math.ceil(state.p.hp)} / ${state.p.maxHp}`;$('hpBar').style.width=state.p.hp/state.p.maxHp*100+'%';$('energyText').textContent=Math.round(state.p.energy)+'%';$('energyRate').textContent=state.p.sprinting?'−29/s':'';$('energyBar').style.width=state.p.energy+'%';$('foodText').textContent=Math.round(state.p.food)+'%';$('foodBar').style.width=state.p.food+'%';$('level').textContent='LV '+state.p.level;$('xpText').textContent=`XP ${state.p.xp} / ${xpNeed()} · ${state.p.skillPoints} skill pts`;$('xpBar').style.width=100*state.p.xp/xpNeed()+'%';$('skillButton').classList.toggle('ready',state.p.skillPoints>0);$('score').textContent=state.score.toLocaleString();$('kills').textContent=state.kills;$('eaten').textContent=state.eaten;$('best').textContent=state.best.toLocaleString();$('waveText').textContent='HUNT '+state.wave;$('goalText').textContent=state.waveKills>=state.quota?(dist(state.p,mama)<180?'Hunt complete · E to visit Mama':'Hunt complete · return to Mama or explore'):`${state.waveKills} / ${state.quota} litter defeats · all three cubs count`;$('waveBar').style.width=Math.min(100,state.waveKills/state.quota*100)+'%';let actionText=`Swipe ${state.p.cd>0?state.p.cd.toFixed(1)+'s':'ready'} · Eat ${state.p.bite>0?state.p.bite.toFixed(1)+'s':'ready'} · Roar ${state.p.roar>0?Math.ceil(state.p.roar)+'s':'ready'}${state.p.sneak?' · Sneaking':''}${state.p.exhausted?' · Winded → 30% in '+Math.max(0,(30-state.p.energy)/(state.p.food>0?state.p.energyRegen:9)).toFixed(1)+'s':''}`;if($('actionStatus').textContent!==actionText)$('actionStatus').textContent=actionText;$('comboStatus').textContent=`Streak ${state.combo} · ${Math.max(0,state.comboTime).toFixed(1)}s`;$('waypointText').textContent=state.waypoint===null?'M · Park map':dist(state.p,zones[state.waypoint])<90?'Arrived · '+regionNames[state.waypoint]:'◆ '+regionNames[state.waypoint]+' · '+Math.round(dist(state.p,zones[state.waypoint])/10)+' trail m';renderFeed();$('timeText').textContent=String(Math.floor(state.time/60)).padStart(2,'0')+':'+String(Math.floor(state.time%60)).padStart(2,'0')}
function ellipse(x,y,rx,ry,col,stroke){ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);ctx.fillStyle=col;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.stroke()}}function rect(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}function round(x,y,w,h,r,c){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=c;ctx.fill()}function line(x1,y1,x2,y2,c,w=2){ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.strokeStyle=c;ctx.lineWidth=w;ctx.lineCap='round';ctx.stroke()}
function bear(b=state.p){
  const sleepy=b.pose==='sleep',sitting=b.pose==='sit',tumble=b.tumble||0,jump=b.jump||0;
  const player=b===state.p,attacking=(b.swipe||0)>0,eating=(b.bite||0)>0;
  const moving=player?!!b.walking:Math.hypot(b.vx||0,b.vy||0)>12;
  const sprinting=player?!!b.sprinting:Math.hypot(b.vx||0,b.vy||0)>(b.speed||165)*.82;
  const dazed=(b.stun||0)>0||tumble>.12,roaring=(b.roar||0)>(b.roarMax||7)-.62;
  const clover=b.name==='Clover',biscuit=b.name==='Biscuit';
  const idle=!moving&&!sleepy&&!sitting&&!attacking&&!dazed;
  const idlePhase=state.time*(clover?1.55:biscuit?1.12:1.35)+(clover?1.7:biscuit?3.2:0);
  const headBob=idle?Math.sin(idlePhase)*1.15:0;
  const grooming=idle&&biscuit&&Math.sin(state.time*.72+1.2)>.965;
  const sniffing=idle&&clover&&Math.sin(state.time*1.25+2.1)>.94;
  const gait=moving?Math.sin((b.step||0)*(sprinting?1.18:1)):0;
  const bob=sleepy||sitting?0:moving?Math.abs(gait)*(sprinting?3.8:2.2):0;
  const fur=b.fur||'#a66c42',light=b.light||'#cb9458',dark=b.dark||'#6d4530',ink='#362e27';
  ctx.save();
  ctx.translate(b.x,b.y);
  ellipse(0,10,39*(b.scale||1),22*(b.scale||1),'#1b362c50');
  ctx.translate(0,-Math.sin(Math.min(1,jump/.8)*Math.PI)*17-bob);
  ctx.rotate((b.angle||0)+(tumble?Math.sin(tumble/.45*Math.PI)*1.1:0)+(sprinting?-.045:0)+(dazed?Math.sin((state.time||0)*22)*.07:0)+(idle?Math.sin(idlePhase*.45)*.025:0));
  ctx.scale(b.scale||1,b.scale||1);
  if(state.mode!=='dying'&&state.mode!=='end'&&b.invuln>0&&Math.floor(b.invuln*16)%2===0)ctx.globalAlpha=.58;
  if(sitting||sleepy)ctx.scale(.93,1.04);

  // Tail and far-side paws establish a soft, grounded silhouette.
  ellipse(-39,-1,8,7,dark,ink);ellipse(-41,-2,4,4,fur);
  const swing=sleepy||sitting?0:gait*(sprinting?8:4.5);
  const paw=(x,y,offset,near=true)=>{
    ctx.save();ctx.translate(x+offset,y);if(!near)ctx.globalAlpha*=.84;
    ellipse(0,0,11,8,dark,ink);ellipse(3,1,7,5,fur);
    for(let k=0;k<3;k++)line(6+k*2,-2,9+k*2,-1,ink,1);
    ctx.restore();
  };
  paw(-22,-15,-swing*.65,false);paw(8,-16,swing*.65,false);
  // Compact rounded body, broad shoulders and warm belly patch.
  ellipse(-10,1,biscuit?34:clover?30:31,biscuit?25:clover?23:24,fur,ink);
  ellipse(-17,-7,biscuit?23:clover?22:22,15,light);
  ellipse(-1,13,18,9,'#8c5c3d55');
  for(let i=0;i<9;i++){
    const x=-34+i*5.2,y=-16+Math.sin(i*1.7)*2;
    line(x,y,x+3,y+4,dark,1);
    line(x,15+Math.cos(i)*2,x+4,18+Math.cos(i)*2,light,1.15);
  }
  paw(-22,16,swing*.65,true);paw(8,16,-swing*.65,true);
  // Character-specific head shapes and markings distinguish the litter without changing hitboxes.
  const cub=b!==mama;
  ctx.save();
  ctx.translate(0,headBob);
  if(cub){
    if(biscuit){
      ctx.save();ctx.rotate(-.24);ellipse(7,-21,12,9,dark,ink);ellipse(8,-22,7,6,light);ctx.restore();
    }else{
      ellipse(7,-21,clover?12:11,clover?12:12,dark,ink);ellipse(8,-21,7,8,light);
    }
    ellipse(7,21,clover?12:11,12,dark,ink);ellipse(8,21,7,8,light);
    ellipse(15,0,clover?28:biscuit?27:26,clover?26:biscuit?24:25,fur,ink);
    ellipse(10,-6,clover?19:18,16,light);
    ellipse(28,0,clover?12:biscuit?12:11,clover?14:15,'#d9aa70',ink);
    if(biscuit){ellipse(17,-18,5,2.5,dark);ellipse(18,14,4,2,'#e3bd83');}
    if(clover){ellipse(13,13,5,2.5,'#e6c58d');ellipse(19,13,4,2,'#e6c58d');}
    if(player){line(12,-23,16,-27,light,2);line(17,-22,20,-25,dark,1.5);}
    ellipse(36,0,4.4,5.5,ink);ellipse(37,-1.4,1.5,1.6,'#f3d9b1');
    for(const y of [-11,11]){
      if(sleepy){ctx.beginPath();ctx.moveTo(20,y-3);ctx.quadraticCurveTo(24,y+3,28,y-3);ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.stroke();}
      else{ellipse(23,y,clover?4.9:4.6,clover?5.4:5.2,ink);ellipse(24,y-1.8,1.7,1.8,'#fff1d0');}
      ellipse(27,y+(y<0?-4:4),3.6,2,'#b9785088');
      for(let j=0;j<2;j++)line(10+j*4,y*1.65,12+j*4,y*1.65+2,dark,1);
    }
    if(roaring){ellipse(31,6,6,7,'#3b2825',ink);ellipse(31,9,3.5,2,'#b65e51');}
    else if(eating)ellipse(31,6,5.5,4,'#50362c');
    else {ctx.beginPath();ctx.moveTo(34,4);ctx.quadraticCurveTo(31,7,28,4);ctx.strokeStyle=ink;ctx.lineWidth=1.5;ctx.stroke();}
  } else {
    // Mama remains an adult bear, with a broad mature face and compact muzzle.
    ellipse(9,-20,10,11,dark,ink);ellipse(10,-20,6,7,light);
    ellipse(9,20,10,11,dark,ink);ellipse(10,20,6,7,light);
    ellipse(18,0,26,23,fur,ink);
    ellipse(15,-7,19,14,light);
    ellipse(29,1,11,11,'#d9aa70',ink);
    ellipse(37,0,5.5,5.5,light,ink);
    ellipse(41,-1,3.4,3.2,ink);ellipse(42,-2,1.2,1.1,'#f3d9b1');
    for(let i=0;i<4;i++)line(16+i*3,14,18+i*3,17,dark,1.2);
    for(let y of [-7,7]){
      if(sleepy){ctx.beginPath();ctx.moveTo(24,y-1);ctx.quadraticCurveTo(28,y+3,32,y-1);ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.stroke();}
      else {ellipse(26,y,3.4,4.2,ink);ellipse(27,y-1.5,1.25,1.25,'#f7e4bd');}
      ellipse(30,y+5,2.6,1.5,'#b97850');
    }
    if(roaring){ellipse(38,8,6.5,7,'#3b2825',ink);ellipse(38,11,3.5,2,'#b65e51');}
    else if(eating){ellipse(38,7,5.5,4,'#50362c');}
    else {ctx.beginPath();ctx.moveTo(39,5);ctx.quadraticCurveTo(36,8,33,6);ctx.strokeStyle=ink;ctx.lineWidth=1.5;ctx.stroke();}
  }
  ctx.restore();
  if(grooming){line(8,12,17,-6,dark,8);ellipse(18,-6,7,6,fur,ink);}
  if(sniffing){ctx.save();ctx.translate(1,0);ellipse(39,2,3,2,ink);ctx.restore();}
  // Front paw reaches forward during a swipe; the crescent stays directional.
  if(attacking){
    const reach=16+Math.sin((b.swipe||0)*Math.PI)*5;
    line(10,12,22+reach,12,dark,10);ellipse(27+reach,12,9,7,fur,ink);
    for(let k=0;k<3;k++)line(33+reach,8+k*4,40+reach,6+k*4,ink,1.5);
    ctx.beginPath();ctx.arc(8,0,Math.max(30,(b.range||65)*.78),-1.02,1.02);
    ctx.strokeStyle=`rgba(255,232,160,${Math.min(.85,(b.swipe||0)/.2*.85)})`;ctx.lineWidth=5;ctx.stroke();
  }
  if(sleepy){
    ctx.fillStyle=light;ctx.font='bold 10px Georgia';ctx.textAlign='center';ctx.fillText('z',27,-30);ctx.fillText('z',37,-38);
  }
  if(dazed&&!sleepy){
    ctx.fillStyle='#f5d994';ctx.strokeStyle=ink;ctx.lineWidth=2;ctx.font='bold 12px Georgia';ctx.textAlign='center';
    ctx.strokeText('✦',-10,-31);ctx.fillText('✦',-10,-31);ctx.fillText('·',4,-38);
  }
  ctx.restore();

  if(!player||sleepy||sitting){
    ctx.font='bold 11px Georgia';ctx.textAlign='center';ctx.fillStyle='#f8e5b7';ctx.strokeStyle=PAL.ink;ctx.lineWidth=3;
    const label=player?(sleepy?'z z z':'Sitting'):b.name;
    ctx.strokeText(label,b.x,b.y-39*(b.scale||1));ctx.fillText(label,b.x,b.y-39*(b.scale||1));
  }
  if(player&&b.sneak){ctx.beginPath();ctx.arc(b.x,b.y,44,0,TAU);ctx.strokeStyle='#e8b75d88';ctx.setLineDash([3,5]);ctx.stroke();ctx.setLineDash([]);}
  if(player&&roaring){
    const pulse=state.reducedMotion?0:Math.sin(state.time*12)*3;
    ctx.beginPath();ctx.arc(b.x,b.y,44+(b.roarMax-b.roar)*290+pulse,0,TAU);
    ctx.strokeStyle='#f3d17b99';ctx.lineWidth=3;ctx.stroke();
  }
}
function drawDen(){let x=mama.x,y=mama.y-90;poly([[x-150,y+65],[x-133,y-32],[x-65,y-94],[x+38,y-104],[x+119,y-48],[x+151,y+65]],'#746b4c');poly([[x-132,y+52],[x-102,y-24],[x-46,y-65],[x+41,y-75],[x+102,y-23],[x+130,y+52]],'#a39768');ellipse(x,y+16,75,58,'#29382d');ellipse(x,y+38,67,25,'#3f4631');for(let i=0;i<4;i++)ellipse(x,y+40,52-i*9,20-i*3,['#65533b','#8d6740','#b2844d','#d6a45d'][i]);poly([[x-140,y+64],[x-112,y-15],[x-73,y-45],[x-90,y+43]],'#5c6248');poly([[x+80,y-50],[x+128,y+5],[x+147,y+65],[x+102,y+55]],'#5c6248');for(let i=0;i<5;i++){let px=x+(i%2?12:-12),py=y+75+i*18;ellipse(px,py,5,4,'#756344');for(let j=0;j<3;j++)ellipse(px-4+j*4,py-5,1.6,1.6,'#756344')}for(let i=0;i<7;i++)line(x-115+i*35,y-10-Math.sin(i)*35,x-106+i*35,y-22-Math.sin(i)*35,'#524e38',3);if(state.denOwned.has('bed'))ellipse(x-75,y+73,35,19,'#98a36a');if(state.denOwned.has('quilt')){rect(x+35,y+56,64,31,'#ac6448');for(let i=0;i<4;i++)rect(x+35+i*16,y+56,8,31,'#dcc08a')}if(state.denOwned.has('stones'))for(let i=0;i<5;i++)ellipse(x-60+i*22,y+102,9,6,'#d5c291');if(state.denOwned.has('honey')){rect(x+100,y+16,42,9,'#745034');for(let i=0;i<3;i++)round(x+102+i*12,y-2,11,18,3,'#d5a04c')}}
function human(h,fallen=false){
  ctx.save();ctx.translate(h.x,h.y);ellipse(0,5,16,8,'#24362655');
  ctx.rotate(h.angle||0);
  if(fallen){
    ctx.globalAlpha=.72*clamp((h.life||0)/8,0,1);
    round(-17,-8,29,16,6,h.color,PAL.ink);ellipse(13,0,8,8,h.skin);
    line(-12,-3,-23,-8,'#615545',5);line(-12,4,-23,9,'#615545',5);ctx.restore();return;
  }
  const guard=!!h.guard, profile=h.enemy||h.guardProfile;
  const coat=guard?(profile==='heavy'?'#344a4b':profile==='control'?'#8b744a':profile==='warden'?'#4d6955':profile==='host'?'#8a5a45':'#456b57'):h.color;
  const step=Math.sin(h.step||0)*4.5;
  // Backpack and legs are behind the coat; the stride remains directional.
  if(['Hiker','Trail guide','Expedition leader','Field biologist','Birdwatcher'].includes(h.role)){
    round(-18,-10,10,20,4,'#73583e',PAL.ink);line(-14,-8,-14,8,'#d4b781',1.2);
  }
  line(-7,-2,-13+step,-5,'#4b5148',5);line(-7,5,-13-step,9,'#4b5148',5);
  line(4,-2,9-step,13,'#4b5148',5);line(4,5,9+step,15,'#4b5148',5);
  // Jacket/vest silhouette varies by role rather than relying on a tiny badge.
  round(-10,-10,22,21,6,h.hit>0?'#fff3c4':coat,PAL.ink);
  if(guard){
    if(profile==='heavy'){
      poly([[-11,-10],[-6,-15],[4,-15],[12,-10],[10,8],[-9,8]],'#34454a');
      round(-12,-13,9,8,2,'#26383a',PAL.ink);round(4,-13,9,8,2,'#26383a',PAL.ink);
      line(5,-7,13,2,'#b9a36c',3);
    } else if(profile==='control'){
      poly([[-10,-9],[-3,-13],[7,-9],[10,10],[-9,10]],'#b18a49');
      line(-7,-7,8,7,'#f0d18a',3);line(-8,7,7,-7,'#f0d18a',2);
      line(13,7,23,18,'#74583c',2);ellipse(24,19,5,5,'#d1bd8e',PAL.ink);
    } else if(profile==='warden'){
      poly([[-9,-9],[7,-9],[11,10],[-9,10]],'#496a53');
      line(-8,-7,9,8,'#e4b85f',3);line(-9,7,8,-8,'#e4b85f',2);
      round(-12,-15,24,5,2,'#334c3c',PAL.ink);
    } else if(profile==='host'){
      round(-11,-14,23,6,2,'#78553e',PAL.ink);round(-5,-16,12,6,2,'#9b7550');
      rect(-3,-6,7,12,'#d7b77a');
    } else {
      round(-12,-14,24,6,2,'#344f3e',PAL.ink);round(-4,-18,12,6,3,'#58775d',PAL.ink);
      rect(1,-4,5,8,'#d9c18b');line(8,-7,15,-11,'#293d33',2);
    }
  } else if(h.role==='Jogger'){
    line(-7,-8,8,-8,'#f2dfb5',3);line(-8,8,8,8,'#f2dfb5',2);
  } else if(h.role==='Angler'){
    line(8,10,28,20,PAL.bark,2);line(28,20,34,31,PAL.ink,1.2);ellipse(3,14,4,4,PAL.gold);
  } else if(h.role==='Photographer'||h.role==='Documentary filmmaker'){
    round(6,-10,14,10,2,PAL.ink);ellipse(21,-5,4,4,'#a6b4a1');line(-4,-8,13,-4,'#d6b683',1.5);
  } else if(h.role==='Birdwatcher'){
    round(8,-10,10,6,1,PAL.ink);round(8,3,10,6,1,PAL.ink);line(13,-4,13,4,PAL.gold,1.5);
  } else if(h.role==='Bus tourist'||h.role==='Souvenir shopper'){
    round(-17,-12,12,18,3,'#be924f',PAL.ink);line(-13,-11,-13,-17,PAL.ink,2);
  } else if(h.role==='Field biologist'){
    round(-17,-11,13,22,2,'#d4b778',PAL.ink);line(8,12,17,12,PAL.ink,5);
  }
  // Arms, neck and face sit above the coat.
  line(-7,-7,-14,-1,'#9a7658',4);line(-7,7,-14,12,'#9a7658',4);
  line(6,-7,12,-1,'#9a7658',4);line(6,7,12,12,'#9a7658',4);
  line(0,-8,1,-15,h.skin,4);ellipse(10,0,9,9,h.skin,PAL.ink);ellipse(7,0,4,8,'#594337');
  if(!guard){
    if(h.role==='Hiker'||h.role==='Trail guide'||h.role==='Expedition leader'){
      round(2,-13,18,5,2,'#70573e',PAL.ink);round(6,-18,10,7,3,'#a57a4e',PAL.ink);
    } else if(h.role==='Retired ranger'){
      round(1,-14,20,5,2,'#8d876b',PAL.ink);ellipse(10,-15,8,4,'#aaa07a');
    } else if(h.role==='Bus tourist'||h.role==='Birdwatcher'){
      round(1,-14,19,5,2,'#c49a58',PAL.ink);round(6,-18,10,7,3,'#d5b06b',PAL.ink);
    }
    ellipse(15,-3,1.4,1.4,'#2d2823');ellipse(15,3,1.4,1.4,'#2d2823');
  }
  ctx.restore();
  if(h.speechTime>0&&h.speech){ctx.font='bold 11px Georgia';ctx.textAlign='center';ctx.strokeStyle=PAL.ink;ctx.lineWidth=3;ctx.strokeText(h.speech,h.x,h.y-48);ctx.fillStyle=PAL.paper;ctx.fillText(h.speech,h.x,h.y-48);}
  if(h.enemy){
    ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.fillStyle='#fff1bd';ctx.strokeStyle=PAL.ink;ctx.lineWidth=3;
    ctx.strokeText(h.role,h.x,h.y-30);ctx.fillText(h.role,h.x,h.y-30);
    if(h.windupTimer>0&&h.stun<=0){ctx.save();ctx.fillStyle='#b35d4044';ctx.beginPath();ctx.moveTo(h.x,h.y);ctx.arc(h.x,h.y,48,h.angle-.75,h.angle+.75);ctx.closePath();ctx.fill();ctx.strokeStyle='#e9ba75';ctx.lineWidth=2;ctx.stroke();ctx.restore();}
  }
  if(h.rare){ctx.font='bold 12px Georgia';ctx.fillStyle='#ffe0a0';ctx.strokeStyle=PAL.ink;ctx.lineWidth=3;ctx.textAlign='center';ctx.strokeText('★ '+h.role,h.x,h.y-34);ctx.fillText('★ '+h.role,h.x,h.y-34);}
  if(h.panic>0&&!h.guard){ctx.fillStyle='#fff2c4';ctx.font='bold 17px system-ui';ctx.textAlign='center';ctx.fillText('!',h.x,h.y-24);}
  if(h.hp<h.maxHp&&h.maxHp>1){rect(h.x-12,h.y-21,24,3,'#314136');rect(h.x-12,h.y-21,Math.min(24,h.hp/(h.maxHp||2)*24),3,'#e8ba71');}
}
function prop(o){if(o.kind==='barrel'&&!o.dead){ellipse(o.x,o.y,17,20,PAL.bark,PAL.ink);line(o.x-15,o.y-8,o.x+15,o.y-8,PAL.ink,3);line(o.x-15,o.y+8,o.x+15,o.y+8,PAL.ink,3);return}if(o.dead){ellipse(o.x,o.y,16,7,'#9a805b66');return}let {x,y}=o;ctx.save();ctx.translate(x,y);ellipse(0,8,24,12,'#374b3155');if(o.lore||o.kind==='cameraLoot'){if(o.kind==='teddy'){ellipse(0,5,12,15,'#af835a',PAL.ink);ellipse(0,-9,11,10,'#c19a68',PAL.ink);ellipse(-9,-16,5,5,'#af835a');ellipse(9,-16,5,5,'#af835a');ellipse(0,-5,5,4,PAL.paper);ellipse(0,-7,2,2,PAL.ink)}else if(o.kind==='trap'){ellipse(0,0,19,11,'#8c6d51',PAL.ink);for(let k=-12;k<=12;k+=6)line(k,-7,k+2,-2,PAL.ink,2);line(-16,4,16,4,PAL.bark,3)}else if(o.kind==='cameraLoot'){round(-15,-9,30,18,3,PAL.ink);ellipse(3,0,7,7,'#8aaca4',PAL.paper);rect(-12,-13,9,5,PAL.bark)}else if(o.kind==='journal'){poly([[-14,-11],[10,-13],[15,12],[-10,14]],PAL.paper);for(let j=-6;j<10;j+=4)line(-8,j,8,j,PAL.bark,1)}else{const labels={'flyer':'MISSING','mapboard':'1938 MAP','camp-register':'CAMP LOG','lot-manifest':'PARKING','visitor-map':'TRAIL MAP','river-log':'RIVER LOG','flower-press':'FLOWERS','creek-photo':'PHOTO','cedar-receipt':'RECEIPT','grove-sign':'BOUNDARY'};rect(-17,-8,4,25,PAL.bark);rect(13,-8,4,25,PAL.bark);round(-23,-22,46,29,2,PAL.bark);rect(-19,-18,38,21,PAL.paper);ctx.font='bold 7px Georgia';ctx.fillStyle=PAL.ink;ctx.textAlign='center';ctx.fillText(labels[o.kind]||'FIELD NOTE',0,-8);line(-13,-2,12,-2,PAL.rust,1);if(o.kind==='flower-press')for(let i=0;i<3;i++)ellipse(-7+i*7,5,2,3,'#b77b58');if(o.kind==='creek-photo'){rect(-11,-13,22,9,'#78928a');line(-10,-4,9,-4,'#68866e',1)}}if(!o.read&&o.lore){ctx.fillStyle=PAL.gold;ctx.font='bold 12px Georgia';ctx.textAlign='center';ctx.fillText('◇',0,-32)}}else if(o.kind==='tent'){ctx.beginPath();ctx.moveTo(-26,15);ctx.lineTo(0,-28);ctx.lineTo(27,15);ctx.closePath();ctx.fillStyle='#d8a65f';ctx.fill();ctx.beginPath();ctx.moveTo(0,-28);ctx.lineTo(0,15);ctx.lineTo(27,15);ctx.closePath();ctx.fillStyle='#a87543';ctx.fill();ctx.beginPath();ctx.moveTo(-10,15);ctx.lineTo(0,-8);ctx.lineTo(11,15);ctx.closePath();ctx.fillStyle='#564638';ctx.fill();line(0,-27,-36,21,PAL.paper,1);line(0,-27,36,21,PAL.paper,1);line(-38,20,-34,24,PAL.bark,2);line(34,20,38,24,PAL.bark,2);line(0,-8,0,15,PAL.gold,1)}else if(o.kind==='firepit'){ellipse(0,0,22,15,'#736552');ellipse(0,0,15,10,'#403b32');line(-10,-4,9,5,'#ab794a',5);line(-8,6,9,-5,'#ab794a',5);poly([[-8,3],[-4,-8],[0,-15-Math.sin(state.time*7)*5],[4,-4],[8,3]],PAL.rust);poly([[-4,3],[0,-8-Math.sin(state.time*9)*3],[4,3]],PAL.gold)}else if(o.kind==='sign'){rect(-3,-10,6,25,'#725137');round(-25,-18,50,22,2,'#654b37');ctx.fillStyle='#f0d8a0';ctx.font='bold 9px system-ui';ctx.textAlign='center';ctx.fillText('PARK',0,-4)}else if(o.kind==='picnic'){round(-25,-13,50,26,3,'#a5784f');for(let i=-8;i<=8;i+=8)line(-23,i,23,i,'#c79a68',2);rect(-24,-20,48,5,'#c89d70');rect(-24,15,48,5,'#c89d70');round(-8,-8,16,16,3,'#edd3a1');ellipse(0,0,5,5,'#c16b55')}else if(o.kind==='honey'){round(-13,-12,26,27,6,'#db9e42');round(-14,-15,28,7,3,'#926339');ellipse(0,1,10,8,'#f9d57c');line(-7,-8,-7,-1,PAL.gold,3);line(8,-8,8,2,PAL.gold,3);ctx.fillStyle='#8b5d34';ctx.textAlign='center';ctx.font='bold 9px system-ui';ctx.fillText('H',0,4)}else if(o.kind==='berries'){ellipse(0,0,20,16,'#557b40');for(let i=0;i<7;i++){let bx=Math.cos(i*2.4)*13,by=Math.sin(i*2.4)*10;ellipse(bx,by,4,4,'#aa5675');ellipse(bx-1,by-1,1,1,PAL.paper)}}else{round(-18,-13,36,26,4,o.kind==='cooler'?'#6d9da5':'#bb8b59');rect(-17,-13,34,6,o.kind==='cooler'?'#f0e4c1':'#e1b780');if(o.kind==='crate'){line(-13,-5,13,9,'#8c653f',3);line(-13,9,13,-5,'#8c653f',3)}}ctx.restore()}
function poly(points,c){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=c;ctx.fill()}
function tree(t){
  const {x,y,r}=t,type=t.type||(t.pine?'pine':'broadleaf'),seed=t.seed||0;
  ellipse(x+8,y+12,r*.82,r*.38,'#263b3855');
  if(type==='birch'){
    round(x-5,y-r*.15,10,r*.7,4,'#d1c7a0','#625d4c');
    for(let i=0;i<5;i++)line(x-4,y-r*.12+i*r*.13,x+4,y-r*.12+i*r*.13,'#665f4d',1.5);
    ellipse(x,y-r*.55,r*.82,r*.7,'#718d67');ellipse(x-r*.25,y-r*.72,r*.55,r*.48,'#82976b');ellipse(x+r*.3,y-r*.66,r*.5,r*.43,'#607e5d');
    return;
  }
  rect(x-4,y-r*.2,8,r*.45,PAL.bark);line(x-2,y-r*.12,x-2,y+r*.22,PAL.ink,1);line(x+2,y-r*.08,x+2,y+r*.17,'#b18c58',1);
  if(type==='snag'){
    line(x,y-r*.2,x-2,y-r*1.8,'#6d5942',7);line(x-2,y-r*1.05,x-r*.55,y-r*1.48,'#6d5942',4);line(x-2,y-r*1.3,x+r*.52,y-r*1.65,'#6d5942',4);line(x-2,y-r*.8,x+r*.48,y-r*1.05,'#6d5942',3);
    return;
  }
  if(type==='pine'){
    for(let i=0;i<4;i++){
      let top=y-r*(2.05-i*.43),w=r*(.42+i*.14),bottom=top+r*.94;
      poly([[x,top],[x-w,bottom],[x+w,bottom]],i%2?t.col:PAL.spruce);
      poly([[x,top],[x,bottom],[x+w,bottom]],'#294a40');
      poly([[x,top+8],[x-w*.8,bottom-4],[x-w*.28,bottom-12],[x,bottom-23]],'#77916b');
      for(let j=0;j<3;j++)line(x-w*.6+j*w*.2,bottom-8-j*3,x-w*.45+j*w*.2,bottom-5-j*3,PAL.spruce,1);
    }
  } else {
    const lobes=8;
    for(let j=0;j<lobes;j++){
      let a=j*TAU/lobes+seed*.12,xx=x+Math.cos(a)*r*.42,yy=y-r*.48+Math.sin(a)*r*.32;
      ellipse(xx,yy,r*.48,r*.39,j%3===0?'#6d895f':t.col);
      ellipse(xx-r*.08,yy-r*.12,r*.2,r*.15,'#8b9b6c');
    }
    ellipse(x,y-r*.48,r*.48,r*.4,'#4c7053');
    for(let j=0;j<5;j++){let a=j*2.4+seed,xx=x+Math.cos(a)*r*.3,yy=y-r*.52+Math.sin(a)*r*.22;line(xx-r*.12,yy+2,xx+r*.1,yy-3,'#58775a',1.5);}
  }
}
function trails(){return [[zones[0],zones[1],62],[zones[1],zones[2],62],[zones[1],zones[3],62],[zones[1],zones[4],52],[{x:0,y:1400},{x:3820,y:1380},94],[zones[2],zones[3],52],[zones[3],zones[7],62],[zones[3],zones[8],52],[{x:6130,y:1325},zones[6],62]]}
function nearTrail(o,pad){return trails().some(([a,b,w])=>{let dx=b.x-a.x,dy=b.y-a.y,k=w===94?.025:.17,mx=(a.x+b.x)/2-dy*k,my=(a.y+b.y)/2+dx*k;for(let i=0;i<=50;i++){let t=i/50,u=1-t,x=u*u*a.x+2*u*t*mx+t*t*b.x,y=u*u*a.y+2*u*t*my+t*t*b.y;if(Math.hypot(x-o.x,y-o.y)<w/2+pad+20)return true}return false})}
function trail(a,b,w){let mx=(a.x+b.x)/2,my=(a.y+b.y)/2,dx=b.x-a.x,dy=b.y-a.y;let bend=w===94?.025:.17;for(let [c,width] of [['#95815c',w+8],['#cfb582',w],['#d9bf8c',w*.55]]){ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(mx-dy*bend,my+dx*bend,b.x,b.y);ctx.strokeStyle=c;ctx.lineWidth=width;ctx.lineCap='round';ctx.stroke()}ctx.lineCap='butt';for(let j=0;j<Math.hypot(dx,dy)/32;j++){let t=j*32/Math.hypot(dx,dy),u=1-t,xx=u*u*a.x+2*u*t*(mx-dy*bend)+t*t*b.x,yy=u*u*a.y+2*u*t*(my+dx*bend)+t*t*b.y;ellipse(xx+Math.sin(j*3)*w*.3,yy+Math.cos(j*4)*w*.3,2,1,'#927c5544')}}
function visible(o,pad=100){return Math.abs(o.x-state.cam.x)<state.sw/2+pad&&Math.abs(o.y-state.cam.y)<state.sh/2+pad}

function draw(){if(state.reducedMotion){state.shake=state.shakeX=state.shakeY=state.hitstop=0}const renderItems=visibleRenderItems();ctx.setTransform(state.dpr,0,0,state.dpr,0,0);rect(0,0,state.sw,state.sh,'#45573b');ctx.save();ctx.translate(state.sw/2-state.cam.x+state.shakeX+(state.shake?rand(-state.shake,state.shake):0),state.sh/2-state.cam.y+state.shakeY+(state.shake?rand(-state.shake,state.shake):0));rect(0,0,W,H,'#8b9b69');for(let t of renderItems.terrain)if(visible(t,400))drawTerrainPatch(t);for(let [i,z] of zones.entries()){ellipse(z.x,z.y,z.r*.83,z.r*.64,['#b9a977','#b7aa76','#93a17a','#c3ab79','#9ba16e','#a7a38a','#b4a181','#8da779','#d1bd7f'][i]);if(i===4)ellipse(z.x,z.y,z.r*.58,z.r*.43,'#a6a477');if(visible(z,450))for(let [dx,dy] of zoneTextureDots[i])ellipse(z.x+dx,z.y+dy,1.5,1,'#625c4244')}for(let [a,b,w] of trails())trail(a,b,w);drawInfrastructure();drawRegionalLandmarks();for(let g of renderItems.grass){if(!visible(g)||Math.abs(g.y-H/2)<55)continue;drawGrass(g)}for(let z of zones){if(!visible(z,300))continue;if(!unlocked(zones.indexOf(z))){ctx.save();ctx.setLineDash([12,9]);ctx.beginPath();ctx.arc(z.x,z.y,z.r*.75,0,TAU);ctx.lineWidth=3;ctx.strokeStyle='#6e493b';ctx.stroke();ctx.restore()}round(z.x-112,z.y-12,224,26,2,'#614b37');ctx.font='bold 12px system-ui';ctx.textAlign='center';ctx.fillStyle='#f4d9a1';ctx.fillText((unlocked(zones.indexOf(z))?'':'LOCKED · ')+z.n,z.x,z.y+5)}ctx.strokeStyle='#405a45';ctx.lineWidth=18;ctx.strokeRect(9,9,W-18,H-18);for(let st of state.stains){if(!visible(st))continue;ctx.save();ctx.translate(st.x,st.y);ctx.rotate(st.angle);ellipse(0,0,st.r,st.r*.65,'#91463b88');ellipse(st.r*.7,st.r*.45,3,2,'#91463b99');ctx.restore()}
if(visible(mama,250))drawDen();for(let b of state.bodies)if(!b.dead&&visible(b)){human(b,true);if(b.claim>0){ctx.beginPath();ctx.arc(b.x,b.y,24,-Math.PI/2,-Math.PI/2+TAU*claimFraction(b));ctx.strokeStyle=PAL.gold;ctx.lineWidth=2;ctx.stroke()}};let objects=[...renderItems.trees.filter(o=>visible(o,150)).map(o=>({y:o.y,fn:()=>tree(o)})),...state.props.filter(o=>visible(o)).map(o=>({y:o.y,fn:()=>prop(o)})),...state.humans.filter(o=>!o.dead&&visible(o)).map(o=>({y:o.y,fn:()=>human(o)})),...state.cars.filter(o=>visible(o,150)).map(o=>({y:o.y,fn:()=>drawCar(o)})),...state.siblings.map(o=>({y:o.y,fn:()=>bear(o)})),...(visible(mama,200)?[{y:mama.y,fn:()=>bear(mama)}]:[]),{y:state.p.y,fn:()=>bear(state.p)}];objects.sort((a,b)=>a.y-b.y);for(let o of objects)o.fn();if(state.waypoint!==null&&dist(state.p,zones[state.waypoint])>=90){let z=zones[state.waypoint],a=Math.atan2(z.y-state.p.y,z.x-state.p.x);ctx.save();ctx.translate(state.p.x+Math.cos(a)*65,state.p.y+Math.sin(a)*65);ctx.rotate(a);poly([[10,0],[-7,-7],[-3,0],[-7,7]],PAL.gold);ctx.restore()}if(state.p.talents.aura){ctx.beginPath();ctx.arc(state.p.x,state.p.y,(state.p.talents.feast?170:115)+Math.sin(state.time*5)*3,0,TAU);ctx.strokeStyle='#efd19266';ctx.lineWidth=2;ctx.stroke()}if(state.p.swipe>0){ctx.beginPath();ctx.arc(state.p.x,state.p.y,state.p.range*.8,state.p.angle-1.05,state.p.angle+1.05);ctx.strokeStyle='#fff0bb';ctx.lineWidth=5*state.p.swipe/.22;ctx.stroke()}if(state.mode==='play'){let c=contextTarget();if(c){ctx.font='bold 12px system-ui';let text='[E] '+c.label,w=ctx.measureText(text).width+16;round(c.o.x-w/2,c.o.y-68,w,23,3,PAL.ink);ctx.fillStyle=PAL.paper;ctx.textAlign='center';ctx.fillText(text,c.o.x,c.o.y-52)}}for(let a of state.particles){ctx.globalAlpha=clamp(a.life/a.max,0,1);ellipse(a.x,a.y,a.r,a.r,a.c)}ctx.globalAlpha=1;for(let a of state.texts){ctx.globalAlpha=Math.min(1,a.life*2);ctx.textAlign='center';ctx.font='900 17px system-ui';ctx.strokeStyle='#38402c';ctx.lineWidth=3;ctx.strokeText(a.s,a.x,a.y);ctx.fillStyle=a.c;ctx.fillText(a.s,a.x,a.y)}ctx.globalAlpha=1;ctx.restore();let mw=220,mh=150,mx=20,my=state.sh-mh-22;round(mx,my,mw,mh,9,'#263624dd');ctx.save();ctx.beginPath();ctx.rect(mx+5,my+5,mw-10,mh-10);ctx.clip();rect(mx+5,my+5,mw-10,mh-10,'#627c49');for(let z of zones){let i=zones.indexOf(z);ellipse(mx+5+z.x/W*(mw-10),my+5+z.y/H*(mh-10),7,5,i===4?'#e8a35a':unlocked(i)?'#d5c393':'#354d40')}for(let c of state.cars)if(!c.parked)ellipse(mx+5+c.x/W*(mw-10),my+5+c.y/H*(mh-10),2.5,2.5,PAL.rust);for(let s of state.siblings)ellipse(mx+5+s.x/W*(mw-10),my+5+s.y/H*(mh-10),3,3,'#e6a264');for(let h of state.humans){let x=mx+5+h.x/W*(mw-10),y=my+5+h.y/H*(mh-10);ellipse(x,y,h.rare?5:2,h.rare?5:2,h.rare?'#ffdd72':h.guard?'#f9aa7a':'#e5d9aa');if(h.rare&&state.rarePing>0){ctx.beginPath();ctx.arc(x,y,7+(state.reducedMotion?0:Math.sin(state.rarePing*7)*3),0,TAU);ctx.strokeStyle=PAL.gold;ctx.lineWidth=2;ctx.stroke()}}ellipse(mx+5+state.p.x/W*(mw-10),my+5+state.p.y/H*(mh-10),4,4,'#ffed89');ctx.restore();ctx.font='bold 10px system-ui';ctx.fillStyle='#fff0c9';ctx.textAlign='left';ctx.fillText('PARK MAP · YOU ARE GOLD',mx+9,my+14);ctx.strokeStyle=PAL.paper;ctx.lineWidth=1;ctx.strokeRect(mx+5+clamp(state.cam.x-state.sw/2,0,W)/W*(mw-10),my+5+clamp(state.cam.y-state.sh/2,0,H)/H*(mh-10),Math.min(state.sw,W)/(W)*(mw-10),Math.min(state.sh,H)/H*(mh-10))}
const printGrain=document.createElement('canvas');printGrain.width=printGrain.height=128;state.grain = printGrain.getContext('2d');for(let i=0;i<1800;i++){state.grain.fillStyle=i%3?'#28382b0c':'#f7e7ba20';state.grain.fillRect(Math.random()*128,Math.random()*128,1,1)}const paperPattern=ctx.createPattern(printGrain,'repeat');
function loop(now){let dt=Math.min(.05,(now-state.last)/1000);state.last=now;if(state.mode==='dying'){state.deathClock-=dt;state.shake*=.9;state.shakeX*=.9;state.shakeY*=.9;for(let a of state.particles){a.x+=a.vx*dt*.2;a.y+=a.vy*dt*.2;a.life-=dt*.2}state.particles=state.particles.filter(a=>a.life>0);if(state.deathClock<=0)finishDeath()}else if(state.mode==='play'){if(state.reducedMotion)state.hitstop=0;if(state.hitstop>0)state.hitstop-=dt;else update(dt)}tickToasts(dt);draw();ctx.fillStyle=paperPattern;ctx.fillRect(0,0,state.sw,state.sh);requestAnimationFrame(loop)}

// Reserve infrastructure. Roads, population, and RPG progression are independent of camera.
state.cars = [];
state.worldClock = 0;
state.waypoint = null;
const roadLoop=ROAD_LOOP;
const lotLoop=LOT_LOOP;
const carColors=CAR_COLORS;

function onRoad(o,pad=0){return o.x>3800-pad&&o.x<6210+pad&&((Math.abs(o.y-1380)<48+pad)||(Math.abs(o.y-1900)<48+pad)||(o.y>=1380-pad&&o.y<=1900+pad&&(Math.abs(o.x-3880)<48+pad||Math.abs(o.x-6130)<48+pad)))||Math.abs(o.x-4620)<430+pad&&Math.abs(o.y-1640)<235+pad}
function buildTraffic(){return initializeTraffic(state,{roadLoop,lotLoop,carColors})}
function populateZone(z,n){for(let i=0;i<n;i++)spawnHuman(true,z,true)}
function updateTraffic(dt){return advanceTraffic(state,dt,{roadLoop,vehicleContact,damage,hitHuman,float,snd,staggerSibling:siblingStagger,palette:PAL,worldWidth:W,worldHeight:H})}
function updateWorld(dt){if(!state.returning){state.worldClock+=dt;if(state.worldClock>4){state.worldClock=0;state.humans=state.humans.filter(h=>h.rare||dist(h,state.p)<2200);let z=zones.find((z,i)=>i!==4&&unlocked(i)&&dist(state.p,z)<z.r+330);if(z){let near=state.humans.filter(h=>dist(h,z)<z.r+200).length;populateZone(z,Math.min(3,Math.max(0,12-near)))}}}updateTraffic(dt)}

function drawInfrastructure(){ctx.lineCap='round';for(let i=0;i<4;i++){let a=roadLoop[i],b=roadLoop[(i+1)%4];line(a.x,a.y,b.x,b.y,'#b0a386',106);line(a.x,a.y,b.x,b.y,'#5d665e',88);ctx.save();ctx.setLineDash([27,23]);line(a.x,a.y,b.x,b.y,'#d8c493',2);ctx.restore()}line(4160,1380,4160,1640,'#777a69',68);line(4160,1640,5100,1640,'#777a69',68);line(5100,1640,5100,1900,'#777a69',68);rect(4190,1450,860,365,'#777a69');rect(4200,1462,840,341,'#858572');for(let i=0;i<=8;i++){let x=4234+i*93;line(x,1471,x,1558,'#e0d3ab',2);line(x,1719,x,1800,'#e0d3ab',2)}for(let i=0;i<9;i++)rect(4580+i*11,1604,5,60,'#dbd0a8');line(4205,1585,5035,1585,'#c8b68e',2);line(4205,1697,5035,1697,'#c8b68e',2);round(4950,1530,74,55,3,'#8b6946');rect(4960,1540,54,15,'#ead6a5');ctx.font='bold 10px Georgia';ctx.fillStyle=PAL.ink;ctx.textAlign='center';ctx.fillText('PAY HERE',4987,1551);let z=zones[6];if(visible(z,550)){rect(z.x-240,z.y-200,480,145,'#745d46');poly([[z.x-258,z.y-125],[z.x,z.y-235],[z.x+258,z.y-125],[z.x+258,z.y-64],[z.x-258,z.y-64]],'#425c4b');for(let i=0;i<5;i++)rect(z.x-180+i*82,z.y-95,52,25,'#c7b78d');rect(z.x-27,z.y-96,54,42,PAL.ink);round(z.x-106,z.y-46,212,25,2,PAL.paper);ctx.fillStyle=PAL.ink;ctx.fillText('BRAMBLE FIELD STATION',z.x,z.y-29)}z=zones[7];if(visible(z,600)){ellipse(z.x+130,z.y+160,330,180,'#b0b79b');ellipse(z.x+130,z.y+160,305,157,'#648a83');for(let i=0;i<22;i++){let a=i*2.4;line(z.x+130+Math.cos(a)*240,z.y+160+Math.sin(a)*120,z.x+160+Math.cos(a)*240,z.y+160+Math.sin(a)*120,'#a7c1a8',2)}}z=zones[8];if(visible(z,550))for(let i=0;i<90;i++){let a=i*2.4,r=Math.sqrt(i/90)*370,x=z.x+Math.cos(a)*r,y=z.y+Math.sin(a)*r*.65;line(x,y,x,y-7,PAL.spruce,1.5);ellipse(x,y-9,3,3,'#d5ac53')}}
function drawTerrainPatch(t){
  const pts=[];for(let i=0;i<12;i++){let a=i*TAU/12,k=.85+.15*Math.sin(i*5+t.x);pts.push([t.x+Math.cos(a)*t.rx*k,t.y+Math.sin(a)*t.ry*k]);}
  poly(pts,t.c);
  ctx.save();ctx.globalAlpha=.14;ctx.strokeStyle=t.texture==='sand'?'#e0ca91':t.texture==='needle'?'#435d43':t.texture==='leaf'?'#b6a06a':'#d0c28e';ctx.lineWidth=1;
  for(let i=0;i<5;i++){let a=(t.seed||0)+i*1.23,dx=Math.cos(a)*t.rx*.28,dy=Math.sin(a)*t.ry*.24;line(t.x-dx,t.y-dy,t.x+dx,t.y+dy,ctx.strokeStyle,1);}
  ctx.restore();
}
function drawGrass(g){
  if(g.kind==='gravel'){
    ellipse(g.x,g.y,2.2,1.4,'#b4aa8c');ellipse(g.x+4,g.y-2,1.4,1,'#d0c5a1');return;
  }
  if(g.kind==='reed'){
    const sway=state.reducedMotion?0:Math.sin(state.time*1.3+(g.seed||0))*(g.tall?2:0.8);
    line(g.x,g.y,g.x+sway,g.y-g.s*1.25,g.c,2);
    line(g.x,g.y-g.s*.28,g.x-6+sway,g.y-g.s*.62,g.c,1.6);
    line(g.x+sway,g.y-g.s*.65,g.x+6+sway,g.y-g.s*.95,'#a7aa6c',1.5);
    if(g.tall)line(g.x+sway,g.y-g.s*1.2,g.x+sway+2,g.y-g.s*1.45,'#b6a16d',2);return;
  }
  if(g.kind==='flower'){
    line(g.x,g.y,g.x-1,g.y-g.s,g.c,2);line(g.x-1,g.y-g.s*.4,g.x-6,g.y-g.s*.62,'#6d8953',1.5);
    ellipse(g.x-1,g.y-g.s-2,3,3,'#d4ad53');ellipse(g.x-4,g.y-g.s-1,2,2,'#e2c66e');return;
  }
  if(g.kind==='fern'){
    line(g.x,g.y,g.x-1,g.y-g.s*1.15,g.c,2);
    for(let i=1;i<=4;i++){let yy=g.y-g.s*i*.2,side=i%2?-1:1;line(g.x,yy,g.x+side*7,yy-g.s*.13,'#79965e',1.8);ellipse(g.x+side*7,yy-g.s*.13,3,1.6,'#a0aa70');}
    return;
  }
  if(g.kind==='moss'){
    ellipse(g.x,g.y-2,4,2,'#6e875a');ellipse(g.x+4,g.y-3,3,2,'#91a16c');return;
  }
  if(g.kind==='ornamental'){
    line(g.x,g.y,g.x,g.y-g.s,g.c,2);ellipse(g.x-3,g.y-g.s*.7,4,2,'#7e9b65');ellipse(g.x+3,g.y-g.s*.45,4,2,'#7e9b65');return;
  }
  line(g.x,g.y,g.x-2,g.y-g.s,g.c,2);line(g.x,g.y,g.x+4,g.y-g.s*.6,g.c,2);
  if(g.tall){line(g.x,g.y,g.x-7,g.y-g.s*.8,g.c,2);line(g.x,g.y,g.x+9,g.y-g.s,'#a7aa6c',2);}
}
function drawRegionalLandmarks(){
  const pine=zones[0],creek=zones[1],cedar=zones[2],lookout=zones[3],salmon=zones[7],meadow=zones[8];
  if(visible(pine,520)){
    const x=pine.x-150,y=pine.y+105;
    poly([[x-70,y+35],[x-58,y-4],[x-24,y-35],[x+8,y-12],[x+48,y-25],[x+78,y+34]],'#777b68');
    poly([[x-48,y+28],[x-31,y-5],[x-8,y-16],[x+15,y+10],[x+48,y+28]],'#a09b7a');
    line(x+105,y+26,x+105,y-35,'#70543b',5);round(x+72,y-45,68,24,3,'#74583d',PAL.ink);
    ctx.fillStyle=PAL.paper;ctx.font='bold 9px system-ui';ctx.textAlign='center';ctx.fillText('PINE RIDGE',x+106,y-29);
  }
  if(visible(creek,520)){
    ctx.save();ctx.lineCap='round';ctx.beginPath();ctx.moveTo(creek.x-300,creek.y-150);ctx.bezierCurveTo(creek.x-130,creek.y-75,creek.x-100,creek.y+130,creek.x+85,creek.y+70);ctx.bezierCurveTo(creek.x+170,creek.y+40,creek.x+240,creek.y+170,creek.x+315,creek.y+130);ctx.strokeStyle='#657f78';ctx.lineWidth=26;ctx.stroke();ctx.strokeStyle='#9db9a8';ctx.lineWidth=15;ctx.stroke();ctx.strokeStyle='#d2d6b3';ctx.lineWidth=2;ctx.setLineDash([15,22]);ctx.stroke();ctx.restore();
    for(let i=0;i<9;i++){let x=creek.x-230+i*58,y=creek.y-80+Math.sin(i*1.1)*90;ellipse(x,y,8,5,'#a79c79');}
  }
  if(visible(cedar,480)){
    const x=cedar.x+155,y=cedar.y+95;
    ellipse(x,y,82,34,'#8d7957');ellipse(x,y,67,25,'#c5b184');ellipse(x,y,55,18,'#8b9770');
    for(let i=0;i<3;i++){let tx=x-105+i*95,ty=y-95+(i%2)*18;poly([[tx-25,ty+24],[tx,ty-18],[tx+26,ty+24]],'#d1aa70');poly([[tx,ty-18],[tx,ty+24],[tx+26,ty+24]],'#986c49');}
    ctx.fillStyle='#f0dfb7';ctx.font='bold 9px system-ui';ctx.textAlign='center';ctx.fillText('CEDAR CAMPS',x,y+58);
  }
  if(visible(lookout,520)){
    const x=lookout.x-120,y=lookout.y-120;
    rect(x-8,y+18,190,12,'#795b3f');rect(x+4,y+30,12,70,'#6a513b');rect(x+155,y+30,12,70,'#6a513b');
    for(let i=0;i<6;i++)line(x+i*31,y+18,x+i*31,y-4,'#8a6847',4);
    line(x-8,y-4,x+185,y-4,'#8a6847',5);line(x-8,y+18,x+185,y+18,'#8a6847',5);
    round(x+28,y-35,112,22,2,'#5b6c51',PAL.ink);ctx.fillStyle=PAL.paper;ctx.font='bold 9px system-ui';ctx.textAlign='center';ctx.fillText('LOOKOUT',x+84,y-21);
  }
  if(visible(salmon,650)){
    for(let i=0;i<5;i++){
      const x=salmon.x+70+Math.cos(i*1.8)*170,y=salmon.y+150+Math.sin(i*1.8)*82;
      ctx.save();ctx.translate(x,y);ctx.rotate(Math.sin(i*2)*.3);ellipse(0,0,10,4,'#d9b778');poly([[-7,0],[-14,-5],[-14,5]],'#d9b778');ellipse(3,-1,1.3,1.3,PAL.ink);ctx.restore();
    }
    for(let i=0;i<7;i++){let x=salmon.x-240+i*76,y=salmon.y+245+Math.sin(i)*12;line(x,y,x-2,y-22,'#668a64',2);line(x,y-10,x-10,y-18,'#7b9a68',2);}
  }
  if(visible(meadow,560)){
    for(let i=0;i<16;i++){
      const a=i*2.4,r=80+(i%4)*56,x=meadow.x+Math.cos(a)*r,y=meadow.y+Math.sin(a)*r*.62;
      line(x,y+16,x,y-13,'#66834e',2);ellipse(x,y-15,4,4,'#9c8546');
      for(let k=0;k<6;k++){let aa=k*TAU/6;ellipse(x+Math.cos(aa)*5,y-15+Math.sin(aa)*5,3,2,'#d6ae51');}
    }
  }
}
function drawCar(c){ctx.save();ctx.translate(c.x,c.y);ctx.rotate(c.angle);let l=c.truck?104:83;ellipse(0,5,l*.57,22,'#243b3644');for(let x of [-l*.31,l*.31])for(let y of [-17,17])round(x-9,y-4,18,8,2,PAL.ink);round(-l/2,-18,l,36,7,c.color,PAL.ink);round(-l*.20,-14,l*.42,28,4,'#304c48');rect(-l*.13,-10,l*.21,20,'#9cbaae');if(c.truck){rect(-l/2+5,-13,l*.28,26,'#665f4e');for(let j=0;j<3;j++)line(-l/2+10+j*8,-11,-l/2+10+j*8,11,'#8c8167',1)}else round(-l/2+5,-13,l*.22,26,3,c.color);for(let y of [-11,11]){rect(l/2-5,y-4,6,8,'#f5e0a0');rect(-l/2,y-4,5,8,'#a44735')}if(!c.parked&&c.horn>1.3){poly([[l/2,-16],[l/2+65,-32],[l/2+65,32],[l/2,16]],'#ead58e33')}ctx.restore()}
function xpNeed(){return xpRequired(state.p.level)}function gainXP(n){state.p.xp+=n;while(state.p.xp>=xpNeed()){state.p.xp-=xpNeed();state.p.level++;state.p.skillPoints++;state.p.jump=.65;toast('Skill point earned · T',3);snd(420,.18,'triangle',690,.035)}}
const skillBranches=createSkillBranches(state);
const tasks=createTasks(state);
function buySkill(branch,i){let sk=branch.skills[i];if(state.p.skillPoints<1||state.p.talents[sk.id]||(i>0&&!state.p.talents[branch.skills[i-1].id]))return false;state.p.skillPoints--;state.p.talents[sk.id]=true;sk.apply();updateHUD();renderSkills();return true}
function claimTask(q){if(state.p.tasks[q.id]||q.value()<q.goal)return false;state.p.tasks[q.id]=true;earn(q.reward);updateHUD();renderSkills();return true}
function iconPath(id){return ({claws:'M-16 14 Q-8 -9 -8 -16 M-1 16 Q7 -7 7 -17 M12 14 Q20 -5 20 -14',hide:'M0 -20 L18 -10 L14 12 L0 22 L-14 12 L-18 -10Z',reach:'M-18 12 Q0 -24 18 -12 M-12 20 Q4 -15 22 -5',stride:'M-19 12 L-5 -10 L4 3 L20 -17 M-12 20 L14 20',lungs:'M-2 -18 L-2 6 M2 -18 L2 6 M-5 -8 Q-22 -15 -18 13 Q-5 23 -5 6 M5 -8 Q22 -15 18 13 Q5 23 5 6',roar:'M-18 -8 L-8 -8 L6 -19 L6 19 L-8 8 L-18 8Z M13 -12 Q28 0 13 12',meal:'M-16 0 Q-16 -18 0 -18 Q16 -18 16 0 L12 18 L-12 18Z M-18 -12 L18 -12',aura:'M0 -20 A20 20 0 1 1 -1 -20 M0 -10 A10 10 0 1 1 -1 -10',feast:'M-20 -8 Q0 25 20 -8Z M-12 -13 L-12 -22 M0 -13 L0 -22 M12 -13 L12 -22',tree:'M0 -22 L-17 0 L-8 0 L-20 15 L20 15 L8 0 L17 0Z M0 15 L0 23',bed:'M-20 9 Q0 -20 20 9 Q0 24 -20 9Z M-13 9 L13 9',star:'M0 -23 L6 -7 L23 0 L6 7 L0 23 L-6 7 L-23 0 L-6 -7Z'})[id]||'M0 -20 L18 0 L0 20 L-18 0Z'}
function renderMedallions(root,items,cols){
  root.replaceChildren();
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const rows=Math.ceil(items.length/cols),width=cols*170,height=rows*116+48;
  svg.setAttribute('viewBox',`0 0 ${width} ${height}`);svg.setAttribute('role','group');svg.setAttribute('aria-label',root.id==='skillGrid'?'Cub skill branches':'Mama den upgrades');svg.classList.add('medallions');
  const el=(tag,attrs,parent=svg)=>{const node=document.createElementNS(svg.namespaceURI,tag);for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);parent.append(node);return node;};
  if(root.id==='skillGrid'){
    const titles=['CLAW / PREDATOR','PACK / HERDING','SCAVENGE / EATING'];
    titles.forEach((title,i)=>{const t=el('text',{x:85+i*170,y:18,'text-anchor':'middle',class:'branchTitle'});t.textContent=title;});
  }
  const nodes=[];
  items.forEach((item,index)=>{
    const col=index%cols,row=Math.floor(index/cols),x=85+col*170,y=72+row*116;
    if(row>0){
      const previousY=y-116+34;
      el('path',{d:`M${x} ${previousY+29} C${x-17} ${previousY+56} ${x+17} ${y-48} ${x} ${y-31}`,class:'vine'});
    }
    const group=el('g',{transform:`translate(${x} ${y})`,class:`skill-node ${item.state}`,'data-node-index':index,'data-state':item.state,tabindex:index===0?'0':'-1',role:'button','aria-label':`${item.n}. ${item.state}. ${item.detail}`,'aria-disabled':item.state==='locked'?'true':'false','aria-pressed':item.state==='owned'?'true':'false'});
    el('circle',{r:33,class:'medal'},group);el('circle',{r:27,class:'rim'},group);
    el('path',{d:iconPath(item.icon||item.id),class:'glyph'},group);
    const label=el('text',{y:49,'text-anchor':'middle'},group);label.textContent=item.n;
    const stateLabel=el('text',{y:62,'text-anchor':'middle',class:'stateLabel'},group);stateLabel.textContent=item.state==='owned'?'OWNED':item.state==='ready'?'READY':'LOCKED';
    const title=el('title',{},group);title.textContent=item.detail;
    nodes.push(group);
  });
  const detail=document.createElement('p');detail.className='nodeDetail';detail.setAttribute('aria-live','polite');
  detail.textContent=root.id==='skillGrid'?'Choose a medallion to inspect a skill. Gold nodes can be learned; green nodes are already owned.':'Choose a medallion to inspect a den upgrade. Gold nodes are available to buy.';
  root.append(svg,detail);
  const describe=(index)=>{const item=items[index];if(item)detail.textContent=`${item.n} · ${item.state.toUpperCase()} — ${item.detail}`;};
  const focusNode=(index)=>{const node=nodes[index];if(!node)return;nodes.forEach((entry,i)=>entry.setAttribute('tabindex',i===index?'0':'-1'));node.focus();describe(index);};
  nodes.forEach((node,index)=>{
    const item=items[index];
    node.addEventListener('click',()=>{describe(index);item.buy();});
    node.addEventListener('keydown',event=>{
      const col=index%cols,row=Math.floor(index/cols);let target=index;
      if(event.key==='ArrowRight')target=row*cols+Math.min(cols-1,col+1);
      else if(event.key==='ArrowLeft')target=row*cols+Math.max(0,col-1);
      else if(event.key==='ArrowDown')target=Math.min(items.length-1,index+cols);
      else if(event.key==='ArrowUp')target=Math.max(0,index-cols);
      else if(event.key==='Home')target=0;
      else if(event.key==='End')target=items.length-1;
      else if(event.key==='Enter'||event.key===' '){event.preventDefault();describe(index);item.buy();return;}
      else return;
      event.preventDefault();focusNode(target);
    });
    node.addEventListener('pointerenter',()=>describe(index));node.addEventListener('focus',()=>describe(index));
  });
  let view={x:0,y:0,w:width,h:height},drag=null;
  const clampView=()=>{view.w=clamp(view.w,width*.52,width*1.25);view.h=view.w*height/width;view.x=clamp(view.x,0,Math.max(0,width-view.w));view.y=clamp(view.y,0,Math.max(0,height-view.h));};
  const refresh=()=>{clampView();svg.setAttribute('viewBox',`${view.x} ${view.y} ${view.w} ${view.h}`);};
  svg.addEventListener('wheel',event=>{
    event.preventDefault();const rect=svg.getBoundingClientRect();
    const px=view.x+(event.clientX-rect.left)/rect.width*view.w,py=view.y+(event.clientY-rect.top)/rect.height*view.h;
    const factor=event.deltaY>0?1.12:.89,nw=clamp(view.w*factor,width*.52,width*1.25),nh=nw*height/width;
    view.x=px-(px-view.x)*(nw/view.w);view.y=py-(py-view.y)*(nh/view.h);view.w=nw;view.h=nh;refresh();
  },{passive:false});
  svg.addEventListener('pointerdown',event=>{if(event.target.closest('g'))return;drag={x:event.clientX,y:event.clientY};svg.setPointerCapture(event.pointerId);});
  svg.addEventListener('pointermove',event=>{if(!drag)return;const scale=view.w/svg.getBoundingClientRect().width;view.x-=(event.clientX-drag.x)*scale;view.y-=(event.clientY-drag.y)*scale;drag={x:event.clientX,y:event.clientY};refresh();});
  svg.addEventListener('pointerup',()=>drag=null);svg.addEventListener('pointercancel',()=>drag=null);
  svg.addEventListener('dblclick',event=>{if(event.target.closest('g'))return;view={x:0,y:0,w:width,h:height};refresh();});
}
function renderSkills(){$('skillSummary').textContent=`Level ${state.p.level} · ${state.p.skillPoints} points · XP ${state.p.xp}/${xpNeed()} · Skills reset each run`;let items=[];for(let i=0;i<3;i++)for(let branch of skillBranches){let sk=branch.skills[i];items.push({...sk,n:sk.n,state:state.p.talents[sk.id]?'owned':state.p.skillPoints>0&&(i===0||state.p.talents[branch.skills[i-1].id])?'ready':'locked',detail:branch.n+' · '+sk.d+' · 1 point'+(state.p.talents[sk.id]?' · Learned':i>0&&!state.p.talents[branch.skills[i-1].id]?' · Requires '+branch.skills[i-1].n:state.p.skillPoints<1?' · Earn a skill point with XP':' · Ready to learn'),buy:()=>buySkill(branch,i)})}renderMedallions($('skillGrid'),items,3);$('questGrid').replaceChildren();for(let q of tasks){let row=document.createElement('div');row.className='qrow';let label=document.createElement('span');label.textContent=`${q.n} · ${Math.min(q.goal,q.value())}/${q.goal} · +${q.reward} tokens`;let b=document.createElement('button');b.textContent=state.p.tasks[q.id]?'Claimed':'Claim';b.disabled=!!state.p.tasks[q.id]||q.value()<q.goal;b.onclick=()=>claimTask(q);row.append(label,b);$('questGrid').append(row)}}
function openSkills(){if(state.mode!=='play')return;setMode('skills');renderSkills();$('skillGrid').querySelector('[role=button]')?.focus()}
function renderParkMap(){
  const cv=$('parkChart'),g=cv.getContext('2d'),sx=cv.width/W,sy=cv.height/H;
  g.clearRect(0,0,cv.width,cv.height);g.fillStyle='#879868';g.fillRect(0,0,cv.width,cv.height);
  // Quiet cartographic grid and regional washes.
  g.strokeStyle='rgba(39,65,49,.12)';g.lineWidth=1;
  for(let x=0;x<cv.width;x+=60){g.beginPath();g.moveTo(x,0);g.lineTo(x,cv.height);g.stroke();}
  for(let y=0;y<cv.height;y+=60){g.beginPath();g.moveTo(0,y);g.lineTo(cv.width,y);g.stroke();}
  g.fillStyle='#788d70';g.fillRect(4190*sx,1450*sy,860*sx,365*sy);
  // Parking bays and central aisle remain visible beneath the two traffic routes.
  g.strokeStyle='rgba(237,222,183,.55)';g.lineWidth=1.4;
  for(let i=0;i<=8;i++){let x=(4234+i*93)*sx;g.beginPath();g.moveTo(x,1471*sy);g.lineTo(x,1558*sy);g.moveTo(x,1719*sy);g.lineTo(x,1800*sy);g.stroke();}
  // Region fields and all nine named destinations.
  zones.forEach((z,i)=>{
    const x=z.x*sx,y=z.y*sy;g.fillStyle=unlocked(i)?'rgba(226,207,158,.68)':'rgba(50,75,59,.76)';
    g.beginPath();g.ellipse(x,y,z.r*sx*.75,z.r*sy*.55,0,0,TAU);g.fill();
  });
  // Walking trails.
  g.strokeStyle='#d6c18e';g.lineWidth=5;g.lineCap='round';
  for(const [a,b,w] of trails()){
    const dx=b.x-a.x,dy=b.y-a.y,k=w===94?.025:.17;g.beginPath();g.moveTo(a.x*sx,a.y*sy);
    g.quadraticCurveTo(((a.x+b.x)/2-dy*k)*sx,((a.y+b.y)/2+dx*k)*sy,b.x*sx,b.y*sy);g.stroke();
  }
  // Main perimeter road.
  const strokeLoop=(points,outer,inner,widthOuter,widthInner,dash=[])=>{
    g.save();g.lineCap='round';g.lineJoin='round';g.setLineDash([]);g.beginPath();
    points.forEach((v,i)=>i?g.lineTo(v.x*sx,v.y*sy):g.moveTo(v.x*sx,v.y*sy));
    if(points===roadLoop)g.closePath();g.strokeStyle=outer;g.lineWidth=widthOuter;g.stroke();
    g.setLineDash(dash);g.strokeStyle=inner;g.lineWidth=widthInner;g.stroke();g.restore();
  };
  strokeLoop(roadLoop,'#40584c','#d6c18e',11,5);
  // The parking-lot circulation loop is a separate route, not an extension of the perimeter road.
  strokeLoop(lotLoop,'#8e563f','#efc27a',8,3,[8,5]);
  // Landmark markers and labels.
  zones.forEach((z,i)=>{
    const x=z.x*sx,y=z.y*sy;g.fillStyle=unlocked(i)?'#f0dfb7':'#344f40';g.strokeStyle='#314a3d';g.lineWidth=1.5;
    g.beginPath();g.arc(x,y,5.5,0,TAU);g.fill();g.stroke();
    g.font='bold 10px Georgia';g.textAlign='center';g.fillStyle=unlocked(i)?'#263d34':'#f0dfb7';
    g.fillText(regionNames[i],x,y-11);
    if(!unlocked(i)){g.font='bold 8px system-ui';g.fillText(unlockWave(i),x,y+17);}
    if(state.waypoint===i){g.strokeStyle=PAL.gold;g.lineWidth=3;g.beginPath();g.arc(x,y,13,0,TAU);g.stroke();}
  });
  for(const c of state.cars)if(!c.parked){g.fillStyle=PAL.rust;g.strokeStyle=PAL.paper;g.lineWidth=.7;g.fillRect(c.x*sx-3,c.y*sy-2,6,4);g.strokeRect(c.x*sx-3,c.y*sy-2,6,4);}
  for(const h of state.humans)if(h.rare&&!h.dead){g.fillStyle='#a94c36';g.beginPath();g.arc(h.x*sx,h.y*sy,5,0,TAU);g.fill();g.font='bold 9px system-ui';g.fillStyle=PAL.ink;g.fillText('★',h.x*sx,h.y*sy-8);}
  // Bramble marker and orientation tick.
  const px=state.p.x*sx,py=state.p.y*sy;g.fillStyle=PAL.gold;g.strokeStyle=PAL.ink;g.lineWidth=2;g.beginPath();g.arc(px,py,6,0,TAU);g.fill();g.stroke();
  g.beginPath();g.moveTo(px,py);g.lineTo(px+Math.cos(state.p.angle)*13,py+Math.sin(state.p.angle)*13);g.strokeStyle=PAL.ink;g.lineWidth=2;g.stroke();
  g.font='bold 9px system-ui';g.textAlign='left';g.fillStyle=PAL.ink;g.fillText('N ↑',cv.width-30,16);
  $('mapDestinations').replaceChildren();
  zones.forEach((z,i)=>{
    const button=document.createElement('button');button.disabled=!unlocked(i);button.classList.toggle('selected',i===state.waypoint);
    button.setAttribute('aria-pressed',String(i===state.waypoint));button.textContent=regionNames[i]+(!unlocked(i)?' · locked':'');
    button.onclick=()=>{state.waypoint=i;renderParkMap();updateHUD();};$('mapDestinations').append(button);
  });
}
function openMap(){if(state.mode!=='play')return;if(state.p.guide)state.p.guide.mapped=true;setMode('map');renderParkMap();$('closeMap').focus()}$('closeMap').onclick=()=>setMode('play');$('clearWaypoint').onclick=()=>{state.waypoint=null;renderParkMap();updateHUD()};
function renderJournal(){
  const entries=journalStore.list(),summary=journalStore.summary();
  $('journalProgress').textContent=`${summary.found} / ${summary.total} entries · ${summary.unread} unread`;
  const tabs=$('journalTabs');tabs.replaceChildren();
  for(const category of JOURNAL_CATEGORIES){const button=document.createElement('button');button.type='button';button.textContent=category.label;button.classList.toggle('selected',category.id===journalCategory);button.setAttribute('aria-pressed',String(category.id===journalCategory));button.onclick=()=>{journalCategory=category.id;journalSelectedId=null;renderJournal()};tabs.append(button)}
  const rows=entries.filter(entry=>entry.category===journalCategory);
  if(!rows.some(entry=>entry.id===journalSelectedId))journalSelectedId=(rows.find(entry=>entry.discovered)?.id||rows[0]?.id||null);
  const list=$('journalList');list.replaceChildren();
  for(const entry of rows){const button=document.createElement('button');button.type='button';button.className='journal-entry'+(entry.id===journalSelectedId?' selected':'')+(entry.discovered?' found':' unknown');button.setAttribute('aria-pressed',String(entry.id===journalSelectedId));const title=document.createElement('span');title.textContent=entry.title;const status=document.createElement('small');status.textContent=entry.isNew?'NEW':entry.discovered?'FOUND':'NOT FOUND';button.append(title,status);button.onclick=()=>{journalSelectedId=entry.id;if(entry.discovered)journalStore.markRead(entry.id);renderJournal()};list.append(button)}
  const selected=rows.find(entry=>entry.id===journalSelectedId);const title=$('journalDetailTitle'),meta=$('journalDetailMeta'),body=$('journalDetailBody');
  if(!selected){title.textContent='No entries';meta.textContent='';body.textContent='Explore the park to fill the journal.';return}
  title.textContent=selected.discovered?selected.title:'Undiscovered entry';meta.textContent=selected.discovered?`${selected.region} · First found on hunt ${selected.firstWave}`:selected.region+' · Not yet found';body.textContent=selected.discovered?selected.body:`${selected.hint} The journal will record this entry when you discover it.`;
}
function openJournal(){if(state.mode==='journal')return;journalReturnMode=state.mode;setMode('journal');renderJournal();$('journalClose').focus()}
function closeJournal(){if(state.mode!=='journal')return;const target=journalReturnMode||'play';setMode(target);if(target==='play')canvas.focus();else $(target)?.querySelector('button:not(:disabled)')?.focus()}
$('journalClose').onclick=closeJournal;
for(const id of ['journalMenu','journalPause','journalDen','journalMap','journalSkills'])$(id).onclick=openJournal;
$('skillButton').onclick=openSkills;$('skillClose').onclick=()=>setMode('play');

addEventListener('keydown',e=>{let k=e.key.toLowerCase();if(k==='tab'&&!['play','dying'].includes(state.mode)){let buttons=[...$(state.mode).querySelectorAll('button:not(:disabled), [role=button][tabindex]')].filter(b=>b.getClientRects().length);if(buttons.length){e.preventDefault();let i=buttons.indexOf(document.activeElement);buttons[(i+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus()}return}if(state.mode==='play'&&[' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault();if(k==='escape'&&!e.repeat){if(state.mode==='journal'){closeJournal();return}if(state.mode==='play')setMode('pause');else if(state.mode==='pause'||state.mode==='skills'||state.mode==='map')setMode('play');return}if(k==='j'&&!e.repeat){if(state.mode==='journal')closeJournal();else if(state.mode!=='dying')openJournal();return}if(k==='m'&&!e.repeat){if(state.mode==='play')openMap();else if(state.mode==='map')setMode('play');return}if((k==='t'||k==='tab')&&!e.repeat){if(state.mode==='play'){e.preventDefault();openSkills()}else if(state.mode==='skills')setMode('play');return}if(state.mode==='play'){state.keys.add(k);if(k==='e'&&!e.repeat)eat();if(k==='q'&&!e.repeat)roar();if(k===' '&&!e.repeat)swipe();if(k==='shift'&&!e.repeat&&(state.p.exhausted||state.p.energy<8))feedback('Winded · recover to 30% energy')}});addEventListener('keyup',e=>state.keys.delete(e.key.toLowerCase()));addEventListener('mousemove',trackMouse);canvas.addEventListener('mousedown',e=>{if(state.mode!=='play')return;trackMouse(e);if(e.button===0){state.mouse.down=true;swipe()}if(e.button===2)eat()});addEventListener('mouseup',()=>state.mouse.down=false);canvas.addEventListener('contextmenu',e=>e.preventDefault());addEventListener('blur',()=>{state.keys.clear();state.mouse.down=false;if(state.mode==='play')setMode('pause')});
document.addEventListener('visibilitychange',()=>{if(document.hidden){snd.setVisible(false);if(state.mode==='play')setMode('pause')}else{state.last=performance.now();snd.setVisible(true)}});
window.addEventListener('pagehide',()=>snd.dispose(),{once:true});$('fieldTipsToggle').onchange=e=>saveStore.saveTutorial(!e.target.checked);$('skipFieldTips').onclick=()=>{if(state.p.guide)state.p.guide.enabled=false;saveStore.saveTutorial(true);renderFieldGuide();canvas.focus()};$('start').onclick=reset;$('again').onclick=reset;$('restartPause').onclick=()=>{$('restartConfirm').classList.remove('hidden');$('confirmRestart').focus()};$('confirmRestart').onclick=reset;$('cancelRestart').onclick=()=>{$('restartConfirm').classList.add('hidden');$('restartPause').focus()};$('playAnyway').onclick=()=>{$('desktopNotice').classList.add('dismissed','hidden');$('start').focus()};$('resume').onclick=()=>setMode('play');$('back').onclick=()=>setMode('menu');document.addEventListener('click',e=>{if(e.target.closest('button'))snd(330,.05,'triangle',240,.025)});$('mute').onclick=()=>{state.muted=!state.muted;snd.setMuted(state.muted);$('mute').textContent='Sound: '+(state.muted?'OFF':'ON');$('mute').setAttribute('aria-pressed',String(!state.muted));saveStore.saveMuted(state.muted)};$('musicToggle').onclick=()=>{musicEnabled=!musicEnabled;snd.setMusicEnabled(musicEnabled);$('musicToggle').textContent='Music: '+(musicEnabled?'ON':'OFF');$('musicToggle').setAttribute('aria-pressed',String(musicEnabled));saveStore.saveMusic(musicEnabled)};$('mute').textContent='Sound: '+(state.muted?'OFF':'ON');$('mute').setAttribute('aria-pressed',String(!state.muted));$('musicToggle').textContent='Music: '+(musicEnabled?'ON':'OFF');$('musicToggle').setAttribute('aria-pressed',String(musicEnabled));renderTraits();state.p=newPlayer();state.p.x=mama.x;state.p.y=mama.y+110;state.cam={x:state.p.x,y:state.p.y};buildMap();updateHUD();$('start').focus();requestAnimationFrame(loop);
if (testMode) {
  window.__BCR_TEST__ = Object.freeze({
    state, reset, openSkills, openMap, enterDen, update, updateWorld, updateTraffic, updateHumans, updateSiblings, updateChaos, addFeed, renderFeed, roadLoop, lotLoop,
    buildMap, buildTraffic, renderSkills, renderParkMap, saveMeta, earn, buySkill, claimTask, visibleRenderItems, rebuildRenderIndex, bear,
    setMode, draw, quotaFor, standings, canEat, claimFraction, swipe, eat, meal, roar, hitHuman, staggerSibling, vehicleContact, guardProfiles,
    damage, killPlayer, finishDeath, defeat, gainXP, hasLOS, detected, hiddenInGrass,
    keepOut, loreVisit, beginReturn, nextWave, inCone, resolve, updateHUD, renderDen,
    roles, zones, skillBranches, tasks, denItems, mama, journalStore, journalEntries:JOURNAL_ENTRIES, openJournal, closeJournal, renderJournal, discoverJournal, readProp, loreVisit, spawnHuman, gainXP, xpNeed
  });
}


}
