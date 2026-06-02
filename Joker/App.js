/* ============================================================
   ჯოკერი — ქულების ჩამწერი
   app.js — საერთო ლოგიკა setup.html-ისა და game.html-ისთვის
   ============================================================ */

/* ============================================================
   CONSTANTS
   ============================================================ */
const STORAGE_KEY = 'joker:state';

const MULTIPLIER_NAMES = {
  1: 'გაორმაგების არჩევანი',
  2: 'გაორმაგება',
  3: 'გასამმაგება',
  4: 'გაოთხმაგება',
  5: 'გახუთმაგება',
  6: 'გაექვსმაგება',
  7: 'გამეშვიდება',
  8: 'გამერვება',
  9: 'გამეცხრება'
};

/* ============================================================
   STATE
   ============================================================ */
const STATE = {
  setup: null,
  game: null,
};

/* ============================================================
   STORAGE
   ============================================================ */
function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      setup: STATE.setup,
      game: STATE.game,
    }));
  } catch (e) {
    console.error('საცავში შენახვა ვერ მოხერხდა:', e);
  }
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    STATE.setup = parsed.setup || null;
    STATE.game = parsed.game || null;
    return true;
  } catch (e) {
    return false;
  }
}

function clearState() {
  localStorage.removeItem(STORAGE_KEY);
  STATE.setup = null;
  STATE.game = null;
}

/* ============================================================
   PAGE DISPATCH
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  loadState();
  if (document.getElementById('setup-screen')) {
    initSetupPage();
  } else if (document.getElementById('game-screen')) {
    initGamePage();
  }
});

/* ============================================================
   SETUP PAGE
   ============================================================ */
function initSetupPage() {
  // Fresh setup state on each setup page visit
  STATE.setup = {
    players: ['', '', '', ''],
    mode: 'individual',
    type: 'classic',
    lastErase: false,
    multiplierEnabled: false,
    khishti: 200,
  };
  STATE.game = null;

  setupToggleGroup('mode-group', 'mode', false);
  setupToggleGroup('type-group', 'type', false);
  setupToggleGroup('khishti-group', 'khishti', true);
  updateKhishtiVisibility();

  ['p1', 'p2', 'p3', 'p4'].forEach((id, i) => {
    document.getElementById(id).addEventListener('input', e => {
      STATE.setup.players[i] = e.target.value.trim();
    });
  });

  document.getElementById('last-erase').addEventListener('change', e => {
    STATE.setup.lastErase = e.target.checked;
  });

  document.getElementById('multiplier-enabled').addEventListener('change', e => {
    STATE.setup.multiplierEnabled = e.target.checked;
  });

  document.getElementById('start-btn').addEventListener('click', () => {
    const names = STATE.setup.players;
    if (names.some(n => !n)) {
      alert('გთხოვ, შეავსე ოთხივე მოთამაშის სახელი');
      return;
    }
    initializeGame();
    saveState();
    window.location.href = 'game.html';
  });
}

function setupToggleGroup(groupId, key, isNumber) {
  const group = document.getElementById(groupId);
  group.querySelectorAll('.toggle-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      group.querySelectorAll('.toggle-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      let val = btn.dataset.value;
      if (isNumber && val !== 'mixed') val = parseInt(val, 10);
      STATE.setup[key] = val;
      updateKhishtiVisibility();
    });
  });
}

function updateKhishtiVisibility() {
  const mixedBtn = document.getElementById('khishti-mixed');
  if (!mixedBtn) return;
  if (STATE.setup.type === 'nines') {
    mixedBtn.style.display = 'none';
    if (STATE.setup.khishti === 'mixed') {
      document.querySelectorAll('#khishti-group .toggle-btn').forEach(b => b.classList.remove('active'));
      document.querySelector('#khishti-group .toggle-btn[data-value="200"]').classList.add('active');
      STATE.setup.khishti = 200;
    }
  } else {
    mixedBtn.style.display = '';
  }
}

/* ============================================================
   GAME PAGE
   ============================================================ */
function initGamePage() {
  if (!STATE.setup) {
    window.location.href = 'setup.html';
    return;
  }
  if (!STATE.game) {
    initializeGame();
    saveState();
  }

  document.getElementById('reset-btn').addEventListener('click', () => {
    if (confirm('ნამდვილად გინდა თამაშის გადატვირთვა?')) {
      clearState();
      window.location.href = 'setup.html';
    }
  });

  render();
}

/* ============================================================
   GAME INITIALIZATION
   ============================================================ */
function initializeGame() {
  const s = STATE.setup;

  const dealCounts = s.type === 'classic'
    ? [[1,2,3,4,5,6,7,8], [9,9,9,9], [8,7,6,5,4,3,2,1], [9,9,9,9]]
    : [[9,9,9,9], [9,9,9,9], [9,9,9,9], [9,9,9,9]];

  const pulkas = dealCounts.map((counts, pIdx) => ({
    deals: counts.map((cards) => ({
      cards: cards,
      multiplier: 1,
      declarations: [null, null, null, null],
      taken: [null, null, null, null],
      rawScores: [0, 0, 0, 0],
      finalScores: [0, 0, 0, 0],
      erased: [false, false, false, false],
      premiumBonusAdded: [0, 0, 0, 0],
      done: false,
    })),
    khishti: getKhishtiForPulka(s.khishti, pIdx),
    finalized: false,
    premiumPlayers: [],
  }));

  STATE.game = {
    pulkas: pulkas,
    currentPulka: 0,
    currentDeal: 0,
    stage: 'declare',
    declarationDraft: [null, null, null, null],
    takeDraft: [null, null, null, null],
    editing: null,
  };
}

function getKhishtiForPulka(khishti, pulkaIdx) {
  if (khishti === 'mixed') {
    return (pulkaIdx === 0 || pulkaIdx === 2) ? 200 : 500;
  }
  return khishti;
}

/* ============================================================
   DEALER ROTATION
   ============================================================ */
function getGlobalDealIndex(pulkaIdx, dealIdx) {
  let n = 0;
  for (let i = 0; i < pulkaIdx; i++) {
    n += STATE.game.pulkas[i].deals.length;
  }
  return n + dealIdx;
}

function getDealer(pulkaIdx, dealIdx) {
  const g = getGlobalDealIndex(pulkaIdx, dealIdx);
  return (3 + g) % 4;
}

/* ============================================================
   SCORING
   ============================================================ */
function calcScore(declared, taken, cards, khishti, multiplier) {
  multiplier = multiplier || 1;
  const is9 = (cards === 9);
  const dec = (declared === 'pass') ? 0 : declared;

  let base;
  if (dec === 0) {
    if (taken === 0) {
      base = is9 ? 50 : 0;
    } else {
      base = taken * 10;
    }
  } else {
    if (taken === 0) {
      base = -khishti;
    } else if (taken === dec) {
      if (is9) {
        const table = {1:100, 2:150, 3:200, 4:250, 5:300, 6:350, 7:400, 8:450, 9:900};
        base = table[dec];
      } else {
        base = dec * 100;
      }
    } else {
      base = taken * 10;
    }
  }
  return base * multiplier;
}

/* ============================================================
   PREMIUM LOGIC
   ============================================================ */
function finalizePulka(pulka) {
  pulka.deals.forEach(d => {
    d.finalScores = [...d.rawScores];
    d.premiumBonusAdded = [0, 0, 0, 0];
    d.erased = [false, false, false, false];
  });

  const premium = [];
  for (let p = 0; p < 4; p++) {
    const all = pulka.deals.every(d => {
      const dec = (d.declarations[p] === 'pass') ? 0 : d.declarations[p];
      return dec === d.taken[p];
    });
    if (all) premium.push(p);
  }
  pulka.premiumPlayers = premium;

  if (premium.length === 0) {
    pulka.finalized = true;
    return;
  }

  const lastIdx = pulka.deals.length - 1;
  const lastDeal = pulka.deals[lastIdx];
  for (const p of premium) {
    let highest = -Infinity;
    for (let i = 0; i < lastIdx; i++) {
      const s = pulka.deals[i].rawScores[p];
      if (s > highest) highest = s;
    }
    if (highest > -Infinity) {
      lastDeal.finalScores[p] = lastDeal.rawScores[p] + highest;
      lastDeal.premiumBonusAdded[p] = highest;
    }
  }

  const mode = STATE.setup.mode;
  const lastErase = STATE.setup.lastErase;
  let toEraseFor = [];

  if (mode === 'individual') {
    toEraseFor = [0,1,2,3].filter(p => !premium.includes(p));
  } else {
    const pair1 = [0, 2];
    const pair2 = [1, 3];
    const pair1Premium = premium.some(p => pair1.includes(p));
    const pair2Premium = premium.some(p => pair2.includes(p));

    if (pair1Premium && pair2Premium) {
      toEraseFor = [];
    } else if (pair1Premium) {
      toEraseFor = pair2;
    } else {
      toEraseFor = pair1;
    }
  }

  for (const p of toEraseFor) {
    eraseHighestForPlayer(pulka, p, lastErase);
  }

  pulka.finalized = true;
}

function eraseHighestForPlayer(pulka, playerIdx, lastEraseAllowed) {
  const lastIdx = pulka.deals.length - 1;
  let highest = -Infinity;
  let highestDealIdx = -1;

  for (let i = 0; i < pulka.deals.length; i++) {
    if (!lastEraseAllowed && i === lastIdx) continue;
    const d = pulka.deals[i];
    const score = d.finalScores[playerIdx];
    const dec = d.declarations[playerIdx];
    // Skip successful pass (declared='pass' AND taken=0)
    if (dec === 'pass' && d.taken[playerIdx] === 0) continue;
    if (score > highest) {
      highest = score;
      highestDealIdx = i;
    }
  }

  if (highestDealIdx >= 0) {
    pulka.deals[highestDealIdx].erased[playerIdx] = true;
    pulka.deals[highestDealIdx].finalScores[playerIdx] = 0;
  }
}

/* ============================================================
   RENDERING
   ============================================================ */
function render() {
  renderHeader();
  renderPulkas();
  renderInputPanel();
}

function renderHeader() {
  const g = STATE.game;
  const statusEl = document.getElementById('game-status');
  if (isGameOver()) {
    statusEl.innerHTML = `<strong>თამაში დასრულდა</strong>`;
    renderGameOver();
  } else {
    const pulka = g.pulkas[g.currentPulka];
    const deal = pulka.deals[g.currentDeal];
    const dealer = STATE.setup.players[getDealer(g.currentPulka, g.currentDeal)];
    statusEl.innerHTML = `პულკა <strong>${g.currentPulka + 1}</strong> / 4 &nbsp;·&nbsp;
      დარიგება <strong>${deal.cards}</strong> &nbsp;·&nbsp;
      დილერი: <strong>${escapeHtml(dealer)}</strong>`;
    document.getElementById('game-over-banner').style.display = 'none';
  }
}

function renderGameOver() {
  const banner = document.getElementById('game-over-banner');
  banner.style.display = '';
  banner.className = 'game-over';

  const totals = computeFinalTotals();
  const mode = STATE.setup.mode;
  const names = STATE.setup.players;

  let winnerHtml = '';
  if (mode === 'individual') {
    const sorted = [0,1,2,3].map(i => ({i, score: totals.individual[i]}))
      .sort((a, b) => b.score - a.score);
    const winner = sorted[0];
    winnerHtml = `<div class="winners">გამარჯვებული: ${escapeHtml(names[winner.i])} (${winner.score})</div>`;
  } else {
    const p1Total = totals.individual[0] + totals.individual[2];
    const p2Total = totals.individual[1] + totals.individual[3];
    const winner = p1Total >= p2Total
      ? `${escapeHtml(names[0])} + ${escapeHtml(names[2])} (${p1Total})`
      : `${escapeHtml(names[1])} + ${escapeHtml(names[3])} (${p2Total})`;
    winnerHtml = `<div class="winners">გამარჯვებული წყვილი: ${winner}</div>`;
  }

  banner.innerHTML = `<h2>თამაში დასრულდა</h2>${winnerHtml}`;
}

function computeFinalTotals() {
  const totals = [0, 0, 0, 0];
  STATE.game.pulkas.forEach(pulka => {
    pulka.deals.forEach(d => {
      for (let p = 0; p < 4; p++) {
        totals[p] += d.finalScores[p];
      }
    });
  });
  return { individual: totals };
}

function renderPulkas() {
  const grid = document.getElementById('pulkas-grid');
  grid.innerHTML = '';
  STATE.game.pulkas.forEach((pulka, pIdx) => {
    grid.appendChild(renderPulka(pulka, pIdx));
  });
}

function renderPulka(pulka, pIdx) {
  const wrap = document.createElement('div');
  wrap.className = 'pulka';

  const title = document.createElement('div');
  title.className = 'pulka-title';
  title.innerHTML = `<span>პულკა ${pIdx + 1}</span>
    <span class="khishti">ხიშტი: ${pulka.khishti}</span>`;
  wrap.appendChild(title);

  const table = document.createElement('table');

  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  headRow.innerHTML = '<th></th>';
  for (let p = 0; p < 4; p++) {
    const isDealer = !pulka.finalized
      && pIdx === STATE.game.currentPulka
      && getDealer(pIdx, STATE.game.currentDeal) === p
      && !isGameOver();
    headRow.innerHTML += `<th class="${isDealer ? 'dealer' : ''}">${escapeHtml(STATE.setup.players[p])}</th>`;
  }
  thead.appendChild(headRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');

  pulka.deals.forEach((deal, dIdx) => {
    const tr = document.createElement('tr');
    const isBeingEdited = STATE.game.editing
      && STATE.game.editing.pulkaIdx === pIdx
      && STATE.game.editing.dealIdx === dIdx;

    const numCell = document.createElement('td');
    numCell.className = 'deal-num';
    numCell.innerHTML = deal.cards + (deal.multiplier > 1 ? `<span class="deal-mult">×${deal.multiplier}</span>` : '');
    if (deal.done && !isGameOver()) {
      numCell.classList.add('editable');
      numCell.title = 'შესწორება';
      numCell.addEventListener('click', () => startEditingDeal(pIdx, dIdx));
    }
    if (isBeingEdited) {
      numCell.classList.add('editing-now');
    }
    tr.appendChild(numCell);

    for (let p = 0; p < 4; p++) {
      const isActive = !pulka.finalized
        && pIdx === STATE.game.currentPulka
        && dIdx === STATE.game.currentDeal
        && !deal.done
        && !STATE.game.editing;

      let cellContent = '';
      let cellClass = 'score-cell';

      // Is this player currently on premium track in this pulka?
      const onTrack = isPlayerOnPremiumTrack(pulka, p);

      if (deal.done) {
        const score = deal.finalScores[p];
        const raw = deal.rawScores[p];
        const decRaw = deal.declarations[p];
        const decLabel = decRaw === 'pass' ? '−' : decRaw;

        let scorePart;
        if (deal.erased[p]) {
          cellClass += ' erased';
          scorePart = raw;
        } else if (deal.premiumBonusAdded[p] > 0) {
          cellClass += ' premium-bonus';
          scorePart = `${raw}+${deal.premiumBonusAdded[p]}`;
        } else if (score < 0) {
          cellClass += ' negative';
          scorePart = score;
        } else {
          cellClass += onTrack ? ' on-track' : ' positive';
          scorePart = score;
        }

        cellContent = `<span class="dec-label">${decLabel}</span><span class="score-part">${scorePart}</span>`;
      } else if (isActive) {
        // Pending declaration: in declare stage show live draft;
        // in take stage show committed declarations
        let pendingDec;
        if (STATE.game.stage === 'declare' && !STATE.game.editing) {
          pendingDec = STATE.game.declarationDraft[p];
        } else {
          pendingDec = deal.declarations[p];
        }

        if (pendingDec !== null && pendingDec !== undefined) {
          cellClass += onTrack ? ' pending on-track' : ' pending';
          const decLabel = pendingDec === 'pass' ? '−' : pendingDec;
          cellContent = `<span class="dec-label">${decLabel}</span><span class="score-part">…</span>`;
        } else {
          cellClass += onTrack ? ' active on-track' : ' active';
          cellContent = '?';
        }
      }

      const td = document.createElement('td');
      td.className = cellClass;
      td.innerHTML = cellContent;
      tr.appendChild(td);
    }

    tbody.appendChild(tr);
  });

  if (pulka.finalized || pulka.deals.every(d => d.done)) {
    const totals = [0, 0, 0, 0];
    pulka.deals.forEach(d => {
      for (let p = 0; p < 4; p++) totals[p] += d.finalScores[p];
    });

    const totalRow = document.createElement('tr');
    totalRow.className = 'pulka-total';
    totalRow.innerHTML = '<td class="deal-num">Σ</td>';
    for (let p = 0; p < 4; p++) {
      totalRow.innerHTML += `<td class="score-cell">${totals[p]}</td>`;
    }
    tbody.appendChild(totalRow);

    if (STATE.setup.mode === 'pairs') {
      const pair1 = totals[0] + totals[2];
      const pair2 = totals[1] + totals[3];
      const pairRow = document.createElement('tr');
      pairRow.className = 'pulka-pair-total';
      pairRow.innerHTML = `<td class="deal-num">წყვ.</td>
        <td colspan="2" class="score-cell">${pair1} (1+3)</td>
        <td colspan="2" class="score-cell">${pair2} (2+4)</td>`;
      tbody.appendChild(pairRow);
    }
  }

  table.appendChild(tbody);
  wrap.appendChild(table);
  return wrap;
}

/* ============================================================
   INPUT PANEL
   ============================================================ */
function renderInputPanel() {
  const panel = document.getElementById('input-panel');
  const g = STATE.game;
  const isEditing = !!g.editing;

  if (isGameOver() && !isEditing) {
    panel.style.display = 'none';
    return;
  }
  panel.style.display = '';

  const pulkaIdx = isEditing ? g.editing.pulkaIdx : g.currentPulka;
  const dealIdx = isEditing ? g.editing.dealIdx : g.currentDeal;
  const pulka = g.pulkas[pulkaIdx];
  const deal = pulka.deals[dealIdx];
  const dealerIdx = getDealer(pulkaIdx, dealIdx);
  const cards = deal.cards;

  const order = [];
  for (let i = 1; i <= 4; i++) order.push((dealerIdx + i) % 4);

  panel.innerHTML = '';

  if (isEditing) {
    panel.innerHTML += `<div class="edit-banner">შესწორების რეჟიმი: პულკა ${pulkaIdx + 1}, დარიგება ${dealIdx + 1} (${cards} კარტი)</div>`;
  }

  if (g.stage === 'declare') {
    panel.innerHTML += `<div class="input-title">გამოცხადება — ${cards} კარტი${deal.multiplier > 1 ? ` <span class="mult-badge">×${deal.multiplier}</span>` : ''}</div>
      <div class="input-sub">თითო მოთამაშე აცხადებს რამდენი კარტის წაყვანას აპირებს.</div>`;

    if (cards === 9 && STATE.setup.multiplierEnabled) {
      const dealerName = STATE.setup.players[dealerIdx];
      const multName = MULTIPLIER_NAMES[deal.multiplier] || 'გაორმაგების არჩევანი';
      const multWrap = document.createElement('div');
      multWrap.className = 'mult-selector';
      multWrap.innerHTML = `<div class="mult-label">${escapeHtml(multName)} (${escapeHtml(dealerName)})</div>`;
      const multOpts = document.createElement('div');
      multOpts.className = 'options';
      for (let m = 1; m <= 9; m++) {
        const lbl = m === 1 ? '—' : `×${m}`;
        const btn = makeOptBtn(lbl, () => {
          deal.multiplier = m;
          saveState();
          renderInputPanel();
        });
        if (deal.multiplier === m) btn.classList.add('selected');
        multOpts.appendChild(btn);
      }
      multWrap.appendChild(multOpts);
      panel.appendChild(multWrap);
    }

    const rowsWrap = document.createElement('div');
    rowsWrap.className = 'input-rows';

    const currentSpeaker = order.find(p => g.declarationDraft[p] === null);

    order.forEach((p, idx) => {
      const isDealer = (idx === 3);
      const isCurrent = (p === currentSpeaker);
      const sumOthers = order.slice(0, idx).reduce((sum, op) => {
        const v = g.declarationDraft[op];
        if (v === null) return sum;
        return sum + (v === 'pass' ? 0 : v);
      }, 0);

      const row = document.createElement('div');
      row.className = 'input-row'
        + (isDealer ? ' is-dealer' : '')
        + (isCurrent ? ' is-current' : '');
      row.innerHTML = `<div class="player-name">${escapeHtml(STATE.setup.players[p])}</div>`;

      const opts = document.createElement('div');
      opts.className = 'options';

      const passBtn = makeOptBtn('−', () => {
        g.declarationDraft[p] = 'pass';
        render();
      });
      if (g.declarationDraft[p] === 'pass') passBtn.classList.add('selected');
      if (isDealer && allOthersFilled(g.declarationDraft, p) && (sumOthers + 0 === cards)) {
        passBtn.disabled = true;
      }
      opts.appendChild(passBtn);

      for (let n = 1; n <= cards; n++) {
        const btn = makeOptBtn(String(n), () => {
          g.declarationDraft[p] = n;
          render();
        });
        if (g.declarationDraft[p] === n) btn.classList.add('selected');
        if (isDealer && allOthersFilled(g.declarationDraft, p) && (sumOthers + n === cards)) {
          btn.disabled = true;
        }
        opts.appendChild(btn);
      }

      row.appendChild(opts);
      rowsWrap.appendChild(row);
    });

    panel.appendChild(rowsWrap);

    const submitBtn = document.createElement('button');
    submitBtn.className = 'submit-btn';
    submitBtn.textContent = 'გამოცხადებების დადასტურება';
    const allFilled = g.declarationDraft.every(v => v !== null);
    submitBtn.disabled = !allFilled;
    submitBtn.addEventListener('click', confirmDeclarations);
    panel.appendChild(submitBtn);

    const err = document.createElement('div');
    err.className = 'error-msg';
    err.id = 'declare-error';
    panel.appendChild(err);
  } else {
    panel.innerHTML += `<div class="input-title">წაღება — ${cards} კარტი</div>
      <div class="input-sub">თითო მოთამაშე რამდენი კარტი წაიყვანა? ჯამი უნდა იყოს ${cards}.</div>`;

    const rowsWrap = document.createElement('div');
    rowsWrap.className = 'input-rows';

    const currentInput = order.find(p => g.takeDraft[p] === null);

    for (let p = 0; p < 4; p++) {
      const row = document.createElement('div');
      const isDealer = (p === dealerIdx);
      const isCurrent = (p === currentInput);
      row.className = 'input-row'
        + (isDealer ? ' is-dealer' : '')
        + (isCurrent ? ' is-current' : '');
      const dec = isEditing ? g.declarationDraft[p] : deal.declarations[p];
      const decLabel = dec === 'pass' ? '−' : dec;
      row.innerHTML = `<div class="player-name">${escapeHtml(STATE.setup.players[p])}
        <span style="color:var(--text-dim);font-weight:400;font-size:12px;">თქვა: ${decLabel}</span></div>`;

      const opts = document.createElement('div');
      opts.className = 'options';

      for (let n = 0; n <= cards; n++) {
        const btn = makeOptBtn(String(n), () => {
          g.takeDraft[p] = n;
          autoFillTakes(cards);
          renderInputPanel();
        });
        if (g.takeDraft[p] === n) btn.classList.add('selected');
        opts.appendChild(btn);
      }

      row.appendChild(opts);
      rowsWrap.appendChild(row);
    }

    panel.appendChild(rowsWrap);

    const sumTaken = g.takeDraft.reduce((s, v) => s + (v === null ? 0 : v), 0);
    const allFilled = g.takeDraft.every(v => v !== null);
    const validSum = sumTaken === cards;

    const submitBtn = document.createElement('button');
    submitBtn.className = 'submit-btn';
    submitBtn.textContent = isEditing ? 'შესწორების შენახვა' : 'წაღების დადასტურება';
    submitBtn.disabled = !allFilled || !validSum;
    submitBtn.addEventListener('click', isEditing ? saveEdit : confirmTakes);
    panel.appendChild(submitBtn);

    const err = document.createElement('div');
    err.className = 'error-msg';
    if (allFilled && !validSum) {
      err.textContent = `ჯამი ${sumTaken}, უნდა იყოს ${cards}`;
    } else if (!allFilled) {
      err.textContent = `${4 - g.takeDraft.filter(v => v !== null).length} მოთამაშე დარჩა`;
    }
    panel.appendChild(err);

    const backBtn = document.createElement('button');
    backBtn.className = 'reset-btn';
    backBtn.style.marginTop = '10px';
    backBtn.style.width = '100%';
    backBtn.textContent = '← გამოცხადებებზე დაბრუნება';
    backBtn.addEventListener('click', () => {
      g.stage = 'declare';
      render();
    });
    panel.appendChild(backBtn);
  }

  if (isEditing) {
    const cancelBtn = document.createElement('button');
    cancelBtn.className = 'reset-btn';
    cancelBtn.style.marginTop = '10px';
    cancelBtn.style.width = '100%';
    cancelBtn.textContent = '✕ შესწორების გაუქმება';
    cancelBtn.addEventListener('click', cancelEditing);
    panel.appendChild(cancelBtn);
  }
}

function autoFillTakes(cards) {
  const draft = STATE.game.takeDraft;
  const filledSum = draft.reduce((s, v) => s + (v === null ? 0 : v), 0);
  const unfilledIdxs = [];
  for (let i = 0; i < 4; i++) {
    if (draft[i] === null) unfilledIdxs.push(i);
  }

  if (filledSum === cards && unfilledIdxs.length > 0) {
    unfilledIdxs.forEach(i => { draft[i] = 0; });
    return;
  }

  if (unfilledIdxs.length === 1) {
    const remaining = cards - filledSum;
    if (remaining >= 0 && remaining <= cards) {
      draft[unfilledIdxs[0]] = remaining;
    }
  }
}

function makeOptBtn(label, onClick) {
  const btn = document.createElement('button');
  btn.className = 'opt';
  btn.textContent = label;
  btn.addEventListener('click', onClick);
  return btn;
}

function allOthersFilled(draft, exceptIdx) {
  for (let i = 0; i < 4; i++) {
    if (i === exceptIdx) continue;
    if (draft[i] === null) return false;
  }
  return true;
}

function confirmDeclarations() {
  const g = STATE.game;
  if (g.editing) {
    g.stage = 'take';
    renderInputPanel();
    return;
  }
  const pulka = g.pulkas[g.currentPulka];
  const deal = pulka.deals[g.currentDeal];
  deal.declarations = [...g.declarationDraft];
  g.stage = 'take';
  g.takeDraft = [null, null, null, null];
  saveState();
  render();
}

function startEditingDeal(pulkaIdx, dealIdx) {
  const g = STATE.game;
  const deal = g.pulkas[pulkaIdx].deals[dealIdx];
  g.editing = { pulkaIdx, dealIdx };
  g.stage = 'declare';
  g.declarationDraft = [...deal.declarations];
  g.takeDraft = [...deal.taken];
  render();
  document.getElementById('input-panel').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function cancelEditing() {
  const g = STATE.game;
  g.editing = null;
  g.stage = 'declare';
  g.declarationDraft = [null, null, null, null];
  g.takeDraft = [null, null, null, null];
  render();
}

function saveEdit() {
  const g = STATE.game;
  const { pulkaIdx, dealIdx } = g.editing;
  const pulka = g.pulkas[pulkaIdx];
  const deal = pulka.deals[dealIdx];

  deal.declarations = [...g.declarationDraft];
  deal.taken = [...g.takeDraft];

  for (let p = 0; p < 4; p++) {
    deal.rawScores[p] = calcScore(deal.declarations[p], deal.taken[p], deal.cards, pulka.khishti, deal.multiplier);
    deal.finalScores[p] = deal.rawScores[p];
  }

  if (pulka.finalized) {
    pulka.finalized = false;
    finalizePulka(pulka);
  }

  g.editing = null;
  g.stage = 'declare';
  g.declarationDraft = [null, null, null, null];
  g.takeDraft = [null, null, null, null];
  saveState();
  render();
}

function confirmTakes() {
  const g = STATE.game;
  const pulka = g.pulkas[g.currentPulka];
  const deal = pulka.deals[g.currentDeal];
  deal.taken = [...g.takeDraft];

  for (let p = 0; p < 4; p++) {
    deal.rawScores[p] = calcScore(deal.declarations[p], deal.taken[p], deal.cards, pulka.khishti, deal.multiplier);
    deal.finalScores[p] = deal.rawScores[p];
  }
  deal.done = true;

  g.currentDeal++;
  if (g.currentDeal >= pulka.deals.length) {
    finalizePulka(pulka);
    g.currentPulka++;
    g.currentDeal = 0;
  }
  g.stage = 'declare';
  g.declarationDraft = [null, null, null, null];
  g.takeDraft = [null, null, null, null];
  saveState();
  render();
}

function isGameOver() {
  return STATE.game.currentPulka >= STATE.game.pulkas.length;
}

// Returns true if player has declared = taken for every completed deal so far.
// As soon as one deal fails, returns false — which retroactively uncolours all cells.
function isPlayerOnPremiumTrack(pulka, playerIdx) {
  let anyDone = false;
  for (let i = 0; i < pulka.deals.length; i++) {
    const d = pulka.deals[i];
    if (!d.done) break;
    anyDone = true;
    const dec = d.declarations[playerIdx] === 'pass' ? 0 : d.declarations[playerIdx];
    if (dec !== d.taken[playerIdx]) return false;
  }
  return anyDone;
}

function escapeHtml(s) {
  if (s === null || s === undefined) return '';
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}