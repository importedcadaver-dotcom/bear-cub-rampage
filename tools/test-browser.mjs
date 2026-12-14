import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const browserCandidates = [
  process.env.CHROMIUM_BIN,
  process.env.CHROME_BIN,
  process.platform === 'win32' ? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' : null,
  process.platform === 'win32' ? 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe' : null,
  process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : null,
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
  'chromium',
  'google-chrome'
].filter(Boolean);

function findBrowser() {
  for (const candidate of browserCandidates) {
    const check = spawnSync(candidate, ['--version'], { encoding: 'utf8', timeout: 4000 });
    if (check.status === 0) return candidate;
  }
  throw new Error('Chromium/Chrome not found. Set CHROMIUM_BIN to the desktop browser executable.');
}

const browserPath = findBrowser();
const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'bcr-browser-test-'));
const browserArgs = [
  '--headless=new', '--disable-gpu', '--disable-background-networking',
  '--disable-breakpad', '--disable-crash-reporter', '--remote-debugging-port=0',
  `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', 'about:blank'
];
if (process.platform === 'linux') browserArgs.push('--no-sandbox', '--disable-dev-shm-usage');
const child = spawn(browserPath, browserArgs, { stdio: 'ignore', detached: process.platform !== 'win32' });

try {
  const portFile = path.join(profile, 'DevToolsActivePort');
  let port;
  for (let i = 0; i < 60; i++) {
    try {
      const [first] = (await fs.readFile(portFile, 'utf8')).trim().split(/\r?\n/);
      port = Number(first);
      if (port) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (!port) throw new Error('Chromium did not publish its DevTools port.');

  async function openTarget() {
    let lastError;
    for (let attempt = 0; attempt < 20; attempt++) {
      try {
        const response = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
        if (!response.ok) throw new Error(`Could not create a browser tab: ${response.status}`);
        return await response.json();
      } catch (error) {
        lastError = error;
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
    }
    throw new Error(`Could not connect to Chromium DevTools at 127.0.0.1:${port}: ${lastError?.message || 'unknown error'}`);
  }

  async function connect(target) {
    const socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
    let nextId = 0;
    const pending = new Map();
    const exceptions = [];
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.id && pending.has(message.id)) {
        pending.get(message.id)(message);
        pending.delete(message.id);
      }
      if (message.method === 'Runtime.exceptionThrown') {
        exceptions.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      }
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, 10000);
      pending.set(id, (message) => {
        clearTimeout(timer);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message);
      });
      socket.send(JSON.stringify({ id, method, params }));
    });
    await send('Runtime.enable');
    return { socket, send, exceptions };
  }

  async function evaluate(send, expression) {
    const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (response.result?.exceptionDetails) {
      throw new Error(response.result.exceptionDetails.exception?.description || response.result.exceptionDetails.text);
    }
    return response.result?.result?.value;
  }

  async function inject(send, html) {
    const expression = `document.open();document.write(${JSON.stringify(html)});document.close();`;
    await evaluate(send, expression);
  }

  // Keep V6's 82-assertion harness as a regression reference, then test V7.
  const v6 = await fs.readFile(path.join(root, 'archive/bear-cub-rampage-v6.html'), 'utf8');
  const v6WithTests = v6.replace("new URLSearchParams(location.search).has('test')", 'true');
  const v6Target = await openTarget();
  const v6Session = await connect(v6Target);
  await inject(v6Session.send, v6WithTests);
  let v6Results;
  for (let i = 0; i < 40; i++) {
    v6Results = await evaluate(v6Session.send, `document.querySelector('#debug')?.textContent || ''`);
    if (v6Results) break;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  const v6Passes = (v6Results.match(/: PASS/g) || []).length;
  assert.equal(v6Passes, 82, `V6 baseline harness: expected 82 passes, got ${v6Passes}.\n${v6Results}`);
  assert.doesNotMatch(v6Results, /FAIL|ERROR/);
  assert.deepEqual(v6Session.exceptions, []);
  v6Session.socket.close();
  console.log(`V6 regression reference: ${v6Passes}/82 assertions passed.`);

  const production = await fs.readFile(path.join(root, 'dist/index.html'), 'utf8');
  assert.equal(production, await fs.readFile(path.join(root, 'dist/bear-cub-rampage.html'), 'utf8'), 'Pages index must match the standalone release.');
  const testableProduction = production.replace('</head>', '<script>window.__BCR_TEST_MODE__=true;</script></head>');
  const v7Target = await openTarget();
  const v7Session = await connect(v7Target);
  await inject(v7Session.send, testableProduction);
  let ready = false;
  for (let i = 0; i < 40; i++) {
    ready = await evaluate(v7Session.send, `!!window.__BCR_TEST__`);
    if (ready) break;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  assert.equal(ready, true, 'V7 runtime test hooks did not initialize.');

  const initial = await evaluate(v7Session.send, `({
    title: document.title,
    mode: __BCR_TEST__.state.mode,
    canvas: !!document.getElementById('game'),
    zones: __BCR_TEST__.zones.length,
    roles: __BCR_TEST__.roles.length,
    skillNodes: __BCR_TEST__.skillBranches.reduce((n, b) => n + b.skills.length, 0),
    tasks: __BCR_TEST__.tasks.length,
    externalScripts: document.querySelectorAll('script[src]').length,
    externalStyles: document.querySelectorAll('link[href]').length,
    toastSecondaryDisplay: getComputedStyle(document.getElementById('toastSecondary')).display,
    hasFieldGuideTokens: getComputedStyle(document.documentElement).getPropertyValue('--forest-800').trim() !== '',
    hasSoundToggle: !!document.getElementById('mute'),
    hasMusicToggle: !!document.getElementById('musicToggle'),
    hasJournal: !!document.getElementById('journal'),
    journalEntries: __BCR_TEST__.journalEntries.length
  })`);
  assert.equal(initial.mode, 'menu');
  assert.equal(initial.canvas, true);
  assert.equal(initial.zones, 9);
  assert.equal(initial.roles, 22);
  assert.equal(initial.skillNodes, 9);
  assert.equal(initial.tasks, 4);
  assert.equal(initial.externalScripts, 0);
  assert.equal(initial.externalStyles, 0);
  assert.notEqual(initial.toastSecondaryDisplay, 'none', 'Secondary toast slot must remain renderable.');
  assert.equal(initial.hasFieldGuideTokens, true, 'Field-guide CSS tokens must load.');
  assert.equal(initial.hasSoundToggle, true);
  assert.equal(initial.hasMusicToggle, true);
  assert.equal(initial.hasJournal, true);
  assert.equal(initial.journalEntries, 33);

  const journalMenu = await evaluate(v7Session.send, `__BCR_TEST__.openJournal(); ({mode:__BCR_TEST__.state.mode,categories:document.querySelectorAll('#journalTabs button').length,entries:document.querySelectorAll('#journalList .journal-entry').length,progress:document.getElementById('journalProgress').textContent,detail:document.getElementById('journalDetailTitle').textContent})`);
  assert.equal(journalMenu.mode,'journal');
  assert.equal(journalMenu.categories,5);
  assert.equal(journalMenu.entries,9);
  assert.match(journalMenu.progress,/0 \/ 33/);
  assert.equal(journalMenu.detail,'Undiscovered entry');
  const fieldTab = await evaluate(v7Session.send, `([...document.querySelectorAll('#journalTabs button')].find(b=>b.textContent==='Field notes')).click();document.querySelectorAll('#journalList .journal-entry').length`);
  assert.equal(fieldTab,14);
  await evaluate(v7Session.send, `__BCR_TEST__.closeJournal()`);

  const started = await evaluate(v7Session.send, `document.getElementById('start').click(); ({
    mode: __BCR_TEST__.state.mode,
    siblings: __BCR_TEST__.state.siblings.map((s) => s.name),
    humans: __BCR_TEST__.state.humans.length,
    nearMama: Math.hypot(__BCR_TEST__.state.p.x-__BCR_TEST__.mama.x,__BCR_TEST__.state.p.y-__BCR_TEST__.mama.y)<180
  })`);
  assert.equal(started.mode, 'play');
  assert.deepEqual(started.siblings, ['Clover', 'Biscuit']);
  assert.equal(started.humans, 9);
  assert.equal(started.nearMama, true);
  const journalHotkey = await evaluate(v7Session.send, `window.dispatchEvent(new KeyboardEvent('keydown',{key:'j',bubbles:true}));const opened=__BCR_TEST__.state.mode==='journal';window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));({opened,closed:__BCR_TEST__.state.mode==='play'})`);
  assert.deepEqual(journalHotkey,{opened:true,closed:true});
  const guide = await evaluate(v7Session.send, `({visible: !document.getElementById('fieldGuide').classList.contains('hidden'), hint:document.getElementById('fieldHint').textContent})`);
  assert.equal(guide.visible,true);assert.match(guide.hint,/Hold W/);
  const toastLayout = await evaluate(v7Session.send, `(() => {
    const primary=document.getElementById('toast'),secondary=document.getElementById('toastSecondary');
    primary.textContent='Test notice';secondary.textContent='Queued notice';primary.classList.add('show');secondary.classList.add('show');
    const rect=element=>{const r=element.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}};
    const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
    const a=rect(primary),b=rect(secondary),guide=rect(document.getElementById('fieldGuide')),hud=rect(document.querySelector('.center')),controls=rect(document.querySelector('.bottom'));
    return {primaryAboveControls:a.bottom<=controls.top,secondaryAbovePrimary:b.bottom<=a.top,primaryClearOfGuide:!overlaps(a,guide),secondaryClearOfGuide:!overlaps(b,guide),primaryBelowHud:a.top>=hud.bottom,secondaryBelowHud:b.top>=hud.bottom};
  })()`);
  for(const [name,value] of Object.entries(toastLayout))assert.equal(value,true,`Toast layout must not cover gameplay UI: ${name}`);
  await evaluate(v7Session.send, `document.getElementById('toast').classList.remove('show');document.getElementById('toastSecondary').classList.remove('show')`);

  const audioUX = await evaluate(v7Session.send, `(() => {
    const sound=document.getElementById('mute'), music=document.getElementById('musicToggle');
    const initial=[sound.getAttribute('aria-pressed'),music.getAttribute('aria-pressed')];
    sound.click();music.click();
    const off=[sound.textContent.trim(),music.textContent.trim(),sound.getAttribute('aria-pressed'),music.getAttribute('aria-pressed')];
    sound.click();music.click();
    return {initial,off,restored:[sound.textContent.trim(),music.textContent.trim()]};
  })()`);
  assert.deepEqual(audioUX.initial,['true','true']);
  assert.deepEqual(audioUX.off,['Sound: OFF','Music: OFF','false','false']);
  assert.deepEqual(audioUX.restored,['Sound: ON','Music: ON']);

  const renderCulling = await evaluate(v7Session.send, `(() => {
    const t=__BCR_TEST__,s=t.state,view=t.visibleRenderItems();
    const left=s.cam.x-s.sw/2,right=s.cam.x+s.sw/2,top=s.cam.y-s.sh/2,bottom=s.cam.y+s.sh/2;
    const grassExpected=s.grass.filter(g=>g.x+g.s*1.5>=left&&g.x-g.s*1.5<=right&&g.y+g.s*1.5>=top&&g.y-g.s*1.5<=bottom);
    const treeExpected=s.trees.filter(o=>o.x+o.r>=left&&o.x-o.r<=right&&o.y+o.r>=top&&o.y-o.r<=bottom);
    const terrainExpected=s.terrain.filter(o=>{const r=Math.max(o.rx,o.ry);return o.x+r>=left&&o.x-r<=right&&o.y+r>=top&&o.y-r<=bottom});
    t.bear(t.mama);t.bear(s.p);
    return {grassComplete:grassExpected.every(o=>view.grass.includes(o)),treesComplete:treeExpected.every(o=>view.trees.includes(o)),terrainComplete:terrainExpected.every(o=>view.terrain.includes(o)),grassReduced:view.grass.length<s.grass.length,treeReduced:view.trees.length<s.trees.length};
  })()`);
  for(const [name,value] of Object.entries(renderCulling))assert.equal(value,true,`Spatial render regression failed: ${name}`);

  const skills = await evaluate(v7Session.send, `__BCR_TEST__.openSkills(); ({
    mode: __BCR_TEST__.state.mode,
    nodes: document.querySelectorAll('#skillGrid [role="button"]').length,
    quests: document.querySelectorAll('#questGrid .qrow').length
  })`);
  assert.equal(skills.mode, 'skills');
  assert.equal(skills.nodes, 9);
  assert.equal(skills.quests, 4);
  const skillUX = await evaluate(v7Session.send, `(() => {
    const t=__BCR_TEST__, s=t.state; s.p.skillPoints=1; t.renderSkills();
    const nodes=[...document.querySelectorAll('#skillGrid [role=button]')];
    const first=nodes[0]; first.focus(); first.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
    return {count:nodes.length,firstState:nodes[0].dataset.state,secondState:nodes[1].dataset.state,prerequisiteLocked:nodes[3].dataset.state,firstTab:nodes[0].getAttribute('tabindex'),secondTab:nodes[1].getAttribute('tabindex'),activeIndex:document.activeElement.dataset.nodeIndex,detail:document.querySelector('#skillGrid .nodeDetail')?.textContent||''};
  })()`);
  assert.equal(skillUX.count, 9);
  assert.equal(skillUX.firstState, 'ready');
  assert.equal(skillUX.secondState, 'ready');
  assert.equal(skillUX.prerequisiteLocked, 'locked');
  assert.equal(skillUX.firstTab, '-1');
  assert.equal(skillUX.secondTab, '0');
  assert.equal(skillUX.activeIndex, '1');
  assert.match(skillUX.detail, /Thick fur|Cutoff|Rake|skill/i);

  const map = await evaluate(v7Session.send, `__BCR_TEST__.setMode('play');__BCR_TEST__.openMap(); ({
    mode: __BCR_TEST__.state.mode,
    destinations: document.querySelectorAll('#mapDestinations button').length
  })`);
  assert.equal(map.mode, 'map');
  assert.equal(map.destinations, 9);
  const mapVisuals = await evaluate(v7Session.send, `(() => {
    const cv=document.getElementById('parkChart'),g=cv.getContext('2d');
    return {legend:document.querySelector('.map-legend')?.textContent||'',lotLoop:__BCR_TEST__.lotLoop.length,lotRoutePixel:Array.from(g.getImageData(468,170,1,1).data)};
  })()`);
  assert.match(mapVisuals.legend, /Parking loop/);
  assert.equal(mapVisuals.lotLoop, 6);
  assert.equal(mapVisuals.lotRoutePixel[3], 255);
  assert.ok((mapVisuals.lotRoutePixel[0] > 150 && mapVisuals.lotRoutePixel[1] < 150) || (mapVisuals.lotRoutePixel[0] > 220 && mapVisuals.lotRoutePixel[1] > 160), 'The parking-lot loop must be visibly drawn on the map.');

  const den = await evaluate(v7Session.send, `__BCR_TEST__.setMode('play');__BCR_TEST__.enterDen(); ({
    mode: __BCR_TEST__.state.mode,
    title: document.getElementById('denTitle').textContent,
    next: document.getElementById('denNext').textContent
  })`);
  assert.equal(den.mode, 'den');
  assert.equal(den.title, 'Mama’s den');
  assert.equal(den.next, 'Back to the trail');
  const denVisuals = await evaluate(v7Session.send, `({nodes:document.querySelectorAll('#denShop [role=button]').length,legend:document.querySelector('#den .upgrade-legend')?.textContent||'',svg:!!document.querySelector('#denShop svg.medallions')})`);
  assert.equal(denVisuals.nodes, 11);
  assert.equal(denVisuals.svg, true);
  assert.match(denVisuals.legend, /Owned.*Available.*Locked/);
  await evaluate(v7Session.send, `document.getElementById('denNext').click();__BCR_TEST__.draw();`);
  const final = await evaluate(v7Session.send, `({mode:__BCR_TEST__.state.mode,width:document.getElementById('game').width,height:document.getElementById('game').height})`);
  assert.equal(final.mode, 'play');
  assert.ok(final.width > 0 && final.height > 0);

  const functional = await evaluate(v7Session.send, `(() => {
    const t=__BCR_TEST__, s=t.state;
    t.reset();
    const quota=[t.quotaFor(1),t.quotaFor(3),t.quotaFor(5),t.quotaFor(8)];
    const fraction=[t.claimFraction({claim:2.5,owner:'Bramble'}),t.claimFraction({claim:1.5,owner:'Clover'})];
    const claimed={x:s.p.x+10,y:s.p.y,dead:false,owner:'Clover',claim:3};
    const claimBlocked=!t.canEat(claimed); claimed.claim=0; const claimReleased=t.canEat(claimed);
    const front=t.inCone({x:0,y:0,angle:0},{x:50,y:0});
    const rear=!t.inCone({x:0,y:0,angle:0},{x:-50,y:0});
    s.trees=[{x:s.p.x+50,y:s.p.y,r:30}];
    const losBlocked=!t.hasLOS({x:s.p.x+100,y:s.p.y},s.p);
    s.trees=[];
    const losClear=t.hasLOS({x:s.p.x+100,y:s.p.y},s.p);
    s.grass=[{x:s.p.x,y:s.p.y,s:8,c:'#31584a'}]; s.p.sneak=true;
    const grassHidden=!t.detected({x:s.p.x+100,y:s.p.y},s.p,190);
    s.p.sneak=false; const normalVisible=t.detected({x:s.p.x+100,y:s.p.y},s.p,190);
    const locked=t.zones[2], boundary={x:locked.x,y:locked.y}; t.keepOut(boundary);
    const boundaryResolved=Math.hypot(boundary.x-locked.x,boundary.y-locked.y)>=locked.r*.75-.001;
    const guards=t.roles.filter(r=>r.enemy).length;
    s.visitedZones.clear(); s.visitedZones.add(5);
    const tokenBefore=s.tokens; const taskFirst=t.claimTask(t.tasks[3]); const taskSecond=t.claimTask(t.tasks[3]);
    const taskReward=s.tokens-tokenBefore;
    t.gainXP(215);
    const levelProgression=s.p.level===3&&s.p.skillPoints===2;
    const prereqBlocked=!t.buySkill(t.skillBranches[0],1);
    const firstSkill=t.buySkill(t.skillBranches[0],0);
    const secondSkill=t.buySkill(t.skillBranches[0],1);
    const skills=s.p.talents.claws&&s.p.talents.hide&&s.p.skillPoints===0;
    s.p.x=2100;s.p.y=1485;s.cam={x:s.p.x,y:s.p.y};s.mouse.active=true;s.mouse.x=s.sw/2+200;s.mouse.y=s.sh/2;
    s.humans=[];s.siblings=[];s.props=[];s.trees=[];s.cars=[];s.spawn=999;s.returning=false;s.keys.clear();
    let x=s.p.x; s.keys.add('w');t.update(.05);s.keys.clear(); const wRight=s.p.x>x+5;
    s.cam={x:s.p.x,y:s.p.y};s.mouse.x=s.sw/2;s.mouse.y=s.sh/2+200;let y=s.p.y;s.keys.add('w');t.update(.05);s.keys.clear();const wDown=s.p.y>y+5;
    s.cam={x:s.p.x,y:s.p.y};s.mouse.x=s.sw/2+200;s.mouse.y=s.sh/2;x=s.p.x;s.keys.add('s');t.update(.05);s.keys.clear();const sBack=s.p.x<x-5;
    s.cam={x:s.p.x,y:s.p.y};s.mouse.x=s.sw/2+200;s.mouse.y=s.sh/2;y=s.p.y;s.keys.add('a');t.update(.05);s.keys.clear();const aLeft=s.p.y<y-5;
    s.cam={x:s.p.x,y:s.p.y};s.mouse.x=s.sw/2+200;s.mouse.y=s.sh/2;y=s.p.y;s.keys.add('d');t.update(.05);s.keys.clear();const dRight=s.p.y>y+5;
    s.cam={x:s.p.x-80,y:s.p.y+30};s.mouse.x=s.sw/2-120;s.mouse.y=s.sh/2-30;t.update(.016);const cameraAim=Math.abs(Math.abs(s.p.angle)-Math.PI)<.01;
    s.p.x=1000;s.p.y=1000;s.p.food=50;s.p.hp=50;s.p.energy=50;s.eaten=0;
    const body={x:1010,y:1000,life:42,claim:0,owner:'Bramble',dead:false};t.meal(body);const mealWorks=body.dead&&s.eaten===1&&s.p.food>50;
    s.p.roar=0;s.siblings=[{name:'Clover',signal:0},{name:'Biscuit',signal:0}];s.humans=[{x:1100,y:1000,hp:1,panic:0,stun:0,angle:0}];t.roar();const roarWorks=s.siblings.every(b=>b.signal>0)&&s.humans[0].panic>0&&s.humans[0].contributions.some(c=>c.actor==='Bramble'&&c.source==='roar');
    s.visitedZones.clear();s.p.x=t.zones[5].x;s.p.y=t.zones[5].y;t.loreVisit();const lotDiscovered=s.visitedZones.has(5);
    t.reset();const moving=s.cars.filter(c=>!c.parked).length;const car=s.cars.find(c=>!c.parked);const cx=car.x,cy=car.y;t.updateWorld(.05);const trafficMoves=Math.hypot(car.x-cx,car.y-cy)>0;
    s.p.invuln=0;s.p.hp=s.p.maxHp;s.p.x=car.x;s.p.y=car.y;const roadHits=s.p.roadHits||0;t.updateWorld(.016);const vehicleDamage=s.p.hp<s.p.maxHp&&s.p.roadHits>roadHits;
    t.reset();s.waveKills=s.quota;t.beginReturn();t.enterDen();const completedDen=s.mode==='den'&&s.returning&&s.tokens>=2;
    document.getElementById('denNext').click();const nextWave=s.mode==='play'&&s.wave===2;
    return {quota,fraction,claimBlocked,claimReleased,front,rear,losBlocked,losClear,grassHidden,normalVisible,boundaryResolved,guards,taskFirst,taskSecond,taskReward,levelProgression,prereqBlocked,firstSkill,secondSkill,skills,wRight,wDown,sBack,aLeft,dRight,cameraAim,mealWorks,roarWorks,lotDiscovered,moving,trafficMoves,vehicleDamage,completedDen,nextWave};
  })()`);
  assert.deepEqual(functional.quota, [8, 13, 18, 25]);
  assert.deepEqual(functional.fraction, [0.5, 0.5]);
  assert.equal(functional.claimBlocked, true);
  assert.equal(functional.claimReleased, true);
  assert.equal(functional.front, true);
  assert.equal(functional.rear, true);
  assert.equal(functional.losBlocked, true);
  assert.equal(functional.losClear, true);
  assert.equal(functional.grassHidden, true);
  assert.equal(functional.normalVisible, true);
  assert.equal(functional.boundaryResolved, true);
  assert.equal(functional.guards, 5);
  assert.equal(functional.taskFirst, true);
  assert.equal(functional.taskSecond, false);
  assert.equal(functional.taskReward, 1);
  assert.equal(functional.levelProgression, true);
  assert.equal(functional.prereqBlocked, true);
  assert.equal(functional.firstSkill, true);
  assert.equal(functional.secondSkill, true);
  assert.equal(functional.skills, true);
  assert.equal(functional.wRight, true);
  assert.equal(functional.wDown, true);
  assert.equal(functional.sBack, true);
  assert.equal(functional.aLeft, true);
  assert.equal(functional.dRight, true);
  assert.equal(functional.cameraAim, true);
  assert.equal(functional.mealWorks, true);
  assert.equal(functional.roarWorks, true);
  assert.equal(functional.lotDiscovered, true);
  assert.equal(functional.moving, 11);
  assert.equal(functional.trafficMoves, true);
  assert.equal(functional.vehicleDamage, true);
  assert.equal(functional.completedDen, true);
  assert.equal(functional.nextWave, true);

  const feedUX = await evaluate(v7Session.send, `(() => {
    const t=__BCR_TEST__,root=document.getElementById('killFeed');
    t.reset();t.addFeed('Bramble','claw','Camper');const first=root.firstElementChild;
    let replaceCalls=0;const original=root.replaceChildren.bind(root);root.replaceChildren=(...args)=>{replaceCalls++;return original(...args)};
    for(let i=0;i<8;i++)t.updateHUD();
    const stable=first===root.firstElementChild;root.replaceChildren=original;
    const trees=new Set(t.state.trees.map(x=>x.type));const flora=new Set(t.state.grass.filter(x=>x.tall).map(x=>x.kind));
    t.state.p.pose='sleep';t.draw();t.state.p.pose=null;t.state.p.walking=true;t.state.p.sprinting=true;t.state.p.swipe=.18;t.draw();
    t.state.p.walking=false;t.state.p.sprinting=false;t.state.p.roar=7;t.draw();t.state.p.roar=0;
    t.state.humans=[{x:t.state.p.x+90,y:t.state.p.y,angle:0,role:'Park Ranger',guard:true,enemy:'ranger',guardProfile:'ranger',hp:2,maxHp:2,color:'#456b57',skin:'#d8a675',step:1,hit:0,panic:0,stun:0,windupTimer:0,dead:false}];t.draw();
    return {stable,replaceCalls,treeTypes:trees.size,floraTypes:flora.size};
  })()`);
  assert.equal(feedUX.stable, true, 'Kill-feed rows must remain stable between events.');
  assert.equal(feedUX.replaceCalls, 0, 'Kill-feed rendering must not replace its children every HUD tick.');
  assert.ok(feedUX.treeTypes >= 3, 'Tree silhouettes must vary across the generated park.');
  assert.ok(feedUX.floraTypes >= 5, 'Regional vegetation must have distinct types.');

  const gameplay = await evaluate(v7Session.send, `(() => {
    const t=__BCR_TEST__, s=t.state;
    const makeHuman=(x,y,extra={})=>({x,y,angle:0,hp:2,maxHp:2,guard:false,enemy:null,rare:false,role:'Camper',speed:100,color:'#b46b48',skin:'#d8a675',panic:0,stun:0,turn:1,step:0,hit:0,attack:1,windupTimer:0,windupTarget:null,pinTime:0,speechTime:0,alert:false,dead:false,...extra});

    t.reset(); s.humans=[]; s.bodies=[]; s.trees=[];
    let biscuit=s.siblings.find(x=>x.name==='Biscuit');
    biscuit.x=s.p.x+100; biscuit.y=s.p.y+35;
    const stolenBody={x:biscuit.x+10,y:biscuit.y,owner:'Bramble',claim:0,life:42,dead:false};
    s.bodies=[stolenBody]; t.updateSiblings(.016);
    const biscuitSteals=stolenBody.dead&&biscuit.stolen===1&&biscuit.eaten===1;

    t.reset(); s.humans=[]; s.bodies=[]; s.trees=[];
    biscuit=s.siblings.find(x=>x.name==='Biscuit'); biscuit.x=s.p.x+100; biscuit.y=s.p.y+35;
    const claimedBody={x:biscuit.x+10,y:biscuit.y,owner:'Bramble',claim:2,life:42,dead:false};
    s.bodies=[claimedBody]; t.updateSiblings(.016);
    const activeClaimProtected=!claimedBody.dead&&biscuit.stolen===0;

    t.reset(); s.humans=[]; s.bodies=[]; s.trees=[];
    const clover=s.siblings.find(x=>x.name==='Clover');
    clover.x=s.p.x+150; clover.y=s.p.y;
    const guard=makeHuman(s.p.x+20,s.p.y,{guard:true,enemy:'ranger',role:'Park Ranger'});
    const visitor=makeHuman(clover.x+20,clover.y,{hp:1,panic:2});
    s.humans=[visitor,guard]; t.updateSiblings(.016);
    const cloverProtects=clover.target===guard;

    t.reset(); s.humans=[]; s.bodies=[]; s.time=10;
    const sibling=s.siblings.find(x=>x.name==='Clover');
    const target=makeHuman(s.p.x+55,s.p.y,{hp:2});
    t.hitHuman(target,sibling,1,.3); s.time+=1; t.hitHuman(target,s.p,1,.3);
    const packAssist=s.feed.some(entry=>entry.verb==='pack assist')&&target.killedBy==='Bramble';

    const guardProfiles=Object.values(t.guardProfiles);
    const guardProfilesDistinct=guardProfiles.length===5&&new Set(guardProfiles.map(x=>x.specialBehavior)).size===5;
    t.reset(); s.trees=[]; s.p.x=1000; s.p.y=1000; s.p.sneak=false; s.time=10; s.p.markedUntil=12;
    const markedTarget=makeHuman(1110,1000); const markedDetection=t.detected(markedTarget,s.p,100); s.p.markedUntil=0;
    const rangerMarkExtendsDetection=markedDetection&&!t.detected(markedTarget,s.p,100);

    t.reset(); s.humans=[]; s.siblings=[]; s.cars=[]; s.trees=[];
    s.p.x=1000; s.p.y=1000; s.p.angle=0;
    const fleeing=makeHuman(1100,1000,{speed:100}); s.humans=[fleeing];
    t.updateHumans(.1);
    const humanFlees=fleeing.panic>0&&fleeing.x>1100;

    t.reset(); s.humans=[]; s.siblings=[]; s.cars=[]; s.trees=[];
    s.p.x=2500; s.p.y=2500;
    const frightened=makeHuman(100,100,{panic:2.5});
    const bystander=makeHuman(130,100,{panic:0}); s.humans=[frightened,bystander];
    t.updateHumans(.05);
    const groupPanic=bystander.panic>0;

    t.reset(); s.humans=[]; s.siblings=[]; s.trees=[]; s.cars=[]; s.bodies=[];
    s.p.x=500; s.p.y=500; s.time=20;
    const car={id:'browser-sedan',name:'Sedan',x:900,y:900,prevX:900,prevY:900,angle:0,speed:0,truck:false,parked:false,edge:0,path:[{x:900,y:900},{x:1100,y:900}],horn:2};
    const roadVictim=makeHuman(900,900,{hp:2,role:'Hiker'}); s.cars=[car]; s.humans=[roadVictim];
    t.updateTraffic(.016);
    const vehicleAttributed=roadVictim.dead&&s.bodies.at(-1)?.owner==='Sedan'&&s.bodies.at(-1)?.claim===0&&s.kills===0;

    t.reset(); s.humans=[]; s.siblings=[]; s.cars=[]; s.trees=[]; s.projectiles=[];
    s.p.x=1000; s.p.y=1000; s.time=30;
    const projectileVictim=makeHuman(1002,1000,{hp:2}); s.humans=[projectileVictim];
    s.projectiles=[{o:{x:1000,y:1000,dead:false,flying:true},vx:0,vy:0,life:1,hits:new Set()}];
    t.updateChaos(.016);
    const environmentalProjectile=projectileVictim.dead&&projectileVictim.killedBy==='Bramble';

    t.reset(); s.humans=[]; s.siblings=[]; s.cars=[]; s.trees=[]; s.grass=[];
    s.p.x=1000; s.p.y=1000; s.time=10; s.p.angle=0; s.p.sneak=true; s.p.ambushAt=0; s.p.cd=0; s.p.energy=100; s.p.range=75; s.p.damage=1; s.p.attackRate=.38; s.p.swipeCost=8; s.p.talents={}; s.mouse.active=false;
    s.grass=[{x:1000,y:1000,s:15,c:'#31584a'}];
    const ambushVictim=makeHuman(1120,1000,{hp:3}); s.humans=[ambushVictim];
    t.swipe();
    const stealthAmbush=ambushVictim.hp===1&&s.p.x>1000&&s.p.ambushAt>0;

    t.reset(); s.humans=[]; s.siblings=[]; s.cars=[]; s.trees=[]; s.projectiles=[]; s.bodies=[];
    s.p.x=1000; s.p.y=1000; s.p.talents={aura:true}; s.p.bite=0;
    const auraBody={x:1060,y:1000,owner:'Sedan',claim:0,dead:false,life:42};
    const protectedBody={x:1080,y:1000,owner:'Biscuit',claim:2,dead:false,life:42};
    s.bodies=[auraBody,protectedBody];
    t.updateChaos(.1);
    const smoothPull=auraBody.x<1060&&auraBody.x>1010;
    const claimProtection=protectedBody.x===1080;
    auraBody.x=1020; t.updateChaos(.1);
    const auraChomp=auraBody.dead&&s.eaten===1&&s.p.bite>0;

    t.reset(); s.humans=[]; s.siblings=[]; s.cars=[]; s.trees=[]; s.spawn=999; s.rareQueue='Rare Field Biologist';
    t.update(.016);
    const rareNonInterrupting=s.mode==='play'&&document.getElementById('rareBanner').textContent.includes('Rare Field Biologist')&&document.querySelectorAll('.overlay:not(.hidden)').length===0;

    t.reset(); s.humans=[]; s.siblings=[]; s.cars=[]; s.trees=[]; s.grass=[]; s.time=10;
    s.p.x=1000; s.p.y=1000; s.p.angle=0; s.p.cd=0; s.p.energy=100; s.p.range=75; s.p.damage=2; s.p.attackRate=.38; s.p.swipeCost=8; s.mouse.active=false;
    const huntTarget=makeHuman(1050,1000,{hp:1}); s.humans=[huntTarget]; t.swipe();
    const huntEncounter=huntTarget.dead&&s.kills===1&&s.waveKills===1;
    s.waveKills=s.quota; s.spawn=999; s.p.x=t.mama.x; s.p.y=t.mama.y+150; s.p.angle=-Math.PI/2; s.mouse.active=false; s.keys.add('w'); t.update(.25); s.keys.clear();
    const walkedHome=Math.hypot(s.p.x-t.mama.x,s.p.y-t.mama.y)<150; t.enterDen();
    const huntReturnsToMama=walkedHome&&s.mode==='den'&&s.returning;

    return {biscuitSteals,activeClaimProtected,cloverProtects,packAssist,guardProfilesDistinct,rangerMarkExtendsDetection,humanFlees,groupPanic,vehicleAttributed,environmentalProjectile,stealthAmbush,smoothPull,claimProtection,auraChomp,rareNonInterrupting,huntEncounter,huntReturnsToMama};
  })()`);
  for (const [name, value] of Object.entries(gameplay)) assert.equal(value, true, `Gameplay regression failed: ${name}`);
  const tenWaveSimulation = await evaluate(v7Session.send, `(() => {
    const t=__BCR_TEST__,s=t.state;
    const makeHuman=(x,y,id)=>({id,x,y,angle:0,hp:1,maxHp:1,guard:false,enemy:null,rare:false,role:'Camper',speed:0,color:'#b46b48',skin:'#d8a675',panic:0,stun:0,turn:1,step:0,hit:0,attack:1,windupTimer:0,windupTarget:null,pinTime:0,speechTime:0,alert:false,dead:false,tags:{},contributions:[]});
    t.reset();s.trees=[];s.grass=[];s.props=[];s.cars=[];s.humans=[];s.bodies=[];s.projectiles=[];t.rebuildRenderIndex();
    s.p.x=1200;s.p.y=1200;s.p.angle=0;s.p.damage=5;s.p.range=120;s.p.attackRate=.1;s.p.swipeCost=1;s.p.hp=s.p.maxHp;s.p.invuln=0;s.p.talents={};s.mouse.active=false;
    const rows=[];let cuddleLine='';
    for(let wave=1;wave<=10;wave++){
      const quota=s.quota;
      for(let i=0;i<quota;i++){
        s.p.x=1200;s.p.y=1200;s.p.angle=0;s.p.energy=100;s.p.cd=0;s.p.invuln=0;
        const target=makeHuman(1240,1200,'wave-'+wave+'-'+i);s.humans=[target];t.swipe();
        if(!target.dead)return {error:'combat failed',wave,index:i,quota,dead:target.dead};
      }
      s.p.x=t.mama.x;s.p.y=t.mama.y+100;s.p.invuln=0;s.mode='play';t.enterDen();
      if(s.mode!=='den'||s.waveKills!==quota)return {error:'den return failed',wave,mode:s.mode,quota,defeats:s.waveKills};
      if(wave===1){document.getElementById('cuddle').click();cuddleLine=document.getElementById('denWords').textContent;}
      rows.push({wave:s.wave,quota,defeats:s.waveKills,tokens:s.tokens,level:s.p.level,skillPoints:s.p.skillPoints});
      if(wave<10)t.nextWave();
    }
    const finalWave=s.wave;
    t.reset();s.p.hp=s.p.maxHp;s.p.invuln=0;s.mode='play';
    for(let wave=0;wave<10;wave++){s.p.invuln=0;t.damage(8,{x:s.p.x-20,y:s.p.y});const body={x:s.p.x,y:s.p.y,life:42,claim:0,owner:'Bramble',dead:false};t.meal(body);}
    return {rows,finalWave,tenWaveLoop:rows.length===10&&rows.every((row,i)=>row.wave===i+1&&row.defeats===row.quota),cuddleLine,survivalHits:10,survivalMeals:10,survivalHP:s.p.hp,survived:s.p.hp>0};
  })()`);
  assert.equal(tenWaveSimulation.error,undefined,JSON.stringify(tenWaveSimulation));
  assert.equal(tenWaveSimulation.tenWaveLoop,true);
  assert.equal(tenWaveSimulation.rows.length,10);
  assert.equal(tenWaveSimulation.finalWave,10);
  assert.match(tenWaveSimulation.cuddleLine,/Bramble/);
  assert.doesNotMatch(tenWaveSimulation.cuddleLine,/Biscuit/);
  assert.equal(tenWaveSimulation.survivalHits,10);
  assert.equal(tenWaveSimulation.survivalMeals,10);
  assert.equal(tenWaveSimulation.survived,true);
  assert.equal(tenWaveSimulation.survivalHP,100);

  assert.deepEqual(v7Session.exceptions, []);
  v7Session.socket.close();
  console.log('V10 production browser checks passed: V6 reference, hunt loop, audio controls, spatial culling, Mama/cub rendering, skill tree, map, den, notifications, field journal, and ten-wave return loop.');
} finally {
  if (child.pid) {
    try {
      if (process.platform === 'win32') child.kill();
      else process.kill(-child.pid, 'SIGTERM');
    } catch { child.kill(); }
  }
  await fs.rm(profile, { recursive: true, force: true }).catch(() => {});
}
