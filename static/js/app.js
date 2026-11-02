/* 文言连连看 · 主逻辑（纯前端，本地 localStorage）
   v3：每日任务 + 打卡 + 各题库累计局数（无关卡） */

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

const STORE_KEY = 'wenyan_llk_v3';
const LEGACY_KEYS = ['wenyan_llk_v2', 'wenyan_llk_v1'];

function defaultStore() {
  return {
    wrong: {},
    badges: [],
    badgeDates: {},
    stats: { totalPairs: 0, wrongCleared: 0, retries: 0, playsByBank: { A: 0, B: 0, C: 0 } },
    daily: { date: null, done: {} },
    checkins: {},
  };
}

/* 旧版数据迁移：错题（pairId 体系不变）、仍存在的徽章、统计；局数从旧 progress.plays 累计 */
function migrateLegacy(raw) {
  const legacy = JSON.parse(raw);
  const s = defaultStore();
  s.wrong = legacy.wrong || {};
  s.badges = (legacy.badges || []).filter(id => BADGES.some(b => b.id === id));
  s.badgeDates = legacy.badgeDates || {};
  if (legacy.stats) {
    s.stats.totalPairs = legacy.stats.totalPairs || 0;
    s.stats.wrongCleared = legacy.stats.wrongCleared || 0;
    s.stats.retries = legacy.stats.retries || 0;
  }
  Object.entries(legacy.progress || {}).forEach(([k, v]) => {
    const m = /^([ABC])-?L?\d+$/.exec(k);
    if (m && v && v.plays) s.stats.playsByBank[m[1]] += v.plays;
  });
  return s;
}

function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const s = Object.assign(defaultStore(), JSON.parse(raw));
      s.stats = Object.assign(defaultStore().stats, s.stats || {});
      s.stats.playsByBank = Object.assign({ A: 0, B: 0, C: 0 }, s.stats.playsByBank || {});
      return s;
    }
    for (const key of LEGACY_KEYS) {
      const legacy = localStorage.getItem(key);
      if (legacy) return migrateLegacy(legacy);
    }
    return defaultStore();
  } catch (e) { return defaultStore(); }
}

function saveStore() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) {}
}

const store = loadStore();

/* ---------- 工具 ---------- */

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function fmtDate(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}

function dateStr(offset) {
  const d = new Date();
  d.setDate(d.getDate() + (offset || 0));
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function todayStr() { return dateStr(0); }

const WEEK_CN = ['日', '一', '二', '三', '四', '五', '六'];

function leftText(p) { return p.head ? `${p.head}（${p.ctx}）` : p.ctx; }

function wrongCount(bankId) { return (store.wrong[bankId] || []).length; }
function wrongTotal() { return Object.keys(store.wrong).reduce((n, k) => n + store.wrong[k].length, 0); }

function totalPlays() { return BANKS.reduce((n, b) => n + (store.stats.playsByBank[b.id] || 0), 0); }

/* ---------- 每日任务与打卡 ---------- */

function ensureDaily() {
  const today = todayStr();
  if (!store.daily || store.daily.date !== today) {
    store.daily = { date: today, done: {} };
  }
  return store.daily;
}

function dailyAllDone() {
  const d = ensureDaily();
  return BANKS.every(b => d.done[b.id]);
}

function isCheckedInToday() { return !!store.checkins[todayStr()]; }

function streakDays() {
  let n = 0;
  let offset = isCheckedInToday() ? 0 : -1;
  while (store.checkins[dateStr(offset)]) { n += 1; offset -= 1; }
  return n;
}

function totalCheckins() { return Object.keys(store.checkins).length; }

/* ---------- 徽章 ---------- */

function hasBadge(id) { return store.badges.includes(id); }

function unlockBadge(id) {
  if (hasBadge(id)) return false;
  store.badges.push(id);
  store.badgeDates[id] = Date.now();
  saveStore();
  return true;
}

function checkBadgesAfterGame(bankId, acc, time, auto) {
  const news = [];
  const S = store.stats;
  if (!hasBadge('first') && totalPlays() >= 1) news.push('first');
  if (!hasBadge('streak3') && session.maxStreak >= 3) news.push('streak3');
  if (!hasBadge('streak5') && session.maxStreak >= 5) news.push('streak5');
  if (!hasBadge('perfect') && acc === 100) news.push('perfect');
  if (!hasBadge('speed') && session.mode === 'game' && auto && time <= 90) news.push('speed');
  if (!hasBadge('retry1') && session.mode === 'retry') news.push('retry1');
  if (!hasBadge('clear10') && S.wrongCleared >= 10) news.push('clear10');
  if (!hasBadge('pairs50') && S.totalPairs >= 50) news.push('pairs50');
  if (!hasBadge('pairs100') && S.totalPairs >= 100) news.push('pairs100');
  const bankBadge = { A: 'bankA', B: 'bankB', C: 'bankC' }[bankId];
  if (bankBadge && !hasBadge(bankBadge) && (S.playsByBank[bankId] || 0) >= 10) news.push(bankBadge);
  if (!hasBadge('daily1') && isCheckedInToday()) news.push('daily1');
  if (!hasBadge('daily7') && streakDays() >= 7) news.push('daily7');
  news.forEach(id => {
    store.badges.push(id);
    store.badgeDates[id] = Date.now();
  });
  if (news.length) saveStore();
  return news;
}

function badgeById(id) { return BADGES.find(b => b.id === id); }

/* ---------- 错题本 ---------- */

function addWrong(bankId, pair) {
  if (!store.wrong[bankId]) store.wrong[bankId] = [];
  if (!store.wrong[bankId].some(w => w.pairId === pair.id)) {
    store.wrong[bankId].push({
      pairId: pair.id,
      pair: { head: pair.head, ctx: pair.ctx, right: pair.right, note: pair.note },
      at: Date.now(),
    });
  }
  saveStore();
}

function removeWrong(bankId, pairId) {
  const arr = store.wrong[bankId];
  if (!arr) return;
  store.wrong[bankId] = arr.filter(w => w.pairId !== pairId);
  saveStore();
}

/* ---------- 屏幕渲染 ---------- */

let session = null;

function showScreen(html, extra) {
  $('#app').innerHTML = `<div class="screen screen-in ${extra || ''}">${html}</div>`;
  window.scrollTo(0, 0);
}

function sealHTML(char, theme, size) {
  return `<span class="seal seal-${theme}" style="--seal-size:${size || 48}px">${esc(char)}</span>`;
}

function renderHome() {
  const d = ensureDaily();
  const wt = wrongTotal();
  const plays = totalPlays();
  const streak = streakDays();
  const checked = isCheckedInToday();
  const now = new Date();

  const taskRows = BANKS.map(b => {
    const ok = !!d.done[b.id];
    return `
    <div class="task-row ${ok ? 'done' : ''}" data-bank="${b.id}">
      ${sealHTML(b.seal, b.theme, 34)}
      <div class="task-info">
        <b>${esc(b.name)}</b>
        <span>随机抽 ${b.perGame} 对 · 即时判分</span>
      </div>
      ${ok
        ? `<span class="task-check">✓</span>`
        : `<button class="btn btn-mini ${checked ? 'btn-ghost' : 'btn-primary'}">去练习</button>`}
    </div>`;
  }).join('');

  const dots = [];
  for (let i = 6; i >= 0; i--) {
    const ds = dateStr(-i);
    const hit = !!store.checkins[ds];
    const wd = WEEK_CN[new Date(ds.replace(/-/g, '/')).getDay()];
    dots.push(`<div class="dot-col"><i class="dot ${hit ? 'on' : ''}"></i><span>${i === 0 ? '今' : wd}</span></div>`);
  }

  const cards = BANKS.map(b => {
    const n = store.stats.playsByBank[b.id] || 0;
    const w = wrongCount(b.id);
    return `
    <div class="bank-card theme-${b.theme}" data-bank="${b.id}">
      <div class="bank-head">
        ${sealHTML(b.seal, b.theme)}
        <div class="bank-title">
          <div class="bank-name">${esc(b.name)}</div>
          <div class="bank-desc">${esc(b.desc)} · 题池 ${b.pool.length} 对</div>
        </div>
        <div class="bank-count">${n}<span>局</span></div>
      </div>
      <div class="bank-foot">
        <span>累计练习 ${n} 局 · 随机抽题</span>
        <span class="wrong-hint">${w ? `错题 ${w} 道` : '暂无错题'}</span>
      </div>
    </div>`;
  }).join('');

  showScreen(`
    <header class="home-hero">
      <div class="hero-side">温故而知新</div>
      <div class="hero-main">
        <div class="hero-seal">文</div>
        <div>
          <h1 class="hero-title">文言连连看</h1>
          <p class="hero-sub">左文右义 · 十分钟通关</p>
        </div>
      </div>
      <p class="hero-stat">累计 ${plays} 局 · 徽章 ${store.badges.length} / ${BADGES.length} 枚</p>
    </header>

    <div class="daily-card ${checked ? 'checked' : ''}">
      <div class="daily-head">
        <div class="daily-title">
          ${sealHTML('日', checked ? 'cinnabar' : 'ink', 34)}
          <div><b>今日任务</b><span>${now.getMonth() + 1} 月 ${now.getDate()} 日 · 周${WEEK_CN[now.getDay()]}</span></div>
        </div>
        ${checked
          ? `<span class="checkin-stamp">已打卡</span>`
          : `<span class="daily-pending">差 ${BANKS.filter(b => !d.done[b.id]).length} 项</span>`}
      </div>
      <div class="task-list">${taskRows}</div>
      <div class="daily-foot">
        <div class="dot-row">${dots.join('')}</div>
        <p class="daily-stat">${checked
          ? `已连续打卡 ${streak} 天 · 累计 ${totalCheckins()} 天`
          : `完成三项任务即打卡 · 已连续 ${streak} 天`}</p>
      </div>
    </div>

    <p class="section-label">题库 · 点击开始一局</p>
    <div class="bank-list">${cards}</div>

    <div class="home-entries">
      <button class="entry" id="btn-wrongbook">
        ${sealHTML('错', 'ink', 40)}
        <div><b>错题本</b><span>${wt ? `${wt} 道待消灭` : '空空如也'}</span></div>
        <i class="arrow">›</i>
      </button>
      <button class="entry" id="btn-badges">
        ${sealHTML('章', 'gold', 40)}
        <div><b>成就墙</b><span>${store.badges.length} / ${BADGES.length} 枚徽章</span></div>
        <i class="arrow">›</i>
      </button>
    </div>
    <p class="home-foot">进度与成就仅保存在本机浏览器 · 数据无联网</p>
  `);

  $$('.task-row[data-bank]').forEach(row => {
    row.addEventListener('click', e => {
      if (e.target.closest('button') || row.classList.contains('done')) {
        if (!e.target.closest('button')) return;
      }
      if (e.target.closest('button')) { startGame(row.dataset.bank); return; }
      if (!row.classList.contains('done')) startGame(row.dataset.bank);
    });
  });
  $$('.bank-card[data-bank]').forEach(c => c.addEventListener('click', () => startGame(c.dataset.bank)));
  $('#btn-wrongbook').addEventListener('click', renderWrongBook);
  $('#btn-badges').addEventListener('click', renderBadges);
}

/* ---------- 对局 ---------- */

function startGame(bankId) {
  const bank = bankById(bankId);
  const pairs = shuffle(bank.pool).slice(0, bank.perGame);
  beginPlay({
    mode: 'game', bankId,
    title: `${bank.name} · 随机一局`,
    pairs,
  });
}

function startRetry(bankId) {
  const bank = bankById(bankId);
  const wrongs = store.wrong[bankId] || [];
  if (!wrongs.length) { toast('错题本已清空', 'warn'); return; }
  const picked = shuffle(wrongs).slice(0, bank.perGame);
  beginPlay({
    mode: 'retry', bankId,
    title: `${bank.name} · 错题重练`,
    pairs: picked.map(w => Object.assign({ id: w.pairId }, w.pair)),
  });
}

function beginPlay(cfg) {
  const leftOrder = shuffle(cfg.pairs);
  const rightOrder = shuffle(cfg.pairs);
  session = {
    mode: cfg.mode,
    bankId: cfg.bankId,
    title: cfg.title,
    pairs: cfg.pairs,
    total: cfg.pairs.length,
    leftOrder, rightOrder,
    matched: new Set(),
    firstTryWrong: new Set(),
    selected: null,
    streak: 0,
    maxStreak: 0,
    startTime: Date.now(),
    timerId: null,
    finished: false,
  };

  const rows = leftOrder.map((p, i) => `
    <div class="row">
      <button class="card left" data-pair="${p.id}">
        ${p.head
          ? `<span class="head">${esc(p.head)}</span><span class="ctx">${esc(p.ctx)}</span>`
          : `<span class="ctx full">${esc(p.ctx)}</span>`}
      </button>
      <button class="card right" data-pair="${rightOrder[i].id}">${esc(rightOrder[i].right)}</button>
    </div>`).join('');

  const isTranslate = cfg.pairs.some(p => !p.head);
  showScreen(`
    <header class="page-head play-head">
      <button class="back" id="btn-quit">‹</button>
      <div class="play-title">${esc(session.title)}</div>
      <div class="hud-time" id="hud-time">00:00</div>
      <button class="btn btn-mini btn-ghost" id="btn-finish">收笔</button>
    </header>
    <div class="play-progress">
      <span id="pair-count">已配对 0 / ${session.total}</span>
      <div class="progress"><i id="pair-bar" style="width:0%"></i></div>
    </div>
    <p class="play-tip">点击左侧文言词条，再点击右侧释义配对</p>
    <div class="board ${isTranslate ? 'board-translate' : ''}" id="board">
      <svg class="link-svg" id="link-svg"></svg>
      ${rows}
    </div>
  `, isTranslate ? 'screen-wide' : '');

  session.timerId = setInterval(() => {
    const el = $('#hud-time');
    if (el) el.textContent = fmtTime(elapsedSec());
  }, 500);

  $('#btn-quit').addEventListener('click', () => {
    clearInterval(session.timerId);
    renderHome();
  });
  $('#btn-finish').addEventListener('click', () => finishGame(false));
  $('#board').addEventListener('click', onBoardClick);
}

function elapsedSec() { return Math.round((Date.now() - session.startTime) / 1000); }

function onBoardClick(e) {
  if (!session || session.finished) return;
  const card = e.target.closest('.card');
  if (!card || card.classList.contains('matched')) return;
  const pairId = card.dataset.pair;
  if (card.classList.contains('left')) {
    if (session.selected === pairId) {
      session.selected = null;
      card.classList.remove('selected');
    } else {
      const prev = $$('.card.left.selected');
      prev.forEach(c => c.classList.remove('selected'));
      session.selected = pairId;
      card.classList.add('selected');
    }
  } else if (card.classList.contains('right')) {
    if (!session.selected) { toast('请先点击左侧的文言词条', 'warn', 2000); return; }
    judge(session.selected, pairId);
  }
}

function findCard(side, pairId) { return $(`.card.${side}[data-pair="${pairId}"]`); }

function judge(leftId, rightId) {
  const pair = session.pairs.find(p => p.id === leftId);
  const leftEl = findCard('left', leftId);
  const rightEl = findCard('right', rightId);

  if (leftId === rightId) {
    session.matched.add(leftId);
    session.streak += 1;
    session.maxStreak = Math.max(session.maxStreak, session.streak);
    const removed = session.mode === 'retry' && !session.firstTryWrong.has(leftId);
    if (removed) {
      removeWrong(session.bankId, leftId);
      store.stats.wrongCleared += 1;
      saveStore();
    }

    drawLink(leftEl, rightEl);
    leftEl.classList.remove('selected');
    leftEl.classList.add('matched');
    rightEl.classList.add('matched');
    session.selected = null;

    const n = session.matched.size;
    $('#pair-count').textContent = `已配对 ${n} / ${session.total}`;
    $('#pair-bar').style.width = `${Math.round(n / session.total * 100)}%`;

    let msg = removed ? '✔ 配对成功 · 已移出错题本' : '✔ 配对成功';
    toast(`<b>${msg}</b><span>${esc(leftText(pair))} ＝ ${esc(pair.right)}</span><em>${esc(pair.note)}</em>`, 'ok', 4000);

    if (session.streak === 3 && unlockBadge('streak3')) {
      setTimeout(() => toast(`<b>三连告捷！</b><span>连续配对三题正确，解锁徽章「三连告捷」</span>`, 'gold', 3500), 4500);
    }
    if (session.streak === 5 && unlockBadge('streak5')) {
      setTimeout(() => toast(`<b>五连贯珠！</b><span>连续配对五题正确，解锁徽章「五连贯珠」</span>`, 'gold', 3500), 4500);
    }

    if (n === session.total) {
      session.finished = true;
      clearInterval(session.timerId);
      setTimeout(() => finishGame(true), 1100);
    }
  } else {
    session.streak = 0;
    const first = !session.firstTryWrong.has(leftId);
    if (first) session.firstTryWrong.add(leftId);
    [leftEl, rightEl].forEach(el => {
      el.classList.remove('shake');
      void el.offsetWidth;
      el.classList.add('shake');
    });
    toast(`<b>✘ 配对有误</b><span>「${esc(pair.head || pair.ctx)}」的正确释义是「${esc(pair.right)}」</span><em>${esc(pair.note)}</em>`, 'err', 4200);
  }
}

function drawLink(leftEl, rightEl) {
  const board = $('#board');
  const svg = $('#link-svg');
  if (!board || !svg) return;
  const b = board.getBoundingClientRect();
  const l = leftEl.getBoundingClientRect();
  const r = rightEl.getBoundingClientRect();
  svg.setAttribute('viewBox', `0 0 ${b.width} ${b.height}`);
  svg.setAttribute('width', b.width);
  svg.setAttribute('height', b.height);
  const x1 = l.right - b.left - 6;
  const y1 = l.top + l.height / 2 - b.top;
  const x2 = r.left - b.left + 6;
  const y2 = r.top + r.height / 2 - b.top;
  const dx = Math.max(28, (x2 - x1) * 0.42);
  const d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
  const ns = 'http://www.w3.org/2000/svg';
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', d);
  path.setAttribute('class', 'link-line');
  svg.appendChild(path);
  requestAnimationFrame(() => {
    const len = path.getTotalLength();
    path.style.strokeDasharray = len;
    path.style.strokeDashoffset = len;
    path.getBoundingClientRect();
    path.style.transition = 'stroke-dashoffset .35s ease-out';
    path.style.strokeDashoffset = '0';
  });
}

/* ---------- 结算 ---------- */

function finishGame(auto) {
  if (!session || session.settled) return;
  session.settled = true;
  session.finished = true;
  clearInterval(session.timerId);

  const wrongList = session.pairs.filter(p =>
    session.firstTryWrong.has(p.id) || !session.matched.has(p.id));
  const acc = session.total ? Math.round((session.total - wrongList.length) / session.total * 100) : 0;
  const time = elapsedSec();

  let taskJustDone = false;
  let checkinJustNow = false;

  if (session.mode === 'game') {
    store.stats.playsByBank[session.bankId] = (store.stats.playsByBank[session.bankId] || 0) + 1;
    wrongList.forEach(p => addWrong(session.bankId, p));
    const d = ensureDaily();
    if (!d.done[session.bankId]) {
      d.done[session.bankId] = true;
      taskJustDone = true;
    }
    if (dailyAllDone() && !isCheckedInToday()) {
      store.checkins[todayStr()] = true;
      checkinJustNow = true;
    }
  } else if (session.mode === 'retry') {
    store.stats.retries += 1;
  }
  store.stats.totalPairs += session.matched.size;
  saveStore();

  const newBadges = checkBadgesAfterGame(session.bankId, acc, time, auto);
  renderResult({ acc, time, wrongList, newBadges, auto, taskJustDone, checkinJustNow });
}

function renderResult(r) {
  const remainWrong = wrongCount(session.bankId);
  const d = ensureDaily();
  const checked = isCheckedInToday();
  const streak = streakDays();

  const stampText = r.acc === 100 ? '完璧' : (r.auto ? '完局' : '收笔');
  const stats = `
    <div class="stat">
      <b class="num cinnabar">${r.acc}<i>%</i></b>
      <span>正确率</span>
    </div>
    <div class="stat">
      <b class="num">${fmtTime(r.time)}</b>
      <span>用时</span>
    </div>
    <div class="stat">
      <b class="num">${r.wrongList.length}</b>
      <span>错题</span>
    </div>`;

  const taskLine = BANKS.map(b =>
    `<span class="titem ${d.done[b.id] ? 'on' : ''}">${b.name}${d.done[b.id] ? ' ✓' : ' ·'}</span>`).join('');

  const dailyHTML = `
    <div class="daily-result ${checked ? 'on' : ''}">
      ${checked
        ? `${sealHTML('卯', 'cinnabar', 40)}<div><b>今日已打卡</b><span>已连续打卡 ${streak} 天 · 累计 ${totalCheckins()} 天</span></div>`
        : `<div class="dr-plain"><b>今日任务</b><span>${taskLine}</span></div>`}
    </div>`;

  const wrongHTML = r.wrongList.length ? `
    <p class="section-label">本局错题 · 已记入错题本</p>
    <div class="wrong-list">
      ${r.wrongList.map(p => `
        <div class="wrong-item">
          <div class="wi-left">${p.head ? `<b>${esc(p.head)}</b>` : ''}<span>${esc(p.ctx)}</span></div>
          <div class="wi-arrow">→</div>
          <div class="wi-right">${esc(p.right)}</div>
          <div class="wi-note">${esc(p.note)}</div>
        </div>`).join('')}
    </div>` : '';

  const badgeHTML = r.newBadges.length ? `
    <p class="section-label">新解锁徽章</p>
    <div class="result-badges">
      ${r.newBadges.map(id => {
        const b = badgeById(id);
        return `<div class="badge-pop">${sealHTML(b.seal, 'cinnabar', 56)}<b>${esc(b.name)}</b><span>${esc(b.desc)}</span></div>`;
      }).join('')}
    </div>` : '';

  const buttons = [];
  buttons.push(`<button class="btn btn-primary" id="r-again">再来一局</button>`);
  if (remainWrong) buttons.push(`<button class="btn btn-gold" id="r-retry">错题重练（剩 ${remainWrong} 道）</button>`);
  buttons.push(`<button class="btn btn-ghost" id="r-home">返回首页</button>`);

  showScreen(`
    <div class="result-hero">
      <div class="stamp stamp-in">${esc(stampText)}</div>
      <p class="result-sub">${esc(session.title)}</p>
    </div>
    <div class="stat-row">${stats}</div>
    ${dailyHTML}
    ${badgeHTML}
    ${wrongHTML}
    <div class="result-actions">${buttons.join('')}</div>
  `);

  $('#r-again').addEventListener('click', () => startGame(session.bankId));
  const elRetry = $('#r-retry'); if (elRetry) elRetry.addEventListener('click', () => startRetry(session.bankId));
  $('#r-home').addEventListener('click', renderHome);

  if (r.checkinJustNow) {
    setTimeout(() => toast(`<b>打卡成功！</b><span>今日三项任务全部完成，已连续打卡 ${streakDays()} 天</span>`, 'gold', 4000), 300);
  }
  if (r.newBadges.length) {
    setTimeout(() => showBadgeModal(r.newBadges), 700);
  }
}

function showBadgeModal(ids) {
  const layer = $('#modal-layer');
  layer.innerHTML = `
    <div class="modal-mask" id="modal-mask">
      <div class="modal card-modal">
        <p class="modal-label">成就解锁</p>
        ${ids.map(id => {
          const b = badgeById(id);
          return `<div class="modal-badge">${sealHTML(b.seal, 'cinnabar', 72)}<b>${esc(b.name)}</b><span>${esc(b.desc)}</span></div>`;
        }).join('')}
        <button class="btn btn-primary" id="modal-close">收下徽章</button>
      </div>
    </div>`;
  const close = () => { layer.innerHTML = ''; };
  $('#modal-close').addEventListener('click', close);
  $('#modal-mask').addEventListener('click', e => { if (e.target.id === 'modal-mask') close(); });
}

/* ---------- 错题本 ---------- */

function renderWrongBook() {
  const groups = BANKS.map(b => {
    const list = store.wrong[b.id] || [];
    if (!list.length) return '';
    return `
    <div class="wb-group theme-${b.theme}">
      <div class="wb-head">
        ${sealHTML(b.seal, b.theme, 34)}
        <b>${esc(b.name)}</b>
        <span>${list.length} 道</span>
        <button class="btn btn-mini btn-gold" data-retry="${b.id}">重练</button>
      </div>
      ${list.map(w => `
        <div class="wrong-item">
          <div class="wi-left">${w.pair.head ? `<b>${esc(w.pair.head)}</b>` : ''}<span>${esc(w.pair.ctx)}</span></div>
          <div class="wi-arrow">→</div>
          <div class="wi-right">${esc(w.pair.right)}</div>
          <div class="wi-note">${esc(w.pair.note)}</div>
        </div>`).join('')}
    </div>`;
  }).join('');

  showScreen(`
    <header class="page-head">
      <button class="back" id="btn-back">‹</button>
      <div class="page-title">
        ${sealHTML('错', 'ink', 36)}
        <div><b>错题本</b><span>配对成功即自动移出</span></div>
      </div>
    </header>
    ${groups || `<div class="empty">
      <div class="empty-seal">空</div>
      <p>错题本空空如也</p>
      <p class="empty-sub">闯关配错的词条会自动收进这里</p>
    </div>`}
  `);

  $('#btn-back').addEventListener('click', renderHome);
  $$('[data-retry]').forEach(btn => btn.addEventListener('click', () => startRetry(btn.dataset.retry)));
}

/* ---------- 成就墙 ---------- */

function renderBadges() {
  const cards = BADGES.map(b => {
    const has = hasBadge(b.id);
    return `
    <div class="badge-card ${has ? 'on' : 'off'}">
      ${sealHTML(b.seal, has ? 'cinnabar' : 'ink', 56)}
      <b>${esc(b.name)}</b>
      <span>${esc(b.desc)}</span>
      <i>${has ? fmtDate(store.badgeDates[b.id]) : '未解锁'}</i>
    </div>`;
  }).join('');

  showScreen(`
    <header class="page-head">
      <button class="back" id="btn-back">‹</button>
      <div class="page-title">
        ${sealHTML('章', 'gold', 36)}
        <div><b>成就墙</b><span>${store.badges.length} / ${BADGES.length} 枚</span></div>
      </div>
    </header>
    <div class="badge-grid">${cards}</div>
  `);

  $('#btn-back').addEventListener('click', renderHome);
}

/* ---------- Toast ---------- */

let toastTimer = null;

function toast(html, type = 'ok', dur = 3500) {
  const layer = $('#toast-layer');
  layer.innerHTML = `<div class="toast ${type}">${html}</div>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { layer.innerHTML = ''; }, dur);
}

/* ---------- 启动 ---------- */

renderHome();