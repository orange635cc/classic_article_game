/* 文言连连看 · 主逻辑（纯前端，本地 localStorage） */

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

const STORE_KEY = 'wenyan_llk_v1';

function defaultStore() {
  return { progress: {}, wrong: {}, badges: [], badgeDates: {} };
}

function loadStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return defaultStore();
    const s = JSON.parse(raw);
    return Object.assign(defaultStore(), s);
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

function leftText(p) { return p.head ? `${p.head}（${p.ctx}）` : p.ctx; }

function countDone(bankId) {
  const bank = bankById(bankId);
  return bank.levels.filter(lv => store.progress[lv.id] && store.progress[lv.id].done).length;
}

function countAllDone() { return BANKS.reduce((n, b) => n + countDone(b.id), 0); }

function wrongCount(bankId) { return (store.wrong[bankId] || []).length; }
function wrongTotal() { return Object.keys(store.wrong).reduce((n, k) => n + store.wrong[k].length, 0); }

/* ---------- 徽章 ---------- */

function hasBadge(id) { return store.badges.includes(id); }

function unlockBadge(id) {
  if (hasBadge(id)) return false;
  store.badges.push(id);
  store.badgeDates[id] = Date.now();
  saveStore();
  return true;
}

function checkBadgesAfterLevel(bankId, acc) {
  const news = [];
  if (!hasBadge('first') && Object.values(store.progress).some(p => p.done)) news.push('first');
  if (!hasBadge('perfect') && acc === 100) news.push('perfect');
  if (!hasBadge('streak3') && session.maxStreak >= 3) news.push('streak3');
  if (!hasBadge('bank') && countDone(bankId) === bankById(bankId).levels.length) news.push('bank');
  if (!hasBadge('all') && countAllDone() === BANKS.reduce((n, b) => n + b.levels.length, 0)) news.push('all');
  news.forEach(id => {
    store.badges.push(id);
    store.badgeDates[id] = Date.now();
  });
  if (news.length) saveStore();
  return news;
}

function badgeById(id) { return BADGES.find(b => b.id === id); }

/* ---------- 错题本 ---------- */

function addWrong(bankId, pair, levelId) {
  if (!store.wrong[bankId]) store.wrong[bankId] = [];
  if (!store.wrong[bankId].some(w => w.pairId === pair.id)) {
    store.wrong[bankId].push({
      pairId: pair.id,
      levelId,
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
  const totalLevels = BANKS.reduce((n, b) => n + b.levels.length, 0);
  const done = countAllDone();
  const wt = wrongTotal();
  const cards = BANKS.map(b => {
    const bd = countDone(b.id);
    const pct = Math.round(bd / b.levels.length * 100);
    const w = wrongCount(b.id);
    return `
    <div class="bank-card theme-${b.theme}" data-bank="${b.id}">
      <div class="bank-head">
        ${sealHTML(b.seal, b.theme)}
        <div class="bank-title">
          <div class="bank-name">${esc(b.name)}</div>
          <div class="bank-desc">${esc(b.desc)}</div>
        </div>
        <div class="bank-count">${bd}<span>/${b.levels.length}关</span></div>
      </div>
      <div class="progress"><i style="width:${pct}%"></i></div>
      <div class="bank-foot">
        <span>${bd === b.levels.length ? '已通关' : (bd === 0 ? '未开始' : '进行中')}</span>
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
      <p class="hero-stat">已通 ${done} / ${totalLevels} 关 · 徽章 ${store.badges.length} / ${BADGES.length} 枚</p>
    </header>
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

  $$('.bank-card').forEach(c => c.addEventListener('click', () => renderLevels(c.dataset.bank)));
  $('#btn-wrongbook').addEventListener('click', renderWrongBook);
  $('#btn-badges').addEventListener('click', renderBadges);
}

function renderLevels(bankId) {
  const bank = bankById(bankId);
  const rows = bank.levels.map(lv => {
    const p = store.progress[lv.id];
    const done = p && p.done;
    const acc = done ? `最佳正确率 ${p.bestAcc}%` : '尚未开始';
    const time = done && isFinite(p.bestTime) ? ` · 最快 ${fmtTime(p.bestTime)}` : '';
    return `
    <div class="level-card ${done ? 'done' : ''}" data-level="${lv.id}">
      <div class="level-mark">${done ? '✓' : lv.name.replace('第 ', '').replace(' 关', '')}</div>
      <div class="level-info">
        <b>${esc(lv.name)}</b>
        <span>${acc}${time}</span>
      </div>
      <button class="btn btn-mini ${done ? 'btn-ghost' : 'btn-primary'}">${done ? '再练' : '进入'}</button>
    </div>`;
  }).join('');

  const w = wrongCount(bankId);
  showScreen(`
    <header class="page-head">
      <button class="back" id="btn-back">‹</button>
      <div class="page-title">
        ${sealHTML(bank.seal, bank.theme, 36)}
        <div><b>${esc(bank.name)}</b><span>${esc(bank.desc)}</span></div>
      </div>
    </header>
    <p class="section-label">关卡</p>
    <div class="level-list">${rows}</div>
    ${w ? `
    <p class="section-label">错题</p>
    <div class="level-card retry">
      <div class="level-mark">错</div>
      <div class="level-info"><b>错题重练</b><span>本题库错题 ${w} 道，逐对消灭</span></div>
      <button class="btn btn-mini btn-gold" id="btn-retry">重练</button>
    </div>` : ''}
  `);

  $('#btn-back').addEventListener('click', renderHome);
  $$('.level-card[data-level]').forEach(c => {
    c.addEventListener('click', e => {
      if (e.target.closest('button')) return;
      startLevel(bankId, c.dataset.level);
    });
  });
  $$('.level-card[data-level] .btn').forEach(b => {
    b.addEventListener('click', () => startLevel(bankId, b.closest('.level-card').dataset.level));
  });
  const retryBtn = $('#btn-retry');
  if (retryBtn) retryBtn.addEventListener('click', () => startRetry(bankId));
}

/* ---------- 对局 ---------- */

function startLevel(bankId, levelId) {
  const bank = bankById(bankId);
  const level = bank.levels.find(lv => lv.id === levelId);
  beginPlay({
    mode: 'level', bankId, levelId,
    title: `${bank.name} · ${level.name}`,
    pairs: level.pairs.map(p => Object.assign({}, p)),
  });
}

function startRetry(bankId) {
  const bank = bankById(bankId);
  const wrongs = store.wrong[bankId] || [];
  if (!wrongs.length) { toast('错题本已清空', 'warn'); return; }
  const picked = shuffle(wrongs).slice(0, 6);
  beginPlay({
    mode: 'retry', bankId, levelId: null,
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
    levelId: cfg.levelId,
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
    <p class="play-tip">点击左侧文言原句，再点击右侧对应译文配对</p>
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
    renderLevels(session.bankId);
  });
  $('#btn-finish').addEventListener('click', () => finishLevel(false));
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
    if (removed) removeWrong(session.bankId, leftId);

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

    if (n === session.total) {
      session.finished = true;
      clearInterval(session.timerId);
      setTimeout(() => finishLevel(true), 1100);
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
    toast(`<b>✘ 配对有误${first ? '' : ''}</b><span>「${esc(pair.head || pair.ctx)}」的正确释义是「${esc(pair.right)}」</span><em>${esc(pair.note)}</em>`, 'err', 4200);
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

function finishLevel(auto) {
  if (!session || session.settled) return;
  session.settled = true;
  session.finished = true;
  clearInterval(session.timerId);

  const wrongList = session.pairs.filter(p =>
    session.firstTryWrong.has(p.id) || !session.matched.has(p.id));
  const acc = session.total ? Math.round((session.total - wrongList.length) / session.total * 100) : 0;
  const time = elapsedSec();

  if (session.mode === 'level') {
    wrongList.forEach(p => addWrong(session.bankId, p, session.levelId));
    const prog = store.progress[session.levelId] || (store.progress[session.levelId] = {});
    prog.done = true;
    prog.plays = (prog.plays || 0) + 1;
    prog.bestAcc = Math.max(prog.bestAcc || 0, acc);
    prog.bestTime = Math.min(isFinite(prog.bestTime) ? prog.bestTime : Infinity, time);
    saveStore();
  }

  const newBadges = session.mode === 'level' ? checkBadgesAfterLevel(session.bankId, acc) : [];
  renderResult({ acc, time, wrongList, newBadges, auto });
}

function renderResult(r) {
  const bank = bankById(session.bankId);
  const levelIdx = bank.levels.findIndex(lv => lv.id === session.levelId);
  const nextLevel = levelIdx >= 0 ? bank.levels[levelIdx + 1] : null;
  const remainWrong = wrongCount(session.bankId);

  const stampText = r.acc === 100 ? '完璧' : (r.auto ? '通关' : '收笔');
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
  if (remainWrong) buttons.push(`<button class="btn btn-primary" id="r-retry">错题重练（剩 ${remainWrong} 道）</button>`);
  if (nextLevel) buttons.push(`<button class="btn btn-primary" id="r-next">下一关 · ${esc(nextLevel.name)}</button>`);
  if (remainWrong || nextLevel) {
    buttons.push(`<button class="btn btn-ghost" id="r-bank2">返回题库</button>`);
  } else {
    buttons.push(`<button class="btn btn-primary" id="r-bank2">返回题库</button>`);
  }
  buttons.push(`<button class="btn btn-ghost" id="r-home">返回首页</button>`);

  showScreen(`
    <div class="result-hero">
      <div class="stamp stamp-in">${esc(stampText)}</div>
      <p class="result-sub">${esc(session.title)}</p>
    </div>
    <div class="stat-row">${stats}</div>
    ${badgeHTML}
    ${wrongHTML}
    <div class="result-actions">${buttons.join('')}</div>
  `);

  const doRetry = () => startRetry(session.bankId);
  const elRetry = $('#r-retry'); if (elRetry) elRetry.addEventListener('click', doRetry);
  const elNext = $('#r-next'); if (elNext) elNext.addEventListener('click', () => startLevel(session.bankId, nextLevel.id));

  const elBank2 = $('#r-bank2'); if (elBank2) elBank2.addEventListener('click', () => renderLevels(session.bankId));
  $('#r-home').addEventListener('click', renderHome);

  if (r.newBadges.length) {
    setTimeout(() => showBadgeModal(r.newBadges), 600);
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