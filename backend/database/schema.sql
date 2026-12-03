CREATE TABLE IF NOT EXISTS categories (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name varchar(120) NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name varchar(200) NOT NULL,
  category_id integer NOT NULL REFERENCES categories (id) ON DELETE RESTRICT,
  price numeric(12, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  image_url text,
  tag varchar(80),
  rating smallint NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
  sold_count integer NOT NULL DEFAULT 0 CHECK (sold_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE products
  ADD COLUMN IF NOT EXISTS sold_count integer NOT NULL DEFAULT 0 CHECK (sold_count >= 0);

CREATE INDEX IF NOT EXISTS products_category_id_idx ON products (category_id);
CREATE INDEX IF NOT EXISTS products_created_at_idx ON products (created_at DESC);

CREATE TABLE IF NOT EXISTS users (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name varchar(120) NOT NULL,
  username varchar(100) NOT NULL UNIQUE,
  email varchar(254) UNIQUE,
  password_hash text NOT NULL,
  role varchar(20) NOT NULL DEFAULT 'editor' CHECK (role IN ('admin', 'editor')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash char(64) PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS auth_sessions_expires_at_idx ON auth_sessions (expires_at);

CREATE TABLE IF NOT EXISTS offers (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  message varchar(240) NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS store_settings (
  id smallint PRIMARY KEY CHECK (id = 1),
  tiktok_url text NOT NULL DEFAULT 'https://tiktok.com',
  facebook_url text NOT NULL DEFAULT 'https://facebook.com',
  instagram_url text NOT NULL DEFAULT 'https://instagram.com',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO store_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

INSERT INTO categories (name)
VALUES
  ('MUEBLES/SOFÁS'),
  ('COMEDORES/MESAS'),
  ('TECNOLOGIA/ELECTRONICA'),
  ('ELECTRODOMÉSTICOS'),
  ('ROPA/MODA/CALZADO'),
  ('CALZADO/ACCESORIOS'),
  ('PERFUMERIA/CUIDADO P'),
  ('COLCHONES/BASE'),
  ('CELULARES/TABLET'),
  ('ACCESORIOS/LAPTOPS')
ON CONFLICT (name) DO NOTHING;
