/* Shop owner: customer orders (header button between the sync circle and Settings) */
(function () {
  const el = (t, text, cls) => { const e = document.createElement(t); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  const fab = el('button', 'Orders', 'icon-btn'), box = el('dialog');
  fab.type = 'button'; fab.id = 'orders-btn';
  fab.style.cssText = 'width:44px;height:44px;border-radius:50%;padding:0;margin:0;font-size:11px;flex:none';
  box.style.cssText = 'width:min(92vw,420px);max-height:80vh;overflow:auto;border:0;border-radius:16px;background:var(--card,Canvas);color:inherit';
  document.body.append(box);
  const place = () => { const g = document.getElementById('settings-btn'); if (g && g.previousElementSibling !== fab) g.before(fab); };
  new MutationObserver(place).observe(document.getElementById('root'), { childList: true, subtree: true });
  place();
  async function show() {
    const ks = window.__ks, close = el('button', 'Close', 'back-btn');
    close.onclick = () => box.close();
    box.replaceChildren(close, el('h2', 'Customer orders'));
    if (!box.open) box.showModal();
    const me = ks && ks.userId() && String(ks.username || '');
    if (!me) return box.append(el('p', 'Please log in first.'));
    const r = await ks.from('kh_orders').select('*').ilike('store', me).neq('status', 'collected').order('created_at');
    if (r.error) return box.append(el('p', 'Could not load. Check internet and run upgrade.sql.'));
    if (!r.data.length) return box.append(el('p', 'No open orders.'));
    r.data.forEach(o => {
      const c = el('div', '', 'stock-card mb-8');
      c.append(el('div', o.product + ' × ' + o.qty, 'stock-name'), el('div', (o.customer_name || 'Customer') + ' · ' + o.status, 'stock-meta'));
      if (o.status === 'pending') {
        const b = el('button', 'Mark ready', 'add-btn');
        b.onclick = async () => { b.disabled = true; await ks.from('kh_orders').update({ status: 'ready' }).eq('id', o.id); show(); };
        c.append(b);
      }
      box.append(c);
    });
  }
  fab.onclick = show;
  setTimeout(() => window.__ks && window.__ks.publish && window.__ks.publish(), 6000); // shop ko store list mein dalna
})();
