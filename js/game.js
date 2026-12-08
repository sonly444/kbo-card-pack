(() => {
  'use strict';

  // ---------- 기본 데이터 ----------
  const TEAMS = {
    LG: { n: 'LG', c: '#C30452', c2: '#1d1d1d' },
    HH: { n: '한화', c: '#FC4E00', c2: '#0e1a2b' },
    SK: { n: 'SSG', c: '#CE0E2D', c2: '#FFB81C' },
    SS: { n: '삼성', c: '#074CA1', c2: '#c0d4f0' },
    NC: { n: 'NC', c: '#315288', c2: '#AF917B' },
    KT: { n: 'KT', c: '#262626', c2: '#EC1C24' },
    LT: { n: '롯데', c: '#041E42', c2: '#D00F31' },
    HT: { n: 'KIA', c: '#EA0029', c2: '#0a1520' },
    OB: { n: '두산', c: '#131230', c2: '#ED1C24' },
    WO: { n: '키움', c: '#820024', c2: '#B07F4A' },
  };
  const GRADE = ['일반', '레어', '에픽', '레전드'];
  const GRADE_EN = ['COMMON', 'RARE', 'EPIC', 'LEGEND'];
  const DUP_COIN = [10, 25, 60, 200];
  const POS_EN = { '포수': 'C', '1루수': '1B', '2루수': '2B', '3루수': '3B', '유격수': 'SS', '좌익수': 'LF', '중견수': 'CF', '우익수': 'RF', '지명타자': 'DH', '선발투수': 'SP', '구원투수': 'RP', '마무리투수': 'CP' };
  const ABIL = { H: ['컨택', '파워', '선구', '스피드'], P: ['구위', '제구', '안정', '체력'] };
  const PACKS = {
    basic: { name: '기본팩', price: 100, w: [68, 24, 7, 1], last: [0, 85, 13, 2], bg: 'linear-gradient(160deg,#2f6bff,#173a9e)' },
    team: { name: '팀팩', price: 200, w: [64, 26, 8, 2], last: [0, 80, 16, 4] },
    star: { name: '스타팩', price: 500, w: [35, 38, 20, 7], last: [0, 0, 78, 22], bg: 'linear-gradient(160deg,#ffd65a,#ff8a2a 45%,#b03cff)' },
  };
  const START_COINS = 1500, DAILY_COINS = 500;

  const PLAYERS = window.KBO_PLAYERS || [];
  const byId = Object.fromEntries(PLAYERS.map(p => [p.id, p]));

  // ---------- 저장 ----------
  const KEY = 'kbo-cardpack-2026';
  let S = load();
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.owned) return Object.assign({ coins: 0, owned: {}, daily: '', packs: 0, sound: true }, s);
    } catch (e) { /* 저장값이 깨졌으면 새로 시작 */ }
    return { coins: START_COINS, owned: {}, daily: '', packs: 0, sound: true };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 저장 불가 환경 */ } }
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

  // ---------- 도우미 ----------
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = n => n.toLocaleString('ko-KR');
  let toastT;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
  }

  // ---------- 소리 (파일 없이 합성) ----------
  let ac;
  function tone(freq, dur, type = 'sine', vol = .15, delay = 0) {
    if (!S.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const t0 = ac.currentTime + delay;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + dur);
      o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + dur);
    } catch (e) { /* 오디오 미지원 */ }
  }
  function noise(dur = .35, vol = .2) {
    if (!S.sound) return;
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const b = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = 1200; g.gain.value = vol;
      s.buffer = b; s.connect(f).connect(g).connect(ac.destination); s.start();
    } catch (e) { /* 오디오 미지원 */ }
  }
  const SFX = {
    tear: () => noise(.4, .25),
    flip: g => {
      tone(520, .08, 'triangle', .12);
      if (g === 1) { tone(880, .25, 'sine', .12, .05); }
      if (g === 2) { [660, 880, 1100].forEach((f, i) => tone(f, .3, 'sine', .12, .05 + i * .08)); }
      if (g === 3) { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .5, 'square', .07, .05 + i * .1)); tone(1568, .9, 'sine', .12, .6); }
    },
    coin: () => { tone(988, .08, 'square', .06); tone(1319, .25, 'square', .06, .08); },
  };

  // ---------- 카드 그리기 ----------
  function jersey(p) {
    const t = TEAMS[p.t];
    const pos = POS_EN[p.pos] || '';
    return `<svg viewBox="0 0 120 110" aria-hidden="true">
      <path d="M38 6 L18 14 L2 40 L18 50 L26 40 L26 104 L94 104 L94 40 L102 50 L118 40 L102 14 L82 6 Q60 22 38 6 Z" fill="${t.c}" stroke="${t.c2}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M38 6 Q60 22 82 6" fill="none" stroke="#fff" stroke-width="3"/>
      <text x="60" y="52" text-anchor="middle" font-family="Black Han Sans, sans-serif" font-size="${t.n.length > 2 ? 17 : 20}" fill="#fff">${esc(t.n)}</text>
      <text x="60" y="90" text-anchor="middle" font-family="Black Han Sans, sans-serif" font-size="32" fill="${t.c2}" stroke="#fff" stroke-width="1">${pos}</text>
    </svg>`;
  }
  function keyStats(p) {
    const s = p.s;
    if (p.k === 'H') return [['타율', s.AVG], ['홈런', s.HR], ['타점', s.RBI], ['OPS', s.OPS]];
    const last = s.SV >= 5 ? ['세이브', s.SV] : s.HLD >= 5 ? ['홀드', s.HLD] : ['승', s.W];
    return [['ERA', s.ERA], ['삼진', s.SO], ['이닝', String(s.IP).split(' ')[0]], last];
  }
  function cardHTML(p, opt = {}) {
    const t = TEAMS[p.t];
    const ab = ABIL[p.k].map((n, i) => `<div>${n}<i><u class="${p.a[i] >= 85 ? 'hi' : ''}" style="width:${p.a[i]}%"></u></i><b>${p.a[i]}</b></div>`).join('');
    const st = keyStats(p).map(([k, v]) => `<div><b>${esc(v)}</b><span>${k}</span></div>`).join('');
    return `<div class="card g${p.g} ${opt.locked ? 'locked' : ''}" data-id="${p.id}" style="--tc:${t.c};--tc2:${t.c2}">
      ${opt.isNew ? '<span class="badge-new">NEW</span>' : ''}
      ${opt.count > 1 ? `<span class="badge-cnt">×${opt.count}</span>` : ''}
      <div class="card-in">
        <div class="c-top"><div class="ovr">${p.o}<small>OVR</small></div><div class="c-team">${esc(t.n)}</div></div>
        <div class="c-art"><span class="c-grade">${GRADE_EN[p.g]}</span>${jersey(p)}</div>
        <div class="c-name">${esc(p.n)}</div>
        <div class="c-pos">${esc(p.pos)}</div>
        ${opt.locked ? '<div class="c-lock">아직 없는 카드</div>' : `<div class="c-stats">${st}</div><div class="c-abil">${ab}</div>`}
      </div>
      ${opt.locked ? '<div class="lock-q">?</div>' : ''}
    </div>`;
  }

  // ---------- 상단/진행도 ----------
  function refreshTop(bump) {
    $('#coinVal').textContent = fmt(S.coins);
    if (bump) { const c = $('.coins'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); }
    $('#dailyBtn').hidden = S.daily === today();
    const own = Object.keys(S.owned).filter(id => byId[id]).length;
    const pct = PLAYERS.length ? own / PLAYERS.length * 100 : 0;
    ['', '2'].forEach(k => {
      $('#ownCount' + k).textContent = own;
      $('#totalCount' + k).textContent = PLAYERS.length;
      $('#ownBar' + k).style.width = pct + '%';
    });
    $('#soundBtn').textContent = S.sound ? '🔊' : '🔇';
  }

  // ---------- 상점 ----------
  let teamChoice = 'LG';
  function renderShop() {
    $('#teamPick').innerHTML = Object.entries(TEAMS).map(([k, t]) =>
      `<button data-team="${k}" style="--tc:${t.c}" class="${k === teamChoice ? 'active' : ''}">${t.n}</button>`).join('');
    const t = TEAMS[teamChoice];
    const art = $('#teamPackArt');
    art.style.setProperty('--tc', t.c); art.style.setProperty('--tc2', t.c2);
    $('#teamPackName').textContent = t.n + ' 팀팩';
  }
  $('#teamPick').addEventListener('click', e => {
    const b = e.target.closest('button[data-team]'); if (!b) return;
    teamChoice = b.dataset.team; renderShop(); tone(660, .06, 'triangle', .08);
  });
  $$('.pack-item .buy').forEach(b => b.addEventListener('click', () => {
    const type = b.closest('.pack-item').dataset.pack;
    buyPack(type, type === 'team' ? teamChoice : null);
  }));

  // ---------- 뽑기 ----------
  function pickGrade(w) {
    const sum = w.reduce((a, b) => a + b, 0);
    let r = Math.random() * sum;
    for (let g = 0; g < w.length; g++) { r -= w[g]; if (r < 0) return g; }
    return 0;
  }
  function draw(type, team) {
    const P = PACKS[type];
    const pool = PLAYERS.filter(p => !team || p.t === team);
    const out = [];
    for (let i = 0; i < 5; i++) {
      let g = pickGrade(i === 4 ? P.last : P.w);
      let cand;
      // 해당 등급이 없으면 한 단계씩 낮춘다 (팀팩에서 레전드가 없는 팀 등)
      while (g >= 0) {
        cand = pool.filter(p => p.g === g && !out.includes(p));
        if (cand.length) break;
        g--;
      }
      if (!cand || !cand.length) cand = pool.filter(p => !out.includes(p));
      out.push(cand[Math.floor(Math.random() * cand.length)]);
    }
    return out;
  }

  // ---------- 팩 오픈 ----------
  let opening = null;
  function buyPack(type, team) {
    const P = PACKS[type];
    if (S.coins < P.price) {
      toast(S.daily === today() ? '코인이 부족해요! 내일 보너스를 받으러 와요 🎁' : '코인이 부족해요! 위의 🎁 오늘의 보너스를 눌러봐요');
      return;
    }
    S.coins -= P.price;
    const cards = draw(type, team).sort((a, b) => a.g - b.g || a.o - b.o);
    let dupCoins = 0;
    const res = cards.map(p => {
      const isNew = !S.owned[p.id];
      S.owned[p.id] = (S.owned[p.id] || 0) + 1;
      if (!isNew) dupCoins += DUP_COIN[p.g];
      return { p, isNew };
    });
    S.coins += dupCoins;
    S.packs++;
    save();
    refreshTop(true);
    opening = { type, team, res, dupCoins, flipped: 0 };
    showOpening();
  }

  function showOpening() {
    const { type, team } = opening;
    const ov = $('#opening');
    const pb = $('#packBig');
    const bg = type === 'team' ? `linear-gradient(160deg, ${TEAMS[team].c}, ${TEAMS[team].c2})` : PACKS[type].bg;
    pb.style.setProperty('--pack-bg', bg);
    pb.querySelector('.pack-title').textContent = type === 'team' ? TEAMS[team].n : PACKS[type].name;
    pb.className = 'pack-big'; pb.hidden = false;
    $('#dealt').innerHTML = '';
    $('#openMsg').textContent = '';
    ['#flipAllBtn', '#againBtn', '#closeOpenBtn'].forEach(s => $(s).hidden = true);
    ov.hidden = false;
  }

  $('#packBig').addEventListener('click', () => {
    const pb = $('#packBig');
    if (pb.classList.contains('shake') || pb.classList.contains('torn')) return;
    pb.classList.add('shake');
    tone(300, .1, 'triangle', .1); tone(360, .1, 'triangle', .1, .15); tone(420, .1, 'triangle', .1, .3);
    setTimeout(() => {
      pb.classList.remove('shake'); pb.classList.add('torn'); SFX.tear();
      setTimeout(() => { pb.hidden = true; dealCards(); }, 750);
    }, 450);
  });

  function dealCards() {
    const box = $('#dealt');
    box.innerHTML = opening.res.map(({ p, isNew }, i) => `
      <div class="flip" data-i="${i}" style="animation-delay:${i * .12}s">
        <div class="flip-inner">
          <div class="face back"><div class="card-back ${p.g ? 'hint' + p.g : ''}"><div><span>⚾</span></div></div></div>
          <div class="face front">${cardHTML(p, { isNew })}</div>
        </div>
      </div>`).join('');
    $('#flipAllBtn').hidden = false;
    $('#openMsg').textContent = '카드를 눌러서 뒤집어 봐요!';
  }

  function flipCard(el) {
    if (el.classList.contains('flipped')) {
      const { p } = opening.res[+el.dataset.i];
      showDetail(p);
      return;
    }
    const { p } = opening.res[+el.dataset.i];
    el.classList.add('flipped');
    if (p.g === 3) el.classList.add('big3');
    SFX.flip(p.g);
    opening.flipped++;
    if (p.g === 3) celebrate(true);
    else if (p.g === 2) setTimeout(() => burst(el, 40, ['#b05cff', '#ff7ad9', '#ffffff']), 250);
    if (opening.flipped === opening.res.length) finishOpening();
  }
  $('#dealt').addEventListener('click', e => { const f = e.target.closest('.flip'); if (f) flipCard(f); });
  $('#flipAllBtn').addEventListener('click', () => {
    $$('#dealt .flip:not(.flipped)').forEach((el, i) => setTimeout(() => flipCard(el), i * 260));
  });

  function finishOpening() {
    $('#flipAllBtn').hidden = true;
    const news = opening.res.filter(r => r.isNew).length;
    let msg = news ? `새 카드 ${news}장 획득!` : '이번엔 모두 갖고 있던 카드예요.';
    if (opening.dupCoins) msg += `  중복 카드 → 🪙 +${opening.dupCoins}`;
    setTimeout(() => {
      $('#openMsg').textContent = msg;
      if (opening.dupCoins) SFX.coin();
      $('#againBtn').hidden = false;
      $('#againBtn').textContent = `한 팩 더! (🪙 ${PACKS[opening.type].price})`;
      $('#closeOpenBtn').hidden = false;
    }, 500);
  }
  $('#againBtn').addEventListener('click', () => buyPack(opening.type, opening.team));
  $('#closeOpenBtn').addEventListener('click', () => {
    $('#opening').hidden = true;
    if ($('#dex').classList.contains('active')) renderDex();
  });

  // ---------- 축하 효과 ----------
  const fx = $('#fx'), ctx = fx.getContext('2d');
  let parts = [], raf = 0;
  function resizeFx() { fx.width = innerWidth * devicePixelRatio; fx.height = innerHeight * devicePixelRatio; }
  addEventListener('resize', resizeFx); resizeFx();
  function addParts(x, y, n, colors, spread = 9) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = Math.random() * spread + 2;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 4, life: 90 + Math.random() * 50, c: colors[i % colors.length], s: 4 + Math.random() * 6, r: Math.random() * 6 });
    }
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function tick() {
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    parts = parts.filter(p => p.life > 0);
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.vy += .22; p.vx *= .985; p.life--; p.r += .15;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.globalAlpha = Math.min(1, p.life / 40);
      ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore();
    }
    raf = parts.length ? requestAnimationFrame(tick) : 0;
    if (!raf) ctx.clearRect(0, 0, innerWidth, innerHeight);
  }
  function burst(el, n, colors) {
    const r = el.getBoundingClientRect();
    addParts(r.left + r.width / 2, r.top + r.height / 2, n, colors, 7);
  }
  function celebrate() {
    const ov = $('#opening');
    ov.classList.remove('flash'); void ov.offsetWidth; ov.classList.add('flash');
    const b = $('#legendBanner'); b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    const gold = ['#ffd84a', '#ffb21f', '#fff6c9', '#ff7ad9', '#3dd6ff'];
    addParts(innerWidth * .2, innerHeight * .6, 90, gold, 12);
    addParts(innerWidth * .8, innerHeight * .6, 90, gold, 12);
    setTimeout(() => addParts(innerWidth / 2, innerHeight * .35, 120, gold, 13), 400);
  }

  // ---------- 상세 ----------
  function showDetail(p) {
    const cnt = S.owned[p.id] || 0;
    $('#detailCard').innerHTML = cardHTML(p, { locked: !cnt });
    const s = p.s;
    const rows = !cnt ? [] : p.k === 'H'
      ? [['경기', s.G], ['타율', s.AVG], ['안타', s.H], ['홈런', s.HR], ['타점', s.RBI], ['도루', s.SB], ['OPS', s.OPS]]
      : [['경기', s.G], ['승 / 패', `${s.W} / ${s.L}`], ['세이브', s.SV], ['홀드', s.HLD], ['평균자책점', s.ERA], ['이닝', s.IP], ['탈삼진', s.SO], ['WHIP', s.WHIP]];
    $('#detailInfo').innerHTML = `
      <h3>${esc(cnt ? p.n : '???')}</h3>
      <div class="sub">${esc(TEAMS[p.t].n)} · ${esc(p.pos)} · <b class="c-g${p.g}">${GRADE[p.g]}</b>${cnt ? ` · ${cnt}장 보유` : ''}</div>
      ${cnt ? `<table>${rows.map(([k, v]) => `<tr><td>${k}</td><td>${esc(v)}</td></tr>`).join('')}</table>
        <p class="muted">2026 KBO 정규시즌 기록</p>` : '<p class="muted">아직 이 카드가 없어요. 팩을 열어서 모아봐요!</p>'}`;
    $('#detail').hidden = false;
  }
  $('#detailClose').addEventListener('click', () => $('#detail').hidden = true);
  $('#detail').addEventListener('click', e => { if (e.target.id === 'detail') $('#detail').hidden = true; });

  // ---------- 도감 ----------
  const F = { team: 'all', grade: 'all', kind: 'all', owned: false, sort: 'ovr' };
  function renderTeamFilter() {
    const cnt = t => PLAYERS.filter(p => p.t === t && S.owned[p.id]).length + '/' + PLAYERS.filter(p => p.t === t).length;
    $('#teamFilter').innerHTML = `<button class="chip-btn ${F.team === 'all' ? 'active' : ''}" data-team="all">전체 팀</button>` +
      Object.entries(TEAMS).map(([k, t]) => `<button class="chip-btn team ${F.team === k ? 'active' : ''}" data-team="${k}" style="--tc:${t.c}">${t.n}<small>${cnt(k)}</small></button>`).join('');
  }
  function renderDex() {
    renderTeamFilter();
    const teamOrder = Object.keys(TEAMS);
    let list = PLAYERS.filter(p =>
      (F.team === 'all' || p.t === F.team) &&
      (F.grade === 'all' || p.g === +F.grade) &&
      (F.kind === 'all' || p.k === F.kind) &&
      (!F.owned || S.owned[p.id]));
    const sorters = {
      ovr: (a, b) => b.o - a.o || b.g - a.g,
      team: (a, b) => teamOrder.indexOf(a.t) - teamOrder.indexOf(b.t) || b.o - a.o,
      name: (a, b) => a.n.localeCompare(b.n, 'ko'),
    };
    list.sort(sorters[F.sort]);
    $('#dexGrid').innerHTML = list.length
      ? list.map(p => cardHTML(p, { locked: !S.owned[p.id], count: S.owned[p.id] })).join('')
      : '<div class="empty">조건에 맞는 카드가 없어요.</div>';
  }
  $('#teamFilter').addEventListener('click', e => { const b = e.target.closest('[data-team]'); if (b) { F.team = b.dataset.team; renderDex(); } });
  $$('[data-grade]').forEach(b => b.addEventListener('click', () => {
    F.grade = b.dataset.grade; $$('[data-grade]').forEach(x => x.classList.toggle('active', x === b)); renderDex();
  }));
  $$('[data-kind]').forEach(b => b.addEventListener('click', () => {
    F.kind = b.dataset.kind; $$('[data-kind]').forEach(x => x.classList.toggle('active', x === b)); renderDex();
  }));
  $('#ownedOnly').addEventListener('change', e => { F.owned = e.target.checked; renderDex(); });
  $('#sortSel').addEventListener('change', e => { F.sort = e.target.value; renderDex(); });
  $('#dexGrid').addEventListener('click', e => { const c = e.target.closest('.card'); if (c) showDetail(byId[c.dataset.id]); });

  // ---------- 탭 / 기타 ----------
  $$('.tab').forEach(b => b.addEventListener('click', () => {
    const v = b.dataset.view;
    if (v === 'more') {
      const own = Object.keys(S.owned).filter(id => byId[id]).length;
      const total = Object.values(S.owned).reduce((a, b) => a + b, 0);
      $('#statsText').innerHTML = `연 팩: <b>${S.packs}</b>개 · 모은 카드: <b>${total}</b>장 · 도감: <b>${own}/${PLAYERS.length}</b>`;
      $('#more').hidden = false;
      return;
    }
    $$('.tab').forEach(x => x.classList.toggle('active', x === b));
    $$('.view').forEach(x => x.classList.toggle('active', x.id === v));
    if (v === 'dex') renderDex();
    scrollTo(0, 0);
  }));
  $('#moreClose').addEventListener('click', () => $('#more').hidden = true);
  $('#resetBtn').addEventListener('click', () => {
    if (!confirm('모은 카드와 코인이 모두 사라져요. 정말 처음부터 할까요?')) return;
    S = { coins: START_COINS, owned: {}, daily: '', packs: 0, sound: S.sound };
    save(); refreshTop(); $('#more').hidden = true; toast('새로 시작! 🪙 ' + START_COINS + ' 코인을 받았어요');
  });
  $('#soundBtn').addEventListener('click', () => { S.sound = !S.sound; save(); refreshTop(); tone(660, .08); });
  $('#dailyBtn').addEventListener('click', () => {
    if (S.daily === today()) return;
    S.daily = today(); S.coins += DAILY_COINS; save(); refreshTop(true); SFX.coin();
    toast(`오늘의 보너스 🪙 +${DAILY_COINS}!`);
  });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!$('#detail').hidden) $('#detail').hidden = true;
    else if (!$('#more').hidden) $('#more').hidden = true;
  });

  // ---------- 시작 ----------
  if (!localStorage.getItem(KEY)) { save(); setTimeout(() => toast(`환영해요! 🪙 ${START_COINS} 코인으로 팩을 열어봐요`), 400); }
  renderShop();
  refreshTop();
})();
