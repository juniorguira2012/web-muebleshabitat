# Muebles Hábitat

## Docker Hub y Portainer

El proyecto publica dos imágenes propias: el sitio web (`web`) y la API
(`api`). PostgreSQL usa la imagen oficial `postgres:17-alpine`; sus datos se
guardan en un volumen y no forman parte de las imágenes. Docker Hub almacena
imágenes, no carpetas. El Stack de [`docker-compose.yml`](./docker-compose.yml)
está preparado para pegarlo en **Portainer → Stacks → Add stack → Web editor**
y desplegarlo en Docker Swarm con Traefik.

El Stack referencia `juniordone/muebleshabitat-api:v2.0.4` y
`juniordone/muebleshabitat-web:v2.0.5`; esas imágenes deben existir en Docker
Hub antes del despliegue. En Portainer configura las variables
`DATABASE_URL`, `ADMIN_USERNAME` y `ADMIN_PASSWORD` en la sección de entorno
del Stack. La red externa `network_public` debe existir y estar conectada a
Traefik. Los registros DNS de `muebleshabitat.com`, `www.muebleshabitat.com` y
`api.muebleshabitat.com` deben apuntar al ingreso de Traefik. Rota las
credenciales si se compartieron fuera de Portainer.

La API escucha en el puerto `4000`; tanto la etiqueta de Traefik como el proxy
del frontend deben usar ese mismo puerto. El Stack publica la API en
`api.muebleshabitat.com` y el sitio en `muebleshabitat.com` y
`www.muebleshabitat.com`. Dentro de la red compartida, el proxy usa el alias
único `habitat-api` para evitar resolver por error otro servicio llamado `api`.

Para construir y publicar desde una máquina que tenga Docker instalado, el
archivo `docker-compose.build.yml` agrega los contextos de construcción:

```sh
docker login
docker compose -f docker-compose.yml -f docker-compose.build.yml build api web
docker compose -f docker-compose.yml -f docker-compose.build.yml push api web
```

La imagen `api` usa `backend/` como contexto y `web` usa `frontend/`. Después
de publicar las imágenes, actualiza o redepliega el Stack de Portainer con
estas etiquetas. Comprueba que `https://www.muebleshabitat.com/api/health`
devuelva JSON con `databaseConfigured` y `databaseConnected` en `true`. Si
responde `404` o no devuelve JSON, redepliega el Stack para aplicar el alias
`habitat-api` y publica la nueva imagen web. Si devuelve `false`, revisa
`DATABASE_URL` y la conectividad con PostgreSQL.

## Desarrollo local

La tienda y el panel comparten el servidor de Vite:

- Tienda: <http://localhost:5173/>
- Administración: <http://localhost:5173/admin>
- API: <http://localhost:3000/api>

La API es un proceso separado del servidor web. Vite reenvía las solicitudes
`/api` a la API durante el desarrollo.

### PostgreSQL local con Docker

1. Copia `.env.example` a `.env` y cambia `POSTGRES_PASSWORD` y `PGPASSWORD`
   por la misma contraseña local.
2. Inicia PostgreSQL:

   ```sh
   docker compose --env-file .env -f docker-compose.local.yml up -d db
   ```

3. Configura `DATABASE_URL` para apuntar a `habitat_web`. Al iniciar la API se
   crean las tablas y categorías que falten, junto con el usuario administrador
   inicial definido por `ADMIN_NAME`, `ADMIN_USERNAME` y `ADMIN_PASSWORD`.
   Cambia la contraseña de ejemplo por una de 8 a 128 caracteres. El usuario
   inicial solo se crea si aún no existe; cambiar el valor en `.env` después
   no restablece una contraseña ya guardada. También puedes crear el esquema manualmente:

   ```sh
   psql -h 127.0.0.1 -p 5432 -U habitat -d habitat_web -f backend/database/schema.sql
   ```

4. En una terminal, instala e inicia la API:

   ```sh
   cd backend
   npm install
   npm run dev
   ```

5. En otra terminal, inicia el sitio:

   ```sh
   cd frontend
   npm install
   npm run dev
   ```

El panel y la tienda detectan la conexión y usan los productos de PostgreSQL
cuando la API y el esquema están disponibles. Si todavía no hay base de datos,
el panel no permite el acceso hasta que la API y PostgreSQL estén disponibles.
Inicia sesión en `/admin` con `ADMIN_USERNAME` y `ADMIN_PASSWORD`; desde
Administración → Usuarios, el administrador puede crear y eliminar cuentas.
Desde Tienda → Ofertas puede publicar, editar, activar, ocultar y eliminar los
mensajes del carrusel que aparece entre el encabezado y el banner principal.
Desde Administración → Configuración puede actualizar los enlaces de TikTok,
Facebook e Instagram que aparecen en la tienda; dejar un enlace vacío oculta
esa red social.
Las contraseñas se guardan mediante hash y todas las operaciones que modifican
productos, categorías, usuarios, ofertas o enlaces sociales requieren una
sesión autenticada.

## API disponible

- `GET /api/health`
- `GET /api/products`, `POST /api/products`
- `PUT /api/products/:id`, `DELETE /api/products/:id`
- `GET /api/categories`, `POST /api/categories`, `DELETE /api/categories/:id`
- `GET /api/offers`
- `GET /api/admin/offers`, `POST /api/admin/offers`
- `PUT /api/admin/offers/:id`, `DELETE /api/admin/offers/:id`
- `GET /api/settings/social-links`
- `PUT /api/admin/settings/social-links`

La configuración inicial cubre productos, categorías, cuentas de acceso,
ofertas y enlaces sociales. Las preferencias locales del panel aún se guardan
en el navegador.
