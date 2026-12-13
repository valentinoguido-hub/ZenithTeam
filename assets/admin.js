const CONN_KEY = 'zenith-github';
let gh = null;              // datos de conexión
let content = null;         // { site, posts }
let editingId = null;
let photos = [];            // rutas ya subidas o dataURL nuevas
const localCopies = {};     // fotos recién subidas, mientras GitHub Pages se actualiza

let statusTimer;
function say(msg, keep) {
  const s = $('#status'); s.textContent = msg; s.hidden = false;
  clearTimeout(statusTimer);
  if (!keep) statusTimer = setTimeout(() => s.hidden = true, 6000);
}

/* ---------- GitHub ---------- */
async function api(path, options = {}) {
  const url = `https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}/contents/${path}` +
    (options.method ? '' : `?ref=${encodeURIComponent(gh.branch)}`);
  const res = await fetch(url, { ...options, cache: 'no-store', headers: { Authorization: 'Bearer ' + gh.token, Accept: 'application/vnd.github+json' } });
  if (!res.ok) {
    const msgs = { 401: 'El token no es válido o venció.', 403: 'El token no tiene permiso de escritura.', 404: 'No se encontró el repositorio, la rama o el archivo (revisa también los permisos del token).', 409: 'Alguien más guardó al mismo tiempo. Inténtalo de nuevo.' };
    throw Object.assign(new Error(msgs[res.status] || 'Error de GitHub ' + res.status), { status: res.status });
  }
  return res.json();
}
const toB64 = str => { let bin = ''; new TextEncoder().encode(str).forEach(b => bin += String.fromCharCode(b)); return btoa(bin); };
const fromB64 = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0)));

async function readRemote() {
  const file = await api('data/content.json');
  return { data: JSON.parse(fromB64(file.content)), sha: file.sha };
}

// Aplica un cambio sobre la versión más reciente y la guarda
async function commit(change, message) {
  if (!gh) throw new Error('Debes iniciar sesión.');
  const { data, sha } = await readRemote();
  change(data);
  await api('data/content.json', { method: 'PUT', body: JSON.stringify({ message, sha, branch: gh.branch, content: toB64(JSON.stringify(data, null, 2) + '\n') }) });
  content = data;
}

async function uploadPhoto(dataUrl) {
  const path = `uploads/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}.jpg`;
  await api(path, { method: 'PUT', body: JSON.stringify({ message: 'Subir foto', branch: gh.branch, content: dataUrl.split(',')[1] }) });
  localCopies[path] = dataUrl;
  return path;
}

async function deletePhotos(paths) {
  if (!gh) return;
  const used = new Set([...content.posts.flatMap(p => p.images), ...(content.players || []).map(p => p.photo)]);
  for (const path of paths.filter(p => p.startsWith('uploads/') && !used.has(p))) {
    try {
      const file = await api(path);
      await api(path, { method: 'DELETE', body: JSON.stringify({ message: 'Borrar foto', sha: file.sha, branch: gh.branch }) });
    } catch (e) { console.warn('No se pudo borrar', path, e); }
  }
}

// Reduce el tamaño antes de subir
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const max = 1600;
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = el('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#171426'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .85);
}

/* ---------- Resultados ---------- */
const MATCH_FIELDS = ['rival', 'game', 'us', 'them', 'tournament', 'date', 'link'];
let matchId = null;

function resetMatch() {
  matchId = null;
  $('#match').reset();
  $('#m-date').value = new Date().toLocaleDateString('en-CA');
  $('#mtitle').textContent = 'Nuevo resultado';
  $('#msave').textContent = 'Agregar resultado';
  $('#mcancel').hidden = true;
}

function editMatch(m) {
  matchId = m.id;
  for (const k of MATCH_FIELDS) $('#m-' + k).value = m[k];
  $('#mtitle').textContent = 'Editar resultado';
  $('#msave').textContent = 'Guardar resultado';
  $('#mcancel').hidden = false;
  $('#match').scrollIntoView({ behavior: 'smooth' });
}

async function removeMatch(m) {
  if (!confirm(`¿Borrar el resultado contra ${m.rival}?`)) return;
  await run(async () => {
    await commit(d => { d.matches = (d.matches || []).filter(x => x.id !== m.id); }, 'Borrar resultado');
    if (matchId === m.id) resetMatch();
    renderMatches();
  }, 'Resultado borrado.');
}

function renderMatches() {
  const list = [...(content.matches || [])].sort((a, b) => b.date.localeCompare(a.date));
  $('#mlist').replaceChildren(...list.map(m => el('div', { className: 'row' },
    el('div', { className: 't' }, el('b', { textContent: `Zenith ${m.us} - ${m.them} ${m.rival}` }),
      el('span', { className: 'hint', textContent: `${m.game} · ${formatDate(m.date)}` })),
    el('button', { className: 'btn', textContent: 'Editar', onclick: () => editMatch(m) }),
    el('button', { className: 'btn danger', textContent: 'Borrar', onclick: () => removeMatch(m) }))));
}

$('#match').onsubmit = e => {
  e.preventDefault();
  const m = { id: matchId || 'm-' + Date.now().toString(36) };
  for (const k of MATCH_FIELDS) m[k] = $('#m-' + k).value.trim();
  m.us = Number(m.us); m.them = Number(m.them);
  run(async () => {
    await commit(d => {
      d.matches = d.matches || [];
      const i = d.matches.findIndex(x => x.id === m.id);
      if (i < 0) d.matches.push(m); else d.matches[i] = m;
    }, 'Resultado contra ' + m.rival);
    resetMatch(); renderMatches();
  }, 'Resultado guardado.');
};
$('#mcancel').onclick = resetMatch;

/* ---------- Jugadores ---------- */
let playerId = null, playerPhoto = '';

function renderPlayerPhoto() {
  $('#j-thumb').replaceChildren(...(playerPhoto ? [el('div', { className: 'thumb' },
    el('img', { src: srcFor(playerPhoto), alt: 'Foto del jugador' }),
    el('button', { type: 'button', className: 'btn', textContent: 'Quitar', onclick: () => { playerPhoto = ''; renderPlayerPhoto(); } }))] : []));
}

function resetPlayer() {
  playerId = null; playerPhoto = '';
  $('#player').reset();
  $('#jtitle').textContent = 'Nuevo jugador';
  $('#jsave').textContent = 'Agregar jugador';
  $('#jcancel').hidden = true;
  renderPlayerPhoto();
}

function editPlayer(p) {
  resetPlayer();
  playerId = p.id; playerPhoto = p.photo;
  for (const k of ['name', 'role', 'link', ...Object.keys(MODES)]) $('#j-' + k).value = p[k] || '';
  $('#jtitle').textContent = 'Editar jugador';
  $('#jsave').textContent = 'Guardar jugador';
  $('#jcancel').hidden = false;
  renderPlayerPhoto();
  $('#player').scrollIntoView({ behavior: 'smooth' });
}

async function removePlayer(p) {
  if (!confirm(`¿Borrar a ${p.name}?`)) return;
  await run(async () => {
    await commit(d => { d.players = d.players.filter(x => x.id !== p.id); }, 'Borrar jugador: ' + p.name);
    await deletePhotos(p.photo ? [p.photo] : []);
    if (playerId === p.id) resetPlayer();
    renderPlayers();
  }, 'Jugador borrado.');
}

function renderPlayers() {
  $('#jlist').replaceChildren(...(content.players || []).map(p => el('div', { className: 'row' },
    el('img', { src: p.photo ? srcFor(p.photo) : 'assets/icon.png', alt: '' }),
    el('div', { className: 't' }, el('b', { textContent: p.name }),
      el('span', { className: 'hint', textContent: Object.entries(MODES).map(([k, m]) => `${m}: ${p[k] || '—'}`).join(' · ') })),
    el('button', { className: 'btn', textContent: 'Editar', onclick: () => editPlayer(p) }),
    el('button', { className: 'btn danger', textContent: 'Borrar', onclick: () => removePlayer(p) }))));
}

$('#j-file').onchange = async e => {
  const f = e.target.files[0];
  if (f) try { playerPhoto = await shrink(f); renderPlayerPhoto(); } catch (err) { say('No se pudo leer la foto. Usa JPG, PNG o WebP.'); }
  e.target.value = '';
};
$('#jcancel').onclick = resetPlayer;
$('#player').onsubmit = e => {
  e.preventDefault();
  run(async () => {
    if (playerPhoto.startsWith('data:')) playerPhoto = await uploadPhoto(playerPhoto);
    const p = { id: playerId || 'j-' + Date.now().toString(36), photo: playerPhoto };
    for (const k of ['name', 'role', 'link', ...Object.keys(MODES)]) p[k] = $('#j-' + k).value.trim();
    let old = '';
    await commit(d => {
      d.players = d.players || [];
      const i = d.players.findIndex(x => x.id === p.id);
      if (i < 0) d.players.push(p); else { old = d.players[i].photo; d.players[i] = p; }
    }, 'Jugador: ' + p.name);
    if (old && old !== p.photo) await deletePhotos([old]);
    resetPlayer(); renderPlayers();
  }, 'Jugador guardado.');
};

/* ---------- Estadísticas ---------- */
function seasonRow(t = {}) {
  const row = el('div', { className: 'season' },
    el('input', { type: 'number', min: 1, required: true, value: t.n || '', placeholder: 'N.º', ariaLabel: 'Temporada' }));
  for (const [k, label] of [['g', 'Goles'], ['a', 'Asistencias'], ['s', 'Salvadas']]) {
    const sel = el('select', { ariaLabel: 'Medalla de ' + label },
      el('option', { value: '', textContent: label + ': —' }),
      ...MEDALS.map(m => el('option', { value: m, textContent: `${label}: ${m}` })));
    sel.value = t[k] || '';
    row.append(sel);
  }
  row.append(el('button', { type: 'button', className: 'btn danger', textContent: '×', ariaLabel: 'Quitar temporada', onclick: () => row.remove() }));
  return row;
}

function renderStatsForm() {
  const s = content.stats || {};
  const field = (k, label, type) => el('div', {}, el('label', { htmlFor: 's-' + k, textContent: label }),
    el('input', { id: 's-' + k, type, value: s[k] ?? '', ...(type === 'number' ? { min: 0 } : {}) }));
  $('#statfields').replaceChildren(...Object.entries(STATS).map(([k, l]) => field(k, l, 'number')), field('playtime', 'Tiempo jugado', 'text'));
  $('#seasons').replaceChildren(...(s.seasons || []).map(seasonRow));
}

$('#addseason').onclick = () => $('#seasons').prepend(seasonRow());
$('#statsform').onsubmit = e => {
  e.preventDefault();
  const stats = { playtime: $('#s-playtime').value.trim(), updated: new Date().toLocaleDateString('en-CA') };
  for (const k in STATS) stats[k] = Number($('#s-' + k).value);
  stats.seasons = [...$('#seasons').children].map(row => {
    const [n, g, a, s] = [...row.querySelectorAll('input, select')].map(x => x.value);
    return { n: Number(n), g, a, s };
  });
  if (stats.wins > stats.played) return say('Los ganados no pueden superar los partidos jugados.');
  run(async () => { await commit(d => { d.stats = stats; }, 'Actualizar estadísticas'); renderStatsForm(); }, 'Estadísticas guardadas.');
};

/* ---------- Interfaz ---------- */
const srcFor = p => localCopies[p] || p;

function renderThumbs() {
  const move = (i, d) => { const j = i + d; if (j < 0 || j >= photos.length) return; [photos[i], photos[j]] = [photos[j], photos[i]]; renderThumbs(); };
  const btn = (text, label, onclick) => el('button', { type: 'button', textContent: text, ariaLabel: label, onclick });
  $('#thumbs').replaceChildren(...photos.map((p, i) => el('div', { className: 'thumb' },
    el('img', { src: srcFor(p), alt: 'Foto ' + (i + 1) }),
    el('div', {}, btn('‹', 'Mover antes', () => move(i, -1)), btn('×', 'Quitar', () => { photos.splice(i, 1); renderThumbs(); }), btn('›', 'Mover después', () => move(i, 1))))));
}

function resetEditor() {
  editingId = null; photos = [];
  $('#editor').reset();
  $('#date').value = new Date().toLocaleDateString('en-CA');
  $('#formtitle').textContent = 'Nueva publicación';
  $('#save').textContent = 'Publicar';
  $('#cancel').hidden = true;
  renderThumbs();
}

function edit(p) {
  resetEditor();
  editingId = p.id; photos = [...p.images];
  for (const k of ['title', 'text', 'category', 'date']) $('#' + k).value = p[k];
  $('#pinned').checked = p.pinned;
  $('#formtitle').textContent = 'Editar publicación';
  $('#save').textContent = 'Guardar cambios';
  $('#cancel').hidden = false;
  renderThumbs();
  $('#editor').scrollIntoView({ behavior: 'smooth' });
}

async function remove(p) {
  if (!confirm(`¿Borrar "${p.title}"?`)) return;
  await run(async () => {
    await commit(d => { d.posts = d.posts.filter(x => x.id !== p.id); }, 'Borrar publicación: ' + p.title);
    await deletePhotos(p.images);
    if (editingId === p.id) resetEditor();
    renderList();
  }, 'Publicación borrada.');
}

function renderList() {
  const rows = sortPosts(content.posts).map(p => el('div', { className: 'row' },
    el('img', { src: p.images[0] ? srcFor(p.images[0]) : 'assets/icon.png', alt: '' }),
    el('div', { className: 't' }, el('b', { textContent: p.title }),
      el('span', { className: 'hint', textContent: `${p.category} · ${formatDate(p.date)}${p.pinned ? ' · Fijado' : ''}` })),
    el('button', { className: 'btn', textContent: 'Editar', onclick: () => edit(p) }),
    el('button', { className: 'btn danger', textContent: 'Borrar', onclick: () => remove(p) })));
  $('#list').replaceChildren(...(rows.length ? rows : [el('p', { className: 'hint', textContent: 'Aún no hay publicaciones.' })]));
}

const PROFILE = { name: 'Nombre del equipo', handle: 'Usuario', tagline: 'Lema', bio: 'Descripción', email: 'Correo de prensa', instagram: 'Instagram (enlace completo)', x: 'X (enlace)', twitch: 'Twitch (enlace)', youtube: 'YouTube (enlace)', tiktok: 'TikTok (enlace)', discord: 'Discord (enlace)' };
function renderProfileForm() {
  $('#fields').replaceChildren(...Object.entries(PROFILE).flatMap(([k, label]) => [
    el('label', { htmlFor: 'p-' + k, textContent: label }),
    el(k === 'bio' ? 'textarea' : 'input', { id: 'p-' + k, value: content.site[k] || '' })]));
}

let busy = false;
async function run(task, ok) {
  if (busy) return;
  busy = true;
  document.querySelectorAll('.btn').forEach(b => b.disabled = true);
  say('Guardando…', true);
  try { await task(); say(ok + ' La página se actualiza en 1 a 2 minutos.'); }
  catch (e) { say(e.message || 'Algo falló.'); }
  busy = false;
  document.querySelectorAll('.btn').forEach(b => b.disabled = false);
}

$('#editor').onsubmit = e => {
  e.preventDefault();
  run(async () => {
    // Las fotos ya subidas se conservan si hay que reintentar
    for (let i = 0; i < photos.length; i++) if (photos[i].startsWith('data:')) photos[i] = await uploadPhoto(photos[i]);
    const id = editingId || 'n-' + Date.now().toString(36);
    const post = { id, title: $('#title').value.trim(), text: $('#text').value.trim(), category: $('#category').value, date: $('#date').value, images: [...photos], pinned: $('#pinned').checked };
    let removed = [];
    await commit(d => {
      const i = d.posts.findIndex(p => p.id === id);
      if (i < 0) d.posts.push(post);
      else { removed = d.posts[i].images.filter(x => !post.images.includes(x)); d.posts[i] = post; }
    }, (editingId ? 'Editar: ' : 'Publicar: ') + post.title);
    await deletePhotos(removed);
    resetEditor(); renderList();
  }, 'Listo, publicación guardada.');
};

$('#profile').onsubmit = e => {
  e.preventDefault();
  run(() => commit(d => { for (const k in PROFILE) d.site[k] = $('#p-' + k).value.trim(); }, 'Actualizar perfil'), 'Perfil guardado.');
};

$('#files').onchange = async e => {
  for (const f of [...e.target.files]) {
    if (photos.length >= 10) { say('Máximo 10 fotos por publicación.'); break; }
    try { photos.push(await shrink(f)); } catch (err) { say('No se pudo leer ' + f.name + '. Usa JPG, PNG o WebP.'); }
  }
  e.target.value = ''; renderThumbs();
};
$('#cancel').onclick = resetEditor;

// Solo se abre el panel si GitHub confirma permiso de escritura en el repositorio
async function checkAccess() {
  const res = await fetch(`https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}`,
    { cache: 'no-store', headers: { Authorization: 'Bearer ' + gh.token, Accept: 'application/vnd.github+json' } });
  if (res.status === 401) throw new Error('El token no es válido o venció.');
  if (!res.ok) throw new Error('No se pudo acceder a ese repositorio.');
  if (!(await res.json()).permissions?.push) throw new Error('No tienes permiso de administrador en este repositorio.');
}

async function loadContent() {
  await checkAccess();
  content = (await readRemote()).data;
  $('#connsum').textContent = `Sesión iniciada: ${gh.owner}/${gh.repo}`;
  $('#connbox').open = false;
  $('#logout').hidden = false;
  $('#workspace').hidden = false;
  resetEditor(); resetMatch(); resetPlayer(); renderList(); renderMatches(); renderPlayers(); renderStatsForm(); renderProfileForm();
}

$('#conn').onsubmit = async e => {
  e.preventDefault();
  gh = Object.fromEntries(['owner', 'repo', 'branch', 'token'].map(k => [k, $('#' + k).value.trim()]));
  try {
    await loadContent();
    ($('#remember').checked ? localStorage : sessionStorage).setItem(CONN_KEY, JSON.stringify(gh));
    $('#token').value = '';
    say('Sesión iniciada.');
  } catch (err) { gh = null; say(err.message); }
};
$('#logout').onclick = () => {
  try { localStorage.removeItem(CONN_KEY); sessionStorage.removeItem(CONN_KEY); } catch (e) {}
  location.reload();
};

(async () => {
  $('#ranks').replaceChildren(...Object.entries(MODES).map(([k, mode]) => el('div', {},
    el('label', { htmlFor: 'j-' + k, textContent: 'Rango ' + mode }),
    el('select', { id: 'j-' + k }, el('option', { value: '', textContent: 'Sin rango' }), ...RANKS.map(r => el('option', { textContent: r }))))));
  $('#category').replaceChildren(...CATEGORIES.map(c => el('option', { textContent: c })));
  if (location.hostname.endsWith('.github.io')) {
    $('#owner').value = location.hostname.split('.')[0];
    $('#repo').value = location.pathname.split('/').filter(x => x && !x.includes('.'))[0] || location.hostname;
  }
  try { gh = JSON.parse(sessionStorage.getItem(CONN_KEY) || localStorage.getItem(CONN_KEY)); } catch (e) {}
  if (gh) try { await loadContent(); }
  catch (e) { gh = null; say(e.message); }
})();
