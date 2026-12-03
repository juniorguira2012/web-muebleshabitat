import './config.js';
import express from 'express';
import {
  createRequireUser, createSessionToken, hashPassword, hashSessionToken,
  initializeAuth, normalizeUsername, requireAdmin, SESSION_TTL_SECONDS,
  sessionCookie, verifyPassword,
} from './auth.js';
import { DatabaseNotConfiguredError, getPool, isDatabaseConfigured } from './db.js';

const app = express();
const port = Number(process.env.PORT) || 4000;
const host = process.env.HOST || '0.0.0.0';

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

const failedLogins = new Map();
const loginWindowMs = 15 * 60 * 1000;
const maxFailedLogins = 10;
const dummyPasswordHash = `scrypt$${'0'.repeat(32)}$${'0'.repeat(128)}`;

function isLoginRateLimited(request) {
  const attempts = failedLogins.get(request.ip);
  if (!attempts) return false;
  if (Date.now() - attempts.startedAt >= loginWindowMs) {
    failedLogins.delete(request.ip);
    return false;
  }
  return attempts.count >= maxFailedLogins;
}

function recordFailedLogin(request) {
  const now = Date.now();
  const attempts = failedLogins.get(request.ip);
  if (!attempts || now - attempts.startedAt >= loginWindowMs) {
    failedLogins.set(request.ip, { count: 1, startedAt: now });
  } else {
    attempts.count += 1;
  }
}

function clearLoginFailures(request) {
  failedLogins.delete(request.ip);
}

function requireDatabase(request, response, next) {
  if (!isDatabaseConfigured) {
    return response.status(503).json({ error: 'La base de datos no está configurada.' });
  }
  next();
}

const requireUser = isDatabaseConfigured ? createRequireUser(getPool()) : requireDatabase;

app.get('/api/health', async (request, response) => {
  if (!isDatabaseConfigured) {
    return response.json({ api: 'ok', databaseConfigured: false, databaseConnected: false });
  }
  await getPool().query('SELECT 1');
  return response.json({ api: 'ok', databaseConfigured: true, databaseConnected: true });
});

app.post('/api/auth/login', async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  if (!isDatabaseConfigured) {
    return response.status(503).json({ error: 'La base de datos no está configurada.' });
  }
  if (isLoginRateLimited(request)) {
    return response.status(429).json({ error: 'Demasiados intentos. Espera 15 minutos e inténtalo de nuevo.' });
  }

  const username = normalizeUsername(request.body?.username);
  const password = request.body?.password;
  if (!username || typeof password !== 'string' || password.length < 1 || password.length > 128) {
    recordFailedLogin(request);
    return response.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
  }

  const pool = getPool();
  const { rows } = await pool.query(`
    SELECT id, password_hash
    FROM users
    WHERE username = $1
  `, [username]);
  const passwordMatches = rows.length
    ? await verifyPassword(password, rows[0].password_hash)
    : await verifyPassword(password, dummyPasswordHash);
  if (!rows.length || !passwordMatches) {
    recordFailedLogin(request);
    return response.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
  }

  clearLoginFailures(request);
  const token = createSessionToken();
  await pool.query(`
    INSERT INTO auth_sessions (token_hash, user_id, expires_at)
    VALUES ($1, $2, now() + ($3 * interval '1 second'))
  `, [hashSessionToken(token), rows[0].id, SESSION_TTL_SECONDS]);
  response.setHeader('Set-Cookie', sessionCookie(token));
  response.json({ user: await getCurrentUser(pool, rows[0].id) });
});

app.get('/api/auth/me', requireUser, (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  response.json({ user: publicUser(request.user) });
});

app.post('/api/auth/logout', requireUser, async (request, response) => {
  await getPool().query('DELETE FROM auth_sessions WHERE token_hash = $1', [request.sessionTokenHash]);
  response.setHeader('Set-Cookie', sessionCookie('', { clear: true }));
  response.status(204).end();
});

app.get('/api/users', requireUser, requireAdmin, async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  const { rows } = await getPool().query(`
    SELECT id, name, username, email, role, created_at
    FROM users
    ORDER BY created_at, id
  `);
  response.json(rows);
});

app.post('/api/users', requireUser, requireAdmin, async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  const user = validateNewUser(request.body);
  const passwordHash = await hashPassword(user.password);
  try {
    const { rows } = await getPool().query(`
      INSERT INTO users (name, username, email, password_hash, role)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, name, username, email, role, created_at
    `, [user.name, user.username, user.email, passwordHash, user.role]);
    response.status(201).json(rows[0]);
  } catch (error) {
    if (error.code === '23505') {
      throw new ApiError(409, 'Ya existe un usuario con ese nombre de usuario o correo.');
    }
    throw error;
  }
});

app.delete('/api/users/:id', requireUser, requireAdmin, async (request, response) => {
  const id = parseId(request.params.id);
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(1347375956, 1)');
    const { rows } = await client.query('SELECT id, role FROM users WHERE id = $1 FOR UPDATE', [id]);
    if (!rows.length) {
      throw new ApiError(404, 'No se encontró el usuario.');
    }
    if (rows[0].id === request.user.id) {
      throw new ApiError(409, 'No puedes eliminar tu propia cuenta.');
    }
    if (rows[0].role === 'admin') {
      const { rows: admins } = await client.query("SELECT count(*)::int AS count FROM users WHERE role = 'admin'");
      if (admins[0].count <= 1) {
        throw new ApiError(409, 'Debe quedar al menos un administrador.');
      }
    }
    await client.query('DELETE FROM users WHERE id = $1', [id]);
    await client.query('COMMIT');
    response.status(204).end();
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
});

app.get('/api/offers', async (request, response) => {
  const { rows } = await getPool().query(`
    SELECT id, message
    FROM offers
    WHERE is_active = true
    ORDER BY id
  `);
  response.json(rows);
});

app.get('/api/admin/offers', requireUser, requireAdmin, async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  const { rows } = await getPool().query(`
    SELECT id, message, is_active AS "isActive", created_at
    FROM offers
    ORDER BY id
  `);
  response.json(rows);
});

app.post('/api/admin/offers', requireUser, requireAdmin, async (request, response) => {
  const offer = validateOffer(request.body);
  const { rows } = await getPool().query(`
    INSERT INTO offers (message, is_active)
    VALUES ($1, $2)
    RETURNING id, message, is_active AS "isActive", created_at
  `, [offer.message, offer.isActive]);
  response.status(201).json(rows[0]);
});

app.put('/api/admin/offers/:id', requireUser, requireAdmin, async (request, response) => {
  const id = parseId(request.params.id);
  const offer = validateOffer(request.body);
  const { rows } = await getPool().query(`
    UPDATE offers
    SET message = $1, is_active = $2, updated_at = now()
    WHERE id = $3
    RETURNING id, message, is_active AS "isActive", created_at
  `, [offer.message, offer.isActive, id]);
  if (!rows.length) {
    throw new ApiError(404, 'No se encontró la oferta.');
  }
  response.json(rows[0]);
});

app.delete('/api/admin/offers/:id', requireUser, requireAdmin, async (request, response) => {
  const id = parseId(request.params.id);
  const { rowCount } = await getPool().query('DELETE FROM offers WHERE id = $1', [id]);
  if (!rowCount) {
    throw new ApiError(404, 'No se encontró la oferta.');
  }
  response.status(204).end();
});

app.get('/api/products', async (request, response) => {
  const { rows } = await getPool().query(`
    SELECT products.id, products.name, categories.name AS category, products.price,
           products.stock, products.image_url AS image, products.tag, products.rating,
           products.sold_count AS "soldCount"
    FROM products
    JOIN categories ON categories.id = products.category_id
    ORDER BY products.created_at DESC, products.id DESC
  `);
  response.json(rows);
});

app.post('/api/products', requireUser, async (request, response) => {
  const product = validateProduct(request.body);
  const pool = getPool();
  const category = await pool.query('SELECT id FROM categories WHERE name = $1', [product.category]);
  if (!category.rowCount) {
    throw new ApiError(400, 'La categoría indicada no existe.');
  }

  const { rows } = await pool.query(`
    INSERT INTO products (name, category_id, price, stock, image_url, tag, sold_count)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING id, name, price, stock, image_url AS image, tag, rating, sold_count AS "soldCount"
  `, [product.name, category.rows[0].id, product.price, product.stock, product.image, product.tag, product.soldCount]);
  response.status(201).json({ ...rows[0], category: product.category });
});

app.put('/api/products/:id', requireUser, async (request, response) => {
  const id = parseId(request.params.id);
  const product = validateProduct(request.body);
  const pool = getPool();
  const category = await pool.query('SELECT id FROM categories WHERE name = $1', [product.category]);
  if (!category.rowCount) {
    throw new ApiError(400, 'La categoría indicada no existe.');
  }

  const { rows } = await pool.query(`
    UPDATE products
    SET name = $1, category_id = $2, price = $3, stock = $4, image_url = $5, tag = $6,
        sold_count = $7, updated_at = now()
    WHERE id = $8
    RETURNING id, name, price, stock, image_url AS image, tag, rating, sold_count AS "soldCount"
  `, [product.name, category.rows[0].id, product.price, product.stock, product.image, product.tag, product.soldCount, id]);
  if (!rows.length) {
    throw new ApiError(404, 'No se encontró el producto.');
  }
  response.json({ ...rows[0], category: product.category });
});

app.delete('/api/products/:id', requireUser, async (request, response) => {
  const id = parseId(request.params.id);
  const { rowCount } = await getPool().query('DELETE FROM products WHERE id = $1', [id]);
  if (!rowCount) {
    throw new ApiError(404, 'No se encontró el producto.');
  }
  response.status(204).end();
});

app.get('/api/categories', async (request, response) => {
  const { rows } = await getPool().query('SELECT id, name FROM categories ORDER BY name');
  response.json(rows);
});

app.post('/api/categories', requireUser, async (request, response) => {
  const name = validateCategory(request.body?.name);
  const { rows } = await getPool().query(
    'INSERT INTO categories (name) VALUES ($1) RETURNING id, name',
    [name],
  );
  response.status(201).json(rows[0]);
});

app.delete('/api/categories/:id', requireUser, async (request, response) => {
  const id = parseId(request.params.id);
  try {
    const { rowCount } = await getPool().query('DELETE FROM categories WHERE id = $1', [id]);
    if (!rowCount) {
      throw new ApiError(404, 'No se encontró la categoría.');
    }
    response.status(204).end();
  } catch (error) {
    if (error.code === '23503') {
      throw new ApiError(409, 'No se puede eliminar una categoría que tiene productos.');
    }
    throw error;
  }
});

app.get('/api/settings/social-links', async (request, response) => {
  const { rows } = await getPool().query(`
    SELECT tiktok_url AS tiktok, facebook_url AS facebook, instagram_url AS instagram
    FROM store_settings
    WHERE id = 1
  `);
  response.json({ socialLinks: rows[0] });
});

app.put('/api/admin/settings/social-links', requireUser, requireAdmin, async (request, response) => {
  const socialLinks = validateSocialLinks(request.body?.socialLinks);
  const { rows } = await getPool().query(`
    INSERT INTO store_settings (id, tiktok_url, facebook_url, instagram_url)
    VALUES (1, $1, $2, $3)
    ON CONFLICT (id) DO UPDATE
    SET tiktok_url = EXCLUDED.tiktok_url,
        facebook_url = EXCLUDED.facebook_url,
        instagram_url = EXCLUDED.instagram_url,
        updated_at = now()
    RETURNING tiktok_url AS tiktok, facebook_url AS facebook, instagram_url AS instagram
  `, [socialLinks.tiktok, socialLinks.facebook, socialLinks.instagram]);
  response.json({ socialLinks: rows[0] });
});

app.use((error, request, response, next) => {
  if (response.headersSent) {
    return next(error);
  }

  if (error instanceof DatabaseNotConfiguredError) {
    return response.status(503).json({ error: error.message });
  }
  if (error instanceof ApiError) {
    return response.status(error.status).json({ error: error.message });
  }
  if (error.code === '23505') {
    return response.status(409).json({ error: 'Ya existe una categoría con ese nombre.' });
  }
  if (error instanceof SyntaxError && 'body' in error) {
    return response.status(400).json({ error: 'El cuerpo de la solicitud no contiene JSON válido.' });
  }

  console.error('API request failed:', error);
  return response.status(500).json({ error: 'Ocurrió un error interno en la API.' });
});

function parseId(value) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new ApiError(400, 'El identificador debe ser un entero positivo.');
  }
  return id;
}

function validateNewUser(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'Los datos del usuario no son válidos.');
  }
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const username = normalizeUsername(body.username);
  const email = typeof body.email === 'string' && body.email.trim()
    ? body.email.trim().toLowerCase()
    : null;
  const password = body.password;
  const role = body.role;

  if (!name || name.length > 120 || !username) {
    throw new ApiError(400, 'Indica un nombre y un usuario válido (3 a 100 caracteres: letras, números, punto, guion o guion bajo).');
  }
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new ApiError(400, 'El correo electrónico no es válido.');
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    throw new ApiError(400, 'La contraseña debe tener entre 8 y 128 caracteres.');
  }
  if (!['admin', 'editor'].includes(role)) {
    throw new ApiError(400, 'El rol seleccionado no es válido.');
  }
  return { name, username, email, password, role };
}

function validateOffer(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'Los datos de la oferta no son válidos.');
  }
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const isActive = body.isActive === undefined ? true : body.isActive;
  if (!message || message.length > 240) {
    throw new ApiError(400, 'El texto de la oferta es obligatorio y no debe superar 240 caracteres.');
  }
  if (typeof isActive !== 'boolean') {
    throw new ApiError(400, 'El estado de la oferta no es válido.');
  }
  return { message, isActive };
}

function validateSocialLinks(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ApiError(400, 'Los enlaces de redes sociales no son válidos.');
  }
  return {
    tiktok: validateSocialLink(value.tiktok, 'TikTok'),
    facebook: validateSocialLink(value.facebook, 'Facebook'),
    instagram: validateSocialLink(value.instagram, 'Instagram'),
  };
}

function validateSocialLink(value, network) {
  if (typeof value !== 'string') {
    throw new ApiError(400, `El enlace de ${network} debe ser texto.`);
  }
  const link = value.trim();
  if (!link) return '';
  if (link.length > 2048) {
    throw new ApiError(400, `El enlace de ${network} no debe superar 2048 caracteres.`);
  }

  let url;
  try {
    url = new URL(link);
  } catch {
    throw new ApiError(400, `El enlace de ${network} debe ser una URL válida.`);
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new ApiError(400, `El enlace de ${network} debe usar HTTP o HTTPS.`);
  }
  return url.href;
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    role: user.role,
  };
}

async function getCurrentUser(pool, id) {
  const { rows } = await pool.query(`
    SELECT id, name, username, email, role
    FROM users
    WHERE id = $1
  `, [id]);
  return publicUser(rows[0]);
}

function validateProduct(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'Los datos del producto no son válidos.');
  }
  const { name, category, price, stock = 0, soldCount = 0 } = body;
  const image = body.image ?? '';
  const tag = body.tag ?? '';
  const numericPrice = typeof price === 'number' || (typeof price === 'string' && price.trim())
    ? Number(price)
    : Number.NaN;
  const numericStock = typeof stock === 'number' || (typeof stock === 'string' && stock.trim())
    ? Number(stock)
    : Number.NaN;
  const numericSoldCount = typeof soldCount === 'number' || (typeof soldCount === 'string' && soldCount.trim())
    ? Number(soldCount)
    : Number.NaN;
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 200) {
    throw new ApiError(400, 'El nombre del producto es obligatorio y no debe superar 200 caracteres.');
  }
  if (typeof category !== 'string' || !category.trim()) {
    throw new ApiError(400, 'La categoría del producto es obligatoria.');
  }
  if (!Number.isFinite(numericPrice) || numericPrice < 0) {
    throw new ApiError(400, 'El precio debe ser un número igual o mayor que cero.');
  }
  if (!Number.isSafeInteger(numericStock) || numericStock < 0) {
    throw new ApiError(400, 'El inventario debe ser un entero igual o mayor que cero.');
  }
  if (!Number.isSafeInteger(numericSoldCount) || numericSoldCount < 0) {
    throw new ApiError(400, 'Las unidades vendidas deben ser un entero igual o mayor que cero.');
  }
  if (typeof image !== 'string' || typeof tag !== 'string') {
    throw new ApiError(400, 'La imagen y la etiqueta deben ser texto.');
  }
  if (tag.length > 80) {
    throw new ApiError(400, 'La etiqueta no debe superar 80 caracteres.');
  }
  return {
    name: name.trim(),
    category: category.trim(),
    price: numericPrice,
    stock: numericStock,
    soldCount: numericSoldCount,
    image: image.trim() || null,
    tag: tag.trim() || null,
  };
}

function validateCategory(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 120) {
    throw new ApiError(400, 'El nombre de la categoría es obligatorio y no debe superar 120 caracteres.');
  }
  return value.trim();
}

if (isDatabaseConfigured) {
  await initializeAuth(getPool());
}

const server = app.listen(port, host, () => {
  console.log(`Muebles Hábitat API escuchando en http://${host}:${port}`);
});

function shutdown() {
  server.close(async (error) => {
    if (error) {
      console.error('Error closing API server:', error);
      process.exitCode = 1;
    }
    if (isDatabaseConfigured) {
      await getPool().end();
    }
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
