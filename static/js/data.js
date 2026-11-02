/* 数据装配：题池见 pool-a.js / pool-b.js / pool-c.js */

const BANKS = [
  {
    id: 'A',
    name: '高频实词',
    seal: '词',
    theme: 'cinnabar',
    desc: '考纲实词 · 一词多义与古今异义',
    perGame: 6,
    pool: POOL_A,
  },
  {
    id: 'B',
    name: '常见虚词',
    seal: '虚',
    theme: 'jade',
    desc: '十八虚词 · 一词多用法配对',
    perGame: 6,
    pool: POOL_B,
  },
  {
    id: 'C',
    name: '文言句译',
    seal: '译',
    theme: 'gold',
    desc: '经典名句 · 整句翻译对译',
    perGame: 6,
    pool: POOL_C,
  },
];

const BADGES = [
  { id: 'first',    seal: '启', name: '初通文意', desc: '完成第一局练习' },
  { id: 'streak3',  seal: '连', name: '三连告捷', desc: '连续配对三题正确' },
  { id: 'streak5',  seal: '贯', name: '五连贯珠', desc: '连续配对五题正确' },
  { id: 'perfect',  seal: '完', name: '完璧无瑕', desc: '单局全部一次配对成功' },
  { id: 'speed',    seal: '疾', name: '倚马可待', desc: '九十秒内完成一局' },
  { id: 'retry1',   seal: '补', name: '亡羊补牢', desc: '完成一次错题重练' },
  { id: 'clear10',  seal: '改', name: '知错能改', desc: '累计消灭十道错题' },
  { id: 'pairs50',  seal: '积', name: '集腋成裘', desc: '累计成功配对五十对' },
  { id: 'pairs100', seal: '富', name: '学富五车', desc: '累计成功配对一百对' },
  { id: 'bankA',    seal: '词', name: '字斟句酌', desc: '实词累计练习十局' },
  { id: 'bankB',    seal: '虚', name: '虚怀若谷', desc: '虚词累计练习十局' },
  { id: 'bankC',    seal: '译', name: '文从字顺', desc: '句译累计练习十局' },
  { id: 'daily1',   seal: '恒', name: '持之以恒', desc: '首次完成每日打卡' },
  { id: 'daily7',   seal: '勤', name: '七日不辍', desc: '连续打卡七天' },
];

/* 题池内统一编号 pairId，形如 A-0、B-17 */
BANKS.forEach(bank => bank.pool.forEach((p, i) => { p.id = `${bank.id}-${i}`; }));

function bankById(id) { return BANKS.find(b => b.id === id); }
