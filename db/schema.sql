CREATE TABLE files (
  id SERIAL PRIMARY KEY,
  owner_id INT,
  order_id INT,
  kind TEXT NOT NULL DEFAULT 'autre',
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INT NOT NULL,
  sha256 TEXT NOT NULL,
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX files_sha ON files(sha256);
CREATE INDEX files_order ON files(order_id);

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('superadmin','admin','client','importer')),
  phone TEXT UNIQUE,
  email TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  company TEXT NOT NULL,
  full_name TEXT,
  wilaya TEXT,
  address TEXT,
  rc TEXT,
  nif TEXT,
  activity TEXT,
  id_card_number TEXT,
  id_card_front INT REFERENCES files(id),
  id_card_back INT REFERENCES files(id),
  passport_file INT REFERENCES files(id),
  selfie_file INT REFERENCES files(id),
  payment_info TEXT,
  usual_routes TEXT,
  extra JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','blacklisted')),
  verified BOOLEAN NOT NULL DEFAULT false,
  purchase_cap_eur NUMERIC NOT NULL DEFAULT 500,
  contact_violations INT NOT NULL DEFAULT 0,
  admin_note TEXT,
  last_login TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value NUMERIC NOT NULL,
  label TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE field_rules (
  id SERIAL PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('client','importer')),
  field_key TEXT NOT NULL,
  label TEXT NOT NULL,
  field_type TEXT NOT NULL DEFAULT 'text' CHECK (field_type IN ('text','file')),
  builtin BOOLEAN NOT NULL DEFAULT false,
  enabled BOOLEAN NOT NULL DEFAULT true,
  required BOOLEAN NOT NULL DEFAULT false,
  locked BOOLEAN NOT NULL DEFAULT false,
  sort INT NOT NULL DEFAULT 100,
  UNIQUE (role, field_key)
);

CREATE TABLE currencies (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  rate_da NUMERIC NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by INT REFERENCES users(id)
);

CREATE TABLE rate_history (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL,
  rate_da NUMERIC NOT NULL,
  by_user INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE routes (
  id SERIAL PRIMARY KEY,
  origin_city TEXT NOT NULL,
  origin_country TEXT NOT NULL,
  dest_city TEXT NOT NULL,
  dest_country TEXT NOT NULL DEFAULT 'Algérie',
  currency TEXT NOT NULL REFERENCES currencies(code),
  importer_rate_da NUMERIC NOT NULL,
  margin_pct NUMERIC,
  purchase_pct NUMERIC,
  service_fee_da NUMERIC,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE price_overrides (
  id SERIAL PRIMARY KEY,
  route_id INT REFERENCES routes(id),
  importer_id INT REFERENCES users(id),
  client_id INT REFERENCES users(id),
  field TEXT NOT NULL CHECK (field IN ('importer_rate_da','margin_pct','purchase_pct','service_fee_da')),
  value NUMERIC NOT NULL,
  starts_on DATE,
  ends_on DATE,
  reason TEXT,
  active BOOLEAN NOT NULL DEFAULT true,
  created_by INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE trips (
  id SERIAL PRIMARY KEY,
  importer_id INT NOT NULL REFERENCES users(id),
  route_id INT NOT NULL REFERENCES routes(id),
  depart_date DATE NOT NULL,
  arrive_date DATE NOT NULL,
  order_deadline DATE NOT NULL,
  capacity_kg NUMERIC NOT NULL,
  accepts_transport BOOLEAN NOT NULL DEFAULT true,
  accepts_buy BOOLEAN NOT NULL DEFAULT true,
  buy_budget_eur NUMERIC NOT NULL DEFAULT 0,
  categories TEXT,
  handover_place TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','published','full','in_transit','delivered','cancelled')),
  flight_number TEXT,
  created_by INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE orders (
  id SERIAL PRIMARY KEY,
  number TEXT UNIQUE NOT NULL,
  public_token TEXT UNIQUE NOT NULL,
  client_id INT NOT NULL REFERENCES users(id),
  route_id INT NOT NULL REFERENCES routes(id),
  trip_id INT REFERENCES trips(id),
  importer_id INT REFERENCES users(id),
  type TEXT NOT NULL CHECK (type IN ('transport','buy_paid','buy_advance')),
  status TEXT NOT NULL DEFAULT 'open',
  est_weight_kg NUMERIC NOT NULL,
  final_weight_kg NUMERIC,
  goods_est_foreign NUMERIC NOT NULL DEFAULT 0,
  goods_actual_foreign NUMERIC,
  currency TEXT NOT NULL,
  rate_da NUMERIC NOT NULL,
  importer_rate_da NUMERIC NOT NULL,
  margin_pct NUMERIC NOT NULL,
  purchase_pct NUMERIC NOT NULL,
  purchase_min_da NUMERIC NOT NULL,
  service_fee_da NUMERIC NOT NULL,
  min_kg NUMERIC NOT NULL,
  adjustment_da NUMERIC NOT NULL DEFAULT 0,
  adjustment_reason TEXT,
  total_client_da NUMERIC NOT NULL,
  importer_earn_da NUMERIC NOT NULL,
  cabahub_da NUMERIC NOT NULL,
  approval_needed TEXT,
  delivery_code TEXT NOT NULL,
  contact_shared BOOLEAN NOT NULL DEFAULT false,
  supplier_info TEXT,
  notes TEXT,
  handover_info TEXT,
  rating INT,
  rating_comment TEXT,
  created_by INT REFERENCES users(id),
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX orders_client ON orders(client_id);
CREATE INDEX orders_importer ON orders(importer_id);
CREATE INDEX orders_trip ON orders(trip_id);

CREATE TABLE order_items (
  id SERIAL PRIMARY KEY,
  order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  url TEXT,
  qty NUMERIC NOT NULL DEFAULT 1,
  unit_price NUMERIC NOT NULL DEFAULT 0,
  details TEXT,
  replacement_ok BOOLEAN NOT NULL DEFAULT false,
  purchased BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE order_events (
  id SERIAL PRIMARY KEY,
  order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT,
  note TEXT,
  file_id INT REFERENCES files(id),
  actor_id INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE payments (
  id SERIAL PRIMARY KEY,
  order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('goods','final')),
  amount_da NUMERIC NOT NULL,
  method TEXT,
  status TEXT NOT NULL DEFAULT 'due' CHECK (status IN ('due','proof_sent','confirmed','disputed')),
  proof_file INT REFERENCES files(id),
  note TEXT,
  confirmed_by INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE messages (
  id SERIAL PRIMARY KEY,
  order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  sender_id INT NOT NULL REFERENCES users(id),
  body TEXT NOT NULL,
  original_body TEXT,
  masked BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE contact_requests (
  id SERIAL PRIMARY KEY,
  order_id INT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  requested_by INT NOT NULL REFERENCES users(id),
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  decided_by INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE price_requests (
  id SERIAL PRIMARY KEY,
  importer_id INT NOT NULL REFERENCES users(id),
  route_id INT NOT NULL REFERENCES routes(id),
  field TEXT NOT NULL CHECK (field IN ('importer_rate_da','purchase_pct')),
  current_value NUMERIC NOT NULL,
  requested_value NUMERIC NOT NULL,
  reason_category TEXT NOT NULL,
  justification TEXT,
  file_id INT REFERENCES files(id),
  scope TEXT NOT NULL DEFAULT 'importer' CHECK (scope IN ('importer','route')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','refused','countered','counter_accepted','counter_refused')),
  counter_value NUMERIC,
  admin_note TEXT,
  decided_by INT REFERENCES users(id),
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE settlements (
  id SERIAL PRIMARY KEY,
  importer_id INT NOT NULL REFERENCES users(id),
  amount_da NUMERIC NOT NULL,
  method TEXT,
  proof_file INT REFERENCES files(id),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','validated','rejected')),
  note TEXT,
  validated_by INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id SERIAL PRIMARY KEY,
  user_id INT NOT NULL REFERENCES users(id),
  text TEXT NOT NULL,
  link TEXT,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX notif_user ON notifications(user_id, read);

CREATE TABLE blacklist (
  id SERIAL PRIMARY KEY,
  phone TEXT,
  id_card_number TEXT,
  reason TEXT,
  created_by INT REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_log (
  id SERIAL PRIMARY KEY,
  actor_id INT REFERENCES users(id),
  action TEXT NOT NULL,
  entity TEXT,
  entity_id INT,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX audit_created ON audit_log(created_at DESC);
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;

-- Commandes sans compte (landing page voyage)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'app';
ALTER TABLE orders ADD COLUMN IF NOT EXISTS guest_name TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS guest_wilaya TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_unset BOOLEAN NOT NULL DEFAULT false;

-- Achat pour moi : frais sur place, fournisseur, mandat cacheté ; messagerie enrichie ; confirmation WhatsApp
ALTER TABLE orders ADD COLUMN IF NOT EXISTS local_fees_foreign NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS supplier_contact TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS supplier_address TEXT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS guest_confirmed_at TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS mandate_file INT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS file_id INT;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;

-- Catalogue : fournisseurs évalués par CabaHub, produits rattachés à un voyage, demandes par lien
CREATE TABLE IF NOT EXISTS suppliers (id SERIAL PRIMARY KEY, name TEXT NOT NULL, platform TEXT NOT NULL DEFAULT 'made-in-china', store_url TEXT, city TEXT, country TEXT NOT NULL DEFAULT 'Chine', kind TEXT NOT NULL DEFAULT 'usine', contact_name TEXT, contact TEXT, payment_methods TEXT[] NOT NULL DEFAULT '{}', card_fee_pct NUMERIC NOT NULL DEFAULT 3, hotel_delivery BOOLEAN NOT NULL DEFAULT false, hotel_delivery_days INT, hotel_delivery_free BOOLEAN NOT NULL DEFAULT false, pickup_possible BOOLEAN NOT NULL DEFAULT false, docs_proforma BOOLEAN NOT NULL DEFAULT false, docs_invoice BOOLEAN NOT NULL DEFAULT false, docs_lab BOOLEAN NOT NULL DEFAULT false, license_checked BOOLEAN NOT NULL DEFAULT false, custom_labels BOOLEAN NOT NULL DEFAULT false, moq_note TEXT, trust_level TEXT NOT NULL DEFAULT 'nouveau' CHECK (trust_level IN ('partenaire','verifie','nouveau','bloque')), public_note TEXT, internal_note TEXT, created_by INT REFERENCES users(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS supplier_ratings (id SERIAL PRIMARY KEY, supplier_id INT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE, order_id INT REFERENCES orders(id), user_id INT NOT NULL REFERENCES users(id), quality INT NOT NULL CHECK (quality BETWEEN 1 AND 5), reliability INT NOT NULL CHECK (reliability BETWEEN 1 AND 5), communication INT NOT NULL CHECK (communication BETWEEN 1 AND 5), comment TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE (order_id, user_id));
CREATE TABLE IF NOT EXISTS products (id SERIAL PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, category TEXT, description TEXT, specs TEXT, supplier_id INT REFERENCES suppliers(id), source_url TEXT, show_source BOOLEAN NOT NULL DEFAULT false, images INT[] NOT NULL DEFAULT '{}', unit_label TEXT NOT NULL DEFAULT 'kg', unit_price NUMERIC NOT NULL, price_currency TEXT NOT NULL DEFAULT 'USD', unit_weight_kg NUMERIC NOT NULL DEFAULT 1, moq_units NUMERIC NOT NULL DEFAULT 1, step_units NUMERIC NOT NULL DEFAULT 1, max_units NUMERIC, payment_fee_pct NUMERIC, trip_id INT REFERENCES trips(id), delivery_date DATE, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')), featured BOOLEAN NOT NULL DEFAULT false, created_by INT REFERENCES users(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS product_requests (id SERIAL PRIMARY KEY, url TEXT, title TEXT, quantity TEXT, budget TEXT, notes TEXT, file_id INT, name TEXT NOT NULL, phone TEXT NOT NULL, wilaya TEXT, user_id INT REFERENCES users(id), status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','quoted','refused')), product_id INT REFERENCES products(id), admin_note TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
ALTER TABLE orders ADD COLUMN IF NOT EXISTS product_id INT REFERENCES products(id);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS supplier_id INT REFERENCES suppliers(id);
-- Import automatique : fournisseurs à valider, produits sans voyage (prix par trajet)
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS validated BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS source_badges TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS route_id INT REFERENCES routes(id);
ALTER TABLE products ADD COLUMN IF NOT EXISTS price_max NUMERIC;
-- Import complet : paliers de prix, variantes, vidéo, délais, colis, statistiques et profil du fournisseur
ALTER TABLE products ADD COLUMN IF NOT EXISTS price_tiers JSONB NOT NULL DEFAULT '[]';
ALTER TABLE products ADD COLUMN IF NOT EXISTS variants JSONB NOT NULL DEFAULT '[]';
ALTER TABLE products ADD COLUMN IF NOT EXISTS video_url TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS lead_time TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS ship_from TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS pack_info TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS certifications TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS source_stats JSONB NOT NULL DEFAULT '{}';
ALTER TABLE products ADD COLUMN IF NOT EXISTS publish_on_validation BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS source_info JSONB NOT NULL DEFAULT '{}';
-- Destinations proposées par les importateurs (validées et tarifées par l'admin) ; suivi des prix fournisseur
ALTER TABLE routes ADD COLUMN IF NOT EXISTS approval TEXT NOT NULL DEFAULT 'approved';
ALTER TABLE routes ADD COLUMN IF NOT EXISTS proposed_by INT REFERENCES users(id);
ALTER TABLE routes ADD COLUMN IF NOT EXISTS proposed_rate_da NUMERIC;
ALTER TABLE routes ADD COLUMN IF NOT EXISTS proposal_note TEXT;
ALTER TABLE routes ADD COLUMN IF NOT EXISTS admin_note TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS price_checked_at TIMESTAMPTZ;
CREATE TABLE IF NOT EXISTS product_price_history (id SERIAL PRIMARY KEY, product_id INT NOT NULL REFERENCES products(id) ON DELETE CASCADE, unit_price NUMERIC, price_max NUMERIC, price_currency TEXT, price_tiers JSONB NOT NULL DEFAULT '[]', moq_units NUMERIC, source TEXT NOT NULL DEFAULT 'import', changed BOOLEAN NOT NULL DEFAULT false, note TEXT, created_by INT REFERENCES users(id), created_at TIMESTAMPTZ NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS product_price_history_product ON product_price_history(product_id, created_at DESC);
-- Paiement « CabaHub achète pour moi » : acompte en % du total (figé sur la commande), solde à la remise ; demandes d'aide sur les achats
ALTER TABLE orders ADD COLUMN IF NOT EXISTS advance_pct NUMERIC;
INSERT INTO settings (key, value, label) VALUES ('advance_pct', 70, 'Acompte avant achat quand CabaHub achète (% du total, le reste à la remise)') ON CONFLICT (key) DO NOTHING;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS china_address TEXT;
CREATE TABLE IF NOT EXISTS help_requests (id SERIAL PRIMARY KEY, order_id INT REFERENCES orders(id) ON DELETE CASCADE, product_id INT REFERENCES products(id), user_id INT REFERENCES users(id), kind TEXT NOT NULL, details TEXT, status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','done')), admin_note TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now());
-- Réglages texte (Meta : ID du pixel, code de test)
CREATE TABLE IF NOT EXISTS app_config (key TEXT PRIMARY KEY, value TEXT, updated_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_by INT REFERENCES users(id));
ALTER TABLE orders ADD COLUMN IF NOT EXISTS meta_ctx JSONB;

-- Statistiques de fréquentation (suivi propre au site, sans tiers)
CREATE TABLE IF NOT EXISTS analytics_events (
  id BIGSERIAL PRIMARY KEY, ts TIMESTAMPTZ NOT NULL DEFAULT now(),
  vid TEXT NOT NULL, sid TEXT NOT NULL, kind TEXT NOT NULL, name TEXT,
  path TEXT, title TEXT, ref TEXT, ref_host TEXT,
  utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, utm_content TEXT, utm_term TEXT,
  device TEXT, browser TEXT, os TEXT, country TEXT, city TEXT,
  user_id INT REFERENCES users(id) ON DELETE SET NULL, duration_ms INT, props JSONB
);
CREATE INDEX IF NOT EXISTS analytics_events_ts ON analytics_events (ts);
CREATE INDEX IF NOT EXISTS analytics_events_sid ON analytics_events (sid, ts);
CREATE INDEX IF NOT EXISTS analytics_events_vid ON analytics_events (vid);
CREATE INDEX IF NOT EXISTS analytics_events_kind_name ON analytics_events (kind, name, ts);

-- Index de performance pour les requêtes fréquentes
CREATE INDEX IF NOT EXISTS orders_status_created ON orders (status, created_at DESC);
CREATE INDEX IF NOT EXISTS orders_route ON orders (route_id);
CREATE INDEX IF NOT EXISTS orders_supplier ON orders (supplier_id);
CREATE INDEX IF NOT EXISTS trips_status_deadline ON trips (status, order_deadline);
CREATE INDEX IF NOT EXISTS trips_importer ON trips (importer_id, depart_date DESC);
CREATE INDEX IF NOT EXISTS trips_route ON trips (route_id);
CREATE INDEX IF NOT EXISTS products_status_featured ON products (status, featured DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS products_supplier ON products (supplier_id);
CREATE INDEX IF NOT EXISTS products_trip ON products (trip_id);
CREATE INDEX IF NOT EXISTS payments_order ON payments (order_id);
CREATE INDEX IF NOT EXISTS order_events_order ON order_events (order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS audit_action_created ON audit_log (action, created_at DESC);

-- Vérification manuelle d'autorisation d'un produit avant commande
CREATE TABLE IF NOT EXISTS product_verifications (
  id SERIAL PRIMARY KEY,
  title TEXT,
  url TEXT,
  details TEXT,
  file_id INT REFERENCES files(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  wilaya TEXT,
  user_id INT REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','allowed','conditional','refused')),
  admin_note TEXT,
  decided_by INT REFERENCES users(id),
  decided_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS product_verifications_status ON product_verifications (status, created_at DESC);
