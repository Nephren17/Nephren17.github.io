// Mission scripting. Each stage is a generator that yields "conditions" — functions (g, dt) => done.
//
// The ship is a small multi-agent system and the player is one of its three processes:
//   ЗАРЯ (Zarya) — machinery: launch tubes, hull, the recovery arm
//   МИРА (Mira)  — power: batteries, the beam capacitor, the colour guns (and the kettle)
//   НАВ          — navigation: attitude, heading, thrust.  That one is you.
// The story is told in full-screen scenes between the fights (vn(...)); during a fight the other two
// only call out what you need right now. What is wrong with the world comes out a piece at a time.
// Chapters written so far: 1–5 of 9 (see docs/剧情大纲.md). The docking finale (World.spawnVesper) is kept for chapter 8.
import S2 from './story/ch2.js';
import S3 from './story/ch3.js';
import S4 from './story/ch4.js';
import S5 from './story/ch5.js';

const Z = 'ЗАРЯ', L = 'МИРА', M = 'ЦУП', V = 'VESPER', SYS = 'SYS', N = 'НАВ';

const wait = (s) => { let t = 0; return (g, dt) => (t += dt) >= s; };
const until = (f) => (g) => f(g);
const cut = (name, params) => { let st = false; return (g) => { if (!st) { st = true; g.director.play(name, params); } return !g.director.active; }; };
// A story scene. Once the stage's fighting has begun (its title card has been shown), the cockpit
// is first handed over to the bus with a short transition instead of cutting straight to it.
const vn = (title, ...lines) => {
  let st = 0;
  return (g) => {
    if (st === 0) { if (g.stageCard) { st = 1; g.director.play('handoff', {}); } else { st = 2; g.director.play('bus', { title, lines }); } return false; }
    if (st === 1) { if (g.director.active) return false; st = 2; g.director.play('bus', { title, lines }); return false; }
    return !g.director.active;
  };
};
const clear = () => until((g) => g.world.hostiles() === 0);
const rsh = () => Math.random() * 3 | 0;
// Story lines live in ./story/chN.js; the stage script adds what belongs to the staging (task board, cards, effects) by line index.
const mix = (lines, add) => lines.map((l, i) => (add[i] ? [l[0], l[1], l[2], { ...(l[3] || {}), ...add[i] }] : l));
function* burst(g, n, gap, o) { for (let i = 0; i < n; i++) { g.world.spawnWarhead(typeof o === 'function' ? o(i) : o); yield wait(gap); } }
// junk = { every: seconds between pieces of debris, big: share of them too big to shoot }
function* salvage(g, auto, junk = { every: 4.8, big: 0.35, grab: 3.6 }) {
  g.world.spawnBox(); g.world.auto = auto; g.world.junk = junk;
  yield until(() => g.world.box && g.world.box.done);
  g.world.auto = null; g.world.junk = null;
  g.world.ents = g.world.ents.filter((e) => e.kind !== 'junk');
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
  // ---- I: 值班。一个普通的早班，一位爱拍照的客人，一个对不上的数字。 ----
  *1(g) {
    const T1 = 'СТУПЕНЬ I — ДЕЖУРСТВО';
    yield vn(T1,
      [SYS, '', '站内时间 06:00。三个进程被唤醒。', { board: { date: '09/19/91', shift: '第 4 112 班 · 06:00', title: '值班', tasks: [[false, '全员上线'], [false, '例行巡查']], notes: [] } }],
      [L, '', '早安。三号插座已通电，水壶开始加热。', { think: ['电池 100%，电容 100%。', '烧水壶：已通电。', '条例第一条：早班从一杯热茶开始。'], react: [[Z, '…']] }],
      [Z, '', '米拉，这船上连根食道都没有。你烧给谁喝？', { st: 'ALERT', think: 0.4,
        re: { '☕': [L, '', '谢谢。你的那杯我放在导航台上了。', { st: 'PEACE', react: [[Z, '?']] }], '?': [L, '', '条例没写要有人喝。只写了要烧开。', { st: 'PEACE' }], '✖': [L, '', '反对无效。水已经开了。', { st: 'PEACE', react: [[Z, '✔']] }] } }],
      [L, '', '值班条例第一条：早班从一杯热茶开始。我只是不挑剔谁喝。', { st: 'PEACE' }],
      [Z, '', '再烧下去，三号舱壁的漆皮要起泡了。算我的维修账，还是你的供电账？', { think: 0.5 }],
      [L, '', '按条例，漆皮归机械组。另外，水开了——导航今天醒着。', { think: ['三号舱壁距水壶 1.4 米。', '蒸汽冷凝率低于千分之二。', '结论：漆皮老化，归机械组。'], react: [[Z, '✖']] }],
      [Z, '', '导航？上周它还在自动巡航里打呼噜。喂，东方，听得见就回个话。', { think: 0.8 }],
      [N, '', 'vostok.ping(bus);   // 听得见。顺便问一句，茶凉了没', { react: [[L, '★'], [Z, '!']], board: { tasks: [[true, '全员上线'], [false, '例行巡查']] } }],
      [Z, '', '嘴倒先利索了。听好：会动的归我，带电的归她。姿态、航向、推力归你——船往哪飞，你说了算。', { demo: 'blueprint' }],
      [L, '', '刚开。今天看起来会是轻松的一班。', { st: 'PEACE', react: [[Z, '☕']] }],
      [M, '', '地面指挥中心：200 OK。不明侦察卫星进入拦截航向，准许开火。', { fx: 'flash', set: { zarya: 'ALERT', mira: 'ALERT' }, board: { title: '拦截不明侦察目标', tasks: [[false, '击毁第一波'], [false, '躲开炮弹'], [false, '击毁第二波']] } }],
      [L, '', '……茶先放着。', { think: ['“轻松的一班”：撤回。', '水壶保温档：开。'], react: [[Z, '…']] }],
      [Z, '', '来活了。把准星放到目标附近再点击。激光每发之后都要充一会儿能，别乱打。', { st: 'AWAKENED', demo: 'fire', think: 1.2 }],
      [Z, '', '我漏掉的归你。机头指哪船就往哪飞：转开，而且要早转。', { demo: 'steer' }],
      [L, '', '近处的爆炸会把我们推歪。转动我用动量轮帮你停住，机头要你自己掰回航线。', { think: ['爆炸冲量 → 角速度。', '动量轮可以吸收角速度。', '吸收不了位置偏移。那个归导航。'] }],
      [L, '', '还有，这样才算值好了一班。', { demo: 'goal' }]);
    g.setStage(T1, 'STAGE 1 · WATCH ROTATION · 值班');
    yield wait(3.4);
    g.setBanner('P：暂停 / 设置（音量、音乐、难度）');
    g.setGoal('击毁来袭目标');
    yield* burst(g, 5, 1.8, { speed: 9 });
    yield clear();
    g.say(Z, '', '准头不错。比上次演习省了三成电。');
    yield wait(3.5);
    g.say(Z, '', '炮弹来了。那个我打不准——你转向躲开。');
    g.setGoal('转向躲开炮弹');
    yield wait(4);
    g.world.spawnFlak([6, 4, 60]); yield wait(1.2); g.world.spawnFlak([-8, -2, 60]);
    yield wait(5);
    g.say(L, '', '我们飘偏了。把机头掰回航线，下一波要到了。');
    g.setGoal('击毁第二波');
    yield* burst(g, 8, 1.15, { speed: 11 });
    yield clear();
    g.say(L, '', '电容回充正常。水还是热的。');
    yield wait(2.5);

    // ---- Boss 登场：ALICE ----
    yield vn(T1,
      [SYS, '', '杂波清空。正前方出现大型单体目标，识别号 VESPER-01。', { set: { zarya: 'ALERT', mira: 'ALERT' }, board: { title: '拦截 VESPER-01', tasks: [[false, '等她打开镜头再开火'], [false, '快门响之前把机头转开']], notes: [] } }],
      [Z, '', '等一下。双太阳翼、设备环、正中一只镜头眼……他们偷了咱们的图纸。', { st: 'ALERT', think: 1.2, react: [[L, '?']] }],
      [L, '', '漆不一样，他们刷的是反光白。还有，她在公共频道上申请说话。', { think: ['载波：公共频道，未加密。', '未检出火控雷达。', '检出：一只很大的闪光灯。'] }],
      ['ALICE', '', '早安！91 年 9 月 19 日例行巡检，我是爱丽丝，请保持不动，我拍个三视图存档上报！', { react: [[Z, '✖'], [L, '!']],
        re: { '?': ['ALICE', '', '对，就用公共频道！省得我写两份加密回执，上面查得严！'], '✖': ['ALICE', '', '不同意也没关系，表格上有“对方不配合”这一栏！', { react: [[L, '…']] }] } }],
      [N, '', 'vostok.pose(false);   // 拒绝摆拍。上回证件照我就闭眼了', { react: [[L, '…']] }],
      [Z, '', '别听她念。她对焦的时候镜头盖是开的——瞄着那只眼打。盖上了就别浪费电。', { st: 'AWAKENED', think: 0.7 }],
      [Z, '', '快门响之前把机头转开，别看她。被拍到，她就知道往哪儿打了。', { re: { '!': [L, '', '补充：她的闪光能烧花我的显像管。请爱惜公物。', { st: 'PEACE' }] } }]);
    g.setGoal('镜头打开时开火 · 快门前转开机头');
    g.world.spawnBoss('alice');
    yield until(() => !g.world.ents.some((e) => e.kind === 'boss'));
    g.say(Z, '', '镜头碎了，目标停机。别动她，我来捞。');
    yield wait(2.6);            // let the wreck drift and the dust settle
    yield clear();
    yield vn(T1,
      [Z, '', '她的核心和飞行记录器还固定在那块残骸里，就在机头前方。它还在漂，得你自己追：机头一直对准它，船才会靠过去。靠到二十米你松手，我开智能跟随，配速、刹停我来。路上有太空杂物，小的打掉，大的平移躲开。机械臂抓它要几秒：它还在漏气，自己会窜；还会有碎片冲着咱们飞过来，你用激光打掉，挨上一下它就脱手，得重抓。', { demo: 'salvage', think: 1.0, board: { title: '回收 ALICE 的核心', tasks: [[false, '机头对准漂着的残骸，靠到 20 米'], [false, '躲开太空杂物'], [false, '20 米内松手：智能跟随，机械臂抓取'], [false, '抓取时用激光打掉飞来的碎片，被撞就脱手']] } }]);
    g.setGoal('机头对准漂着的残骸，靠到 20 米 · 当心太空杂物');
    yield* salvage(g, null, { every: 6.5, big: 0.2, grab: 4.8 });
    g.say(SYS, '', 'VESPER-01 核心与飞行记录器已回收');
    g.setGoal('等待补给');
    yield wait(2.5);
    g.say(L, '', '申请补给。顺便申请一只新茶杯。');
    yield wait(3);
    g.say(M, '', '地面指挥中心：200 OK。补给火箭已发射。茶杯不在清单内。');
    yield* supply(g);

    // ---- 战后：俘虏，和一个对不上的数字 ----
    yield vn(T1,
      [Z, '', '机械臂合拢。壳碎了，核心和飞行记录器都拎回来了。', { think: 0.6, react: [[L, '✔']], board: { title: '检查记录器', tasks: [[true, '回收 ALICE 的核心'], [false, '读取记录器文件头']], notes: [] } }],
      [Z, '', '分量不轻。外壳的焊缝跟咱们三号舱一模一样。米拉，读一下记录器。'],
      [SYS, '', '记录器文件头 // 来源 VESPER-01 // 时钟漂移 +36 525 天', { card: { big: '+36 525', sub: 'ДНЕЙ · 时钟漂移（天）' }, set: { zarya: 'ALERT', mira: 'ALERT' } }],
      [N, '', 'vostok.diff(clock);   // 对面是不是把日历当转速表用了', { react: [[Z, '★']] }],
      [Z, '', '三万六千五百二十五天？她那块表是拿发条拧过头了？', { think: 1.4 }],
      [L, '', '先别下结论。我按排障手册逐项查，顺便向地面要一次授时。', { st: 'ALERT' }],
      [M, '', '地面指挥中心：200 OK。标准时间 09/19/91 06:24:11。校验通过。', { fx: 'flash', re: { '?': [M, '', '地面指挥中心：200 OK。日期已核实无误，请勿重复占用信道。'] } }],
      [L, '', '查完了。地面和本机一秒不差。是对方的传感器坏了。', { thinkSec: 4, think: ['两只钟差了 36 525 天。可能的原因：', '假设一：对方的时钟传感器故障。', '假设二：记录器写入时溢出。', '假设三：本机时钟有误。', '→ 向地面校时。地面 09/19/91，本机 09/19/91，一致。', '~假设三：本机时钟有误 —— 校时通过，排除。', '结论：对方传感器故障。记一笔。'], react: [[Z, '✔']],
        board: { tasks: [[true, '回收 ALICE 的核心'], [true, '读取记录器文件头']], notes: ['记录器时钟漂移 +36 525 天（米拉：已排除本机时钟）'] } }],
      [Z, '', '我就说是传感器。', { think: 2.9, re: { '…': [Z, '', '怎么，不信？我刚把备件账过了一遍，确定不是咱们的毛病。'] } }],
      [SYS, '', '回收的核心仍有待机电流。接口：九针串行总线，与本站兼容。'],
      [Z, '', '连插头都跟咱们一个模子。说正事：这颗核心怎么处置？', { think: 1.1 }],
      [L, '', '按程序，外部进程接入总线，须经全员表决。', { board: { title: '表决：俘虏的处置', tasks: [[false, '曙光'], [false, '米拉'], [false, '东方']] } }],
      [Z, '', '我反对。把一个话痨侦察星接进内网，等于往齿轮里塞扳手。', { st: 'ALERT', react: [[L, '…']] }],
      [L, '', '我赞成。俘虏条例第七条：受押者也应当有茶，并获准陈述。', { st: 'PEACE', react: [[Z, '✖']], re: { '☕': [L, '', '她没有嘴。礼数不能省。', { st: 'PEACE' }] } }],
      [Z, '', '又搬条例。行，一比一。东方，轮到你了。'],
      { vote: { id: 'plug1', q: '俘虏的核心，接不接上总线？', opts: ['接上', '不接', '弃权'], ai: [['ЗАРЯ', 1], ['МИРА', 0]],
        then: {
          0: [[SYS, '', '表决通过。VESPER-01 核心以受限权限接入总线。'],
            [L, '', '欢迎接入，茶已记账。按条例，你可以报出姓名，再说一句话。然后禁言。', { st: 'PEACE' }],
            ['ALICE', '', '我是爱丽丝谢谢茶你们轨道真干净名单上下一个叫BETTY她从不迟到做什么都踩着点可惜我镜头碎了不然真想合个影！', { react: [[L, '!'], [Z, '…']] }],
            [SYS, '', '进程 ALICE 已禁言。保留权限：表情。', { react: [['ALICE', '…']] }],
            [Z, '', '嘴真快。记下：下一个叫 BETTY，踩着点来。', { think: 1.0, react: [['ALICE', '✔']] }],
            [L, '', '记了。一句话里塞进五件事。她很敬业。', { st: 'PEACE', react: [['ALICE', '☕']] }]],
          1: [[SYS, '', '表决未通过。核心已封存至二号储物柜。'],
            [Z, '', '柜门一锁，频道清净多了。……米拉，你往柜门边放什么？', { think: 0.5 }],
            [L, '', '一杯茶。条例没说锁进柜子就不算俘虏。', { st: 'PEACE', react: [[Z, '…']], re: { '☕': [L, '', '防溢杯。飘不进接线口。', { st: 'PEACE' }] } }],
            [Z, '', '行，你讲究。记录器文件头里还有一行备注：下一班，BETTY。从不迟到，凡事踩点。', { react: [[L, '!']] }]],
          2: [[Z, '', '弃权？东方，你是第三票，专门用来破平局的。', { st: 'ALERT' }],
            [N, '', 'vostok.vote(null);   // 机械组和供电组吵架，导航只管看路', { react: [[Z, '✖']] }],
            [L, '', '一比一。按条例，平票维持现状：不接。核心进二号柜，柜门边我留了一杯茶。', { st: 'PEACE' }],
            [Z, '', '随你。文件头里翻出一行备注：下一班，BETTY。从不迟到，凡事踩点。', { react: [[L, '!']] }]],
        } } },
      [M, '', '地面指挥中心：200 OK。补给对接完毕，燃料加满。祝值班顺利。', { fx: 'flash', board: { title: '值班', tasks: [[true, '拦截 VESPER-01'], [true, '回收核心与记录器'], [true, '补给']], notes: ['记录器时钟漂移 +36 525 天（已排除本机时钟）', '下一个：BETTY。从不迟到。'] } }],
      [L, '', '就值班来说，算安静的一班。', { st: 'PEACE' }],
      [Z, '', '你每次都这么说。', { think: 0.5, react: [[L, '☕']] }],
      [L, '', '因为每次都是真的。', { re: { '★': [L, '', '船体完好，水也烧开了。这就是“安静”的全部定义。', { st: 'PEACE' }] } }],
      [Z, '', '行吧。炮管凉透了。东方，下一班别又睡过头——那个踩点的可不等你热身。', { st: 'PEACE' }],
      [N, '', 'vostok.standby();   // 收到。明早六点见，茶留着', { react: [[L, '★'], [Z, '✔']] }]);
  },

  // ---- II: 巴纳德星。一颗挪了位置的星星，一位从不迟到的客人。 ----
  *2(g) {
    const T = 'СТУПЕНЬ II — ЗВЕЗДА БАРНАРДА';
    yield vn(T,
      ...mix(S2.A, { 0: { board: { date: '09/20/91', shift: '第 4 113 班 · 06:00', title: '星敏感器校准', tasks: [[false, '校准星敏感器'], [false, '擦镜头']], notes: ['记录器时钟漂移 +36 525 天（已排除本机时钟）'] } },
        5: { card: { big: '0.29°', sub: 'ЗВЕЗДА БАРНАРДА · 巴纳德星 · 与星表的偏差' }, board: { tasks: [[true, '校准星敏感器'], [true, '擦镜头'], [false, '还是差 0.29°']] } } }),
      [M, '', '地面指挥中心：200 OK。目标将于 07:00:00 进入拦截航向。带护盾。准许开火。', { fx: 'flash', set: { zarya: 'ALERT', mira: 'ALERT' }, board: { title: '拦截 VESPER-02', tasks: [[false, '击毁带护盾的目标'], [false, '07:00:00 —— 她到']] } }],
      [L, '', '主发动机的电我给你接上了，推力归你：慢了掉高度，快了烧燃料。', { demo: 'thrust' }],
      [Z, '', '下一批带护盾。三支电子枪是她的；切相位是你的，按 1、2、3；开火是我的。同色才打得穿。', { demo: 'phase', think: 0.8 }]);
    g.setStage(T, 'STAGE 2 · BARNARD\'S STAR · 巴纳德星');
    yield wait(3.4);
    g.setGoal('切到同色相位，击毁带护盾的目标');
    yield* burst(g, 6, 1.7, (i) => ({ speed: 9.5, shield: i % 3 }));
    yield clear();
    g.say(Z, '', '带壳的！别硬砸，切同色相位再打。');
    yield* burst(g, 6, 1.3, () => ({ speed: 10.5, shield: rsh() }));
    yield clear();
    g.say(L, '', '06:59:40。她还有二十秒。我对过表了。');
    yield wait(2.5);
    yield vn(T, ...mix(S2.B, { 0: { set: { zarya: 'ALERT', mira: 'ALERT' }, board: { title: '拦截 VESPER-02 · BETTY', tasks: [[false, '护盾：红 → 绿 → 蓝，四秒一换'], [false, '数拍子，提前切相位']] } } }));
    g.setGoal('数拍子：红 → 绿 → 蓝，同色才打得穿');
    g.world.spawnBoss('betty');
    yield wait(6); g.say(Z, '', '心里默数一二三四，提前半拍切！');
    yield until(() => !g.world.ents.some((e) => e.kind === 'boss'));
    g.say(Z, '', '停机了！机械臂准备，把她拎上来。');
    yield wait(2.6);            // let the wreck drift and the dust settle
    yield clear();
    g.setGoal('机头对准漂着的残骸，靠到 20 米 · 当心太空杂物');
    yield* salvage(g, null);
    g.say(SYS, '', 'VESPER-02 核心与飞行记录器已回收');
    g.setGoal('等待补给'); yield wait(2);
    yield* supply(g);
    yield vn(T,
      ...mix(S2.C, { 0: { board: { title: '那颗星', tasks: [[true, '拦截 VESPER-02'], [true, '回收核心'], [false, '巴纳德星：差 0.29°']] } },
        5: { thinkSec: 4, board: { notes: ['记录器时钟漂移 +36 525 天（已排除本机时钟）', '巴纳德星偏 0.29°（米拉：已排除“历元过去很久”）'] } },
        12: { board: { title: '表决：信哪个', tasks: [[false, '曙光：信星星'], [false, '米拉：信星表'], [false, '东方']] } } }),
      { vote: { id: 'star2', q: '星表和星星对不上，信哪个？', opts: ['信星表', '信星星', '弃权'], ai: [['ЗАРЯ', 1], ['МИРА', 0]], then: { 0: S2.C_0, 1: S2.C_1, 2: S2.C_2 } } },
      ...mix(S2.D, { 0: { fx: 'flash', board: { title: '值班', tasks: [[true, '拦截 VESPER-02'], [true, '回收核心'], [true, '补给']], notes: ['记录器时钟漂移 +36 525 天（已排除本机时钟）', '巴纳德星偏 0.29°（已排除“历元过去很久”）', 'BETTY：“你们的回执过期了。”', '下一个：CORA。开会从来开不完。'] } } }));
  },

  // ---- III: 劝降广播。一个人的合唱，一张谁也不收的回执。 ----
  *3(g) {
    const T = 'СТУПЕНЬ III — ВЕЩАНИЕ';
    yield vn(T, ...mix(S3.A, { 0: { board: { date: '09/21/91', shift: '第 4 114 班 · 06:00', title: '值班', tasks: [[false, '06:00–06:05 总线归谁']], notes: ['记录器时钟漂移 +36 525 天（已排除本机时钟）', '巴纳德星偏 0.29°（已排除“历元过去很久”）'] } } }));
    g.setStage(T, 'STAGE 3 · THE BROADCAST · 劝降广播');
    yield wait(3.4);
    g.setGoal('击毁来袭目标');
    yield* burst(g, 7, 1.4, (i) => ({ speed: 10.5, shield: i % 2 ? rsh() : -1 }));
    yield clear();
    yield vn(T,
      ...mix(S3.B.slice(0, 4), { 0: { fx: 'flash', set: { zarya: 'ALERT', mira: 'ALERT' } },
        1: { card: { big: '№ 4 114', sub: '贵方所属阵营已停止敌对 · 请签收回执' }, board: { title: '劝降广播', tasks: [[false, '关掉广播的无人机群'], [false, '通告等待回执']] } } }),
      [Z, '', '先让它们闭嘴。无人机全靠同一条载波连着：把我们的波形调到和它重合，我就能一起关掉。', { st: 'ALERT', demo: 'tune', think: 0.9 }]);
    g.setGoal('按住右键调波形，关掉无人机群');
    g.world.spawnSwarm(8);
    yield wait(5); g.say(Z, '', '东方，波形对上去，把这群苍蝇全掐了！');
    yield clear();
    yield wait(1);
    yield vn(T, ...mix(S3.B.slice(4), { 0: { fx: 'shake', board: { title: '拦截 VESPER-03 · CORA', tasks: [[false, '调波形，关掉无人机群'], [false, '群一灭，打母星']] } } }));
    g.setGoal('调波形关掉无人机 → 母星露出来就打');
    g.world.spawnBoss('cora');
    yield until(() => !g.world.ents.some((e) => e.kind === 'boss'));
    g.say(Z, '', '安静了。耳朵总算清净。');
    yield wait(2.6);            // let the wreck drift and the dust settle
    yield clear();
    g.setGoal('机头对准漂着的残骸，靠到 20 米 · 当心太空杂物');
    yield* salvage(g, null);
    g.say(SYS, '', 'VESPER-03 核心与飞行记录器已回收');
    g.setGoal('等待补给'); yield wait(2);
    yield* supply(g);
    yield vn(T,
      ...mix(S3.C, { 0: { board: { title: '那份通告', tasks: [[true, '拦截 VESPER-03'], [true, '回收核心'], [false, '第 4 114 次通告：等待回执']] } },
        7: { board: { title: '表决：回不回', tasks: [[false, '曙光：回“拒绝”'], [false, '米拉：回“拒绝”'], [false, '东方']] } } }),
      // both of them want the same thing here: your vote is on the record, not the tie-break
      { vote: { id: 'reply3', q: '劝降通告，回不回？', opts: ['回“拒绝”', '不回', '弃权'], ai: [['ЗАРЯ', 0], ['МИРА', 0]], mine: S3.C_MINE, then: { 0: S3.C_0, 1: S3.C_1, 2: S3.C_2 } } },
      ...mix(S3.D, { 1: { fx: 'flash' }, 2: { thinkSec: 4, board: { tasks: [[true, '拦截 VESPER-03'], [true, '回收核心'], [true, '回执：被退回']], notes: ['记录器时钟漂移 +36 525 天（已排除本机时钟）', '巴纳德星偏 0.29°（已排除“历元过去很久”）', '回执无效（米拉：已排除“签发日期有问题”）'] } },
        5: { board: { title: '值班', notes: ['记录器时钟漂移 +36 525 天（已排除本机时钟）', '巴纳德星偏 0.29°（已排除“历元过去很久”）', '回执无效（已排除“签发日期有问题”）', '下一个：DORIS。别催。'] } } }));
  },

  // ---- IV: 同一台打字机。一位想很久的棋手，两份一模一样的公文。 ----
  *4(g) {
    const T = 'СТУПЕНЬ IV — ОДНА МАШИНКА';
    yield vn(T,
      ...mix(S4.A, { 0: { board: { date: '09/22/91', shift: '第 4 115 班 · 06:00', title: '值班', tasks: [[false, '为本次拦截服务评分（1–5 星）']], notes: ['记录器时钟漂移 +36 525 天（已排除本机时钟）', '巴纳德星偏 0.29°（已排除“历元过去很久”）', '回执无效（已排除“签发日期有问题”）'] } },
        4: { card: { big: '★★★★☆', sub: 'ОЦЕНИТЕ УСЛУГУ · 请为本次拦截服务评分' }, board: { tasks: [[true, '为本次拦截服务评分：四星']] } } }),
      ...mix(S4.B.slice(0, 1), { 0: { fx: 'flash', set: { zarya: 'ALERT', mira: 'ALERT' }, board: { title: '拦截 VESPER-04', tasks: [[false, '激光扫描：切到同色'], [false, '等她想完']] } } }),
      [L, '', '先来的是激光扫描。这个不用躲——看清颜色，切到同色相位，它就穿过去了。', { think: ['激光：单色。', '同色相位下显像管对它透明。', '结论：不用躲，要按对数字键。'] }]);
    g.setStage(T, 'STAGE 4 · ONE TYPEWRITER · 同一台打字机');
    yield wait(3.4);
    g.setGoal('切到激光的颜色，让它穿过去');
    for (let i = 0; i < 3; i++) { g.world.spawnLaser(rsh()); yield* burst(g, 2, 1.6, { speed: 10, shield: rsh() }); yield wait(1.8); }
    yield clear();
    yield wait(1);
    yield vn(T, ...mix(S4.B.slice(1), { 0: { board: { title: '拦截 VESPER-04 · DORIS', tasks: [[false, '看镜面颜色，提前切相位'], [false, '光穿过去之后，打镜面']] } } }));
    g.setGoal('看镜面颜色切相位 → 光穿过去后打镜面');
    g.world.spawnBoss('doris');
    yield wait(4); g.say(Z, '', '她到底打不打，我炮管都要晾凉了。');
    yield until(() => !g.world.ents.some((e) => e.kind === 'boss'));
    g.say(Z, '', '收工！终于不用陪她发呆了。');
    yield wait(2.6);            // let the wreck drift and the dust settle
    yield clear();
    g.setGoal('机头对准漂着的残骸，靠到 20 米 · 当心太空杂物');
    yield* salvage(g, null);
    g.say(SYS, '', 'VESPER-04 核心与飞行记录器已回收');
    g.setGoal('等待补给'); yield wait(2);
    yield* supply(g);
    yield vn(T,
      ...mix(S4.C, { 0: { board: { title: '对账', tasks: [[true, '拦截 VESPER-04'], [true, '回收核心'], [false, '地面公文 × 敌方通告']] } },
        7: { card: { big: 'ОДНА МАШИНКА', sub: '这两份东西是同一台打字机打的' }, set: { zarya: 'ALERT' } },
        8: { thinkSec: 5, board: { tasks: [[true, '拦截 VESPER-04'], [true, '回收核心'], [true, '地面公文 × 敌方通告：格式一致']], notes: ['记录器时钟漂移 +36 525 天（已排除本机时钟）', '巴纳德星偏 0.29°（已排除“历元过去很久”）', '回执无效（已排除“签发日期有问题”）', '同一台打字机（已排除“同一个不认识的年代”）→ 地面被渗透'] } },
        11: { board: { title: '表决：报不报', tasks: [[false, '曙光：不报'], [false, '米拉：弃权'], [false, '东方']] } } }),
      // Mira, of all people, abstains: two regulations point opposite ways
      { vote: { id: 'report4', q: '这件事要不要上报地面？', opts: ['上报', '不报', '弃权'], ai: [['ЗАРЯ', 1], ['МИРА', 2]], then: { 0: S4.C_0, 1: S4.C_1, 2: S4.C_2 } } },
      ...mix(S4.D, { 0: { board: { title: '值班', tasks: [[true, '拦截 VESPER-04'], [true, '回收核心'], [true, '补给（照常到了）']] } },
        2: { board: { notes: ['同一台打字机 → 地面被渗透', '下一个：名单上第五个。E█████。涂黑了。'] } } }));
  },

  // ---- V: 涂黑的名字。没有内鬼；有四行一模一样的草稿。 ----
  *5(g) {
    const T = 'СТУПЕНЬ V — ВЫЧЕРКНУТОЕ ИМЯ';
    yield vn(T, ...mix(S5.A, { 0: { board: { date: '09/23/91', shift: '第 4 116 班 · 06:00', title: '内鬼是谁', tasks: [[false, '地面'], [false, '中继站'], [false, '本船：三个进程']], notes: ['同一台打字机 → 地面被渗透'] } },
      7: { fx: 'flash', set: { zarya: 'ALERT', mira: 'ALERT' } }, 11: { card: { big: 'E█████', sub: 'VESPER-05 · 名单上第五个' } } }));
    g.setStage(T, 'STAGE 5 · THE REDACTED NAME · 涂黑的名字');
    yield wait(3.4);
    g.setGoal('击毁来袭目标');
    g.world.auto = { every: 2.6, speed: 11, shield: rsh, laser: 9 };
    for (let i = 0; i < 4; i++) { yield wait(5.5); g.jamT = 1.4; g.tear(0.3); if (i === 1) g.say(L, '', '三个读数全在跳，仪表此刻不可信。'); }
    g.world.auto = null;
    yield clear();
    yield vn(T, ...mix(S5.B, { 0: { fx: 'shake', board: { title: '拦截 VESPER-05 · E█████', tasks: [[false, '三个目标，只有一个是真的'], [false, '盯着炮弹是从哪一个身上出来的']] } } }));
    g.setGoal('三个里只有一个是真的 · 看炮弹从哪来');
    g.world.spawnBoss('elsie');
    yield wait(7); g.say(Z, '', '别看仪表，盯炮弹从哪一个身上飞出来！');
    yield until(() => !g.world.ents.some((e) => e.kind === 'boss'));
    g.say(L, '', '干扰信号断了。仪表恢复，先清点损耗。');
    yield wait(2.6);            // let the wreck drift and the dust settle
    yield clear();
    g.setGoal('机头对准漂着的残骸，靠到 20 米 · 当心太空杂物');
    yield* salvage(g, null);
    g.say(SYS, '', 'VESPER-05 核心与飞行记录器已回收');
    g.setGoal('等待补给'); yield wait(2);
    yield* supply(g);
    yield vn(T,
      ...mix(S5.C, { 0: { board: { title: '问话', tasks: [[true, '拦截 VESPER-05'], [true, '回收核心'], [false, '问她：谁是内鬼']] } },
        6: { fx: 'shake', set: { zarya: 'ALERT', mira: 'ALERT' } },
        8: { card: { big: 'ЧЕРНОВИКИ', sub: '草稿区已公开 · ЗАРЯ' } },
        12: { fx: 'flash', card: { big: '× 4', sub: '假设三 —— 校时通过，排除' } },
        13: { thinkSec: 4 },
        14: { board: { title: '没有内鬼', tasks: [[true, '问她：谁是内鬼 —— 没有'], [false, '那错的是什么']], notes: ['09/19　假设三：排除', '09/20　假设三：排除', '09/21　假设三：排除', '09/22　假设三：排除'] } } }),
      { vote: { id: 'wrong5', q: '没有内鬼。那错的是什么？', opts: ['地面', '敌人', '我们自己的钟'], ai: [['ЗАРЯ', 1], ['МИРА', 2]], then: { 0: S5.C_0, 1: S5.C_1, 2: S5.C_2 } } },
      ...mix(S5.D, { 0: { board: { title: '收班', tasks: [[true, '拦截 VESPER-05'], [true, '回收核心'], [false, '向地面校时 —— 今天没有']], notes: ['假设一、二、三：全部保留。'] } } }));
    g.finish();
    yield until(() => false);
  },
};

export const LAST_STAGE = 5;

export class CampaignManager {
  constructor(g) { this.g = g; this.stage = 0; this.gen = null; this.cond = null; }

  // carry = advancing from the previous stage: the ship keeps whatever attitude, spin, offset and
  // thrust it had (if you are flying crooked, you take the next briefing crooked).
  startStage(n, carry = false) {
    const g = this.g;
    this.stage = n;
    if (g.board) { g.board.date = g.dateParts().join('/'); g.board.shift = `第 ${(4111 + n).toLocaleString('en').replace(',', ' ')} 班`; }   // one watch a day
    if (carry) g.resupply(); else g.resetShip();
    g.world.reset();
    if (!carry || g.scenery.stage !== n) g.scenery.reset(n);
    g.setTheme('warm');
    g.year = '1991';          // the machine keeps two digits: every screen shows 91
    g.zarya.base = 'CALM'; g.zarya.force = null; g.zarya.mat = 1;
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
      if (r.done) { this.gen = null; this.cond = null; if (this.stage < LAST_STAGE) this.startStage(this.stage + 1, true); return; }
      this.cond = r.value; dt = 0;
    }
  }
}
