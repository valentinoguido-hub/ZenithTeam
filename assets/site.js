let filter = 'Todo', allMatches = false, slide = 0, timer;

async function load() {
  if (editing) {
    try { return (await readRemote()).data; }
    catch (e) { say(e.message); }
  }
  const res = await fetch('data/content.json?t=' + Date.now(), { cache: 'no-store' });
  if (!res.ok) throw new Error(res.status);
  return res.json();
}

function renderProfile() {
  const s = content.site;
  document.title = s.name + ' · Noticias';
  $('#handle').textContent = s.handle;
  $('#tagline').textContent = s.tagline;
  $('#bio').textContent = s.bio;
  $('#foot').textContent = `© ${new Date().getFullYear()} ${s.name}`;
  const nets = { instagram: 'Instagram', x: 'X', twitch: 'Twitch', youtube: 'YouTube', tiktok: 'TikTok', discord: 'Discord' };
  const links = Object.entries(nets)
    .filter(([k]) => /^https?:\/\//i.test(s[k] || ''))
    .map(([k, label]) => el('a', { className: 'chip', href: s[k], target: '_blank', rel: 'noopener', textContent: label }));
  if (s.email) links.push(el('a', { className: 'chip', href: 'mailto:' + s.email, textContent: 'Contacto de prensa' }));
  $('#socials').replaceChildren(...links);
}

function renderTabs() {
  $('#tabs').replaceChildren(...['Todo', ...CATEGORIES].map(c =>
    el('button', { className: 'tab' + (c === filter ? ' on' : ''), textContent: c, onclick: () => { filter = c; renderTabs(); renderGrid(); } })));
}

const openPost = p => { location.hash = p.id; };
const mark = cls => el('img', { className: cls, src: 'assets/logo.jpg', alt: '' });

// Portada: las fijadas y las más recientes
function renderHero() {
  const list = sortPosts(content.posts).slice(0, 3);
  const hero = $('#hero');
  clearInterval(timer);
  if (!list.length) { hero.replaceChildren(mark('mark')); return; }
  const show = n => {
    slide = n % list.length;
    const p = list[slide];
    hero.replaceChildren(...[
      p.images[0] ? el('img', { className: 'bg', src: srcFor(p.images[0]), alt: '' }) : mark('mark'),
      el('div', { className: 'shade' }),
      el('div', { className: 'wrap' },
        el('span', { className: 'tag', textContent: p.category }),
        el('h1', { textContent: p.title }),
        tools('post', p),
        el('button', { className: 'btn light', textContent: 'Leer noticia', onclick: () => openPost(p) })),
      list.length > 1 && el('div', { className: 'dots' }, ...list.map((_, i) =>
        el('button', { className: i === slide ? 'on' : '', ariaLabel: 'Destacado ' + (i + 1), onclick: () => { clearInterval(timer); show(i); } })))
    ].filter(Boolean));
  };
  show(0);
  if (!editing && list.length > 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    timer = setInterval(() => { if (!hero.matches(':hover, :focus-within') && !$('#viewer').open) show(slide + 1); }, 6000);
}

function renderMatches() {
  const list = [...(content.matches || [])].sort((a, b) => b.date.localeCompare(a.date));
  const cards = list.slice(0, allMatches ? list.length : 3).map(m => {
    const res = m.us > m.them ? ['v', 'Victoria'] : m.us < m.them ? ['d', 'Derrota'] : ['e', 'Empate'];
    const team = (name, score, lost) => el('div', { className: 'team' + (lost ? ' lost' : '') }, el('span', { textContent: name }), el('span', { textContent: score }));
    const linked = !editing && /^https?:\/\//i.test(m.link || '');
    return el(linked ? 'a' : 'div', linked ? { className: 'match ' + res[0], href: m.link, target: '_blank', rel: 'noopener' } : { className: 'match ' + res[0] },
      el('div', { className: 'meta' }, el('span', { textContent: m.game }), el('span', { textContent: formatDate(m.date) })),
      team(content.site.name, m.us, m.us < m.them),
      team(m.rival, m.them, m.them < m.us),
      el('div', { className: 'foot' }, el('span', { textContent: m.tournament }), el('span', { className: 'res', textContent: res[1] })),
      tools('match', m));
  });
  $('#matches').replaceChildren(...(cards.length ? cards : [el('p', { className: 'empty', textContent: 'Todavía no hay resultados.' })]));
  $('#more').hidden = list.length <= 3;
  $('#more').textContent = allMatches ? 'Ver menos' : 'Ver todos los resultados';
}

function renderGrid() {
  const posts = sortPosts(content.posts).filter(p => filter === 'Todo' || p.category === filter);
  const cards = posts.map((p, i) => el('article', { className: 'card' + (i === 0 && posts.length > 2 ? ' big' : ''), tabIndex: 0, onclick: () => openPost(p), onkeydown: e => { if (e.key === 'Enter' && e.target === e.currentTarget) openPost(p); } },
    tools('post', p),
    el('span', { className: 'pic' }, p.images[0] ? el('img', { src: srcFor(p.images[0]), alt: '', loading: 'lazy' }) : mark('ph')),
    el('div', { className: 'cat', textContent: p.category }),
    el('h3', { textContent: p.title }),
    el('div', { className: 'date', textContent: formatDate(p.date) })));
  $('#grid').replaceChildren(...(cards.length ? cards : [el('p', { className: 'empty', textContent: 'Todavía no hay publicaciones aquí.' })]));
}

const rankClass = r => r ? 'rk-' + r.split(' ')[0].normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase() : 'rk-no';

function renderPlayers() {
  const cards = (content.players || []).map(p => {
    const linked = /^https?:\/\//i.test(p.link || '');
    return el('article', { className: 'player' },
      tools('player', p),
      el('div', { className: 'pic' }, p.photo ? el('img', { src: srcFor(p.photo), alt: p.name, loading: 'lazy' }) : mark('ph')),
      el('div', { className: 'pdata' },
        el('div', { className: 'cat', textContent: p.role }),
        el('h3', { textContent: p.name }),
        ...Object.entries(MODES).map(([k, mode]) => el('div', { className: 'rank ' + rankClass(p[k]) },
          el('span', { textContent: mode }), el('b', { textContent: p[k] || 'Sin rango' }))),
        linked && el('a', { className: 'chip', href: p.link, target: '_blank', rel: 'noopener', textContent: 'Ver perfil' })));
  });
  $('#players').replaceChildren(...(cards.length ? cards : [el('p', { className: 'empty', textContent: 'Pronto presentaremos a los jugadores.' })]));
}

function renderStats() {
  const s = content.stats;
  $('#estadisticas').hidden = !s && !editing;
  if (!s) return;
  const num = n => Number(n || 0).toLocaleString('es-CL');
  const avg = n => s.played ? (n / s.played).toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '0';
  const box = (label, value, note) => el('div', { className: 'stat' }, el('span', { textContent: label }), el('b', { textContent: value }), note && el('small', { textContent: note }));
  const row = (label, value) => el('div', { className: 'srow' }, el('span', { textContent: label }), el('b', { textContent: value }));
  const medal = (tier, label) => el('i', { className: 'medal ' + (MEDALS.includes(tier) ? tier : ''), title: `${label}: ${tier || 'sin medalla'}`, textContent: label[0] });

  const seasons = [...(s.seasons || [])].sort((a, b) => b.n - a.n).map(t => el('div', { className: 'srow' },
    el('span', { textContent: 'Temporada ' + t.n }),
    el('span', { className: 'medals' }, medal(t.g, 'Goles'), medal(t.a, 'Asistencias'), medal(t.s, 'Salvadas'))));

  $('#updated').textContent = s.updated ? 'Actualizado el ' + formatDate(s.updated) : '';
  $('#stats').replaceChildren(
    el('div', { className: 'bigstats' },
      box(STATS.played, num(s.played), `${num(s.wins)} ganados`),
      box('Ganado', (s.played ? Math.round(100 * s.wins / s.played) : 0) + '%'),
      box(STATS.goals, num(s.goals), avg(s.goals) + ' por partido'),
      box(STATS.assists, num(s.assists), avg(s.assists) + ' por partido'),
      box(STATS.saves, num(s.saves), avg(s.saves) + ' por partido')),
    el('div', { className: 'scols' },
      el('div', {}, ...['aerial', 'long', 'backwards', 'overtime', 'turtle'].map(k => row(STATS[k], num(s[k]))), row('Tiempo jugado', s.playtime || '—')),
      el('div', {}, ...seasons)));
}

// Cada publicación tiene su propio enlace: tusitio.com/#id
function openFromHash() {
  const dlg = $('#viewer');
  const p = content.posts.find(x => x.id === decodeURIComponent(location.hash.slice(1)));
  if (!p) { if (dlg.open) dlg.close(); return; }
  let i = 0, media = null;
  if (p.images.length) {
    const img = el('img', { alt: p.title });
    const count = el('span', { className: 'count' });
    const show = n => { i = (n + p.images.length) % p.images.length; img.src = srcFor(p.images[i]); count.textContent = `${i + 1} / ${p.images.length}`; };
    media = el('div', { className: 'media' }, img);
    if (p.images.length > 1) media.append(
      el('button', { className: 'arrow prev', textContent: '‹', ariaLabel: 'Foto anterior', onclick: () => show(i - 1) }),
      el('button', { className: 'arrow next', textContent: '›', ariaLabel: 'Foto siguiente', onclick: () => show(i + 1) }),
      count);
    show(0);
  }
  const share = el('button', { className: 'btn', textContent: 'Copiar enlace', onclick: async () => {
    try { await navigator.clipboard.writeText(location.href); share.textContent = 'Enlace copiado'; }
    catch (e) { share.textContent = 'Copia la dirección del navegador'; }
  } });
  $('#post').className = 'post' + (media ? '' : ' solo');
  $('#post').replaceChildren(...[media, el('div', { className: 'info' },
    el('div', { className: 'cat', textContent: p.category }),
    el('h2', { textContent: p.title }),
    el('div', { className: 'date', textContent: formatDate(p.date) }),
    el('p', { className: 'body', textContent: p.text }),
    share)].filter(Boolean));
  if (!dlg.open) dlg.showModal();
}

// Vuelve a dibujar todo después de un cambio
function refresh() {
  if (!content) return;
  renderProfile(); renderHero(); renderMatches(); renderPlayers(); renderStats(); renderTabs(); renderGrid();
  if ($('#viewer').open) $('#viewer').close();
}

load().then(data => {
  content = data;
  content.matches ||= []; content.players ||= [];
  renderProfile(); renderHero(); renderMatches(); renderPlayers(); renderStats(); renderTabs(); renderGrid(); openFromHash();
  $('#more').onclick = () => { allMatches = !allMatches; renderMatches(); };
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  window.addEventListener('hashchange', openFromHash);
  $('#viewer').addEventListener('close', () => history.replaceState(null, '', location.pathname + location.search));
  $('#viewer').addEventListener('click', e => { if (e.target.id === 'viewer') e.target.close(); });
  $('#close').onclick = () => $('#viewer').close();
  if (location.hash === '#login' && !editing) openLogin();
}).catch(() => {
  $('#grid').replaceChildren(el('p', { className: 'empty', textContent: 'No se pudo cargar el contenido. La página debe abrirse desde un servidor (por ejemplo, GitHub Pages).' }));
});
