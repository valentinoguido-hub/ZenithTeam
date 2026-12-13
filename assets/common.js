const CATEGORIES = ['Jugadores', 'Partidos', 'Prensa', 'Equipo'];
const $ = (s, root = document) => root.querySelector(s);

// Crea elementos usando siempre texto plano (evita que se inyecte HTML)
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(c => c !== null && c !== undefined && c !== false));
  return node;
}
const formatDate = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const sortPosts = posts => [...posts].sort((a, b) => (b.pinned - a.pinned) || b.date.localeCompare(a.date));

const RANKS = ['Bronce I', 'Bronce II', 'Bronce III', 'Plata I', 'Plata II', 'Plata III', 'Oro I', 'Oro II', 'Oro III',
  'Platino I', 'Platino II', 'Platino III', 'Diamante I', 'Diamante II', 'Diamante III', 'Campeón I', 'Campeón II', 'Campeón III',
  'Gran Campeón I', 'Gran Campeón II', 'Gran Campeón III', 'Leyenda Supersónica'];
const MODES = { r1: '1v1', r2: '2v2', r3: '3v3' };
const MEDALS = ['oro', 'morado', 'turquesa'];
const STATS = { played: 'Partidos jugados', wins: 'Ganados', goals: 'Goles', assists: 'Asistencias', saves: 'Salvadas',
  aerial: 'Goles aéreos', long: 'Goles largos', backwards: 'Goles de espaldas', overtime: 'Goles en prórroga', turtle: 'Goles de tortuga' };

// El modo administrador (editor.js) reemplaza estos valores al iniciar sesión
let content, editing = false;
let srcFor = path => path;
let tools = () => null;
