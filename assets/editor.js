/* Modo administrador: login y edición directa sobre la página.
   El token de GitHub se guarda cifrado con tu contraseña, solo en este navegador. */
const VAULT = 'zenith-acceso', SESSION = 'zenith-sesion';
const localCopies = {};            // fotos recién subidas, mientras GitHub Pages se actualiza
try { localStorage.removeItem('zenith-github'); } catch (e) {} // borra el token sin cifrar de la versión anterior
let gh = null;
try { gh = JSON.parse(sessionStorage.getItem(SESSION)); } catch (e) {}
editing = !!gh;
srcFor = p => localCopies[p] || p;

/* ---------- GitHub ---------- */
async function api(path, options = {}) {
  const url = `https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}/contents/${path}` +
    (options.method ? '' : `?ref=${encodeURIComponent(gh.branch)}`);
  const res = await fetch(url, { ...options, cache: 'no-store', headers: { Authorization: 'Bearer ' + gh.token, Accept: 'application/vnd.github+json' } });
  if (!res.ok) {
    const msgs = {
      401: 'El token no es válido o venció.',
      403: 'Tu token solo puede leer. En GitHub edítalo: elige tu repositorio y pon "Contents" en "Read and write".',
      404: 'No se encontró el repositorio, la rama o el contenido. Revisa los datos y que el token incluya ese repositorio.',
      409: 'Hubo dos cambios al mismo tiempo. Inténtalo de nuevo.' };
    throw Object.assign(new Error(msgs[res.status] || 'Error de GitHub ' + res.status), { status: res.status });
  }
  return res.json();
}
const toB64 = str => { let bin = ''; new TextEncoder().encode(str).forEach(b => bin += String.fromCharCode(b)); return btoa(bin); };
const fromB64 = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), c => c.charCodeAt(0)));

async function readRemote() {
  const file = await api('data/content.json');
  return { data: JSON.parse(fromB64(file.content)), sha: file.sha, raw: file.content };
}
// Aplica un cambio sobre la versión más reciente y la guarda
async function commit(change, message) {
  const { data, sha } = await readRemote();
  data.posts ||= []; data.matches ||= []; data.players ||= [];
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
  const used = new Set([...content.posts.flatMap(p => p.images), ...(content.players || []).map(p => p.photo)]);
  for (const path of paths.filter(p => p && p.startsWith('uploads/') && !used.has(p))) {
    try {
      const file = await api(path);
      await api(path, { method: 'DELETE', body: JSON.stringify({ message: 'Borrar foto', sha: file.sha, branch: gh.branch }) });
    } catch (e) { console.warn('No se pudo borrar', path, e); }
  }
}
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = el('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#171426'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .85);
}

/* ---------- Contraseña ---------- */
const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
async function keyFrom(password, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function lock(data, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(password, salt), new TextEncoder().encode(JSON.stringify(data)));
  localStorage.setItem(VAULT, JSON.stringify({ salt: b64(salt), iv: b64(iv), data: b64(enc) }));
}
async function unlock(password) {
  const v = JSON.parse(localStorage.getItem(VAULT));
  const dec = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(v.iv) }, await keyFrom(password, bytes(v.salt)), bytes(v.data));
  return JSON.parse(new TextDecoder().decode(dec));
}

/* ---------- Ventana de formularios ---------- */
let statusTimer;
function say(msg, keep) {
  const s = $('#status'); s.textContent = msg; s.hidden = false;
  clearTimeout(statusTimer);
  if (!keep) statusTimer = setTimeout(() => s.hidden = true, 6000);
}

let busy = false;
function openForm({ title, fields, values = {}, submit = 'Guardar', save, remove, extra }) {
  const dlg = $('#editor'), read = {}, error = el('p', { className: 'error', role: 'alert' });
  const nodes = fields.map(f => {
    const id = 'f-' + f.key;
    if (f.type === 'photos') {
      const list = [...(values[f.key] || [])], thumbs = el('div', { className: 'thumbs' });
      const draw = () => thumbs.replaceChildren(...list.map((p, i) => el('div', { className: 'thumb' },
        el('img', { src: srcFor(p), alt: 'Foto ' + (i + 1) }),
        el('div', {},
          el('button', { type: 'button', textContent: '‹', ariaLabel: 'Mover antes', onclick: () => { if (i) { [list[i - 1], list[i]] = [list[i], list[i - 1]]; draw(); } } }),
          el('button', { type: 'button', textContent: '×', ariaLabel: 'Quitar foto', onclick: () => { list.splice(i, 1); draw(); } })))));
      const input = el('input', { id, type: 'file', accept: 'image/*', multiple: f.max > 1, onchange: async e => {
        for (const file of [...e.target.files]) {
          if (f.max === 1) list.length = 0;
          if (list.length >= f.max) break;
          try { list.push(await shrink(file)); } catch (err) { error.textContent = 'No se pudo leer la foto. Usa JPG, PNG o WebP.'; }
        }
        e.target.value = ''; draw();
      } });
      draw(); read[f.key] = () => list;
      return el('div', {}, el('label', { htmlFor: id, textContent: f.label }), input, thumbs);
    }
    if (f.type === 'seasons') {
      const box = el('div');
      const row = (t = {}) => {
        const line = el('div', { className: 'season' }, el('input', { type: 'number', min: 1, required: true, value: t.n || '', placeholder: 'N.º', ariaLabel: 'Temporada' }));
        for (const [k, label] of [['g', 'Goles'], ['a', 'Asistencias'], ['s', 'Salvadas']]) {
          const sel = el('select', { ariaLabel: 'Medalla de ' + label }, el('option', { value: '', textContent: label + ': —' }),
            ...MEDALS.map(m => el('option', { value: m, textContent: `${label}: ${m}` })));
          sel.value = t[k] || ''; line.append(sel);
        }
        line.append(el('button', { type: 'button', className: 'btn danger', textContent: '×', ariaLabel: 'Quitar temporada', onclick: () => line.remove() }));
        return line;
      };
      box.append(...(values[f.key] || []).map(row));
      read[f.key] = () => [...box.children].map(line => { const [n, g, a, s] = [...line.querySelectorAll('input, select')].map(x => x.value); return { n: Number(n), g, a, s }; });
      return el('div', {}, el('label', { textContent: f.label }), box, el('button', { type: 'button', className: 'btn', textContent: 'Agregar temporada', onclick: () => box.prepend(row()) }));
    }
    if (f.type === 'checkbox') {
      const input = el('input', { id, type: 'checkbox', checked: !!values[f.key] });
      read[f.key] = () => input.checked;
      return el('label', { className: 'check' }, input, f.label);
    }
    const input = f.type === 'textarea' ? el('textarea', { id }) : f.type === 'select'
      ? el('select', { id }, ...f.options.map(o => el('option', { value: o, textContent: o || 'Sin rango' })))
      : el('input', { id, type: f.type || 'text' });
    if (f.type === 'number') input.min = 0;
    if (f.auto) input.autocomplete = f.auto;
    if (f.minLength) input.minLength = f.minLength;
    input.required = !!f.required; input.readOnly = !!f.readOnly;
    input.value = values[f.key] ?? (f.type === 'select' ? f.options[0] : '');
    read[f.key] = () => f.type === 'number' ? Number(input.value) : f.type === 'password' ? input.value : input.value.trim();
    return el('div', {}, el('label', { htmlFor: id, textContent: f.label }), input);
  });

  const main = el('button', { className: 'btn primary', textContent: submit });
  const task = async (fn, done) => {
    if (busy) return;
    busy = true; error.textContent = ''; main.disabled = true; say('Un momento…', true);
    try { await fn(); dlg.close(); refresh(); say(done); }
    catch (e) { $('#status').hidden = true; error.textContent = e.message || 'Algo falló.'; }
    busy = false; main.disabled = false;
  };
  const form = el('form', { onsubmit: e => {
    e.preventDefault();
    const data = Object.fromEntries(Object.entries(read).map(([k, get]) => [k, get()]));
    task(() => save(data), 'Guardado.');
  } },
    el('h2', { textContent: title }), ...nodes, error,
    el('div', { className: 'actions' }, main,
      el('button', { type: 'button', className: 'btn', textContent: 'Cancelar', onclick: () => dlg.close() }),
      remove && el('button', { type: 'button', className: 'btn danger', textContent: 'Borrar', onclick: () => confirm('¿Seguro que quieres borrarlo?') && task(remove, 'Borrado.') }),
      extra));
  dlg.replaceChildren(form);
  if (!dlg.open) dlg.showModal();
}

/* ---------- Qué se puede editar ---------- */
const today = () => new Date().toLocaleDateString('en-CA');
const newId = prefix => prefix + '-' + Date.now().toString(36);
const put = (list, item) => { const i = list.findIndex(x => x.id === item.id); if (i < 0) list.push(item); else list[i] = item; };

function editPost(p) {
  openForm({
    title: p ? 'Editar noticia' : 'Nueva noticia', submit: p ? 'Guardar' : 'Publicar',
    values: p || { date: today(), images: [] },
    fields: [
      { key: 'images', label: 'Fotos (hasta 10)', type: 'photos', max: 10 },
      { key: 'title', label: 'Título', required: true },
      { key: 'text', label: 'Texto', type: 'textarea' },
      { key: 'category', label: 'Categoría', type: 'select', options: CATEGORIES },
      { key: 'date', label: 'Fecha', type: 'date', required: true },
      { key: 'pinned', label: 'Fijar en la portada', type: 'checkbox' }],
    save: async d => {
      for (let i = 0; i < d.images.length; i++) if (d.images[i].startsWith('data:')) d.images[i] = await uploadPhoto(d.images[i]);
      const post = { ...d, id: p?.id || newId('n') };
      const old = p?.images || [];
      await commit(c => put(c.posts, post), 'Noticia: ' + post.title);
      await deletePhotos(old.filter(x => !post.images.includes(x)));
    },
    remove: p && (async () => { await commit(c => { c.posts = c.posts.filter(x => x.id !== p.id); }, 'Borrar noticia'); await deletePhotos(p.images); })
  });
}

function editMatch(m) {
  openForm({
    title: m ? 'Editar resultado' : 'Nuevo resultado', values: m || { date: today() },
    fields: [
      { key: 'rival', label: 'Rival', required: true },
      { key: 'us', label: 'Puntos Zenith', type: 'number', required: true },
      { key: 'them', label: 'Puntos rival', type: 'number', required: true },
      { key: 'game', label: 'Modo', type: 'select', options: ['3v3', '2v2', '1v1'] },
      { key: 'tournament', label: 'Torneo' },
      { key: 'date', label: 'Fecha', type: 'date', required: true },
      { key: 'link', label: 'Enlace a la repetición (opcional)', type: 'url' }],
    save: d => commit(c => put(c.matches, { ...d, id: m?.id || newId('m') }), 'Resultado contra ' + d.rival),
    remove: m && (() => commit(c => { c.matches = c.matches.filter(x => x.id !== m.id); }, 'Borrar resultado'))
  });
}

function editPlayer(p) {
  openForm({
    title: p ? 'Editar jugador' : 'Nuevo jugador', values: { ...p, photos: p?.photo ? [p.photo] : [] },
    fields: [
      { key: 'photos', label: 'Foto', type: 'photos', max: 1 },
      { key: 'name', label: 'Nick', required: true },
      { key: 'role', label: 'Rol' },
      ...Object.entries(MODES).map(([key, mode]) => ({ key, label: 'Rango ' + mode, type: 'select', options: ['', ...RANKS] })),
      { key: 'link', label: 'Enlace a su perfil o tracker (opcional)', type: 'url' }],
    save: async ({ photos, ...d }) => {
      let photo = photos[0] || '';
      if (photo.startsWith('data:')) photo = await uploadPhoto(photo);
      await commit(c => put(c.players, { ...d, photo, id: p?.id || newId('j') }), 'Jugador: ' + d.name);
      if (p?.photo && p.photo !== photo) await deletePhotos([p.photo]);
    },
    remove: p && (async () => { await commit(c => { c.players = c.players.filter(x => x.id !== p.id); }, 'Borrar jugador'); await deletePhotos([p.photo]); })
  });
}

function editStats() {
  openForm({
    title: 'Estadísticas del club', values: content.stats || {},
    fields: [
      ...Object.entries(STATS).map(([key, label]) => ({ key, label, type: 'number' })),
      { key: 'playtime', label: 'Tiempo jugado' },
      { key: 'seasons', label: 'Medallas por temporada', type: 'seasons' }],
    save: d => {
      if (d.wins > d.played) throw new Error('Los ganados no pueden superar los partidos jugados.');
      return commit(c => { c.stats = { ...d, updated: today() }; }, 'Actualizar estadísticas');
    }
  });
}

function editSite() {
  const labels = { name: 'Nombre del equipo', handle: 'Usuario', tagline: 'Lema', bio: 'Descripción', email: 'Correo de prensa', instagram: 'Instagram (enlace completo)', x: 'X (enlace)', twitch: 'Twitch (enlace)', youtube: 'YouTube (enlace)', tiktok: 'TikTok (enlace)', discord: 'Discord (enlace)' };
  openForm({
    title: 'Equipo y redes', values: content.site,
    fields: Object.entries(labels).map(([key, label]) => ({ key, label, type: key === 'bio' ? 'textarea' : 'text' })),
    save: d => commit(c => { c.site = { ...c.site, ...d }; }, 'Actualizar equipo')
  });
}

// Lápiz que aparece sobre cada elemento
const EDITORS = { post: editPost, match: editMatch, player: editPlayer, stats: editStats, site: editSite };
tools = (type, item) => editing ? el('button', { type: 'button', className: 'pencil', textContent: '✎', title: 'Editar', ariaLabel: 'Editar',
  onclick: e => { e.preventDefault(); e.stopPropagation(); EDITORS[type](item); } }) : null;

/* ---------- Entrar y salir ---------- */
function startSession(data) {
  sessionStorage.setItem(SESSION, JSON.stringify(data));
  location.replace(location.pathname);
}
function logout() { sessionStorage.removeItem(SESSION); location.replace(location.pathname); }

function openLogin(setup) {
  let saved = false;
  try { saved = !!localStorage.getItem(VAULT); } catch (e) {}
  const user = { key: 'user', label: 'Usuario', required: true, auto: 'username' };
  const checkUser = u => { if (u.toLowerCase() !== 'admin') throw new Error('Usuario o contraseña incorrectos.'); };
  const link = (textContent, onclick) => el('button', { type: 'button', className: 'linkbtn', textContent, onclick });

  if (saved && !setup) return openForm({
    title: 'Ingresar', submit: 'Entrar', values: { user: 'admin' },
    fields: [user, { key: 'password', label: 'Contraseña', type: 'password', required: true, auto: 'current-password' }],
    extra: link('Configurar de nuevo', () => openLogin(true)),
    save: async d => {
      checkUser(d.user);
      let data;
      try { data = await unlock(d.password); } catch (e) { throw new Error('Usuario o contraseña incorrectos.'); }
      startSession(data);
    }
  });

  const onPages = location.hostname.endsWith('.github.io');
  openForm({
    title: 'Crear acceso de admin', submit: 'Crear acceso',
    values: { user: 'admin', branch: 'main', owner: onPages ? location.hostname.split('.')[0] : '', repo: onPages ? location.pathname.split('/').filter(x => x && !x.includes('.'))[0] || location.hostname : '' },
    fields: [
      { ...user, readOnly: true },
      { key: 'password', label: 'Crea una contraseña (mínimo 8 caracteres)', type: 'password', required: true, minLength: 8, auto: 'new-password' },
      { key: 'again', label: 'Repite la contraseña', type: 'password', required: true, auto: 'new-password' },
      { key: 'owner', label: 'Usuario de GitHub', required: true },
      { key: 'repo', label: 'Nombre del repositorio', required: true },
      { key: 'branch', label: 'Rama', required: true },
      { key: 'token', label: 'Token de GitHub (solo esta vez)', type: 'password', required: true, auto: 'off' }],
    save: async d => {
      if (d.password !== d.again) throw new Error('Las contraseñas no coinciden.');
      gh = { owner: d.owner, repo: d.repo, branch: d.branch, token: d.token.trim() };
      try {
        // Guarda el contenido sin cambios para comprobar que el token puede escribir
        const { sha, raw } = await readRemote();
        await api('data/content.json', { method: 'PUT', body: JSON.stringify({ message: 'Comprobar acceso', sha, branch: gh.branch, content: raw.replace(/\s/g, '') }) });
      } catch (e) { gh = null; throw e; }
      await lock(gh, d.password);
      startSession(gh);
    }
  });
}

$('#login').onclick = () => editing ? logout() : openLogin();
if (editing) {
  document.body.classList.add('editing');
  $('#adminbar').hidden = false;
  $('#login').textContent = 'Cerrar sesión';
  $('#logout').onclick = logout;
  $('#addpost').onclick = () => editPost();
  $('#addmatch').onclick = () => editMatch();
  $('#addplayer').onclick = () => editPlayer();
  $('#editstats').onclick = editStats;
  $('#editsite').onclick = editSite;
  document.querySelectorAll('.adm').forEach(b => b.hidden = false);
}
