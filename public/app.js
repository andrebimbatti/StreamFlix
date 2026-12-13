// StreamFlix — front-end (JS puro, sem build)

// O projeto se chamava "Trilha": migra as preferências salvas (perfil, velocidade, legenda...).
for (const k of Object.keys(localStorage)) {
  if (k.startsWith('trilha.')) {
    const nk = 'streamflix.' + k.slice(7);
    if (localStorage.getItem(nk) == null) localStorage.setItem(nk, localStorage.getItem(k));
    localStorage.removeItem(k);
  }
}

// ---------- utilidades ----------
const $ = (s, r = document) => r.querySelector(s);

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') for (const [sk, sv] of Object.entries(v)) el.style.setProperty(sk, sv);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'svg') el.innerHTML = v; // apenas ícones estáticos deste arquivo
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const I = {
  play: '<svg viewBox="0 0 24 24"><path d="M7 5l12 7-12 7z" fill="currentColor"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  drive: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="3"/><path d="M7 14h.01M11 14h6"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M19 6l-9 6 9 6zM5 5v14"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M5 6l9 6-9 6zM19 5v14"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/></svg>',
  refresh: '<svg viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/></svg>',
  file: '<svg viewBox="0 0 24 24"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  reset: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5"/></svg>',
  done: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/></svg>',
};
const icon = (name) => h('span', { svg: I[name], style: { display: 'inline-flex' } });

const qs = (o) => new URLSearchParams(o).toString();
const enc = encodeURIComponent;

async function api(url, { method = 'GET', body } = {}) {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Erro ${res.status}`);
  return data;
}

function toast(msg, kind = 'ok', ms = 3500) {
  const t = h('div', { class: `toast ${kind}` }, msg);
  $('#toasts').append(t);
  setTimeout(() => t.remove(), ms);
}

function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const hh = Math.floor(sec / 3600);
  const mm = Math.floor((sec % 3600) / 60);
  const ss = String(sec % 60).padStart(2, '0');
  return hh ? `${hh}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
}

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const bar = (p, cls = '') => h('div', { class: `bar ${cls}` }, h('i', { style: { '--p': `${Math.min(100, Math.max(0, p))}%` } }));

const GRADS = [
  ['#7C5CFF', '#22D3B6'],
  ['#FF5C7A', '#FFB547'],
  ['#2563EB', '#22D3B6'],
  ['#A855F7', '#FF5C7A'],
  ['#0EA5A4', '#FFB547'],
  ['#5B3FE0', '#FF8BD1'],
  ['#E8663D', '#7C5CFF'],
];
const hashStr = (s) => [...s].reduce((x, c) => (x * 31 + c.codePointAt(0)) | 0, 7) >>> 0;
const initials = (name) =>
  name
    .replace(/[\[\(].*?[\]\)]/g, '')
    .split(/[\s\-_.]+/)
    .filter((w) => /^\p{L}/u.test(w) && w.length > 2 && !STOP.has(w.toLowerCase()))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || name.slice(0, 2).toUpperCase();
const STOP = new Set(['para', 'com', 'dos', 'das', 'como', 'sem', 'por', 'uma', 'the', 'and', 'for', 'curso']);

function coverEl(course) {
  const name = course.name || course.courseName || '';
  const [a, b] = GRADS[hashStr(name) % GRADS.length];
  const el = h(
    'div',
    { class: 'cover', style: { '--ga': a, '--gb': b } },
    h('div', { class: 'cover-gen' }, h('span', { class: 'cover-initials' }, initials(name)), h('span', { class: 'cover-title' }, name))
  );
  if (course.cover) {
    const img = h('img', { src: course.cover, alt: '', loading: 'lazy' });
    img.addEventListener('error', () => img.remove());
    el.append(img);
  }
  return el;
}

const avatar = (p, cls = 'avatar-lg') => h('span', { class: `avatar ${cls}`, style: { '--c': p.color } }, (p.name || '?').trim()[0] || '?');

// ---------- menus e diálogos ----------
function openMenu(anchor, items) {
  closeMenu();
  const m = h(
    'div',
    { class: 'menu', role: 'menu' },
    items.map((it) =>
      h('button', { type: 'button', class: it.danger ? 'danger' : '', onclick: () => (closeMenu(), it.run()) }, icon(it.icon), it.label)
    )
  );
  document.body.append(m);
  const r = anchor.getBoundingClientRect();
  const w = m.offsetWidth;
  m.style.left = `${Math.max(8, Math.min(r.right - w, innerWidth - w - 8))}px`;
  m.style.top = `${r.bottom + 6 + m.offsetHeight > innerHeight ? r.top - m.offsetHeight - 6 : r.bottom + 6}px`;
  setTimeout(() => document.addEventListener('click', closeMenu, { once: true }));
}
function closeMenu() {
  document.querySelectorAll('.menu').forEach((m) => m.remove());
}

function modal({ title, body, actions = [], small = false, onclose }) {
  const dlg = h('dialog', { class: `dialog ${small ? 'small' : ''}` });
  const close = (v) => {
    dlg.close();
    dlg.remove();
    onclose?.(v);
  };
  dlg.append(
    h('div', { class: 'dlg-head' }, h('h2', {}, title), h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Fechar', svg: I.x, onclick: () => close() })),
    ...[body, actions.length ? h('div', { class: 'dlg-foot' }, actions) : null].filter(Boolean)
  );
  dlg.addEventListener('cancel', (e) => (e.preventDefault(), close()));
  document.body.append(dlg);
  dlg.showModal();
  return { dlg, close };
}

function ask({ title, message, input, confirm = 'Confirmar', danger = false, checkbox }) {
  return new Promise((resolve) => {
    let done = false;
    const field = input != null ? h('input', { class: 'input', value: input, maxlength: 120 }) : null;
    const cb = checkbox ? h('input', { type: 'checkbox' }) : null;
    const finish = (v) => {
      if (done) return;
      done = true;
      m.close(v);
      resolve(v);
    };
    const m = modal({
      title,
      small: true,
      body: h(
        'div',
        { class: 'dlg-body' },
        message ? h('p', { class: 'muted', style: { margin: '0 0 12px' } }, message) : null,
        field,
        cb ? h('label', { class: 'row', style: { 'margin-top': '10px', 'font-size': '14px' } }, cb, checkbox) : null
      ),
      actions: [
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => finish(null) }, 'Cancelar'),
        h(
          'button',
          {
            class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`,
            type: 'button',
            onclick: () => finish(field ? field.value.trim() || null : cb ? { checked: cb.checked } : true),
          },
          confirm
        ),
      ],
      onclose: () => !done && ((done = true), resolve(null)),
    });
    if (field) {
      field.focus();
      field.select();
      field.addEventListener('keydown', (e) => e.key === 'Enter' && finish(field.value.trim() || null));
    }
  });
}

// ---------- estado e rotas ----------
const state = {
  profiles: [],
  profileId: Number(localStorage.getItem('streamflix.profile')) || null,
  cleanup: null,
  player: null,
  nav: 0,
};
const profile = () => state.profiles.find((p) => p.id === state.profileId);

async function loadProfiles() {
  state.profiles = await api('/api/profiles');
}

function setProfile(id) {
  state.profileId = id;
  localStorage.setItem('streamflix.profile', String(id));
}

const routes = [
  [/^#?\/?$/, viewHome],
  [/^#\/curso\/(\d+)$/, viewCourse],
  [/^#\/assistir\/(\d+)\/(.+)$/, viewPlayer],
  [/^#\/ajustes$/, viewSettings],
  [/^#\/perfis$/, viewProfiles],
];

function updateChrome(hash) {
  const p = profile();
  const chip = $('#profile-chip');
  chip.replaceChildren(p ? p.name.trim()[0] : '?');
  chip.style.setProperty('--c', p?.color || '#7C5CFF');
  chip.title = p ? `${p.name} — trocar perfil` : 'Escolher perfil';
  const onProfiles = hash.startsWith('#/perfis');
  $('#btn-add').classList.toggle('hidden', onProfiles);
  $('#btn-install').classList.toggle('hidden', onProfiles || !install.event || !!localStorage.getItem('streamflix.installDismissed'));
  chip.classList.toggle('hidden', onProfiles);
  document.querySelectorAll('.topnav a').forEach((a) => {
    const key = a.dataset.nav;
    a.classList.toggle('active', (key === 'home' && /^#?\/?$|^#\/curso/.test(hash)) || (key === 'settings' && hash.startsWith('#/ajustes')));
  });
}

async function router() {
  const hash = location.hash || '#/';
  closeMenu();

  // Trocar de aula no mesmo curso não recria o player (mantém tela cheia).
  const pm = hash.match(/^#\/assistir\/(\d+)\/(.+)$/);
  if (pm && state.player && state.player.courseId === Number(pm[1])) {
    state.player.load(decodeURIComponent(pm[2]));
    return;
  }

  if (state.cleanup) {
    try {
      state.cleanup();
    } catch {}
    state.cleanup = null;
    state.player = null;
  }

  const token = ++state.nav;
  if (!state.profiles.length) await loadProfiles();
  if (!profile() && !hash.startsWith('#/perfis')) {
    location.replace('#/perfis');
    return;
  }
  updateChrome(hash);

  const view = $('#view');
  for (const [re, fn] of routes) {
    const m = hash.match(re);
    if (!m) continue;
    const slow = setTimeout(() => token === state.nav && view.replaceChildren(h('div', { class: 'loading' }, h('div', { class: 'spinner' }))), 150);
    try {
      const out = await fn(m);
      clearTimeout(slow);
      if (token !== state.nav) return out?.cleanup?.();
      view.replaceChildren(out.node || out);
      window.scrollTo({ top: 0, behavior: 'instant' });
      out.mounted?.();
      state.cleanup = out.cleanup || null;
    } catch (err) {
      clearTimeout(slow);
      if (token !== state.nav) return;
      view.replaceChildren(
        h('div', { class: 'error-box' }, h('h2', {}, 'Ops, algo deu errado'), h('p', {}, err.message), h('a', { class: 'btn', href: '#/' }, 'Voltar ao início'))
      );
    }
    return;
  }
  location.replace('#/');
}

const rerender = () => {
  state.player = null;
  router();
};

// ---------- tela: perfis ----------
const COLORS = ['#7C5CFF', '#22D3B6', '#FFB547', '#FF5C7A', '#3B82F6', '#A855F7', '#10B981', '#F97316'];

async function viewProfiles() {
  await loadProfiles();
  const grid = h(
    'div',
    { class: 'who-grid' },
    state.profiles.map((p) =>
      h(
        'button',
        {
          class: 'who-item',
          type: 'button',
          onclick: () => {
            setProfile(p.id);
            location.hash = '#/';
          },
        },
        avatar(p),
        p.name
      )
    ),
    h(
      'button',
      {
        class: 'who-item who-add',
        type: 'button',
        onclick: async () => {
          const name = await ask({ title: 'Novo perfil', message: 'Como esse perfil vai se chamar?', input: '', confirm: 'Criar' });
          if (!name) return;
          const p = await api('/api/profiles', { method: 'POST', body: { name, color: COLORS[state.profiles.length % COLORS.length] } });
          setProfile(p.id);
          await loadProfiles();
          location.hash = '#/';
        },
      },
      h('span', { class: 'avatar avatar-lg', svg: I.plus }),
      'Adicionar'
    )
  );
  return h(
    'div',
    { class: 'who' },
    h('div', {}, h('img', { src: '/assets/logo-mark.svg', width: 56, height: 56, alt: '', style: { 'margin-bottom': '18px' } }), h('h1', {}, 'Quem está estudando?'), grid)
  );
}

// ---------- tela: início ----------
async function viewHome() {
  const data = await api('/api/courses?' + qs({ profile: state.profileId }));
  const p = profile();

  if (!data.courses.length) {
    return h(
      'div',
      { class: 'page' },
      h(
        'div',
        { class: 'empty' },
        h('div', {}, h('img', { src: '/assets/icon-512.png', alt: '' })),
        h('h1', {}, 'Seus cursos começam aqui'),
        h('p', {}, 'Aponte uma pasta do seu computador com aulas em vídeo. O StreamFlix organiza tudo em módulos e lembra exatamente onde você parou.'),
        h('button', { class: 'btn btn-primary btn-lg', type: 'button', onclick: () => openAddDialog() }, icon('plus'), 'Adicionar minha primeira pasta')
      )
    );
  }

  const totalDone = data.courses.reduce((n, c) => n + c.completed, 0);
  const totalLessons = data.courses.reduce((n, c) => n + c.lessons, 0);
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';

  const page = h(
    'div',
    { class: 'page' },
    h(
      'div',
      { class: 'greet' },
      h('div', {}, h('h1', {}, `${hello}, `, h('em', {}, p.name), '.'), h('p', {}, `${totalDone} de ${totalLessons} aulas concluídas em ${data.courses.length} cursos.`))
    )
  );

  if (data.continue.length) {
    page.append(
      h(
        'section',
        { class: 'section' },
        h('div', { class: 'section-head' }, h('h2', {}, 'Continuar assistindo')),
        h('div', { class: 'row-scroll' }, data.continue.map(continueCard))
      )
    );
  }

  const grid = h('div', { class: 'grid' }, data.courses.map(courseCard), addCard());
  const search = h('input', {
    class: 'search',
    type: 'search',
    placeholder: 'Buscar curso…',
    'aria-label': 'Buscar curso',
    oninput: (e) => {
      const term = e.target.value.trim().toLowerCase();
      grid.querySelectorAll('.card[data-name]').forEach((c) => c.classList.toggle('hidden', term && !c.dataset.name.includes(term)));
    },
  });
  page.append(
    h('section', { class: 'section' }, h('div', { class: 'section-head' }, h('h2', {}, 'Meus cursos', h('span', { class: 'count' }, data.courses.length)), search), grid)
  );

  if (data.scanning) {
    const t = setTimeout(() => location.hash === '#/' && rerender(), 4000);
    return { node: page, cleanup: () => clearTimeout(t) };
  }
  return page;
}

function continueCard(c) {
  const p = c.duration ? pct(c.position, c.duration) : 0;
  return h(
    'a',
    { class: 'cont', href: `#/assistir/${c.courseId}/${enc(c.file)}` },
    h('div', { style: { position: 'relative' } }, coverEl(c), h('div', { style: { position: 'absolute', left: 0, right: 0, bottom: 0 } }, bar(p))),
    h(
      'div',
      { class: 'cont-body' },
      h('div', { class: 'kicker' }, c.courseName),
      h('div', { class: 'cont-title', title: c.title }, c.title),
      bar(pct(c.completed, c.lessons), 'round mint'),
      h('div', { class: 'cont-meta' }, h('span', {}, `${c.completed}/${c.lessons} aulas`), h('span', {}, c.position > 5 ? `parou em ${fmtTime(c.position)}` : 'próxima aula'))
    )
  );
}

function courseCard(c) {
  const p = pct(c.completed, c.lessons);
  const menuBtn = h('button', {
    class: 'icon-btn card-menu',
    type: 'button',
    'aria-label': 'Opções do curso',
    svg: I.more,
    onclick: (e) => {
      e.preventDefault();
      e.stopPropagation();
      openMenu(e.currentTarget, courseActions(c));
    },
  });
  return h(
    'a',
    { class: 'card', href: `#/curso/${c.id}`, 'data-name': c.name.toLowerCase(), title: c.path },
    h('div', { style: { position: 'relative' } }, coverEl(c), c.error ? h('span', { class: 'badge-error' }, 'pasta indisponível') : null, bar(p)),
    h(
      'div',
      { class: 'card-body' },
      h('h3', { class: 'card-title' }, c.name),
      h('div', { class: 'card-meta' }, p === 100 ? h('span', { class: 'done' }, '✓ concluído') : `${c.completed} de ${c.lessons} aulas · ${p}%`)
    ),
    menuBtn
  );
}

function addCard() {
  return h(
    'button',
    { class: 'card-add', type: 'button', onclick: () => openAddDialog() },
    h('div', {}, h('div', { class: 'plus', svg: I.plus }), 'Adicionar curso', h('div', { class: 'muted', style: { 'font-weight': 500, 'font-size': '13px' } }, 'de qualquer pasta do PC'))
  );
}

function courseActions(c, { onChange = rerender } = {}) {
  return [
    {
      icon: 'edit',
      label: 'Renomear',
      run: async () => {
        const name = await ask({ title: 'Renomear curso', input: c.name, confirm: 'Salvar' });
        if (!name) return;
        await api(`/api/courses/${c.id}`, { method: 'PATCH', body: { name } }).catch((e) => toast(e.message, 'err'));
        onChange();
      },
    },
    {
      icon: 'refresh',
      label: 'Reescanear pasta',
      run: async () => {
        const r = await api(`/api/courses/${c.id}/rescan`, { method: 'POST' }).catch((e) => ({ error: e.message }));
        r.error ? toast(r.error, 'err', 6000) : toast(`Pasta relida: ${r.lessons} aulas.`);
        onChange();
      },
    },
    {
      icon: 'reset',
      label: 'Zerar meu progresso',
      run: async () => {
        if (!(await ask({ title: 'Zerar progresso?', message: `Todas as aulas de "${c.name}" voltam a ficar não assistidas neste perfil.`, confirm: 'Zerar', danger: true }))) return;
        await api('/api/progress/clear', { method: 'POST', body: { profile: state.profileId, course: c.id } });
        toast('Progresso zerado.');
        onChange();
      },
    },
    {
      icon: 'trash',
      label: 'Remover do StreamFlix',
      danger: true,
      run: async () => {
        const ok = await ask({
          title: 'Remover curso?',
          message: `"${c.name}" sai da lista. Nenhum arquivo é apagado do seu PC, e se você adicionar a pasta de novo o progresso volta.`,
          confirm: 'Remover',
          danger: true,
        });
        if (!ok) return;
        await api(`/api/courses/${c.id}`, { method: 'DELETE' });
        toast('Curso removido.');
        location.hash === '#/' ? rerender() : (location.hash = '#/');
      },
    },
  ];
}

// ---------- tela: curso ----------
async function viewCourse(m) {
  const id = Number(m[1]);
  const d = await api(`/api/courses/${id}?` + qs({ profile: state.profileId }));
  const open = new Set();
  const resumeModule = d.resume ? d.tree.findIndex((mod) => mod.lessons.some((l) => l.file === d.resume.file)) : 0;
  if (d.tree.length <= 4) d.tree.forEach((_, i) => open.add(i));
  else open.add(Math.max(0, resumeModule));

  const page = h('div', { class: 'page' });

  const render = () => {
    const done = Object.values(d.progress).filter((p) => p.completed).length;
    const total = d.tree.reduce((n, mod) => n + mod.lessons.length, 0);
    const p = pct(done, total);
    const resumeLabel = !d.resume ? 'Rever do início' : d.resume.started ? 'Continuar' : 'Começar curso';
    const resumeFile = d.resume?.file || d.tree[0]?.lessons[0]?.file;

    const hero = h(
      'section',
      { class: 'hero' },
      h('div', { class: 'hero-bg' }, coverEl(d)),
      h(
        'div',
        { class: 'hero-inner' },
        coverEl(d),
        h(
          'div',
          {},
          h('div', { class: 'kicker' }, 'Curso'),
          h('h1', {}, d.name),
          h('div', { class: 'path', title: 'Pasta no seu PC' }, d.path),
          h(
            'div',
            { class: 'hero-stats' },
            h('span', {}, h('b', {}, d.tree.length), ' módulos'),
            h('span', {}, h('b', {}, total), ' aulas'),
            h('span', {}, h('b', {}, done), ' concluídas')
          ),
          h('div', { class: 'hero-progress' }, bar(p, 'round mint'), h('span', {}, `${p}%`)),
          h(
            'div',
            { class: 'hero-actions' },
            resumeFile
              ? h(
                  'a',
                  { class: 'btn btn-primary btn-lg', href: `#/assistir/${d.id}/${enc(resumeFile)}` },
                  icon('play'),
                  resumeLabel,
                  d.resume?.started ? h('span', { style: { opacity: 0.7, 'font-weight': 500, 'max-width': '260px', overflow: 'hidden', 'text-overflow': 'ellipsis' } }, `· ${d.resume.title}`) : null
                )
              : null,
            h('button', {
              class: 'btn',
              type: 'button',
              'aria-label': 'Mais opções',
              svg: I.more + '<span>Opções</span>',
              onclick: (e) => openMenu(e.currentTarget, courseActions(d)),
            })
          ),
          d.error ? h('div', { class: 'warn' }, `Não consegui ler a pasta agora: ${d.error}. A lista abaixo é da última leitura.`) : null
        )
      )
    );

    let n = 0;
    const modules = h(
      'div',
      { class: 'modules' },
      d.tree.map((mod, mi) => {
        const doneM = mod.lessons.filter((l) => d.progress[l.file]?.completed).length;
        const full = doneM === mod.lessons.length;
        const el = h('div', { class: `module ${open.has(mi) ? 'open' : ''}` });
        const head = h(
          'button',
          {
            class: 'module-head',
            type: 'button',
            'aria-expanded': String(open.has(mi)),
            onclick: () => {
              open.has(mi) ? open.delete(mi) : open.add(mi);
              el.classList.toggle('open');
              head.setAttribute('aria-expanded', String(open.has(mi)));
            },
          },
          h('span', { class: 'chev', svg: I.chev }),
          h('span', { class: 'module-name' }, mod.name),
          h('span', { class: 'module-mini' }, bar(pct(doneM, mod.lessons.length), 'round mint')),
          h('span', { class: `module-count ${full ? 'full' : ''}` }, `${doneM}/${mod.lessons.length}`),
          h('span', {
            class: 'icon-btn',
            role: 'button',
            tabindex: 0,
            title: full ? 'Desmarcar módulo' : 'Marcar módulo como concluído',
            svg: I.done,
            onclick: (e) => {
              e.stopPropagation();
              mark(mod.lessons.map((l) => l.file), !full);
            },
          })
        );
        const body = h(
          'div',
          { class: 'module-body' },
          mod.lessons.map((l) => {
            n++;
            const pr = d.progress[l.file] || {};
            const partial = !pr.completed && pr.position > 5 && pr.duration ? pct(pr.position, pr.duration) : 0;
            return h(
              'a',
              { class: `lesson ${pr.completed ? 'done' : ''}`, href: `#/assistir/${d.id}/${enc(l.file)}` },
              h('span', { class: 'lesson-n' }, n),
              h(
                'div',
                { class: 'lesson-main' },
                h('div', { class: 'lesson-title', title: l.title }, l.title),
                partial ? bar(partial) : null
              ),
              h(
                'span',
                { class: 'lesson-tags' },
                l.subs.length ? h('span', { title: 'Tem legenda' }, 'CC') : null,
                l.materials.length ? h('span', { title: `${l.materials.length} material(is)`, style: { display: 'inline-flex', gap: '3px', 'align-items': 'center' } }, icon('file'), l.materials.length) : null,
                pr.position > 5 && !pr.completed ? h('span', {}, fmtTime(pr.position)) : null
              ),
              h('button', {
                class: `check ${pr.completed ? 'on' : ''}`,
                type: 'button',
                title: pr.completed ? 'Marcar como não assistida' : 'Marcar como concluída',
                svg: I.check,
                onclick: (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  mark([l.file], !pr.completed);
                },
              })
            );
          }),
          mod.materials.length ? materialsList(d.id, mod.materials) : null
        );
        el.append(head, body);
        return el;
      })
    );

    page.replaceChildren(hero, modules);
  };

  async function mark(files, completed) {
    try {
      await api('/api/progress/mark', { method: 'POST', body: { profile: state.profileId, course: d.id, files, completed } });
      for (const f of files) d.progress[f] = { ...(d.progress[f] || {}), completed, position: completed ? d.progress[f]?.position || 0 : 0 };
      render();
    } catch (e) {
      toast(e.message, 'err');
    }
  }

  render();
  return page;
}

// ---------- materiais de apoio (textos, áudios, pdfs...) ----------
const AUDIO_RE = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i;
const TEXT_RE = /\.(txt|md)$/i;
const dirOf = (f) => f.split('/').slice(0, -1).join('/');
const matUrl = (courseId, file) => `/media/${courseId}/file?f=${enc(file)}`;

// Um único tocador de áudio para todos os materiais: tocar outro para o anterior.
const matAudio = { el: new Audio(), btn: null };
matAudio.el.addEventListener('ended', () => matAudio.btn?.classList.remove('playing'));
function toggleAudio(courseId, file, btn) {
  const a = matAudio.el;
  if (matAudio.btn === btn && !a.paused) {
    a.pause();
    btn.classList.remove('playing');
    return;
  }
  matAudio.btn?.classList.remove('playing');
  matAudio.btn = btn;
  const url = matUrl(courseId, file);
  if (!a.src.endsWith(url)) a.src = url;
  else a.currentTime = 0;
  a.play().then(() => btn.classList.add('playing')).catch((e) => toast('Não consegui tocar o áudio: ' + e.message, 'err'));
}

function audioChip(courseId, x, label = x.name.replace(AUDIO_RE, '')) {
  const btn = h('button', { class: 'chip chip-audio', type: 'button', title: x.file }, h('span', { class: 'chip-ico', svg: I.play }), h('span', {}, label));
  btn.onclick = () => toggleAudio(courseId, x.file, btn);
  return btn;
}

function materialChip(courseId, x, byFile) {
  if (AUDIO_RE.test(x.name)) return audioChip(courseId, x);
  if (TEXT_RE.test(x.name)) {
    return h('button', { class: 'chip', type: 'button', title: x.file, onclick: () => openText(courseId, x, byFile) }, icon('file'), h('span', {}, x.name.replace(TEXT_RE, '')));
  }
  return h('a', { class: 'chip', href: matUrl(courseId, x.file), target: '_blank', rel: 'noopener', title: x.file }, icon('file'), h('span', {}, x.name));
}

/** Abre um texto dentro do StreamFlix; linhas "Áudio: caminho.mp3" viram botões de tocar. */
async function openText(courseId, x, byFile) {
  const box = h('div', { class: 'text-view' }, h('div', { class: 'muted' }, 'Carregando…'));
  const m = modal({ title: x.name.replace(TEXT_RE, ''), body: box, onclose: () => (matAudio.el.pause(), matAudio.btn?.classList.remove('playing')) });
  m.dlg.classList.add('wide');
  try {
    const res = await fetch(matUrl(courseId, x.file));
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = (await res.text()).replace(/\r/g, '');
    const base = dirOf(x.file);
    const resolve = (rel) => {
      const out = base ? base.split('/') : [];
      for (const seg of rel.trim().replace(/\\/g, '/').split('/')) {
        if (seg === '..') out.pop();
        else if (seg && seg !== '.') out.push(seg);
      }
      return out.join('/');
    };
    box.replaceChildren(
      ...text.split('\n').map((line) => {
        const a = line.match(/^(\s*)(?:Áudio|Audio)\s*:\s*(.+?\.(?:mp3|m4a|aac|wav|ogg|oga|opus|flac))\s*$/i);
        const target = a && byFile.get(resolve(a[2]));
        if (target) return h('div', { class: 'text-line' }, a[1], audioChip(courseId, target, 'Ouvir'));
        return h('div', { class: `text-line${/^=+$/.test(line.trim()) ? ' sep' : ''}` }, line || '\u00a0');
      })
    );
  } catch (e) {
    box.replaceChildren(h('div', { class: 'muted' }, 'Não consegui abrir o texto: ' + e.message));
  }
}

function materialsList(courseId, mats) {
  const byFile = new Map(mats.map((x) => [x.file, x]));
  const audios = mats.filter((x) => AUDIO_RE.test(x.name));
  const others = mats.filter((x) => !AUDIO_RE.test(x.name));
  const parts = [];
  if (others.length) parts.push(h('div', { class: 'materials' }, others.map((x) => materialChip(courseId, x, byFile))));

  // Áudios agrupados pela pasta; se a pasta for "01" e houver um texto "01 - ...", usa o nome do texto.
  const groups = new Map();
  for (const x of audios) {
    const d = dirOf(x.file);
    if (!groups.has(d)) groups.set(d, []);
    groups.get(d).push(x);
  }
  for (const [d, list] of groups) {
    const last = d.split('/').pop() || 'Áudios';
    const txt = others.find((o) => TEXT_RE.test(o.name) && o.name.startsWith(last + ' '));
    const label = txt ? txt.name.replace(TEXT_RE, '') : groups.size > 1 ? `Áudios · ${last}` : 'Áudios';
    parts.push(h('div', { class: 'mat-group' }, h('div', { class: 'mat-group-title' }, '♪ ', label), h('div', { class: 'materials' }, list.map((x) => audioChip(courseId, x)))));
  }

  if (mats.length <= 6) return h('div', { class: 'mat-box' }, parts);
  const count = [
    others.length ? `${others.length} ${others.length === 1 ? 'arquivo' : 'arquivos'}` : '',
    audios.length ? `${audios.length} ${audios.length === 1 ? 'áudio' : 'áudios'}` : '',
  ].filter(Boolean).join(' · ');
  return h('details', { class: 'mat-box' }, h('summary', {}, icon('file'), h('b', {}, 'Material de apoio'), h('span', { class: 'muted' }, count)), parts);
}

// ---------- tela: player ----------
async function viewPlayer(m) {
  const courseId = Number(m[1]);
  const d = await api(`/api/courses/${courseId}?` + qs({ profile: state.profileId }));
  const lessons = d.tree.flatMap((mod) => mod.lessons.map((l) => ({ ...l, module: mod.name })));
  if (!lessons.length) throw new Error('Esse curso não tem aulas.');

  const video = h('video', { controls: true, playsinline: true, preload: 'metadata' });
  const prep = h('div', { class: 'next-overlay prep hidden' });
  const wrap = h('div', { class: 'video-wrap' }, video, prep);
  let prepToken = 0;
  const titleEl = h('h1');
  const moduleEl = h('div', { class: 'kicker' });
  const doneBtn = h('button', { class: 'btn done-btn', type: 'button' });
  const prevBtn = h('button', { class: 'btn', type: 'button', title: 'Aula anterior (P)', svg: I.prev + '<span>Anterior</span>' });
  const nextBtn = h('button', { class: 'btn', type: 'button', title: 'Próxima aula (N)', svg: '<span>Próxima</span>' + I.next });
  const speed = h(
    'select',
    { class: 'select', title: 'Velocidade', 'aria-label': 'Velocidade' },
    [0.75, 1, 1.25, 1.5, 1.75, 2, 2.5].map((v) => h('option', { value: v }, `${v}×`))
  );
  speed.value = localStorage.getItem('streamflix.speed') || '1';
  const autoplay = h('input', { type: 'checkbox' });
  autoplay.checked = localStorage.getItem('streamflix.autoplay') !== '0';
  const materialsBox = h('div');
  const plBody = h('div', { class: 'playlist-body' });
  const plHead = h('div', { class: 'playlist-head' });

  let cur = -1;
  let saveTimer = null;
  let nextTimer = null;
  let lastSaved = 0;

  const lessonUrl = (l) => `#/assistir/${courseId}/${enc(l.file)}`;

  function payload(extra = {}) {
    const l = lessons[cur];
    return {
      profile: state.profileId,
      course: courseId,
      file: l.file,
      position: video.currentTime || 0,
      duration: Number.isFinite(video.duration) ? video.duration : undefined,
      ...extra,
    };
  }

  async function save(extra) {
    if (cur < 0 || !video.currentSrc) return;
    if (!extra && Math.abs(video.currentTime - lastSaved) < 1) return;
    lastSaved = video.currentTime;
    try {
      const r = await api('/api/progress', { method: 'POST', body: payload(extra) });
      const wasDone = d.progress[lessons[cur].file]?.completed;
      d.progress[lessons[cur].file] = r;
      if (r.completed !== wasDone) renderMeta();
    } catch {}
  }

  function beacon() {
    if (cur < 0 || !video.currentSrc) return;
    navigator.sendBeacon('/api/progress', new Blob([JSON.stringify(payload())], { type: 'application/json' }));
  }

  function renderPlaylist() {
    const done = lessons.filter((l) => d.progress[l.file]?.completed).length;
    plHead.replaceChildren(
      h('h2', {}, d.name),
      bar(pct(done, lessons.length), 'round mint'),
      h('small', {}, `${done} de ${lessons.length} aulas concluídas · ${pct(done, lessons.length)}%`)
    );
    let lastModule = null;
    const items = [];
    lessons.forEach((l, i) => {
      if (l.module !== lastModule) {
        lastModule = l.module;
        items.push(h('div', { class: 'pl-module' }, l.module));
      }
      const pr = d.progress[l.file];
      items.push(
        h(
          'a',
          { class: `pl-item ${i === cur ? 'current' : ''} ${pr?.completed ? 'done' : ''}`, href: lessonUrl(l), 'data-i': i },
          h('span', { class: 'dot', svg: i === cur ? I.play : I.check }),
          h('span', { title: l.title }, l.title)
        )
      );
    });
    plBody.replaceChildren(...items);
    const active = plBody.querySelector('.pl-item.current');
    if (active) {
      const top = active.getBoundingClientRect().top - plBody.getBoundingClientRect().top + plBody.scrollTop - plBody.clientHeight / 2 + active.offsetHeight / 2;
      plBody.scrollTo({ top: Math.max(0, top) });
    }
  }

  function renderMeta() {
    const l = lessons[cur];
    const done = !!d.progress[l.file]?.completed;
    titleEl.textContent = l.title;
    moduleEl.textContent = `${l.module} · aula ${cur + 1} de ${lessons.length}`;
    document.title = `${l.title} · StreamFlix`;
    doneBtn.classList.toggle('on', done);
    doneBtn.innerHTML = I.done + `<span>${done ? 'Concluída' : 'Marcar concluída'}</span>`;
    prevBtn.disabled = cur === 0;
    nextBtn.disabled = cur === lessons.length - 1;
    materialsBox.replaceChildren(
      l.materials?.length ? h('div', { class: 'player-materials' }, h('div', { class: 'kicker' }, 'Materiais da aula'), materialsList(courseId, l.materials)) : ''
    );
    renderPlaylist();
  }

  function cancelNext() {
    clearInterval(nextTimer);
    nextTimer = null;
    wrap.querySelectorAll('.next-overlay:not(.prep)').forEach((el) => el.remove());
  }

  function load(file) {
    const i = lessons.findIndex((l) => l.file === file);
    if (i < 0) {
      toast('Aula não encontrada.', 'err');
      return;
    }
    if (cur >= 0 && i !== cur) save();
    cancelNext();
    cur = i;
    lastSaved = 0;
    const l = lessons[i];
    const token = ++prepToken;
    video.pause();
    video.removeAttribute('src');
    video.querySelectorAll('track').forEach((t) => t.remove());
    video.load();
    renderMeta();
    (l.convert ? prepare(l, token) : Promise.resolve(true)).then((ok) => {
      if (!ok || token !== prepToken) return;
      prep.classList.add('hidden');
      video.src = `/media/${courseId}/video?f=${enc(l.file)}`;
      // Liga por padrão a legenda escolhida antes (ou a primeira); o botão CC do player troca/desliga.
      const subs = l.subs || [];
      const pref = localStorage.getItem('streamflix.sub');
      const pick = pref === 'off' ? -1 : Math.max(0, subs.findIndex((s) => s.label === pref));
      subs.forEach((s, k) => {
        const t = h('track', { kind: 'subtitles', label: s.label, srclang: s.lang || 'pt', src: `/media/${courseId}/sub?f=${enc(s.file)}` });
        if (k === pick) t.default = true;
        video.append(t);
      });
      if (subs.length) {
        video.textTracks.onchange = () => {
          const on = [...video.textTracks].find((t) => t.mode === 'showing');
          localStorage.setItem('streamflix.sub', on ? on.label : 'off');
        };
      }
      video.play().catch(() => {});
    });
  }

  // Vídeos em formatos que o navegador não toca (.ts, .avi, .wmv...) são convertidos no servidor.
  async function prepare(l, token) {
    const ring = h('div', { class: 'ring', 'data-n': '…', style: { '--p': 0 } });
    const title = h('h3', {}, 'Preparando o vídeo…');
    const sub = h('div', { class: 'muted', style: { 'font-size': '14px', 'max-width': '440px', margin: '0 auto' } });
    prep.replaceChildren(h('div', {}, ring, title, sub));
    prep.classList.remove('hidden');
    for (;;) {
      let r;
      try {
        r = await api(`/api/playable/${courseId}?` + qs({ f: l.file }));
      } catch (e) {
        r = { status: 'error', error: e.message };
      }
      if (token !== prepToken) return false;
      if (r.status === 'ready') return true;
      if (r.status === 'error') {
        ring.remove();
        title.textContent = 'Não consegui converter este vídeo';
        sub.textContent = r.error || 'Erro desconhecido.';
        return false;
      }
      const p = r.progress || 0;
      ring.dataset.n = r.status === 'queued' ? '…' : `${p}%`;
      ring.style.setProperty('--p', p);
      if (r.status === 'queued') {
        title.textContent = 'Na fila para conversão';
        sub.textContent = r.position > 1 ? `Há ${r.position - 1} vídeo(s) antes deste.` : 'Começando já…';
      } else {
        title.textContent = 'Preparando o vídeo para o navegador';
        sub.textContent =
          r.mode === 'transcode'
            ? 'Este formato precisa ser recodificado. Pode levar alguns minutos, mas é só na primeira vez.'
            : 'Convertendo para MP4 sem perder qualidade. Leva só alguns segundos, e só na primeira vez.';
      }
      await new Promise((res) => setTimeout(res, 1200));
      if (token !== prepToken) return false;
    }
  }

  function go(delta) {
    const t = lessons[cur + delta];
    if (t) location.hash = lessonUrl(t);
  }

  video.addEventListener('loadedmetadata', () => {
    video.playbackRate = Number(speed.value);
    const pr = d.progress[lessons[cur].file];
    if (pr && pr.position > 5 && pr.position < video.duration - 10) {
      video.currentTime = pr.position;
      toast(`Retomando de ${fmtTime(pr.position)}`);
    }
  });
  video.addEventListener('pause', () => !video.ended && save({}));
  video.addEventListener('error', () => {
    if (video.error && video.getAttribute('src')) toast('Não consegui reproduzir este vídeo. O formato pode não ser suportado pelo navegador (ex.: alguns .mkv/.mov).', 'err', 8000);
  });
  video.addEventListener('ended', async () => {
    await save({ completed: true });
    const nxt = lessons[cur + 1];
    if (!nxt) {
      wrap.append(
        h(
          'div',
          { class: 'next-overlay' },
          h('div', {}, h('div', { style: { 'font-size': '48px' } }, '🎉'), h('h3', {}, 'Você chegou ao fim do curso!'), h('a', { class: 'btn btn-primary', href: `#/curso/${courseId}` }, 'Ver curso'))
        )
      );
      return;
    }
    if (!autoplay.checked) return;
    let left = 5;
    const ring = h('div', { class: 'ring', 'data-n': left, style: { '--p': 0 } });
    wrap.append(
      h(
        'div',
        { class: 'next-overlay' },
        h(
          'div',
          {},
          ring,
          h('div', { class: 'kicker' }, 'Próxima aula'),
          h('h3', {}, nxt.title),
          h(
            'div',
            { class: 'row', style: { 'justify-content': 'center' } },
            h('button', { class: 'btn btn-ghost', type: 'button', onclick: cancelNext }, 'Cancelar'),
            h('button', { class: 'btn btn-amber', type: 'button', onclick: () => go(1) }, icon('play'), 'Assistir agora')
          )
        )
      )
    );
    nextTimer = setInterval(() => {
      left--;
      ring.dataset.n = left;
      ring.style.setProperty('--p', ((5 - left) / 5) * 100);
      if (left <= 0) {
        cancelNext();
        go(1);
      }
    }, 1000);
  });

  doneBtn.addEventListener('click', async () => {
    const l = lessons[cur];
    const completed = !d.progress[l.file]?.completed;
    await api('/api/progress', { method: 'POST', body: payload({ completed }) }).then((r) => (d.progress[l.file] = r)).catch((e) => toast(e.message, 'err'));
    renderMeta();
  });
  prevBtn.addEventListener('click', () => go(-1));
  nextBtn.addEventListener('click', () => go(1));
  speed.addEventListener('change', () => {
    video.playbackRate = Number(speed.value);
    localStorage.setItem('streamflix.speed', speed.value);
  });
  autoplay.addEventListener('change', () => localStorage.setItem('streamflix.autoplay', autoplay.checked ? '1' : '0'));

  const onKey = (e) => {
    if (e.target.closest('input, select, textarea, dialog') || e.ctrlKey || e.metaKey || e.altKey) return;
    const onVideo = e.target === video;
    const k = e.key.toLowerCase();
    if ((k === ' ' && !onVideo) || k === 'k') video.paused ? video.play() : video.pause();
    else if ((k === 'arrowleft' && !onVideo) || k === 'j') video.currentTime -= 10;
    else if ((k === 'arrowright' && !onVideo) || k === 'l') video.currentTime += 10;
    else if (k === 'f') document.fullscreenElement ? document.exitFullscreen() : video.requestFullscreen?.();
    else if (k === 'm') video.muted = !video.muted;
    else if (k === 'n') go(1);
    else if (k === 'p') go(-1);
    else return;
    e.preventDefault();
  };
  const onHide = () => document.visibilityState === 'hidden' && beacon();

  const node = h(
    'div',
    { class: 'player-page' },
    h(
      'div',
      { class: 'player-main' },
      h('a', { class: 'backlink', href: `#/curso/${courseId}` }, icon('back'), d.name),
      wrap,
      h(
        'div',
        { class: 'player-info' },
        h('div', { style: { 'min-width': 0, flex: '1 1 320px' } }, moduleEl, titleEl),
        h('div', { class: 'controls' }, prevBtn, doneBtn, nextBtn)
      ),
      h(
        'div',
        { class: 'row', style: { 'margin-top': '14px', gap: '18px' } },
        speed,
        h('label', { class: 'toggle' }, autoplay, 'Próxima aula automática')
      ),
      materialsBox,
      h(
        'div',
        { class: 'shortcuts only-desktop' },
        [['Espaço', 'play/pausa'], ['← →', '10 s'], ['F', 'tela cheia'], ['M', 'mudo'], ['N / P', 'próxima / anterior']].map(([k, t]) => h('span', {}, h('kbd', {}, k), ' ', t))
      )
    ),
    h('aside', { class: 'playlist' }, plHead, plBody)
  );

  return {
    node,
    mounted() {
      state.player = { courseId, load };
      load(decodeURIComponent(m[2]));
      saveTimer = setInterval(() => !video.paused && save(), 5000);
      document.addEventListener('keydown', onKey);
      document.addEventListener('visibilitychange', onHide);
      window.addEventListener('pagehide', beacon);
    },
    cleanup() {
      prepToken++;
      beacon();
      cancelNext();
      clearInterval(saveTimer);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', beacon);
      video.pause();
      video.removeAttribute('src');
      video.load();
      document.title = 'StreamFlix';
    },
  };
}

// ---------- tela: ajustes ----------
async function viewSettings() {
  const [libs, fs, info, cache] = await Promise.all([
    api('/api/libraries'),
    api('/api/fs'),
    api('/api/info').catch(() => ({})),
    api('/api/cache').catch(() => null),
  ]);
  await loadProfiles();

  const profilesPanel = h(
    'section',
    { class: 'panel' },
    h('h2', {}, 'Perfis'),
    h('p', {}, 'Cada perfil tem seu próprio progresso — bom para dividir o StreamFlix com a família.'),
    state.profiles.map((p) => {
      const name = h('input', { class: 'input', value: p.name, maxlength: 40, 'aria-label': 'Nome do perfil' });
      const save = async (body) => {
        await api(`/api/profiles/${p.id}`, { method: 'PATCH', body }).catch((e) => toast(e.message, 'err'));
        await loadProfiles();
        updateChrome(location.hash);
      };
      name.addEventListener('change', () => save({ name: name.value }));
      return h(
        'div',
        { class: 'list-row' },
        avatar(p, 'avatar-sm'),
        h('div', { class: 'grow' }, name),
        h(
          'div',
          { class: 'swatches' },
          COLORS.map((c) =>
            h('button', {
              class: `swatch ${c.toLowerCase() === p.color.toLowerCase() ? 'on' : ''}`,
              type: 'button',
              title: c,
              style: { background: c },
              onclick: async () => {
                await save({ color: c });
                rerender();
              },
            })
          )
        ),
        h('button', {
          class: 'icon-btn',
          type: 'button',
          title: 'Excluir perfil',
          svg: I.trash,
          onclick: async () => {
            if (!(await ask({ title: `Excluir "${p.name}"?`, message: 'O progresso desse perfil será apagado.', confirm: 'Excluir', danger: true }))) return;
            await api(`/api/profiles/${p.id}`, { method: 'DELETE' }).catch((e) => toast(e.message, 'err'));
            if (p.id === state.profileId) localStorage.removeItem('streamflix.profile');
            await loadProfiles();
            rerender();
          },
        })
      );
    }),
    h('div', { class: 'row', style: { 'margin-top': '12px' } }, h('a', { class: 'btn btn-sm', href: '#/perfis' }, icon('plus'), 'Novo perfil / trocar'))
  );

  const libsPanel = h(
    'section',
    { class: 'panel' },
    h('h2', {}, 'Bibliotecas'),
    h('p', {}, 'Pastas onde cada subpasta é um curso. Cursos novos colocados nelas aparecem sozinhos ao reescanear.'),
    libs.length
      ? libs.map((l) =>
          h(
            'div',
            { class: 'list-row' },
            h('span', { svg: I.folder, style: { color: 'var(--violet-2)', 'font-size': '20px', display: 'inline-flex' } }),
            h('div', { class: 'grow' }, h('div', { class: 'mono' }, l.path), h('small', { class: 'muted' }, `${l.courses} cursos`)),
            h('button', {
              class: 'icon-btn',
              type: 'button',
              title: 'Remover biblioteca',
              svg: I.trash,
              onclick: async () => {
                const r = await ask({ title: 'Remover biblioteca?', message: l.path, checkbox: 'Remover também os cursos dela da lista', confirm: 'Remover', danger: true });
                if (!r) return;
                await api(`/api/libraries/${l.id}?courses=${r.checked ? 1 : 0}`, { method: 'DELETE' });
                rerender();
              },
            })
          )
        )
      : h('div', { class: 'muted' }, 'Nenhuma biblioteca ainda. Use “Adicionar curso” → “Adicionar como biblioteca”.')
  );

  const rescanBtn = h('button', { class: 'btn', type: 'button' }, icon('refresh'), 'Reescanear tudo');
  rescanBtn.addEventListener('click', async () => {
    rescanBtn.disabled = true;
    rescanBtn.lastChild.textContent = 'Lendo pastas…';
    await api('/api/rescan', { method: 'POST' }).catch((e) => toast(e.message, 'err'));
    toast('Catálogo atualizado.');
    rerender();
  });
  const fileInput = h('input', { type: 'file', accept: '.json,application/json', class: 'hidden' });
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      const r = await api('/api/import-legacy', { method: 'POST', body: { profile: state.profileId, data } });
      toast(`${r.imported} aulas importadas${r.unmatched.length ? ` · ${r.unmatched.length} sem curso correspondente` : ''}.`, 'ok', 6000);
    } catch (e) {
      toast(e.message, 'err');
    }
    fileInput.value = '';
  });

  const maintPanel = h(
    'section',
    { class: 'panel' },
    h('h2', {}, 'Manutenção'),
    h('p', {}, 'Releia as pastas depois de adicionar ou renomear aulas, ou traga o progresso da versão antiga (progress.json) para o perfil atual.'),
    h(
      'div',
      { class: 'row' },
      rescanBtn,
      h('button', { class: 'btn', type: 'button', onclick: () => fileInput.click() }, icon('file'), 'Importar progress.json'),
      fileInput
    ),
    cache
      ? h(
          'div',
          { class: 'list-row', style: { 'margin-top': '14px' } },
          h(
            'div',
            { class: 'grow' },
            h('b', {}, 'Vídeos convertidos'),
            h(
              'div',
              { class: 'muted', style: { 'font-size': '13px' } },
              `${cache.count} vídeo(s) · ${(cache.size / 1024 ** 3).toFixed(1)} GB de ${cache.maxGB} GB` +
                (cache.converting ? ` · convertendo agora: ${cache.converting}` : '') +
                (cache.queued ? ` · ${cache.queued} na fila` : '')
            ),
            h('div', { class: 'muted', style: { 'font-size': '12.5px' } }, 'Formatos como .ts, .avi e .wmv são convertidos para MP4 na primeira vez que você assiste.')
          ),
          h(
            'button',
            {
              class: 'btn btn-sm',
              type: 'button',
              disabled: !cache.count,
              onclick: async () => {
                if (!(await ask({ title: 'Limpar vídeos convertidos?', message: 'Seus arquivos originais não são tocados; os vídeos serão convertidos de novo quando você assistir.', confirm: 'Limpar', danger: true }))) return;
                await api('/api/cache', { method: 'DELETE' });
                toast('Cache limpo.');
                rerender();
              },
            },
            icon('trash'),
            'Limpar'
          )
        )
      : null
  );

  const drivesPanel = h(
    'section',
    { class: 'panel' },
    h('h2', {}, 'Unidades visíveis'),
    h('p', {}, 'Onde o StreamFlix consegue procurar cursos. No Docker, cada unidade precisa estar montada no docker-compose.yml (veja o README).'),
    h(
      'div',
      { class: 'roots' },
      fs.roots.length
        ? fs.roots.map((r) => h('span', { class: 'chip', style: r.available ? {} : { opacity: 0.5 } }, icon('drive'), h('span', {}, r.display), r.available ? '' : ' (indisponível)'))
        : h('span', { class: 'muted' }, 'Nenhuma unidade configurada.')
    )
  );

  return h('div', { class: 'page settings' }, h('div', { class: 'greet' }, h('div', {}, h('h1', {}, 'Ajustes'))), installPanel(info), profilesPanel, libsPanel, maintPanel, drivesPanel);
}

// ---------- diálogo: adicionar curso (navegador de pastas) ----------
function openAddDialog() {
  const pathInput = h('input', { class: 'input', placeholder: 'Cole um caminho, ex.: E:\\Cursos\\Meu Curso', spellcheck: 'false' });
  const upBtn = h('button', { class: 'btn', type: 'button', title: 'Pasta acima', svg: I.up });
  const list = h('div', { class: 'fs-list' });
  const info = h('span', { class: 'info' });
  const asLib = h('button', { class: 'btn', type: 'button', title: 'Cada subpasta é um curso' }, 'Como biblioteca');
  const asCourse = h('button', { class: 'btn btn-primary', type: 'button', title: 'Esta pasta é um curso' }, icon('plus'), 'Como curso');
  let current = null;

  const { close } = modal({
    title: 'Adicionar curso',
    body: h(
      'div',
      { class: 'dlg-scroll' },
      h('div', { class: 'pathbar' }, upBtn, pathInput, h('button', { class: 'btn', type: 'button', onclick: () => go(pathInput.value) }, 'Ir')),
      h(
        'div',
        { class: 'dlg-body' },
        list,
        h(
          'div',
          { class: 'help' },
          h('div', {}, h('b', {}, 'Como curso'), 'A pasta escolhida é um curso. Subpastas viram módulos.'),
          h('div', {}, h('b', {}, 'Como biblioteca'), 'Cada subpasta é um curso. Novos cursos colocados ali aparecem sozinhos.')
        )
      )
    ),
    actions: [info, asLib, asCourse],
  });

  async function go(path) {
    list.replaceChildren(h('div', { class: 'loading', style: { 'min-height': '280px' } }, h('div', { class: 'spinner' })));
    let r;
    try {
      r = await api('/api/fs?' + qs({ path: path || '' }));
    } catch (e) {
      toast(e.message, 'err', 6000);
      if (current !== null) return go(current.path || '');
      r = await api('/api/fs');
    }
    current = r;
    pathInput.value = r.path || '';
    upBtn.disabled = !r.path;
    asLib.disabled = asCourse.disabled = !r.path;
    if (r.path) localStorage.setItem('streamflix.lastPath', r.path);

    if (!r.path) {
      list.replaceChildren(
        r.roots.length
          ? h(
              'div',
              { class: 'drives' },
              r.roots.map((root) => h('button', { class: 'drive', type: 'button', onclick: () => go(root.display), disabled: !root.available }, h('span', { svg: I.drive, style: { display: 'inline-flex' } }), root.label))
            )
          : h('div', { class: 'fs-empty' }, 'Nenhuma unidade disponível. No Docker, monte suas unidades no docker-compose.yml.')
      );
      info.textContent = 'Escolha uma unidade';
      return;
    }
    list.replaceChildren(
      ...(r.dirs.length
        ? r.dirs.map((dir) =>
            h('button', { class: 'fs-item', type: 'button', onclick: () => go(dir.path) }, h('span', { svg: I.folder, style: { display: 'inline-flex' } }), h('span', { class: 'name' }, dir.name), dir.registered ? h('span', { class: 'tag' }, 'no StreamFlix') : null)
          )
        : [h('div', { class: 'fs-empty' }, 'Nenhuma subpasta aqui.')])
    );
    info.textContent = `${r.videos} vídeo${r.videos === 1 ? '' : 's'} nesta pasta · ${r.dirs.length} subpasta${r.dirs.length === 1 ? '' : 's'}`;
    if (r.isRegistered) info.textContent += ' · já é um curso';
  }

  async function add(mode) {
    asLib.disabled = asCourse.disabled = true;
    const label = (mode === 'library' ? asLib : asCourse).lastChild;
    const old = label.textContent;
    label.textContent = 'Lendo pasta…';
    try {
      const r = await api('/api/courses', { method: 'POST', body: { path: current.path, mode } });
      close();
      if (r.type === 'library') {
        toast(`Biblioteca adicionada: ${r.added} curso(s) novo(s).`, 'ok', 5000);
        location.hash === '#/' ? rerender() : (location.hash = '#/');
      } else {
        if (r.warning) toast(r.warning, 'err', 6000);
        else toast(`"${r.course.name}" adicionado com ${r.course.lesson_count} aulas.`);
        location.hash = `#/curso/${r.course.id}`;
      }
    } catch (e) {
      toast(e.message, 'err', 6000);
      asLib.disabled = asCourse.disabled = false;
      label.textContent = old;
    }
  }

  upBtn.addEventListener('click', () => go(current?.parent || ''));
  pathInput.addEventListener('keydown', (e) => e.key === 'Enter' && go(pathInput.value));
  asCourse.addEventListener('click', () => add('course'));
  asLib.addEventListener('click', () => add('library'));
  go(localStorage.getItem('streamflix.lastPath') || '');
}

// ---------- instalar como app (PWA) ----------
const install = {
  event: null,
  get standalone() {
    return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  },
  get ios() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  },
  async prompt() {
    if (!this.event) return false;
    this.event.prompt();
    const { outcome } = await this.event.userChoice;
    this.event = null;
    $('#btn-install').classList.add('hidden');
    return outcome === 'accepted';
  },
};

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  install.event = e;
  if (!localStorage.getItem('streamflix.installDismissed')) $('#btn-install').classList.remove('hidden');
});
window.addEventListener('appinstalled', () => {
  install.event = null;
  $('#btn-install').classList.add('hidden');
  toast('StreamFlix instalado! Procure o ícone na área de trabalho ou na tela inicial.', 'ok', 6000);
});
$('#btn-install').addEventListener('click', async () => {
  if (!(await install.prompt())) localStorage.setItem('streamflix.installDismissed', '1');
});

function installPanel(info = {}) {
  const body = h('div', { class: 'grow' });
  const steps = (...items) => h('ol', {}, items.map((t) => h('li', {}, t)));
  if (install.standalone) {
    body.append(h('div', { class: 'ok-text' }, '✓ Você está usando o StreamFlix instalado como aplicativo.'));
  } else if (install.event) {
    body.append(
      h('p', { class: 'muted', style: { margin: '0 0 12px' } }, 'Abre em janela própria, com ícone na área de trabalho ou na tela inicial, como um app de streaming.'),
      h('button', { class: 'btn btn-amber', type: 'button', onclick: () => install.prompt().then(() => rerender()) }, icon('play'), 'Instalar agora')
    );
  } else if (install.ios) {
    body.append(
      h('p', { class: 'muted', style: { margin: 0 } }, 'No iPhone/iPad, pelo Safari:'),
      steps('Toque em Compartilhar (o quadrado com a seta para cima).', 'Escolha “Adicionar à Tela de Início”.', 'Confirme em “Adicionar”: o ícone do StreamFlix aparece junto dos seus apps.')
    );
  } else if (!window.isSecureContext && info.https) {
    const httpsUrl = `https://${location.hostname}/`;
    body.append(
      h('p', { class: 'muted', style: { margin: 0 } }, 'Para instalar neste aparelho, use a versão segura (HTTPS) do StreamFlix. Na primeira vez:'),
      steps(
        h('span', {}, 'Baixe o certificado do StreamFlix: ', h('a', { href: '/streamflix-ca.crt', style: { color: 'var(--amber)', 'font-weight': 700 } }, 'streamflix-ca.crt'), '.'),
        'Android: Configurações → Segurança e privacidade → Mais configurações → Criptografia e credenciais → Instalar certificado → Certificado de CA → escolha o arquivo baixado.',
        'iPhone: abra o arquivo, vá em Ajustes → Perfil Transferido → Instalar, e depois em Ajustes → Geral → Sobre → Ajustes de Confiança de Certificado → ative “StreamFlix”.',
        h('span', {}, 'Abra ', h('a', { href: httpsUrl, style: { color: 'var(--amber)', 'font-weight': 700 } }, httpsUrl), ' e toque em Instalar app.')
      ),
      h('p', { class: 'muted', style: { margin: '10px 0 0', 'font-size': '13px' } }, 'O certificado só vale para o StreamFlix na sua rede (os nomes e o IP configurados no PC). Ele não permite interceptar outros sites.')
    );
  } else if (!window.isSecureContext) {
    body.append(
      h('p', { class: 'muted', style: { margin: 0 } }, `Você está acessando por ${location.origin}. Celulares Android e navegadores de PC só oferecem a instalação em HTTPS (ou em localhost).`),
      steps(
        'No próprio PC: abra pelo endereço http://localhost e instale por lá.',
        'No celular: acesse o StreamFlix por HTTPS (veja “HTTPS na rede de casa” no README). Sem HTTPS, use “Adicionar à tela inicial” do navegador.',
        'No Android também dá para usar o menu ⋮ → “Adicionar à tela inicial”, que cria um atalho.'
      )
    );
  } else {
    body.append(
      h('p', { class: 'muted', style: { margin: 0 } }, 'Se o botão de instalar não aparecer:'),
      steps(
        'Chrome/Edge no PC: clique no ícone de instalar na barra de endereço (⊕) ou em Menu → “Instalar StreamFlix”.',
        'Android: Menu ⋮ → “Instalar app” ou “Adicionar à tela inicial”.',
        'Se você já instalou antes, ela aparece na lista de apps do sistema.'
      )
    );
  }
  return h('section', { class: 'panel' }, h('h2', {}, 'Instalar como aplicativo'), h('div', { class: 'install-card' }, h('img', { src: '/assets/icon-192.png', alt: '' }), body));
}

// ---------- início ----------
// Link direto para um perfil (ex.: favorito no celular/TV): http://pc:5000/?perfil=2
const perfilParam = Number(new URLSearchParams(location.search).get('perfil'));
if (perfilParam) {
  setProfile(perfilParam);
  history.replaceState(null, '', location.pathname + location.hash);
}

$('#btn-add').addEventListener('click', () => openAddDialog());
window.addEventListener('hashchange', router);
router();
