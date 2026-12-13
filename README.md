# Zenith Team · Página de noticias

Sitio estático (sin servidor) listo para GitHub Pages.

## 1. Subirlo a GitHub
1. Crea una cuenta en github.com y un repositorio **público**, por ejemplo `zenith-web`.
2. En el repositorio: **Add file → Upload files** y arrastra el CONTENIDO de esta carpeta (`index.html`, `admin.html`, `assets`, `data`, `uploads`). Confirma con **Commit changes**.
3. Ve a **Settings → Pages**. En *Source* elige **Deploy from a branch**, rama `main`, carpeta `/ (root)`. Guarda.
4. En 1 o 2 minutos estará en `https://TU-USUARIO.github.io/zenith-web/`

## 2. Crear el token para publicar
1. En GitHub: foto de perfil → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. *Repository access*: **Only select repositories** → `zenith-web`.
3. *Permissions → Repository permissions → Contents*: **Read and write**.
4. Copia el token (solo se muestra una vez).

## 3. Entrar como admin y editar
1. En la web, al final de la página, pulsa **Ingresar** (o abre `.../admin.html`).
2. La primera vez, en cada equipo, crea tu contraseña y pega el token. Después solo necesitas `admin` y tu contraseña.
3. Verás lápices ✎ sobre noticias, resultados y jugadores, y botones **+** para agregar.

**Cuida tu acceso:** el token queda cifrado con tu contraseña y solo en ese navegador. No uses una contraseña fácil, no lo configures en equipos ajenos y no compartas el token.
No agregues colaboradores al repositorio si quieres ser el único que edita.

**Si actualizas la página**, no reemplaces tus carpetas `data` y `uploads`: ahí está tu contenido.

## 4. Dominio propio (opcional)
1. Compra el dominio (por ejemplo `zenithteampro.com`, si está disponible) en un registrador.
2. En **Settings → Pages → Custom domain** escribe el dominio.
3. En el DNS del registrador crea 4 registros **A** para `@`: 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153, y un **CNAME** `www` → `TU-USUARIO.github.io`
4. Cuando esté verificado, activa **Enforce HTTPS**.

GitHub Pages es gratis; el dominio se paga aparte.
.
