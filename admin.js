if (document.documentElement.dataset.page === 'admin') {
(function () {
  'use strict';
  const P = window.KHPortal;
  const $ = id => document.getElementById(id);
  const esc = P.esc;
  const up = s => String(s == null ? '' : s).toUpperCase();
  const money = n => 'Rs ' + Math.round(Number(n) || 0).toLocaleString('en-US');
  const PLAN = { monthly: 'Monthly', yearly: 'Yearly' };
  const METHOD = { jazzcash: 'JazzCash', easypaisa: 'EasyPaisa', bank: 'Bank transfer' };
  const dt = v => { const t = Date.parse(v); return isFinite(t) ? new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; };
  const dOnly = v => { const t = Date.parse(v); return isFinite(t) ? new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'; };

  let sb = null, all = [], filter = 'all', timer = null, pass = ''; // password stays in memory only

  async function call(fn, args) {
    const r = await sb.rpc('admin_call', { p_pass: pass, p_fn: fn, p_args: args || {} });
    if (r.error) return r;
    if (r.data.error) return { error: { message: r.data.error } };
    return { data: r.data.data };
  }

  function askPassword() {
    return new Promise(done => {
      const g = document.createElement('div');
      g.className = 'kh-gate';
      g.innerHTML = '<div class="kh-gate-card"><h1>Admin password</h1><div class="field"><label>18-digit password</label><input id="ap" type="password" inputmode="numeric" maxlength="18" autocomplete="off"></div><div class="kh-gate-msg" id="am"></div><button class="add-btn" id="ago" type="button">Unlock</button></div>';
      document.body.appendChild(g);
      const i = g.querySelector('#ap'), b = g.querySelector('#ago'), m = g.querySelector('#am');
      const go = async () => {
        if (!/^\d{18}$/.test(i.value)) { m.textContent = 'Enter all 18 digits.'; return; }
        b.disabled = true; pass = i.value;
        const r = await call('check');
        b.disabled = false; i.value = '';
        if (r.error) { pass = ''; m.textContent = errText(r.error); return; }
        g.remove(); done();
      };
      b.onclick = go;
      i.onkeydown = e => { if (e.key === 'Enter') go(); };
      i.focus();
    });
  }

  function errText(e) {
    const m = String((e && (e.message || e.hint)) || '');
    if (/BAD_PASS/.test(m)) return 'Wrong password.';
    if (/LOCKED/.test(m)) return 'Too many wrong attempts. Try again in 15 minutes.';
    if (/NOT_ADMIN/.test(m)) return 'This account is not an admin.';
    if (/NOT_PENDING/.test(m)) return 'This payment has already been decided.';
    return m || 'Something went wrong. Please try again.';
  }

  function notAdmin() {
    document.body.innerHTML =
      '<div class="kh-gate"><div class="kh-gate-card">' +
      '<h1>Not an admin</h1>' +
      '<div class="kh-gate-sub">This account is not approved as admin. Set is_admin to true in its profile.</div>' +
      '<button class="add-btn" id="na-out" type="button">Logout</button></div></div>';
    document.getElementById('na-out').onclick = () => P.signOut();
  }

  async function loadAll() {
    const r = await call('payments');
    if (r.error) {
      if (/NOT_ADMIN/.test(r.error.message || '')) return notAdmin();
      P.toast(errText(r.error));
      return;
    }
    all = r.data || [];
    renderStats();
    renderPending();
    renderAll();
  }

  function renderStats() {
    const pend = all.filter(p => p.status === 'pending');
    const ok = all.filter(p => p.status === 'approved');
    $('s-pend').textContent = pend.length;
    $('s-ok').textContent = ok.length;
    $('s-rev').textContent = money(ok.reduce((a, p) => a + (Number(p.amount) || 0), 0));
  }

  function card(p) {
    const st = { pending: ['restock', 'Pending'], approved: ['ok', 'Approved'], rejected: ['fail', 'Rejected'] }[p.status] || ['fail', p.status];
    const planNow = p.user_plan && p.user_expires && Date.parse(p.user_expires) > Date.now()
      ? PLAN[p.user_plan] + ' · till ' + dOnly(p.user_expires)
      : 'No active plan';
    return '<div class="stock-card ' + (p.status === 'pending' ? 'restock' : p.status === 'approved' ? '' : 'fail') + ' mb-8">' +
      '<div class="stock-name">' + esc(up(p.username)) + ' · ' + money(p.amount) + ' · ' + (PLAN[p.plan] || p.plan) + '</div>' +
      '<div class="stock-meta">' + esc(METHOD[p.method] || p.method) + ' · TXN <span class="txn-code">' + esc(p.txn_id) + '</span> · ' + dt(p.created_at) + '</div>' +
      '<div class="stock-meta">Current plan: ' + esc(planNow) + '</div>' +
      '<div class="adm-actions">' +
        '<span class="stock-badge ' + st[0] + '">' + st[1] + '</span>' +
        (p.status === 'pending'
          ? '<button class="add-btn secondary act-btn" type="button" data-act="approve" data-id="' + p.id + '">Approve</button>' +
            '<button class="add-btn act-btn act-danger" type="button" data-act="reject" data-id="' + p.id + '">Reject</button>'
          : '') +
        '<button class="back-btn" type="button" data-act="copy" data-txn="' + esc(p.txn_id) + '">Copy TXN</button>' +
      '</div></div>';
  }

  function renderPending() {
    const list = all.filter(p => p.status === 'pending');
    $('v-pending').innerHTML = list.length
      ? list.map(card).join('')
      : '<div class="no-results">No pending payments.</div>';
  }

  function renderAll() {
    const names = [['all', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected']];
    $('filters').innerHTML = names.map(([v, l]) => '<button type="button" class="chip-toggle' + (filter === v ? ' on' : '') + '" data-f="' + v + '">' + l + '</button>').join('');
    const list = all.filter(p => filter === 'all' || p.status === filter);
    $('all-list').innerHTML = list.length ? list.map(card).join('') : '<div class="no-results">Nothing in this filter.</div>';
  }

  async function decide(id, approve) {
    if (!window.confirm(approve
      ? 'Approve this payment? The plan will be activated for this user.'
      : 'Reject this payment?')) return;
    const r = await call(approve ? 'approve' : 'reject', { id: Number(id) });
    if (r.error) return P.toast(errText(r.error));
    P.toast(approve ? 'Approved. Plan activated.' : 'Rejected.');
    loadAll();
  }

  function onListClick(e) {
    const b = e.target.closest && e.target.closest('[data-act]'); if (!b) return;
    const a = b.getAttribute('data-act');
    if (a === 'approve') return decide(b.getAttribute('data-id'), true);
    if (a === 'reject') return decide(b.getAttribute('data-id'), false);
    if (a === 'copy') {
      const t = b.getAttribute('data-txn') || '';
      if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => P.toast('TXN copied'), () => P.toast(t));
      else P.toast(t);
    }
  }

  // Find a user by username and set their plan (admin_set_plan sets the expiry from today)
  async function findUser() {
    const name = $('u-q').value.trim();
    if (!name) return P.toast('Enter a username.');
    const r = await call('find', { username: name });
    if (r.error) return P.toast(errText(r.error));
    const u = (r.data || [])[0];
    if (!u) { $('u-res').innerHTML = '<div class="no-results">Username not found.</div>'; return; }
    const active = u.plan && u.plan_expires_at && Date.parse(u.plan_expires_at) > Date.now();
    $('u-res').innerHTML =
      '<div class="stock-card mt-12">' +
        '<div class="adm-user">' + esc(up(u.username)) + '</div>' +
        '<div class="stock-meta">Plan: ' + esc(active ? (PLAN[u.plan] || u.plan) + ' · till ' + dOnly(u.plan_expires_at) : 'No active plan') + '</div>' +
        '<div class="btn-row mt-10">' +
          '<button class="add-btn secondary mb-0" type="button" data-set="monthly">Monthly (30 days)</button>' +
          '<button class="add-btn blue mb-0" type="button" data-set="yearly">Yearly (365 days)</button>' +
        '</div>' +
        '<button class="back-btn mt-10" type="button" data-set="none">Remove plan</button>' +
      '</div>';
    const open = document.createElement('button'), area = document.createElement('textarea'), save = document.createElement('button');
    open.type = save.type = 'button'; open.className = save.className = 'add-btn mt-10';
    open.textContent = 'Open account data'; save.textContent = 'Save changes';
    area.rows = 16; area.style.width = '100%'; area.setAttribute('aria-label', 'Account data');
    area.hidden = save.hidden = true;
    const data = async value => {
      const r = await sb.rpc('admin_data', { p_pass: pass, p_uid: u.user_id, p_data: value });
      const err = r.error || (r.data.error && { message: r.data.error });
      if (err) { P.toast(errText(err)); return; }
      if (!r.data.data) { P.toast('No cloud data for this account.'); return; }
      area.value = JSON.stringify(r.data.data, null, 2); area.hidden = save.hidden = false;
      if (value) P.toast('Saved.');
    };
    open.onclick = () => data(null);
    save.onclick = () => {
      let v; try { v = JSON.parse(area.value); } catch (e) { return P.toast('Data format is wrong. Check commas and quotes.'); }
      if (window.confirm('Save changes to ' + up(u.username) + '?')) data(v);
    };
    $('u-res').append(open, area, save);
    $('u-res').querySelectorAll('[data-set]').forEach(b => {
      b.onclick = async () => {
        const plan = b.getAttribute('data-set');
        const label = plan === 'none' ? 'remove the plan' : (PLAN[plan] + ' plan');
        if (!window.confirm(up(u.username) + ': ' + label + '?')) return;
        const s = await call('plan', { uid: u.user_id, plan: plan });
        if (s.error) return P.toast(errText(s.error));
        P.toast('Plan updated');
        findUser();
      };
    });
  }

  function bind() {
    document.querySelectorAll('.tabs [data-tab]').forEach(b => b.onclick = () => {
      const v = b.getAttribute('data-tab');
      document.querySelectorAll('.tabs [data-tab]').forEach(x => x.classList.toggle('active', x === b));
      $('v-pending').hidden = v !== 'pending';
      $('v-all').hidden = v !== 'all';
      $('v-user').hidden = v !== 'user';
    });
    $('filters').onclick = e => {
      const b = e.target.closest && e.target.closest('[data-f]'); if (!b) return;
      filter = b.getAttribute('data-f'); renderAll();
    };
    $('v-pending').onclick = onListClick;
    $('all-list').onclick = onListClick;
    $('u-go').onclick = findUser;
    $('u-q').addEventListener('keydown', e => { if (e.key === 'Enter') findUser(); });
    $('a-refresh').onclick = () => loadAll();
    $('a-out').onclick = () => P.signOut();
    timer = setInterval(() => { if (!document.hidden) loadAll(); }, 60000);
  }

  async function boot() {
    try { sb = P.client(); }
    catch (e) { document.body.innerHTML = '<p class="boot-error">' + esc(e.message) + '</p>'; return; }
    const session = await P.requireLogin();
    const name = P.usernameOf(session);
    $('a-sub').textContent = up(name) + ' · Payments & plans';
    await askPassword();
    $('app').hidden = false;
    bind();
    await loadAll();
  }

  boot();
})();
}
