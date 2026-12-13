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
if (process.platform === 'linux') browserArgs.push('--no-sandbox', '--disable-dev-shm-usage', '--no-zygote', '--single-process', '--ozone-platform=headless');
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
    const response = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' });
    if (!response.ok) throw new Error(`Could not create a browser tab: ${response.status}`);
    return response.json();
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

  const production = await fs.readFile(path.join(root, 'dist/bear-cub-rampage.html'), 'utf8');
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
    externalStyles: document.querySelectorAll('link[href]').length
  })`);
  assert.equal(initial.mode, 'menu');
  assert.equal(initial.canvas, true);
  assert.equal(initial.zones, 9);
  assert.equal(initial.roles, 22);
  assert.equal(initial.skillNodes, 9);
  assert.equal(initial.tasks, 4);
  assert.equal(initial.externalScripts, 0);
  assert.equal(initial.externalStyles, 0);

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

  const skills = await evaluate(v7Session.send, `__BCR_TEST__.openSkills(); ({
    mode: __BCR_TEST__.state.mode,
    nodes: document.querySelectorAll('#skillGrid [role="button"]').length,
    quests: document.querySelectorAll('#questGrid .qrow').length
  })`);
  assert.equal(skills.mode, 'skills');
  assert.equal(skills.nodes, 9);
  assert.equal(skills.quests, 4);

  const map = await evaluate(v7Session.send, `__BCR_TEST__.setMode('play');__BCR_TEST__.openMap(); ({
    mode: __BCR_TEST__.state.mode,
    destinations: document.querySelectorAll('#mapDestinations button').length
  })`);
  assert.equal(map.mode, 'map');
  assert.equal(map.destinations, 9);

  const den = await evaluate(v7Session.send, `__BCR_TEST__.setMode('play');__BCR_TEST__.enterDen(); ({
    mode: __BCR_TEST__.state.mode,
    title: document.getElementById('denTitle').textContent,
    next: document.getElementById('denNext').textContent
  })`);
  assert.equal(den.mode, 'den');
  assert.equal(den.title, 'Mama’s den');
  assert.equal(den.next, 'Back to the trail');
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
    s.p.roar=0;s.siblings=[{name:'Clover',signal:0},{name:'Biscuit',signal:0}];s.humans=[{x:1100,y:1000,hp:1,panic:0,stun:0,angle:0}];t.roar();const roarWorks=s.siblings.every(b=>b.signal>0)&&s.humans[0].panic>0;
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
  assert.deepEqual(v7Session.exceptions, []);
  v7Session.socket.close();
  console.log('V7 production tests: menu, start, siblings, skills, quests, map, Mama, claims, combat, stealth, movement, traffic, progression, wave transition, Canvas and offline packaging passed.');
} finally {
  if (child.pid) {
    try {
      if (process.platform === 'win32') child.kill();
      else process.kill(-child.pid, 'SIGTERM');
    } catch { child.kill(); }
  }
  await fs.rm(profile, { recursive: true, force: true }).catch(() => {});
}
