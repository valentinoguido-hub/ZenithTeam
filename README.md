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

## 3. Publicar noticias
La web pública no muestra ningún botón de administración. Entra escribiendo `.../admin.html`, escribe tu usuario, el repositorio, la rama `main` y pega el token.
Puedes crear, editar, borrar y fijar publicaciones, registrar resultados de partidos, agregar jugadores con sus rangos, actualizar las estadísticas del club y cambiar el perfil y las redes.
La portada muestra las 3 primeras publicaciones (las fijadas primero).

**Si actualizas una página ya publicada**, no reemplaces tus carpetas `data` y `uploads`: ahí está tu contenido.

**Quién puede editar:** solo quien tenga permiso de escritura en tu repositorio. No agregues colaboradores si quieres ser el único, y activa la verificación en dos pasos en tu cuenta de GitHub.

**Cuida el token:** quien lo tenga puede cambiar la página. No lo compartas ni lo subas al repositorio.
Si se filtra, bórralo en GitHub y crea otro.

## 4. Dominio propio (opcional)
1. Compra el dominio (por ejemplo `zenithteampro.com`, si está disponible) en un registrador.
2. En **Settings → Pages → Custom domain** escribe el dominio.
3. En el DNS del registrador crea 4 registros **A** para `@`: 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153, y un **CNAME** `www` → `TU-USUARIO.github.io`
4. Cuando esté verificado, activa **Enforce HTTPS**.

GitHub Pages es gratis; el dominio se paga aparte.
