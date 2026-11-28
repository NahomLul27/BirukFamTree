/* Admin editor. Changes are kept in the browser until you press Save,
   which commits data/family_tree.json to your GitHub repo through the GitHub API.
   Your host (GitHub Pages, Netlify, Cloudflare Pages, Vercel…) then redeploys the site. */
(() => {
  const $ = id => document.getElementById(id);
  const LS = 'ft_admin_settings', TOK = 'ft_admin_token';
  let data, idx, selId = null, dirty = 0, mode = null, sha = null, gh = null;
  const expanded = new Set();

  /* ---------- small utilities ---------- */
  const b64encode = str => { const bytes = new TextEncoder().encode(str); let bin = ''; bytes.forEach(b => bin += String.fromCharCode(b)); return btoa(bin); };
  const b64decode = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0)));
  function banner(el, type, html) { $(el).innerHTML = html ? `<div class="banner ${type}">${html}</div>` : ''; }
  function apiUrl() { return `https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}`; }
  function headers() { return { 'Authorization': 'Bearer ' + gh.token, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }; }
  function reindex() { idx = FT.index(data); }

  /* ---------- sign-in ---------- */
  function readSettings() {
    try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; }
  }
  function fillLogin() {
    const s = readSettings();
    if (s.owner) $('ghOwner').value = s.owner;
    if (s.repo) $('ghRepo').value = s.repo;
    if (s.branch) $('ghBranch').value = s.branch;
    if (s.path) $('ghPath').value = s.path;
    const t = localStorage.getItem(TOK) || sessionStorage.getItem(TOK);
    if (t) { $('ghToken').value = t; $('remember').checked = !!localStorage.getItem(TOK); }
  }

  async function signIn() {
    gh = { owner: $('ghOwner').value.trim(), repo: $('ghRepo').value.trim(), branch: $('ghBranch').value.trim() || 'main', path: $('ghPath').value.trim().replace(/^\/+/, '') || 'data/family_tree.json', token: $('ghToken').value.trim() };
    if (!gh.owner || !gh.repo || !gh.token) { banner('loginMsg', 'err', 'Fill in the owner, repository and token.'); return; }
    banner('loginMsg', 'info', 'Checking access…');
    $('signIn').disabled = true;
    try {
      const repoRes = await fetch(apiUrl(), { headers: headers() });
      if (repoRes.status === 401) throw new Error('GitHub did not accept the token. Check that it is copied correctly and has not expired.');
      if (repoRes.status === 404) throw new Error('Repository not found, or the token has no access to it. Check the owner and repository names.');
      if (!repoRes.ok) throw new Error('GitHub returned ' + repoRes.status + '.');
      const repo = await repoRes.json();
      if (repo.permissions && !repo.permissions.push) throw new Error('This token can read the repository but cannot write to it. Give it "Contents: Read and write" permission.');
      await loadFromGitHub();
      localStorage.setItem(LS, JSON.stringify({ owner: gh.owner, repo: gh.repo, branch: gh.branch, path: gh.path }));
      if ($('remember').checked) { localStorage.setItem(TOK, gh.token); sessionStorage.removeItem(TOK); }
      else { sessionStorage.setItem(TOK, gh.token); localStorage.removeItem(TOK); }
      mode = 'github';
      openEditor();
    } catch (e) {
      banner('loginMsg', 'err', FT.esc(e.message || e));
    } finally { $('signIn').disabled = false; }
  }

  async function loadFromGitHub() {
    const res = await fetch(`${apiUrl()}/contents/${gh.path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(gh.branch)}&t=${Date.now()}`, { headers: headers(), cache: 'no-store' });
    if (res.status === 404) throw new Error(`Could not find ${gh.path} on branch ${gh.branch}. Upload the site files to the repository first.`);
    if (!res.ok) throw new Error('Could not read the data file (' + res.status + ').');
    const file = await res.json();
    sha = file.sha;
    data = JSON.parse(b64decode(file.content));
  }

  async function startOffline() {
    try { data = await FT.load(); } catch (e) { banner('loginMsg', 'err', 'Could not load data/family_tree.json from this site. You can still use "Upload JSON" after opening the editor.'); data = { title: '', subtitle: '', root: { id: 'p001', name: 'Root', children: [] } }; }
    mode = 'offline';
    openEditor();
  }

  function openEditor() {
    reindex();
    expanded.clear();
    for (const [id, d] of idx.depth) if (d < 1) expanded.add(id);
    $('loginView').hidden = true; $('editorView').hidden = false;
    $('modeText').textContent = mode === 'github'
      ? `Connected to ${gh.owner}/${gh.repo} (${gh.branch}). Saving updates the live site after your host redeploys, usually within a minute or two.`
      : 'Offline mode: your changes are not published. Press "Download JSON" and replace data/family_tree.json in your repository to publish them.';
    $('fTitle').value = data.title || ''; $('fSubtitle').value = data.subtitle || '';
    dirty = 0; updateSaveBar(); drawTree(); select(null);
  }

  /* ---------- dirty / save ---------- */
  function touch() { dirty++; updateSaveBar(); }
  function updateSaveBar() {
    const bar = $('saveBar');
    if (!dirty) { bar.hidden = true; return; }
    bar.hidden = false;
    bar.innerHTML = mode === 'github'
      ? `<div class="row" style="align-items:center;justify-content:space-between">
           <span><span class="dirty-dot"></span><b>${dirty}</b> unsaved change${dirty > 1 ? 's' : ''}</span>
           <span class="row" style="align-items:center;flex:1;justify-content:flex-end">
             <input id="commitMsg" placeholder="Describe the change (optional)" style="flex:1;max-width:360px;padding:8px 12px;border:1px solid var(--line);border-radius:8px">
             <button class="btn btn-primary btn-small" id="save">Save &amp; publish</button>
           </span></div>`
      : `<span class="dirty-dot"></span><b>${dirty}</b> unsaved change${dirty > 1 ? 's' : ''}. Press <b>Download JSON</b> to keep them.`;
    const s = $('save'); if (s) s.onclick = save;
  }

  async function save() {
    const btn = $('save'); btn.disabled = true; btn.textContent = 'Saving…';
    try {
      const body = {
        message: ($('commitMsg').value.trim() || 'Update family tree') + ' (via admin page)',
        content: b64encode(JSON.stringify(data, null, 1) + '\n'),
        sha, branch: gh.branch
      };
      const res = await fetch(`${apiUrl()}/contents/${gh.path.split('/').map(encodeURIComponent).join('/')}`, { method: 'PUT', headers: { ...headers(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (res.status === 409 || res.status === 422) throw new Error('The file was changed somewhere else since you opened the editor. Download your copy as a backup, then reload this page and redo the changes.');
      if (!res.ok) throw new Error('GitHub refused the save (' + res.status + '). ' + ((await res.json().catch(() => ({}))).message || ''));
      const out = await res.json();
      sha = out.content.sha;
      dirty = 0; updateSaveBar();
      banner('msg', 'ok', 'Saved. The public site will show the changes once your host finishes redeploying.');
    } catch (e) {
      banner('msg', 'err', FT.esc(e.message || e));
      btn.disabled = false; btn.textContent = 'Save & publish';
    }
  }

  window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- tree ---------- */
  function drawTree() {
    function li(n) {
      const d = idx.depth.get(n.id), b = idx.branch.get(n.id), open = expanded.has(n.id), k = n.children.length;
      return `<li style="--c:${FT.color(idx, b)}">
        ${k ? `<button class="toggle" data-t="${n.id}" aria-label="${open ? 'Collapse' : 'Expand'}" aria-expanded="${open}">${open ? '▾' : '▸'}</button>` : '<span class="toggle"></span>'}
        <button class="person${d === 0 ? ' root' : ''}${n.id === selId ? ' sel' : ''}" data-id="${n.id}" style="--c:${FT.color(idx, b)}">
          <span class="dot"></span><span class="nm${n.uncertain_reading ? ' unc' : ''}">${FT.esc(n.name)}</span>
          ${k ? `<span class="count">${k}</span>` : ''}</button>
        ${k && open ? `<ul style="--c:${FT.color(idx, d === 0 ? -1 : b)}">${n.children.map(li).join('')}</ul>` : ''}
      </li>`;
    }
    $('atree').innerHTML = li(idx.root);
  }
  $('atree').addEventListener('click', e => {
    const t = e.target.closest('[data-t]');
    if (t) { const id = t.dataset.t; expanded.has(id) ? expanded.delete(id) : expanded.add(id); drawTree(); return; }
    const p = e.target.closest('.person');
    if (p) select(p.dataset.id);
  });
  $('expandAll').onclick = () => { idx.byId.forEach((n, id) => expanded.add(id)); drawTree(); };
  $('collapseAll').onclick = () => { expanded.clear(); expanded.add(idx.root.id); drawTree(); };

  function revealPath(id) { FT.ancestors(idx, id).forEach(a => expanded.add(a.id)); expanded.delete(id); if ((idx.byId.get(id)?.children || []).length) expanded.add(id); }

  function scrollToSel() {
    const el = $('atree').querySelector(`.person[data-id="${CSS.escape(selId)}"]`);
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  /* ---------- filter ---------- */
  $('filter').addEventListener('input', () => {
    const r = FT.search(idx, $('filter').value, 24);
    $('filterResults').innerHTML = $('filter').value.trim()
      ? (r.length ? r.map(n => `<button class="chip" data-id="${n.id}" title="${FT.esc(FT.ancestors(idx, n.id).map(a => a.name).join(' → '))}">${FT.esc(n.name)} <span class="small">· gen ${idx.depth.get(n.id)}</span></button>`).join('') : '<span class="small">No matches</span>')
      : '';
  });
  $('filterResults').addEventListener('click', e => {
    const c = e.target.closest('[data-id]'); if (!c) return;
    revealPath(c.dataset.id); select(c.dataset.id); scrollToSel();
  });

  /* ---------- selection & form ---------- */
  function select(id) {
    selId = id;
    const n = id && idx.byId.get(id);
    $('noSel').hidden = !!n; $('selForm').hidden = !n;
    drawTree();
    if (!n) return;
    const chain = FT.ancestors(idx, id);
    $('selPath').textContent = FT.genLabel(idx.depth.get(id)) + (chain.length > 1 ? ' · ' + chain.slice(0, -1).map(a => a.name).join(' → ') : '');
    $('selName').textContent = n.name;
    $('fName').value = n.name || ''; $('fLatin').value = n.latin || ''; $('fNote').value = n.note || ''; $('fUnc').checked = !!n.uncertain_reading;
    $('del').hidden = idx.depth.get(id) === 0; $('moveField').hidden = idx.depth.get(id) === 0;
    $('moveQ').value = ''; $('moveResults').innerHTML = ''; $('newChild').value = '';
    drawKids(n);
  }

  function drawKids(n) {
    $('kidsOrder').innerHTML = n.children.length > 1
      ? `<div class="small" style="margin-bottom:6px">Order of children</div>` + n.children.map((c, i) =>
        `<div class="row" style="align-items:center;margin-bottom:4px"><span style="flex:1">${FT.esc(c.name)}</span>
          <button class="btn btn-ghost btn-small" data-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
          <button class="btn btn-ghost btn-small" data-down="${i}" ${i === n.children.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button></div>`).join('') + '<div style="height:10px"></div>'
      : '';
  }
  $('kidsOrder').addEventListener('click', e => {
    const n = idx.byId.get(selId), up = e.target.closest('[data-up]'), down = e.target.closest('[data-down]');
    if (!n || (!up && !down)) return;
    const i = +(up ? up.dataset.up : down.dataset.down), j = up ? i - 1 : i + 1;
    [n.children[i], n.children[j]] = [n.children[j], n.children[i]];
    reindex(); touch(); drawKids(n); drawTree();
  });

  function bindField(el, key, transform = v => v) {
    $(el).addEventListener('input', () => {
      const n = idx.byId.get(selId); if (!n) return;
      const v = transform($(el).type === 'checkbox' ? $(el).checked : $(el).value);
      if (key === 'name') n.name = v;
      else if (v === '' || v === false) delete n[key]; else n[key] = v;
      if (key === 'name') $('selName').textContent = n.name || '(no name)';
      touch(); drawTree();
    });
  }
  bindField('fName', 'name', v => v.replace(/\s+/g, ' ').trimStart());
  bindField('fLatin', 'latin', v => v.trim());
  bindField('fNote', 'note', v => v.trim());
  bindField('fUnc', 'uncertain_reading');
  $('fName').addEventListener('blur', () => { const n = idx.byId.get(selId); if (n && !n.name.trim()) { n.name = 'Unnamed'; $('fName').value = n.name; drawTree(); } else if (n) n.name = n.name.trim(); });

  $('fTitle').addEventListener('input', () => { data.title = $('fTitle').value; touch(); });
  $('fSubtitle').addEventListener('input', () => { data.subtitle = $('fSubtitle').value; touch(); });

  function addChildren() {
    const n = idx.byId.get(selId); if (!n) return;
    const names = $('newChild').value.split(/[,،፣]/).map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!names.length) { $('newChild').focus(); return; }
    names.forEach(name => n.children.push({ id: FT.newId(idx), name, children: [] }));
    reindex(); expanded.add(n.id); touch(); select(n.id);
    banner('msg', 'ok', `Added ${names.length} ${names.length > 1 ? 'children' : 'child'} under ${FT.esc(n.name)}.`);
    $('newChild').focus();
  }
  $('addChild').onclick = addChildren;
  $('newChild').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addChildren(); } });

  $('moveQ').addEventListener('input', () => {
    const n = idx.byId.get(selId); if (!n) return;
    const own = new Set(); (function w(x) { own.add(x.id); x.children.forEach(w); })(n);
    const r = FT.search(idx, $('moveQ').value, 12).filter(p => !own.has(p.id));
    $('moveResults').innerHTML = $('moveQ').value.trim() ? (r.length ? r.map(p => `<button class="chip" data-to="${p.id}" title="${FT.esc(FT.ancestors(idx, p.id).map(a => a.name).join(' → '))}">${FT.esc(p.name)} <span class="small">· gen ${idx.depth.get(p.id)}</span></button>`).join('') : '<span class="small">No matches</span>') : '';
  });
  $('moveResults').addEventListener('click', e => {
    const c = e.target.closest('[data-to]'); if (!c) return;
    const n = idx.byId.get(selId), oldP = idx.parent.get(selId), newP = idx.byId.get(c.dataset.to);
    if (!confirm(`Move ${n.name} (and everyone below them) under ${newP.name}?`)) return;
    oldP.children.splice(oldP.children.indexOf(n), 1);
    newP.children.push(n);
    reindex(); revealPath(n.id); touch(); select(n.id); scrollToSel();
    banner('msg', 'ok', `Moved ${FT.esc(n.name)} under ${FT.esc(newP.name)}.`);
  });

  $('del').onclick = () => {
    const n = idx.byId.get(selId), p = idx.parent.get(selId); if (!n || !p) return;
    const below = idx.size.get(n.id) - 1;
    const msg = below ? `Delete ${n.name} AND the ${below} people listed below them? This cannot be undone after saving.` : `Delete ${n.name}?`;
    if (!confirm(msg)) return;
    p.children.splice(p.children.indexOf(n), 1);
    reindex(); touch(); select(p.id);
    banner('msg', 'ok', `Deleted ${FT.esc(n.name)}${below ? ' and ' + below + ' descendants' : ''}.`);
  };

  /* ---------- download / upload ---------- */
  $('download').onclick = () => {
    const blob = new Blob([JSON.stringify(data, null, 1) + '\n'], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'family_tree.json' });
    document.body.appendChild(a); a.click(); a.remove();
    if (mode === 'offline') { dirty = 0; updateSaveBar(); }
  };
  $('upload').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (!d.root || !d.root.name) throw new Error('This file does not look like a family tree file (no "root").');
      if (!confirm('Replace the whole tree in the editor with this file?')) return;
      data = d; reindex(); touch(); select(null);
      $('fTitle').value = data.title || ''; $('fSubtitle').value = data.subtitle || '';
      banner('msg', 'ok', 'File loaded. ' + (mode === 'github' ? 'Press Save & publish to make it live.' : ''));
    } catch (err) { banner('msg', 'err', FT.esc(err.message)); }
    e.target.value = '';
  });

  $('signOut').onclick = () => {
    if (dirty && !confirm('You have unsaved changes. Sign out anyway?')) return;
    dirty = 0; localStorage.removeItem(TOK); sessionStorage.removeItem(TOK); location.reload();
  };

  /* ---------- start ---------- */
  $('signIn').onclick = signIn;
  $('offline').onclick = startOffline;
  ['ghOwner', 'ghRepo', 'ghBranch', 'ghPath', 'ghToken'].forEach(id => $(id).addEventListener('keydown', e => { if (e.key === 'Enter') signIn(); }));
  fillLogin();
  $('loginView').hidden = false;
  // Pre-fill owner/repo when the site runs on GitHub Pages (owner.github.io/repo)
  if (!$('ghOwner').value && location.hostname.endsWith('.github.io')) {
    $('ghOwner').value = location.hostname.split('.')[0];
    const seg = location.pathname.split('/').filter(Boolean)[0];
    if (seg && !seg.endsWith('.html')) $('ghRepo').value = seg;
  }
  if ($('ghToken').value && $('ghOwner').value && $('ghRepo').value) signIn();
})();
