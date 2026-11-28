/* Shared helpers: loading the tree, indexing it and searching it. */
const FT = (() => {
  const DATA_URL = 'data/family_tree.json';
  const BRANCH_COLORS = ['var(--b1)', 'var(--b2)', 'var(--b3)', 'var(--b4)', '#6b4c8a', '#2a7a7a'];

  async function load() {
    const res = await fetch(DATA_URL + '?v=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('Could not load ' + DATA_URL + ' (' + res.status + ')');
    return res.json();
  }

  /* Build lookup tables: id -> node, id -> parent, id -> depth, id -> branch index */
  function index(data) {
    const byId = new Map(), parent = new Map(), depth = new Map(), branch = new Map(), size = new Map();
    let maxDepth = 0;
    (function walk(n, p, d, b) {
      if (!Array.isArray(n.children)) n.children = [];
      byId.set(n.id, n); parent.set(n.id, p); depth.set(n.id, d); branch.set(n.id, b);
      if (d > maxDepth) maxDepth = d;
      let s = 1;
      n.children.forEach((c, i) => { s += walk(c, n, d + 1, d === 0 ? i : b); });
      size.set(n.id, s);
      return s;
    })(data.root, null, 0, -1);
    return { root: data.root, byId, parent, depth, branch, size, maxDepth, total: byId.size };
  }

  function color(idx, branchIndex) {
    return branchIndex < 0 ? 'var(--ink)' : BRANCH_COLORS[branchIndex % BRANCH_COLORS.length];
  }

  function ancestors(idx, id) {
    const chain = [];
    let n = idx.byId.get(id);
    while (n) { chain.unshift(n); n = idx.parent.get(n.id); }
    return chain;
  }

  /* Ethiopic spelling variants that sound the same are treated as equal in search:
     ሠ→ሰ, ሐ/ኀ→ሀ, ዐ→አ, ፀ→ጸ (whole 8-letter series). Titles are ignored. */
  const SERIES = [[0x1220, 0x1230], [0x1210, 0x1200], [0x1280, 0x1200], [0x12D0, 0x12A0], [0x1340, 0x1338]];
  function norm(s) {
    if (!s) return '';
    let out = '';
    for (const ch of s.normalize('NFC')) {
      let cp = ch.codePointAt(0);
      for (const [from, to] of SERIES) {
        if (cp >= from && cp < from + 8) { cp = to + (cp - from); break; }
      }
      out += String.fromCodePoint(cp);
    }
    return out.toLowerCase()
      .replace(/(ወ\/ሮ|ወ\/ት|ዶ\/ር|አቶ|መምሬ)/g, ' ')
      .replace(/[\/.,»"“”〃]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }

  function search(idx, q, limit = 30) {
    const nq = norm(q);
    if (!nq) return [];
    const res = [];
    for (const n of idx.byId.values()) {
      const hay = norm(n.name) + ' ' + norm(n.latin || '');
      const pos = hay.indexOf(nq);
      if (pos < 0) continue;
      const starts = pos === 0 || hay[pos - 1] === ' ';
      res.push({ n, score: (starts ? 0 : 10) + idx.depth.get(n.id) });
    }
    res.sort((a, b) => a.score - b.score);
    return res.slice(0, limit).map(r => r.n);
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function genLabel(d) { return d === 0 ? 'Root' : 'Generation ' + d; }

  function newId(idx) {
    let id;
    do { id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); } while (idx && idx.byId.has(id));
    return id;
  }

  return { load, index, color, ancestors, norm, search, esc, genLabel, newId };
})();
