/* Public tree page: shows 2 generations at a time, "More" reveals 2 more,
   search shows the line from the searched person back to the root. */
(async () => {
  const STEP = 2;
  let idx, visibleDepth = STEP, highlightId = null;
  const $ = id => document.getElementById(id);
  const treeEl = $('tree'), q = $('q'), sug = $('suggest'), lin = $('lineage');

  try {
    const data = await FT.load();
    idx = FT.index(data);
    document.querySelectorAll('[data-title]').forEach(e => e.textContent = data.title || e.textContent);
    if (data.title) document.title = data.title + ' · Family Tree';
  } catch (e) {
    $('intro').textContent = 'The family tree could not be loaded. If you opened this file directly from your computer, run it through a web server (see README).';
    return;
  }

  $('intro').textContent = `${idx.total.toLocaleString()} names across ${idx.maxDepth + 1} generations. Tap a name to see their line back to ${idx.root.name}.`;
  $('legend').innerHTML = idx.root.children.map((b, i) =>
    `<span style="--c:${FT.color(idx, i)}"><i></i>${FT.esc(b.name)}</span>`).join('');

  /* ---------- tree rendering ---------- */
  function personBtn(n) {
    const d = idx.depth.get(n.id), b = idx.branch.get(n.id);
    const kids = n.children.length;
    const cls = ['person'];
    if (d === 0) cls.push('root');
    if (n.id === highlightId) cls.push('hl');
    const title = n.uncertain_reading ? ' title="Uncertain reading from the original chart"' : '';
    return `<button class="${cls.join(' ')}" data-id="${FT.esc(n.id)}" style="--c:${FT.color(idx, b)}">
      <span class="dot" aria-hidden="true"></span>
      <span class="nm${n.uncertain_reading ? ' unc' : ''}"${title}>${FT.esc(n.name)}</span>
      ${n.latin ? `<span class="lat">${FT.esc(n.latin)}</span>` : ''}
      ${kids ? `<span class="count" title="Children">${kids}</span>` : ''}
    </button>`;
  }

  function renderNode(n) {
    const d = idx.depth.get(n.id), b = idx.branch.get(n.id);
    let html = `<li style="--c:${FT.color(idx, b)}">` + personBtn(n);
    if (n.note) html += `<div class="note">${FT.esc(n.note)}</div>`;
    if (n.children.length) {
      if (d < visibleDepth) {
        html += `<ul style="--c:${FT.color(idx, d === 0 ? -1 : b)}">` + n.children.map(renderNode).join('') + '</ul>';
      } else {
        const hidden = idx.size.get(n.id) - 1;
        html += `<div class="hidden-kids">+ ${hidden} more in later generations</div>`;
      }
    }
    return html + '</li>';
  }

  function render() {
    treeEl.innerHTML = renderNode(idx.root);
    const more = visibleDepth < idx.maxDepth;
    $('moreBar').hidden = !more;
    if (more) {
      const from = visibleDepth + 1, to = Math.min(visibleDepth + STEP, idx.maxDepth);
      $('moreText').textContent = `Showing generations 1–${visibleDepth}. Press More to show generation${from === to ? ' ' + from : 's ' + from + '–' + to}.`;
    }
  }

  $('more').addEventListener('click', () => {
    const before = visibleDepth;
    visibleDepth = Math.min(visibleDepth + STEP, idx.maxDepth);
    render();
    // move focus to the first newly shown person so keyboard users keep their place
    const first = [...treeEl.querySelectorAll('.person')].find(el => idx.depth.get(el.dataset.id) === before + 1);
    if (first) first.focus({ preventScroll: true });
  });

  treeEl.addEventListener('click', e => {
    const btn = e.target.closest('.person');
    if (btn) showLineage(btn.dataset.id, true);
  });

  /* ---------- lineage (search result) ---------- */
  function showLineage(id, scroll) {
    const n = idx.byId.get(id);
    if (!n) return;
    const chain = FT.ancestors(idx, id);
    const b = idx.branch.get(id);
    const d = idx.depth.get(id);
    lin.style.setProperty('--c', FT.color(idx, b));
    lin.innerHTML = `
      <div class="lineage-head">
        <div>
          <h2>${FT.esc(n.name)}</h2>
          <p class="meta">${FT.genLabel(d)}${d > 0 ? ' · ' + (d === 1 ? 'child' : d === 2 ? 'grandchild' : 'descendant') + ' of ' + FT.esc(idx.root.name) : ''}${n.children.length ? ' · ' + n.children.length + ' children' : ''}</p>
        </div>
        <div class="row">
          <button class="btn btn-ghost btn-small" id="showInTree">Show in tree</button>
          <button class="btn btn-ghost btn-small" id="closeLin" aria-label="Close">Close</button>
        </div>
      </div>
      <ol class="chain">
        ${chain.map((p, i) => {
          const me = p.id === id;
          return `<li class="${me ? 'me' : ''}" style="--c:${FT.color(idx, idx.branch.get(p.id))}">
            <div class="g">${FT.genLabel(i)}</div>
            <div class="n">${me ? FT.esc(p.name) : `<button data-go="${FT.esc(p.id)}">${FT.esc(p.name)}</button>`}
              ${p.uncertain_reading ? '<span class="small" title="Uncertain reading">(?)</span>' : ''}</div>
            ${me && p.note ? `<div class="note">${FT.esc(p.note)}</div>` : ''}
            ${me && p.children.length ? `<div class="small" style="margin-top:8px">Children</div><div class="kids">${p.children.map(c => `<button class="chip" data-go="${FT.esc(c.id)}">${FT.esc(c.name)}</button>`).join('')}</div>` : ''}
          </li>`;
        }).join('')}
      </ol>`;
    lin.hidden = false;
    if (location.hash.slice(1) !== id) history.replaceState(null, '', '#' + id);
    $('closeLin').onclick = () => { lin.hidden = true; history.replaceState(null, '', location.pathname); };
    $('showInTree').onclick = () => revealInTree(id);
    if (scroll) lin.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  lin.addEventListener('click', e => {
    const go = e.target.closest('[data-go]');
    if (go) showLineage(go.dataset.go, false);
  });

  function revealInTree(id) {
    const d = idx.depth.get(id);
    while (visibleDepth < d) visibleDepth = Math.min(visibleDepth + STEP, idx.maxDepth);
    highlightId = id;
    render();
    const el = treeEl.querySelector(`.person[data-id="${CSS.escape(id)}"]`);
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.focus({ preventScroll: true }); }
  }

  /* ---------- search box ---------- */
  let results = [], active = -1;
  function drawSuggest() {
    const val = q.value.trim();
    $('clear').classList.toggle('show', !!val);
    if (!val) { sug.classList.remove('show'); q.setAttribute('aria-expanded', 'false'); return; }
    results = FT.search(idx, val);
    active = results.length ? 0 : -1;
    sug.innerHTML = results.length ? results.map((n, i) => {
      const chain = FT.ancestors(idx, n.id);
      const parents = chain.slice(Math.max(0, chain.length - 3), -1).reverse().map(p => p.name).join(' ← ');
      return `<button role="option" class="${i === active ? 'active' : ''}" data-i="${i}">${FT.esc(n.name)}
        <small>${FT.genLabel(idx.depth.get(n.id))}${parents ? ' · child of ' + FT.esc(parents) : ''}</small></button>`;
    }).join('') : '<div class="empty">No names found. Try fewer letters.</div>';
    sug.classList.add('show'); q.setAttribute('aria-expanded', 'true');
  }
  function pick(i) {
    const n = results[i];
    if (!n) return;
    sug.classList.remove('show'); q.setAttribute('aria-expanded', 'false');
    q.value = n.name;
    showLineage(n.id, true);
  }
  q.addEventListener('input', drawSuggest);
  q.addEventListener('focus', () => { if (q.value.trim()) drawSuggest(); });
  q.addEventListener('keydown', e => {
    const items = sug.querySelectorAll('button');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!items.length) return;
      e.preventDefault();
      active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((b, i) => b.classList.toggle('active', i === active));
      items[active].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') { e.preventDefault(); pick(active < 0 ? 0 : active); }
    else if (e.key === 'Escape') { sug.classList.remove('show'); }
  });
  sug.addEventListener('mousedown', e => { const b = e.target.closest('button'); if (b) { e.preventDefault(); pick(+b.dataset.i); } });
  document.addEventListener('click', e => { if (!e.target.closest('.search')) sug.classList.remove('show'); });
  $('clear').addEventListener('click', () => { q.value = ''; drawSuggest(); q.focus(); });

  render();
  const hash = decodeURIComponent(location.hash.slice(1));
  if (hash && idx.byId.has(hash)) showLineage(hash, true);
})();
