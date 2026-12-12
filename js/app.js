/* SE exit exam practice app.
   - 50 questions per test, weighted by the MoE blueprint (Table 2).
   - Choices and question order are shuffled for every test.
   - Seen question ids, scores and the running test are cached in localStorage. */
(function () {
  'use strict';

  var BANK = window.QUESTION_BANK || [];
  var EXAM_SIZE = 50;
  var EXAM_MS = 90 * 60 * 1000;   /* one test runs for 90 minutes */
  var STORE_KEY = 'se_exit_exam_v1';

  var COURSES = [
    { id: 'PROG',   name: 'Fundamentals of Programming',      theme: 1, w: 11 },
    { id: 'DSA',    name: 'Data Structures and Algorithms',   theme: 1, w: 6 },
    { id: 'OOP',    name: 'Object Oriented Programming',      theme: 1, w: 5 },
    { id: 'WEB',    name: 'Internet / Web Programming',       theme: 1, w: 9 },
    { id: 'MOBILE', name: 'Mobile Application Development',  theme: 1, w: 5 },
    { id: 'DB',     name: 'Fundamentals of Database Systems', theme: 1, w: 6 },
    { id: 'OS',     name: 'Operating Systems',                theme: 1, w: 6 },
    { id: 'FSE',    name: 'Fundamentals of Software Engineering', theme: 2, w: 6 },
    { id: 'SRE',    name: 'Software Requirement Engineering', theme: 2, w: 5 },
    { id: 'SAD',    name: 'Software Architecture and Design', theme: 2, w: 5 },
    { id: 'SPM',    name: 'Software Project Management',      theme: 3, w: 5 },
    { id: 'STQA',   name: 'Software Testing and QA',          theme: 3, w: 5 },
    { id: 'SEM',    name: 'Software Evolution and Maintenance', theme: 3, w: 5 },
    { id: 'NET',    name: 'Fundamentals of Networking',       theme: 4, w: 6 },
    { id: 'SEC',    name: 'Software and Information Security', theme: 4, w: 5 },
    { id: 'AI',     name: 'Artificial Intelligence and ML',   theme: 5, w: 10 }
  ];

  var COURSE = {};
  COURSES.forEach(function (c) { COURSE[c.id] = c; });

  var byId = {};
  BANK.forEach(function (q) { byId[q.id] = q; });

  /* ---------- small helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, rand) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    }
    return list;
  }
  function fmtDate(ms) {
    var d = new Date(ms);
    return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
  }

  /* ---------- cache ---------- */
  function blank() { return { seen: [], tests: [], active: null, last: null }; }
  var state = (function () {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && typeof s === 'object') {
          s.seen = Array.isArray(s.seen) ? s.seen : [];
          s.tests = Array.isArray(s.tests) ? s.tests : [];
          return s;
        }
      }
    } catch (e) { /* storage blocked or broken: run without cache */ }
    return blank();
  })();

  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore quota */ }
  }

  /* Tests saved before the review feature kept only the score. The newest one
     still has its answers in state.last, so keep them for a later review. */
  (function migrate() {
    var last = state.last;
    var newest = state.tests[state.tests.length - 1];
    if (!last || !last.ids || !newest || newest.n !== last.n) return;
    Object.keys(last).forEach(function (k) { if (newest[k] == null) newest[k] = last[k]; });
  })();

  /* ---------- blueprint allocation ---------- */
  /* Largest remainder method: keep the 50 items of one test as close as
     possible to the blueprint shares, and always give the exact total. */
  function allocate(total, courses) {
    var sum = courses.reduce(function (s, c) { return s + c.w; }, 0);
    var raw = courses.map(function (c) { return total * c.w / sum; });
    var base = raw.map(Math.floor);
    var left = total - base.reduce(function (a, b) { return a + b; }, 0);
    var order = raw.map(function (v, i) { return { i: i, f: v - base[i] }; })
      .sort(function (a, b) { return b.f - a.f; });
    for (var k = 0; k < left; k++) base[order[k % order.length].i]++;
    var out = {};
    courses.forEach(function (c, i) { out[c.id] = base[i]; });
    return out;
  }

  var PLAN = allocate(EXAM_SIZE, COURSES);

  /* ---------- test generation ---------- */
  function buildTest() {
    var rand = rng((Date.now() ^ 0x9e3779b9) >>> 0);
    var seenSet = {};
    state.seen.forEach(function (id) { seenSet[id] = true; });

    /* Fresh questions per course, shuffled. */
    var fresh = {};
    COURSES.forEach(function (c) {
      fresh[c.id] = shuffle(BANK.filter(function (q) {
        return q.c === c.id && !seenSet[q.id];
      }), rand);
    });

    /* Blueprint share for this test. When a course runs out of fresh
       questions its slots move to courses that still have some, so a question
       does not repeat until the whole bank is used. */
    var want = {};
    COURSES.forEach(function (c) { want[c.id] = PLAN[c.id] || 0; });

    var selected = [];
    for (var guard = 0; guard < 40; guard++) {
      selected = [];
      var need = EXAM_SIZE;
      COURSES.forEach(function (c) {
        var n = Math.min(want[c.id], fresh[c.id].length);
        for (var i = 0; i < n; i++) selected.push(fresh[c.id][i]);
        need -= n;
      });
      if (need <= 0) break;
      var spare = COURSES.filter(function (c) { return fresh[c.id].length > want[c.id]; });
      if (!spare.length) break;
      var add = allocate(need, spare);
      var moved = false;
      spare.forEach(function (c) {
        if (add[c.id] > 0) { want[c.id] += add[c.id]; moved = true; }
      });
      if (!moved) break;
    }

    /* Not enough fresh questions left: bring back the oldest ones. */
    if (selected.length < EXAM_SIZE) {
      var inTake = {};
      selected.forEach(function (q) { inTake[q.id] = true; });
      for (var i = 0; i < state.seen.length && selected.length < EXAM_SIZE; i++) {
        var q = byId[state.seen[i]];
        if (q && !inTake[q.id]) { selected.push(q); inTake[q.id] = true; }
      }
    }

    shuffle(selected, rand);
    var ids = selected.map(function (q) { return q.id; });

    /* Mark them as seen, newest at the end of the list. */
    var newSet = {};
    ids.forEach(function (id) { newSet[id] = true; });
    state.seen = state.seen.filter(function (id) { return !newSet[id]; }).concat(ids);
    state.last = null;

    state.active = {
      seed: Math.floor(rand() * 1e9),
      ids: ids,
      picked: {},
      flagged: {},
      idx: 0,
      startedAt: Date.now(),
      endsAt: Date.now() + EXAM_MS,
      n: state.tests.length + 1
    };
    save();
    return state.active;
  }

  /* Stable choice order for one question inside one test. */
  function permFor(qid) {
    var seed = hash(state.active.seed + ':' + qid);
    return shuffle([0, 1, 2, 3], rng(seed));
  }

  /* ---------- screens ---------- */
  function show(name) {
    ['home', 'exam', 'result'].forEach(function (s) {
      $('screen-' + s).hidden = (s !== name);
    });
    if (document.body && document.body.classList) {
      document.body.classList.toggle('is-exam', name === 'exam');
      if (name !== 'exam') document.body.classList.remove('palette-open');
    }
    window.scrollTo(0, 0);
  }

  /* ---------- home ---------- */
  function renderHome() {
    var fresh = BANK.filter(function (q) { return state.seen.indexOf(q.id) === -1; }).length;
    var stats = $('homeStats');
    stats.innerHTML = '';
    [
      [BANK.length, 'questions in the bank'],
      [EXAM_SIZE, 'questions per test'],
      [fresh, 'fresh questions left'],
      [state.tests.length, 'tests taken']
    ].forEach(function (pair) {
      var box = el('div', 'stat');
      box.appendChild(el('b', null, String(pair[0])));
      box.appendChild(el('span', null, pair[1]));
      stats.appendChild(box);
    });

    var full = Math.floor(BANK.length / EXAM_SIZE);
    $('poolHint').textContent = fresh >= EXAM_SIZE
      ? 'You can still get ' + Math.floor(fresh / EXAM_SIZE) + ' full tests of questions you did not get right yet. A missed question comes back in a later test.'
      : (fresh > 0
        ? 'Only ' + fresh + ' fresh questions left. The next test will reuse the oldest questions for the rest.'
        : 'All ' + BANK.length + ' questions are used once. The next test starts a new round with the oldest questions.');

    var cont = $('continueBtn');
    if (state.active && state.active.ids && state.active.ids.length) {
      cont.hidden = false;
      cont.textContent = 'Continue test ' + state.active.n;
    } else {
      cont.hidden = true;
    }

    /* weights table */
    var table = $('weightTable');
    table.innerHTML = '';
    var head = el('tr');
    head.appendChild(el('th', null, 'Course'));
    head.appendChild(el('th', 'num', '%'));
    head.appendChild(el('th', 'num', 'Items / 50'));
    table.appendChild(head);
    COURSES.forEach(function (c) {
      var tr = el('tr');
      tr.appendChild(el('td', null, c.name));
      tr.appendChild(el('td', 'num', String(c.w)));
      tr.appendChild(el('td', 'num', String(PLAN[c.id])));
      table.appendChild(tr);
    });

    /* history */
    var hTable = $('historyTable');
    var hEmpty = $('historyEmpty');
    $('testCountTag').textContent = state.tests.length + (state.tests.length === 1 ? ' taken' : ' taken');
    hTable.innerHTML = '';
    if (!state.tests.length) {
      hEmpty.hidden = false;
      hTable.hidden = true;
      $('historyHint').hidden = true;
      $('historyOld').hidden = true;
    } else {
      hEmpty.hidden = true;
      hTable.hidden = false;
      var hh = el('tr');
      hh.appendChild(el('th', null, 'Test'));
      hh.appendChild(el('th', null, 'Date'));
      hh.appendChild(el('th', 'num', 'Score'));
      hh.appendChild(el('th', 'num hide-sm', '%'));
      hTable.appendChild(hh);
      state.tests.slice().reverse().forEach(function (t) {
        var tr = el('tr');
        var cell = el('td');
        /* A saved test with its answers can be opened again. */
        if (t.ids && t.ids.length) {
          var open = el('button', 'link-btn', '#' + t.n);
          open.type = 'button';
          open.title = 'Open test ' + t.n;
          open.addEventListener('click', function () { renderResult(t, true); });
          cell.appendChild(open);
        } else {
          cell.appendChild(document.createTextNode('#' + t.n));
        }
        tr.appendChild(cell);
        tr.appendChild(el('td', null, fmtDate(t.at)));
        tr.appendChild(el('td', 'num score', t.correct + ' / ' + t.total));
        tr.appendChild(el('td', 'num hide-sm', Math.round(t.correct / t.total * 100) + '%'));
        hTable.appendChild(tr);
      });
      $('historyHint').hidden = !state.tests.some(function (t) { return t.ids && t.ids.length; });
      $('historyOld').hidden = !state.tests.some(function (t) { return !t.ids || !t.ids.length; });
    }
    show('home');
  }

  /* ---------- exam ---------- */
  function answeredCount() {
    return Object.keys(state.active.picked).length;
  }

  function renderPalette() {
    var box = $('palette');
    box.innerHTML = '';
    state.active.ids.forEach(function (id, i) {
      var b = el('button', 'pal');
      b.type = 'button';
      b.textContent = String(i + 1);
      if (state.active.picked[id] != null) b.className += ' is-done';
      if (state.active.flagged && state.active.flagged[id]) b.className += ' is-flagged';
      if (i === state.active.idx) b.className += ' is-current';
      b.setAttribute('aria-label', 'Question ' + (i + 1));
      b.addEventListener('click', function () {
        state.active.idx = i;
        save();
        if (document.body && document.body.classList) document.body.classList.remove('palette-open');
        renderExam();
      });
      box.appendChild(b);
    });
  }

  function renderOptions(q) {
    var list = $('options');
    list.innerHTML = '';
    var perm = permFor(q.id);
    var letters = ['A', 'B', 'C', 'D'];
    perm.forEach(function (orig, pos) {
      var btn = el('button', 'opt');
      btn.type = 'button';
      btn.setAttribute('data-orig', String(orig));
      btn.appendChild(el('span', 'key', letters[pos]));
      btn.appendChild(el('span', 'opt-text', q.o[orig]));
      if (state.active.picked[q.id] === orig) btn.className += ' is-picked';
      btn.addEventListener('click', function () {
        state.active.picked[q.id] = orig;
        save();
        renderOptions(q);
        renderBar();
        renderPalette();
      });
      list.appendChild(btn);
    });
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  /* Countdown. When the time is over, the test submits on its own. */
  function renderTimer() {
    if (!state.active) return;
    var left = state.active.endsAt - Date.now();
    if (left < 0) left = 0;
    var s = Math.floor(left / 1000);
    var box = $('timerText');
    box.textContent = Math.floor(s / 3600) + ':' + pad2(Math.floor(s % 3600 / 60)) + ':' + pad2(s % 60);
    box.className = 'timer' + (left <= 5 * 60 * 1000 ? ' is-low' : '');
  }

  function tick() {
    if (!state.active || $('screen-exam').hidden) return;
    if (state.active.endsAt - Date.now() <= 0) { submitTest(true); return; }
    renderTimer();
  }

  function renderFlag() {
    var t = state.active;
    var id = t.ids[t.idx];
    var on = !!(t.flagged && t.flagged[id]);
    var b = $('flagBtn');
    b.textContent = on ? 'Flagged' : 'Flag';
    b.className = 'flag-btn' + (on ? ' is-on' : '');
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function renderBar() {
    var total = state.active.ids.length;
    $('examProgressText').textContent = (state.active.idx + 1) + ' of ' + total;
    $('examAnswered').textContent = answeredCount() + ' answered';
    $('progressFill').style.width = (answeredCount() / total * 100) + '%';
    $('examTitle').textContent = 'Practice test ' + state.active.n;
    $('qNum').textContent = (state.active.idx + 1) + ' / ' + total;
    $('prevBtn').disabled = state.active.idx === 0;
    var last = state.active.idx === total - 1;
    $('nextBtn').hidden = last;
    $('submitBtn').hidden = !last;
  }

  function renderExam() {
    var t = state.active;
    if (!t) { renderHome(); return; }
    var q = byId[t.ids[t.idx]];
    if (!q) { renderHome(); return; }
    /* Older saved tests have no timer or flag data. */
    if (!t.endsAt) t.endsAt = (t.startedAt || Date.now()) + EXAM_MS;
    if (!t.flagged) t.flagged = {};
    $('qTopic').textContent = COURSE[q.c] ? COURSE[q.c].name : q.c;
    $('qText').textContent = q.q;
    renderOptions(q);
    renderBar();
    renderFlag();
    renderTimer();
    renderPalette();
    show('exam');
  }

  function go(delta) {
    var t = state.active;
    var next = t.idx + delta;
    if (next < 0 || next >= t.ids.length) return;
    t.idx = next;
    save();
    renderExam();
  }

  function submitTest(force) {
    var t = state.active;
    if (!t) return;
    var miss = t.ids.length - answeredCount();
    if (force !== true && miss > 0 && !window.confirm(miss + ' question(s) are not answered. Submit now?')) return;

    var perCourse = {};
    var correct = 0;
    t.ids.forEach(function (id) {
      var q = byId[id];
      if (!q) return;
      var isRight = t.picked[id] === q.a;
      if (isRight) correct++;
      var row = perCourse[q.c] || (perCourse[q.c] = { right: 0, total: 0 });
      row.total++;
      if (isRight) row.right++;
    });

    var rec = {
      n: t.n, at: Date.now(), correct: correct, total: t.ids.length,
      perCourse: perCourse,
      ids: t.ids, picked: t.picked, flagged: t.flagged || {},
      timedOut: force === true,
      seconds: Math.round((Date.now() - t.startedAt) / 1000)
    };
    /* A question you got right stays out of the pool until the whole bank is
       used. A question you got wrong, or skipped, goes back in, so a later
       test can ask it again. */
    var back = {};
    t.ids.forEach(function (id) {
      var q = byId[id];
      if (q && t.picked[id] !== q.a) back[id] = true;
    });
    state.seen = state.seen.filter(function (id) { return !back[id]; });

    state.tests.push(rec);   /* the whole record, so the answers can be reviewed later */
    state.last = rec;
    state.active = null;
    save();
    renderResult(rec);
  }

  /* ---------- result ---------- */
  /* past = true when an older test is opened from the home page. */
  function renderResult(rec, past) {
    var pct = Math.round(rec.correct / rec.total * 100);
    $('scorePct').textContent = pct + '%';
    $('scoreRaw').textContent = rec.correct + ' / ' + rec.total;
    $('scoreRing').style.background =
      'conic-gradient(var(--teal) 0deg ' + (pct * 3.6) + 'deg, var(--bg) ' + (pct * 3.6) + 'deg 360deg)';

    $('resultEyebrow').textContent = (past ? 'Review · ' : '') + 'Practice test ' + rec.n + ' · ' + fmtDate(rec.at);
    $('resultVerdict').textContent = pct >= 50 ? 'At or above the 50% pass mark' : 'Below the 50% pass mark';
    var missed = rec.total - rec.correct;
    var note;
    if (!missed) {
      note = 'You got every question right. The next test uses questions you have not seen yet.';
    } else {
      note = (pct >= 50 ? 'Good score. ' : '')
        + 'The ' + missed + (missed === 1 ? ' question' : ' questions') + ' you missed '
        + (missed === 1 ? 'is' : 'are') + ' back in the pool, so a later test can ask '
        + (missed === 1 ? 'it' : 'them') + ' again.';
    }
    if (rec.timedOut) note = 'Time ran out, so the test was sent as it was. ' + note;
    $('resultNote').textContent = note;
    if (rec.seconds) $('resultEyebrow').textContent += ' · ' + Math.round(rec.seconds / 60) + ' min used';
    $('reviewTag').textContent = rec.correct + ' correct · ' + (rec.total - rec.correct) + ' wrong';

    var bd = $('resultBreakdown');
    bd.innerHTML = '';
    COURSES.forEach(function (c) {
      var row = rec.perCourse && rec.perCourse[c.id];
      if (!row || !row.total) return;
      var pctC = Math.round(row.right / row.total * 100);
      var wrap = el('div', 'bd-row');
      var top = el('div', 'bd-top');
      top.appendChild(el('span', null, c.name));
      top.appendChild(el('span', null, row.right + '/' + row.total));
      wrap.appendChild(top);
      var track = el('div', 'bd-track');
      var fill = el('span', 'bd-fill');
      fill.style.width = pctC + '%';
      track.appendChild(fill);
      wrap.appendChild(track);
      bd.appendChild(wrap);
    });

    var list = $('reviewList');
    list.innerHTML = '';
    rec.ids.forEach(function (id, i) {
      var q = byId[id];
      if (!q) return;
      var pick = rec.picked ? rec.picked[id] : null;
      var right = pick === q.a;
      var box = el('div', 'rev ' + (right ? 'right' : 'wrong'));
      /* The course stays on the question, so it still shows the course it came from. */
      var tag = el('div', 'rev-head');
      tag.appendChild(el('span', 'rev-badge ' + (right ? 'is-ok' : 'is-bad'), right ? 'Right' : 'Wrong'));
      tag.appendChild(el('span', 'chip', COURSE[q.c] ? COURSE[q.c].name : q.c));
      if (rec.flagged && rec.flagged[id]) tag.appendChild(el('span', 'rev-flag', 'Flagged'));
      box.appendChild(tag);
      var head = el('p', 'rev-q', (i + 1) + '. ' + q.q);
      box.appendChild(head);
      var yours = el('p', 'rev-line' + (right ? '' : ' is-bad'));
      yours.appendChild(document.createTextNode('Your answer: '));
      yours.appendChild(el('b', null, pick == null ? 'not answered' : q.o[pick]));
      box.appendChild(yours);
      if (!right) {
        var corr = el('p', 'rev-line is-ok');
        corr.appendChild(document.createTextNode('Correct answer: '));
        corr.appendChild(el('b', null, q.o[q.a]));
        box.appendChild(corr);
      }
      list.appendChild(box);
    });

    show('result');
  }

  /* ---------- theme ---------- */
  var THEME_KEY = 'se_exit_exam_theme';

  function themeNow() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  /* Paint the theme and keep the header button in step. */
  function paintTheme(mode, remember) {
    document.documentElement.setAttribute('data-theme', mode);
    var b = $('themeBtn');
    if (b) {
      b.textContent = mode === 'dark' ? 'Light' : 'Dark';
      b.setAttribute('aria-pressed', mode === 'dark' ? 'true' : 'false');
      b.setAttribute('aria-label', mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
    }
    if (remember) {
      try { localStorage.setItem(THEME_KEY, mode); } catch (e) { /* storage blocked */ }
    }
  }

  /* ---------- events ---------- */
  $('themeBtn').addEventListener('click', function () {
    paintTheme(themeNow() === 'dark' ? 'light' : 'dark', true);
  });

  $('startBtn').addEventListener('click', function () {
    if (state.active && !window.confirm('A test is in progress. Start a new one and drop the old one?')) return;
    buildTest();
    renderExam();
  });

  $('continueBtn').addEventListener('click', function () {
    if (state.active) renderExam(); else renderHome();
  });

  $('exitBtn').addEventListener('click', function () { save(); renderHome(); });
  $('prevBtn').addEventListener('click', function () { go(-1); });
  $('nextBtn').addEventListener('click', function () { go(1); });
  $('submitBtn').addEventListener('click', function () { submitTest(false); });
  $('submitBtn2').addEventListener('click', function () { submitTest(false); });

  $('flagBtn').addEventListener('click', function () {
    var t = state.active;
    if (!t) return;
    var id = t.ids[t.idx];
    if (t.flagged[id]) delete t.flagged[id]; else t.flagged[id] = true;
    save();
    renderFlag();
    renderPalette();
  });

  $('paletteBtn').addEventListener('click', function () {
    if (!document.body) return;
    document.body.classList.toggle('palette-open');
  });

  setInterval(tick, 1000);

  $('againBtn').addEventListener('click', function () {
    if (state.active && !window.confirm('A test is in progress. Start a new one and drop the old one?')) return;
    buildTest();
    renderExam();
  });
  $('homeBtn').addEventListener('click', renderHome);

  $('resetBtn').addEventListener('click', function () {
    if (!window.confirm('Delete your saved scores and question history from this browser?')) return;
    state = blank();
    try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
    renderHome();
  });

  document.addEventListener('keydown', function (e) {
    if ($('screen-exam').hidden) return;
    if (e.key === 'ArrowRight') { go(1); }
    else if (e.key === 'ArrowLeft') { go(-1); }
    else if (e.key === 'f' || e.key === 'F') { $('flagBtn').click(); }
    else if (e.key >= '1' && e.key <= '4') {
      var q = byId[state.active.ids[state.active.idx]];
      var perm = permFor(q.id);
      var orig = perm[Number(e.key) - 1];
      if (orig == null) return;
      state.active.picked[q.id] = orig;
      save();
      renderOptions(q);
      renderBar();
      renderPalette();
    }
  });

  /* ---------- boot ---------- */
  paintTheme(themeNow(), false);
  if (state.last) { renderResult(state.last); }
  else { renderHome(); }
})();
