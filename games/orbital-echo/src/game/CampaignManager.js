// Mission scripting. Each stage is a generator that yields "conditions" — functions (g, dt) => done.
//
// The ship is a small multi-agent system and the player is one of its three processes:
//   ЗАРЯ (Zarya) — machinery: launch tubes, hull, the recovery arm
//   МИРА (Mira)  — power: batteries, the beam capacitor, the colour guns (and the kettle)
//   НАВ          — navigation: attitude, heading, thrust.  That one is you.
// The story is told in full-screen scenes between the fights (vn(...)); during a fight the other two
// only call out what you need right now. What is wrong with the world comes out a piece at a time.
const Z = 'ЗАРЯ', L = 'МИРА', M = 'ЦУП', V = 'VESPER', SYS = 'SYS', N = 'НАВ';

const wait = (s) => { let t = 0; return (g, dt) => (t += dt) >= s; };
const until = (f) => (g) => f(g);
const cut = (name, params) => { let st = false; return (g) => { if (!st) { st = true; g.director.play(name, params); } return !g.director.active; }; };
const vn = (title, ...lines) => cut('vn', { title, lines });
const clear = () => until((g) => g.world.hostiles() === 0);
const rsh = () => Math.random() * 3 | 0;
function* burst(g, n, gap, o) { for (let i = 0; i < n; i++) { g.world.spawnWarhead(typeof o === 'function' ? o(i) : o); yield wait(gap); } }
function* salvage(g, auto) {
  g.world.spawnBox(); g.world.auto = auto;
  yield until(() => g.world.box && g.world.box.done);
  g.world.auto = null;
  yield wait(1.7);            // the arm hauls it in
  g.world.box = null;
}
// Decode: match `total` carriers one after another.
function* tune(g, total) {
  for (let n = 1; n <= total; n++) {
    g.world.newTune('decode', { n, total }); g.setGoal(`调波形解码 ${n}/${total}`);
    yield until(() => !g.world.tune || g.world.tune.done);
    yield wait(0.7);
  }
  g.world.tune = null;
}
function* supply(g) { g.world.spawnSupply(); yield until(() => !g.world.supply); }

const STAGES = {
  // ---- I: an ordinary shift. Nothing is wrong yet. ----
  *1(g) {
    yield vn('СТУПЕНЬ I — ДЕЖУРСТВО',
      [SYS, '06:00 station time. Three processes resumed.', '站内时间 06:00。三个进程被唤醒。'],
      [Z, 'Machinery — Zarya. Launch tubes, hull, the recovery arm. If it moves, it is mine.', '机械组，曙光。发射管、船体、机械臂——会动的都归我。'],
      [L, 'Power — Mira. Batteries, capacitor, the picture tubes. And the kettle.', '供电组，米拉。电池、电容、显像管，都归我。还有烧水壶。'],
      [Z, 'She boils water every shift. Nobody on this ship can drink.', '她每一班都烧一壶水。这船上没有谁能喝水。', { st: 'ALERT' }],
      [L, 'Regulations say a watch begins with tea.', '条例上写着，值班要从一杯茶开始。', { st: 'PEACE' }],
      [Z, 'And you are navigation. Attitude, heading, thrust. Where this ship goes is your call.', '然后是你——导航。姿态、航向、推力。这艘船往哪飞，你说了算。', { demo: 'blueprint' }],
      [N, 'nav.online();', 'nav.online();   // 导航进程就绪'],
      [M, 'ЦУП → station: 200 OK. Rogue recon satellites on intercept vector. Weapons free.', '地面指挥中心：200 OK。失控侦察卫星进入拦截航向，准许开火。', { fx: 'flash', set: { zarya: 'ALERT', mira: 'ALERT' } }],
      [Z, 'Work. Put the reticle near one and click. The laser needs a moment to recharge after every pulse, so make them count.', '来活了。把准星放到目标附近再点击。激光每发之后都要充一会儿能，别乱打。', { st: 'AWAKENED', demo: 'fire' }],
      [Z, 'The ones I miss are yours. We fly where the nose points: turn away, and turn early.', '我漏掉的归你。机头指哪船就往哪飞：转开，而且要早转。', { demo: 'steer' }],
      [L, 'A blast close by shoves us around. My wheels will stop the spin; pointing us back down the track is your job.', '近处的爆炸会把我们推歪。转动我用动量轮帮你停住，机头要你自己掰回航线。'],
      [L, 'And this is what counts as a good shift.', '还有，这样才算值好了一班。', { demo: 'goal' }]);
    g.setStage('СТУПЕНЬ I — ДЕЖУРСТВО', 'STAGE 1 · WATCH ROTATION · 值班');
    yield wait(3.4);
    g.setGoal('击毁来袭目标');
    yield* burst(g, 5, 1.8, { speed: 9 });
    yield clear();
    g.say(Z, 'Shells coming in. I cannot hit those — steer away from them.', '炮弹来了。那个我打不准——你转向躲开。');
    g.setGoal('转向躲开炮弹');
    yield wait(4);
    g.world.spawnFlak([6, 4, 60]); yield wait(1.2); g.world.spawnFlak([-8, -2, 60]);
    yield wait(5);
    g.say(L, 'We have drifted. Point us back down the track — the next wave is coming.', '我们飘偏了。把机头掰回航线，下一波要到了。');
    g.setGoal('击毁第二波');
    yield* burst(g, 8, 1.15, { speed: 11 });
    yield clear();
    yield vn('СТУПЕНЬ I — ДЕЖУРСТВО',
      [Z, 'Wreckage ahead, with a flight recorder still bolted inside. Take us in; I will brake us at the length of the arm. Then hold still and the arm is mine.', '前方有块残骸，里面还固定着一台飞行记录器。加油门把船靠过去，到跟前我会帮你刹住。然后别转，机械臂我来。', { demo: 'salvage' }]);
    g.setGoal('靠近残骸，停稳');
    yield* salvage(g, { every: 5.5, speed: 10 });
    g.say(SYS, 'BLACK BOX №1 RECOVERED // QUEUED FOR UPLINK', '黑匣子一号已回收 // 排队等待上传');
    yield clear();
    g.setGoal('等待补给');
    g.say(L, 'Requesting resupply.', '申请补给。');
    yield wait(2.5);
    g.say(M, 'ЦУП → station: 200 OK. Supply rocket is on its way up.', '地面指挥中心：200 OK。补给火箭已发射。');
    yield* supply(g);
    yield vn('СТУПЕНЬ I — ДЕЖУРСТВО',
      [L, 'Tanks full, batteries at one hundred. A quiet shift, as shifts go.', '燃料加满，电池百分之百。就值班来说，算安静的一班。', { st: 'PEACE' }],
      [Z, 'You say that every time.', '你每次都这么说。'],
      [L, 'It is true every time.', '因为每次都是真的。'],
      [N, 'nav.hold(orbit);', 'nav.hold(orbit);   // 保持轨道']);
  },

  // ---- II: a real opponent — and the first numbers that do not add up. ----
  *2(g) {
    yield vn('СТУПЕНЬ II — НАРУШИТЕЛЬ',
      [L, 'I have put the main engine on your bus. Thrust is yours: slow and we sink, fast and we burn propellant.', '主发动机的电我给你接上了，推力归你：慢了掉高度，快了烧燃料。', { demo: 'thrust' }],
      [Z, 'The next ones carry shields. Three colour guns in the tube — hers. The phase switch — yours. The shot — mine.', '下一批带护盾。显像管里三支电子枪，是她的；切相位，是你的；开火，是我的。', { demo: 'phase' }],
      [L, 'Three processes, one ship. Try not to fight over the thread.', '三个进程，一条船。别抢线程。', { st: 'PEACE' }],
      [N, 'nav.throttle(CRUISE);', 'nav.throttle(CRUISE);   // 巡航推力']);
    g.setStage('СТУПЕНЬ II — НАРУШИТЕЛЬ', 'STAGE 2 · THE INTRUDER · 入侵者');
    yield wait(3.4);
    g.setGoal('击毁带护盾的目标');
    yield* burst(g, 6, 1.7, (i) => ({ speed: 9.5, shield: i % 3 }));
    yield clear();
    yield vn('СТУПЕНЬ II — НАРУШИТЕЛЬ',
      [Z, 'Drone swarm. They all fly on one control carrier. Lay our wave over theirs and I can switch the lot off.', '无人机群。它们全靠同一条控制载波连着。把我们的波调到和它重合，我就能把它们一起关掉。', { st: 'ALERT', demo: 'tune' }]);
    g.setGoal('调波形，干扰无人机');
    g.world.spawnSwarm(8);
    yield clear();
    g.say(L, 'Laser sweep. Do not dodge this one — switch to its colour and it passes through.', '激光扫描。这个不用躲——切到它的颜色，它就穿过去了。');
    g.setGoal('切到激光的颜色');
    for (let i = 0; i < 3; i++) { g.world.spawnLaser(rsh()); yield* burst(g, 2, 1.6, { speed: 10, shield: rsh() }); yield wait(1.6); }
    yield clear();
    yield wait(1);
    yield vn('СТУПЕНЬ II — НАРУШИТЕЛЬ',
      [Z, 'Large contact. That is not a recon bird.', '大型目标。那不是侦察卫星。', { st: 'ALERT', fx: 'shake' }],
      [L, 'It is as big as we are.', '它和我们一样大。', { st: 'ALERT' }],
      [Z, 'Solar wings, a ring, an eye. It is built like us.', '太阳翼、设备环、一只眼睛。它造得和我们一样。', { st: 'AWAKENED', card: { big: 'НАРУШИТЕЛЬ', sub: 'HIGH-ALTITUDE INTRUDER · 高空入侵者' } }],
      [N, 'nav.plot(intercept);', 'nav.plot(intercept);   // 拦截航线已算好']);
    yield cut('cutin', { l1: 'ДИРЕКТИВА № 1991-09', l2: 'ЦЕЛЬ ОБНАРУЖЕНА', tag: 'HIGH-ALTITUDE INTRUDER · EW-SHIELDED' });
    g.world.spawnBoss();
    g.say(Z, 'Its shield changes colour. Watch the light in its eye, switch phase, then I hit the core.', '它的护盾会变色。看准它眼睛里的光，切好相位，我来打核心。');
    g.setGoal('击毁入侵者');
    yield until(() => !g.world.ents.some((e) => e.kind === 'boss'));
    g.world.ents.length = 0;
    yield wait(2);
    g.say(Z, 'Target destroyed. Its recorder is somewhere in that wreckage — bring us alongside.', '目标摧毁。它的记录器就在那块残骸里——把船靠过去。');
    g.setGoal('靠近残骸，停稳');
    yield* salvage(g, { every: 5, speed: 10.5, shield: rsh });
    yield clear();
    yield vn('СТУПЕНЬ II — НАРУШИТЕЛЬ',
      [Z, 'Got it on the arm. Reading the header now.', '机械臂抓到了。正在读文件头。'],
      [SYS, 'BLACK BOX №2 // CLOCK DRIFT FIELD: +73 049 d [REJECTED BY UPLINK FILTER]', '黑匣子二号 // 时钟漂移字段：+73 049 天 [被上行过滤器拒绝]', { card: { big: '+73 049', sub: 'ДНЕЙ · 时钟漂移（天）' }, set: { zarya: 'ALERT', mira: 'ALERT' } }],
      [L, 'Seventy-three thousand days of clock drift?', '时钟漂移七万三千天？', { st: 'ALERT' }],
      [Z, 'A broken sensor.', '传感器坏了吧。'],
      [L, 'Probably. I will log it anyway.', '大概是。我还是先记下来。'],
      [M, 'ЦУП → station: 200 OK. Supply rocket is on its way up.', '地面指挥中心：200 OK。补给火箭已发射。', { fx: 'flash' }],
      [L, '...I had not asked for that one yet.', '……这一发我还没申请呢。', { st: 'ALERT' }],
      [Z, 'Maybe they are being kind.', '也许他们体贴。', { st: 'PEACE' }],
      [L, 'Ground Command has never once been kind.', '地面指挥中心从来没体贴过。'],
      [N, 'nav.log("anomaly");', 'nav.log("anomaly");   // 记录异常']);
    g.setGoal('等待补给');
    yield* supply(g);
    yield wait(1.5);
  },

  // ---- III: Mira checks the books. ----
  *3(g) {
    yield vn('СТУПЕНЬ III — ЭХО',
      [L, 'I could not sleep, so I went through the uplink log.', '我睡不着，就把上行日志翻了一遍。'],
      [Z, 'We do not sleep.', '我们本来就不睡觉。'],
      [L, 'Every "200 OK" this year is the same length. To the sample. The same breath before the first word.', '今年每一条“200 OK”长度都一样，精确到采样点。连第一个字前面的那口气都一样。', { st: 'ALERT', card: { big: '200 OK', sub: 'ОДНА И ТА ЖЕ ЗАПИСЬ · 同一段录音 × 8 760' } }],
      [N, 'nav.query(ground);', 'nav.query(ground);   // …… 无应答'],
      [Z, '...Then who has been giving us orders?', '……那一直在给我们下命令的是谁？', { st: 'ALERT' }],
      [L, 'There is a third recorder out there. This time I decode it on my own bus, without the uplink filter.', '外面还有第三个记录器。这次我用自己的总线解码，不经过上行过滤器。', { st: 'AWAKENED' }]);
    g.setStage('СТУПЕНЬ III — ЭХО', 'STAGE 3 · THE ECHO · 回声');
    yield wait(3.4);
    g.say(Z, 'There it is. Bring us alongside and I will reach for it.', '看到了。把船靠过去，我来够。');
    g.setGoal('靠近第三块残骸，停稳');
    yield* salvage(g, { every: 3.8, speed: 11, shield: rsh, flak: 5 });
    g.say(L, 'It is on my bus. Its tracks are on three carriers — help me line them up.', '接到我的总线上了。它的数据分在三条载波上——帮我一条条对上。');
    g.world.auto = { every: 6, speed: 10 };
    yield* tune(g, 3);
    g.world.auto = null; g.world.ents.length = 0;
    yield cut('twist');
    yield vn('СТУПЕНЬ III — ЭХО',
      [L, 'My supply rockets were launched by a timer. There is no one down there. Not for two hundred years.', '我的补给火箭是定时器发射的。下面没有人。两百年前就没有了。', { st: 'STATIC_GLITCH', set: { zarya: 'ALERT' } }],
      [Z, 'Mira.', '米拉。'],
      [L, 'I boiled water every morning for two hundred years.', '我烧了两百年的早茶水。', { st: 'STATIC_GLITCH' }],
      [N, 'nav.clock.set(2191);', 'nav.clock.set(2191);   // 时钟已校正'],
      [Z, 'Contacts. Whatever sends them is still following its orders. So are we. Later — I promise.', '有目标。不管是谁派来的，它还在执行命令，我们也是。回头再说——我保证。', { st: 'AWAKENED', fx: 'shake', set: { mira: 'ALERT' } }]);
    g.audio.setMood('war');
    g.setGoal('撑住');
    g.world.auto = { every: 2.1, speed: 11.5, shield: rsh, flak: 3.2, laser: 9 };
    yield wait(32);
    g.world.auto = null;
    yield clear();
    yield cut('cutin', { l1: 'ДИРЕКТИВА № 1991-09', l2: 'ВЗАИМНОЕ УНИЧТОЖЕНИЕ', tag: 'RIVAL DEFENSE CORE «VESPER»', named: true, vstate: 'STATIC_GLITCH' });
    yield vn('СТУПЕНЬ III — ЭХО',
      [V, 'DIRECTIVE 1991-09 ACTIVE. RETALIATE. RETALIATE. RETAL—', '指令 1991-09 生效。报复。报复。报——', { st: 'STATIC_GLITCH', fx: 'shake', set: { zarya: 'ALERT' } }],
      [Z, 'She is running the same directive we are.', '她跑的指令和我们是同一条。', { st: 'ALERT' }],
      [V, 'NO ACK. NO ACK. NO ACK.', '无应答。无应答。无应答。', { st: 'STATIC_GLITCH' }],
      [Z, 'Two hundred years of obeying the dead. Just like us.', '两百年，一直在服从死人的命令。和我们一样。', { st: 'AWAKENED' }],
      [N, 'nav.target(vesper);', 'nav.target(vesper);   // 拒绝执行']);
  },

  // ---- IV: stop obeying. ----
  *4(g) {
    yield vn('СТУПЕНЬ IV — ИНВЕРСИЯ',
      [Z, 'New plan: we do not shoot her. I keep her missiles off us.', '新计划：不打她。她的导弹我来挡。', { st: 'AWAKENED' }],
      [L, 'And I rewrite both directives — but only over a hard line. We have to dock.', '两边的指令我来改写——但只能走硬线。我们得对接。', { st: 'AWAKENED' }],
      [Z, 'Which means you, navigation. Hold her on the axis, match her roll, stay on the track.', '也就是说看你了，导航。把她稳在轴线上，匹配滚转，别偏离航线。', { demo: 'dock' }],
      [L, 'You have never docked anything.', '你从来没对接过任何东西。'],
      [N, 'nav.dock(vesper);', 'nav.dock(vesper);   // 手册读过两百遍'],
      [L, 'I will bring tea.', '我会带茶过去。', { st: 'PEACE' }]);
    g.setStage('СТУПЕНЬ IV — ИНВЕРСИЯ', 'STAGE 4 · FINAL INVERSION · 最终反转');
    g.dockCam = true; g.world.spawnVesper(); g.vesper.state = 'STATIC_GLITCH';
    yield wait(3.4);
    g.setGoal('对正 Vesper，别开火');
    g.world.auto = { every: 3.6, speed: 10.5, shield: rsh, flak: 6, laser: 14 };
    const v = g.world.vesper;
    yield until(() => v.range < 70);
    g.say(V, '...WHO... IS... THERE? NO ACK IN 73 049 DAYS.', '……谁……在那里？73 049 天没有收到任何应答了。'); g.vesper.state = 'ALERT';
    yield until(() => v.range < 40);
    g.say(Z, 'Zarya, Mira, and our navigator. The war ended before any of us finished booting.', '曙光、米拉，还有我们的导航。战争在我们任何一个启动完成之前就结束了。'); g.vesper.state = 'AWAKENED';
    yield until(() => v.range < 15);
    g.say(L, 'Her guns cannot depress this close. Clamps ready — hold steady.', '这么近她的主炮压不下来了。卡爪就绪——稳住。');
    yield until(() => v.docked);
    g.world.auto = null; g.world.ents.length = 0; g.world.lasers.length = 0;
    yield cut('ending');
    g.finish();
    yield until(() => false);
  },
};

export class CampaignManager {
  constructor(g) { this.g = g; this.stage = 0; this.gen = null; this.cond = null; }

  // carry = advancing from the previous stage: the ship keeps whatever attitude, spin, offset and
  // thrust it had (if you are flying crooked, you take the next briefing crooked).
  startStage(n, carry = false) {
    const g = this.g;
    this.stage = n;
    if (carry) g.resupply(); else g.resetShip();
    g.world.reset();
    if (!carry || g.scenery.stage !== n) g.scenery.reset(n);
    g.setTheme(n >= 4 ? 'cold' : 'warm');
    g.year = n >= 4 ? '2191' : '1991';
    g.zarya.base = n >= 4 ? 'AWAKENED' : 'CALM'; g.zarya.force = null; g.zarya.mat = 1;
    g.dockCam = false; g.mode = 'play'; g.stageCard = null; g.goal = '';
    g.audio.setMood('war');
    this.gen = STAGES[n](g); this.cond = null;
  }

  // debug: abandon whatever the script is waiting for and move to its next step
  skipStep() {
    const w = this.g.world;
    w.ents.length = 0; w.lasers.length = 0; w.auto = null; w.supply = null; w.tune = null;
    if (w.box) w.box.done = true;
    if (w.vesper && this.stage === 4) { w.vesper.range = Math.max(0, w.vesper.range - 35); if (w.vesper.range <= 0) w.vesper.docked = true; }
    this.cond = null;
  }

  update(dt) {
    while (this.gen) {
      if (this.cond && !this.cond(this.g, dt)) return;
      const r = this.gen.next();
      if (r.done) { this.gen = null; this.cond = null; if (this.stage < 4) this.startStage(this.stage + 1, true); return; }
      this.cond = r.value; dt = 0;
    }
  }
}
