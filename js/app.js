/* TrustShield for Pi — UI logic (vanilla JS, no build step). */
(function () {
  'use strict';
  var I18n = window.TrustShieldI18n;
  var Risk = window.TrustShieldRisk;
  var Data = window.TrustShieldData;
  var PiApp = window.TrustShieldPi;
  var cfg = window.TrustShieldConfig;
  function t(key) { return I18n.t(key); }
  function $(sel) { return document.querySelector(sel); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ---------- local state (reputation, reports, quiz) ---------- */
  var store = {
    get: function (key, fallback) {
      try {
        var v = localStorage.getItem('ts_' + key);
        return v ? JSON.parse(v) : fallback;
      } catch (e) { return fallback; }
    },
    set: function (key, value) {
      try { localStorage.setItem('ts_' + key, JSON.stringify(value)); } catch (e) {}
    }
  };
  function addPoints(n) {
    store.set('points', store.get('points', 0) + n);
    renderProfile();
  }

  /* ---------- i18n ---------- */
  function applyI18n() {
    document.documentElement.lang = I18n.lang;
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder')));
    });
    $('#lang-select').value = I18n.lang;
    renderExamples();
    renderDirectory();
    renderBounties();
    renderProducts();
    renderProfile();
    renderQuiz();
    renderAuth();
    renderBanners();
  }
  $('#lang-select').addEventListener('change', function (e) {
    I18n.setLang(e.target.value);
    applyI18n();
  });

  /* ---------- tabs ---------- */
  function showTab(name) {
    document.querySelectorAll('.tab-panel').forEach(function (p) {
      p.hidden = p.id !== 'tab-' + name;
    });
    document.querySelectorAll('.tab-button').forEach(function (b) {
      b.classList.toggle('tab-active', b.getAttribute('data-tab') === name);
    });
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('.tab-button').forEach(function (b) {
    b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); });
  });

  /* ---------- Pi auth / banners ---------- */
  PiApp.init();
  function renderBanners() {
    var demo = $('#demo-banner');
    demo.hidden = !PiApp.state.demo;
    demo.textContent = t('demo_banner');
    var sb = $('#sandbox-banner');
    sb.hidden = !cfg.sandbox;
    sb.textContent = t('sandbox_banner');
  }
  function renderAuth() {
    var btn = $('#auth-button');
    if (PiApp.state.user) {
      btn.textContent = '@' + PiApp.state.user.username + ' · ' + t('sign_out');
    } else {
      btn.textContent = t('sign_in');
    }
  }
  $('#auth-button').addEventListener('click', function () {
    if (PiApp.state.user) {
      PiApp.signOut();
      renderAuth(); renderProfile();
      return;
    }
    var btn = $('#auth-button');
    btn.disabled = true;
    PiApp.signIn()
      .then(function () { renderAuth(); renderProfile(); renderBanners(); })
      .catch(function () {
        // Outside Pi Browser authentication cannot succeed: stay in demo mode.
        PiApp.state.demo = true;
        renderBanners();
        alert(t('demo_banner'));
      })
      .then(function () { btn.disabled = false; });
  });

  /* ---------- Check ---------- */
  function renderExamples() {
    var box = $('#example-buttons');
    box.innerHTML = '';
    Data.examples.forEach(function (ex) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = ex.label[I18n.lang] || ex.label.en;
      b.addEventListener('click', function () {
        $('#check-input').value = ex.text;
        runCheck();
      });
      box.appendChild(b);
    });
  }
  function runCheck() {
    var input = $('#check-input').value;
    var box = $('#check-result');
    if (!input.trim()) { box.innerHTML = ''; return; }
    var r = Risk.analyzeRisk(input); // on-device only; input is never sent/stored
    if (r.containsPassphrasePattern) {
      $('#check-input').value = ''; // clear immediately
      box.innerHTML = '<div class="passphrase-alert">' + esc(t('passphrase_warning')) + '</div>';
      return;
    }
    var reasonsHtml = r.reasons.length
      ? '<h3>' + esc(t('reasons_title')) + '</h3><ul class="reasons">' +
        r.reasons.map(function (reason) {
          return '<li>' + esc(t('reason_' + reason.code)) + '</li>';
        }).join('') + '</ul>'
      : '<p>' + esc(t('no_reasons')) + '</p>';
    box.innerHTML =
      '<div class="result-card">' +
        '<div class="score-row">' +
          '<div class="score-circle level-' + r.level + '">' + r.score +
            '<small>/ 100</small></div>' +
          '<div><p class="level-label">' + esc(t('level_' + r.level)) + '</p>' +
          '<p>' + esc(t('level_' + r.level + '_text')) + '</p></div>' +
        '</div>' + reasonsHtml +
        (r.level !== 'safe'
          ? '<button type="button" class="btn btn-danger" id="check-report-btn">' +
            esc(t('report_this')) + '</button>'
          : '') +
      '</div>';
    var reportBtn = $('#check-report-btn');
    if (reportBtn) {
      reportBtn.addEventListener('click', function () {
        $('#report-target').value = input.slice(0, 500);
        showTab('report');
      });
    }
  }
  $('#check-button').addEventListener('click', runCheck);

  /* ---------- Directory ---------- */
  var dirFilter = 'all';
  $('#dir-filters').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-filter]');
    if (!btn) return;
    dirFilter = btn.getAttribute('data-filter');
    document.querySelectorAll('#dir-filters .chip').forEach(function (c) {
      c.classList.toggle('chip-active', c === btn);
    });
    renderDirectory();
  });
  $('#dir-search').addEventListener('input', renderDirectory);

  function statusBadge(status) {
    return '<span class="status-badge status-' + status + '">' +
      esc(t('status_' + status)) + '</span>';
  }
  function renderDirectory() {
    var q = ($('#dir-search').value || '').toLowerCase();
    var list = Data.directory.filter(function (entry) {
      if (dirFilter !== 'all' && entry.type !== dirFilter) return false;
      return (entry.name + ' ' + entry.url).toLowerCase().indexOf(q) !== -1;
    });
    $('#dir-list').innerHTML = list.map(function (entry) {
      return '<article class="entry-card">' +
        '<h3>' + esc(entry.name) + '</h3>' +
        statusBadge(entry.status) +
        '<p class="entry-meta">' + esc(entry.url) + ' · ' +
          (entry.score == null
            ? esc(t('not_scored'))
            : esc(t('safety_score')) + ': ' + entry.score + '/100') +
          ' · ' + entry.reports + ' ' + esc(t('reports_count')) + '</p>' +
        '<p>' + esc(entry.note[I18n.lang] || entry.note.en) + '</p>' +
        '<button type="button" class="btn" data-detail="' + entry.id + '">' +
          esc(t('view_details')) + '</button>' +
      '</article>';
    }).join('') || '<p>—</p>';
    document.querySelectorAll('[data-detail]').forEach(function (b) {
      b.addEventListener('click', function () { openDetail(b.getAttribute('data-detail')); });
    });
  }
  var modalEntry = null;
  function openDetail(id) {
    modalEntry = Data.directory.find(function (e) { return e.id === id; });
    if (!modalEntry) return;
    $('#modal-title').textContent = modalEntry.name;
    $('#modal-body').innerHTML =
      statusBadge(modalEntry.status) +
      '<p class="entry-meta">' + esc(modalEntry.url) + '</p>' +
      '<p>' + (modalEntry.score == null
        ? esc(t('not_scored'))
        : esc(t('safety_score')) + ': ' + modalEntry.score + '/100') +
      ' · ' + modalEntry.reports + ' ' + esc(t('reports_count')) + '</p>' +
      '<p>' + esc(modalEntry.note[I18n.lang] || modalEntry.note.en) + '</p>' +
      '<p class="seed-label">' + esc(t('dir_seed_label')) + '</p>' +
      '<p class="appeal-note">' + esc(t('appeal_note')) + '</p>';
    $('#modal-backdrop').hidden = false;
  }
  $('#modal-close').addEventListener('click', function () { $('#modal-backdrop').hidden = true; });
  $('#modal-backdrop').addEventListener('click', function (e) {
    if (e.target === this) this.hidden = true;
  });
  $('#modal-report').addEventListener('click', function () {
    if (modalEntry) $('#report-target').value = modalEntry.url;
    $('#modal-backdrop').hidden = true;
    showTab('report');
  });

  /* ---------- Report ---------- */
  $('#report-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var msg = $('#report-message');
    var category = $('#report-category').value;
    var target = $('#report-target').value.trim();
    var desc = $('#report-desc').value.trim();
    var bountyId = $('#report-bounty').value || null;
    if (!target || !desc) {
      msg.className = 'message-error';
      msg.textContent = t('report_required');
      return;
    }
    if (Risk.containsPassphrasePattern(target) || Risk.containsPassphrasePattern(desc)) {
      msg.className = 'message-error';
      msg.textContent = t('report_blocked_passphrase');
      return; // never send or store a passphrase pattern
    }
    var payload = {
      category: category, target: target, description: desc,
      username: PiApp.state.user ? PiApp.state.user.username : null,
      bountyId: bountyId
    };
    function saveLocal() {
      var reports = store.get('reports', []);
      reports.push({
        category: category, target: target, status: 'received',
        createdAt: new Date().toISOString(), localOnly: true
      });
      store.set('reports', reports);
    }
    fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (res) {
        if (!res.ok) throw new Error('backend');
        return res.json();
      })
      .then(function () {
        saveLocal();
        msg.className = 'message-ok';
        msg.textContent = t('report_saved_server');
        addPoints(10);
        e.target.reset();
      })
      .catch(function () {
        saveLocal();
        msg.className = 'message-ok';
        msg.textContent = t('report_saved_local');
        addPoints(10);
        e.target.reset();
      });
  });

  /* ---------- Bounties + products ---------- */
  function renderBounties() {
    $('#bounty-list').innerHTML = Data.bounties.map(function (b) {
      return '<article class="bounty-card">' +
        '<h3>' + esc(b.title[I18n.lang] || b.title.en) + '</h3>' +
        '<p><span class="price">' + b.rewardPi + ' Pi</span> · ' +
          esc(t('bounty_open')) + ' · ' + esc(b.sponsor) + '</p>' +
        '<p>' + esc(b.desc[I18n.lang] || b.desc.en) + '</p>' +
        '<button type="button" class="btn" data-bounty="' + b.id + '">' +
          esc(t('bounty_apply')) + '</button>' +
      '</article>';
    }).join('');
    document.querySelectorAll('[data-bounty]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        $('#report-bounty').value = btn.getAttribute('data-bounty');
        $('#report-category').value = 'scam_site';
        showTab('report');
      });
    });
  }

  var PRODUCTS_UI = [
    { id: 'verification-badge', amount: 1, titleKey: 'product_badge', descKey: 'product_badge_desc' },
    { id: 'security-review', amount: 5, titleKey: 'product_review', descKey: 'product_review_desc' },
    { id: 'bounty-funding', amount: null, titleKey: 'product_fund', descKey: 'product_fund_desc' }
  ];
  function renderProducts() {
    $('#product-list').innerHTML = PRODUCTS_UI.map(function (p) {
      return '<article class="product-card">' +
        '<h3>' + esc(t(p.titleKey)) + '</h3>' +
        '<p>' + esc(t(p.descKey)) + '</p>' +
        (p.amount != null
          ? '<p class="price">' + p.amount + ' Pi</p>'
          : '<label><span>' + esc(t('fund_amount')) + '</span>' +
            '<input type="number" min="1" step="0.5" value="1" id="fund-amount"></label>') +
        '<button type="button" class="btn btn-primary" data-pay="' + p.id + '">' +
          esc(t('pay_button')) + '</button>' +
      '</article>';
    }).join('');
    document.querySelectorAll('[data-pay]').forEach(function (btn) {
      btn.addEventListener('click', function () { startPayment(btn.getAttribute('data-pay')); });
    });
  }
  function startPayment(productId) {
    var msg = $('#pay-message');
    var product = PRODUCTS_UI.find(function (p) { return p.id === productId; });
    var amount = product.amount;
    if (amount == null) {
      amount = Number(($('#fund-amount') || {}).value);
      if (!isFinite(amount) || amount < 1) {
        msg.className = 'message-error';
        msg.textContent = t('fund_amount');
        return;
      }
    }
    if (PiApp.state.demo && !PiApp.state.mock) {
      msg.className = 'message-error';
      msg.textContent = t('pay_demo');
      return;
    }
    msg.className = '';
    msg.textContent = t('pay_processing');
    PiApp.pay(productId, amount, 'TrustShield: ' + t(product.titleKey))
      .then(function () {
        msg.className = 'message-ok';
        msg.textContent = t('pay_success');
      })
      .catch(function (err) {
        msg.className = 'message-error';
        msg.textContent = err && err.message === 'cancelled' ? t('pay_cancelled') : t('pay_error');
      });
  }

  /* ---------- Profile + quiz ---------- */
  function renderProfile() {
    var points = store.get('points', 0);
    var reports = store.get('reports', []);
    var badges = [];
    if (reports.length >= 1) badges.push(t('badge_reporter'));
    if (store.get('quizDone', false)) badges.push(t('badge_quiz'));
    if (points >= 50) badges.push(t('badge_guardian'));
    $('#profile-summary').innerHTML =
      '<div class="profile-card">' +
      (PiApp.state.user
        ? '<p>' + esc(t('signed_in_as')) + ' <strong>@' + esc(PiApp.state.user.username) + '</strong></p>'
        : '<p>' + esc(t('profile_guest')) + '</p>') +
      '<p>' + esc(t('reputation')) + ': <strong>' + points + '</strong></p>' +
      '<p>' + esc(t('badges')) + ': ' +
        (badges.length
          ? badges.map(function (b) { return '<span class="badge-pill">' + esc(b) + '</span>'; }).join('')
          : esc(t('badge_none'))) +
      '</p></div>';
    $('#my-reports').innerHTML = reports.length
      ? reports.slice().reverse().map(function (r) {
          return '<article class="entry-card"><strong>' + esc(r.target) + '</strong>' +
            '<p class="entry-meta">' + esc(t('report_status_received')) + ' · ' +
            esc(new Date(r.createdAt).toLocaleString()) + '</p></article>';
        }).join('')
      : '<p>' + esc(t('my_reports_none')) + '</p>';
  }

  var quizState = { index: -1, score: 0, answered: false };
  function renderQuiz() {
    var box = $('#quiz-box');
    if (quizState.index === -1) {
      box.innerHTML = '<div class="quiz-card"><button type="button" class="btn btn-primary" id="quiz-start">' +
        esc(t('quiz_start')) + '</button></div>';
      $('#quiz-start').addEventListener('click', function () {
        quizState = { index: 0, score: 0, answered: false };
        renderQuiz();
      });
      return;
    }
    if (quizState.index >= Data.quiz.length) {
      box.innerHTML = '<div class="quiz-card"><p><strong>' + esc(t('quiz_result')) + ': ' +
        quizState.score + ' / ' + Data.quiz.length + '</strong></p>' +
        '<button type="button" class="btn" id="quiz-again">' + esc(t('quiz_again')) + '</button></div>';
      $('#quiz-again').addEventListener('click', function () {
        quizState = { index: -1, score: 0, answered: false };
        renderQuiz();
      });
      return;
    }
    var q = Data.quiz[quizState.index];
    box.innerHTML = '<div class="quiz-card">' +
      '<p class="entry-meta">' + (quizState.index + 1) + ' / ' + Data.quiz.length + '</p>' +
      '<p><strong>' + esc(q.q[I18n.lang] || q.q.en) + '</strong></p>' +
      q.options.map(function (opt, i) {
        return '<button type="button" class="btn quiz-option" data-opt="' + i + '">' +
          esc(opt[I18n.lang] || opt.en) + '</button>';
      }).join('') +
      '<div id="quiz-feedback"></div></div>';
    box.querySelectorAll('[data-opt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (quizState.answered) return;
        quizState.answered = true;
        var chosen = Number(btn.getAttribute('data-opt'));
        var correct = chosen === q.answer;
        if (correct) quizState.score += 1;
        box.querySelectorAll('[data-opt]').forEach(function (b, i) {
          if (i === q.answer) b.classList.add('correct');
          else if (i === chosen) b.classList.add('wrong');
          b.disabled = true;
        });
        var last = quizState.index === Data.quiz.length - 1;
        $('#quiz-feedback').innerHTML =
          '<p>' + esc(q.why[I18n.lang] || q.why.en) + '</p>' +
          '<button type="button" class="btn btn-primary" id="quiz-next">' +
          esc(last ? t('quiz_finish') : t('quiz_next')) + '</button>';
        $('#quiz-next').addEventListener('click', function () {
          quizState.index += 1;
          quizState.answered = false;
          if (quizState.index >= Data.quiz.length && !store.get('quizDone', false)) {
            store.set('quizDone', true);
            addPoints(quizState.score * 2);
          }
          renderQuiz();
        });
      });
    });
  }

  applyI18n();
  showTab('check');
})();
