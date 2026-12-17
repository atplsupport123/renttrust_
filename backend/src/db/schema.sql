CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role          TEXT NOT NULL CHECK (role IN ('landlord','tenant','owner','staff')),
  full_name     TEXT NOT NULL,
  phone         TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  email_verified BOOLEAN NOT NULL DEFAULT false,
  phone_verified BOOLEAN NOT NULL DEFAULT false,
  password_hash TEXT NOT NULL,
  city          TEXT,
  property_type TEXT,
  looking_for   TEXT,
  verification  TEXT NOT NULL DEFAULT 'pending' CHECK (verification IN ('pending','verified')),
  onboarding    TEXT NOT NULL DEFAULT 'pending' CHECK (onboarding IN ('pending','approved','rejected')),
  status        TEXT NOT NULL DEFAULT 'active',
  trust_score   INT  NOT NULL DEFAULT 70,
  reward_points INT NOT NULL DEFAULT 0,
  profile_image TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('landlord','tenant','owner','staff'));

-- Existing accounts predate OTP verification; keep their sign-in working during upgrade.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_image TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS reward_points INT NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS reward_point_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_key TEXT NOT NULL,
  reference_id TEXT NOT NULL DEFAULT '',
  points INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id,event_key,reference_id)
);

CREATE TABLE IF NOT EXISTS staff_edit_unlocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resource TEXT NOT NULL,
  record_id UUID NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (staff_id,resource,record_id)
);

CREATE TABLE IF NOT EXISTS profile_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  document_type TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('application/pdf','image/jpeg','image/png','image/webp')),
  data_url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS registration_otps (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role          TEXT NOT NULL CHECK (role IN ('landlord','tenant','owner')),
  full_name     TEXT NOT NULL,
  phone         TEXT NOT NULL,
  email         TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  city          TEXT,
  property_type TEXT,
  looking_for   TEXT,
  channel       TEXT NOT NULL CHECK (channel IN ('email','phone')),
  destination   TEXT NOT NULL,
  code_hash     TEXT NOT NULL,
  attempts      INT NOT NULL DEFAULT 0,
  expires_at    TIMESTAMPTZ NOT NULL,
  consumed_at   TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_registration_otps_expiry
  ON registration_otps(expires_at) WHERE consumed_at IS NULL;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL CHECK (role IN ('landlord','tenant','owner','staff')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE password_reset_tokens ADD COLUMN IF NOT EXISTS attempts INT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_password_reset_user_created
  ON password_reset_tokens(user_id, created_at DESC);

-- Store page visits with an HMAC pseudonymous visitor key; no names, emails, or IPs.
CREATE TABLE IF NOT EXISTS website_visits (
  id BIGSERIAL PRIMARY KEY,
  visitor_hash TEXT NOT NULL,
  page_path TEXT NOT NULL,
  visited_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_website_visits_date ON website_visits(visited_at DESC);
CREATE INDEX IF NOT EXISTS idx_website_visits_visitor ON website_visits(visitor_hash);

ALTER TABLE password_reset_tokens DROP CONSTRAINT IF EXISTS password_reset_tokens_role_check;
ALTER TABLE password_reset_tokens ADD CONSTRAINT password_reset_tokens_role_check CHECK (role IN ('landlord','tenant','owner','staff'));

CREATE TABLE IF NOT EXISTS properties (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  landlord_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  type        TEXT NOT NULL CHECK (type IN ('PG','Hostel','Rooms','Apartment','Co-living','Studio','RK','Co-work')),
  city        TEXT NOT NULL,
  address     TEXT,
  amenities   TEXT[] NOT NULL DEFAULT '{}',
  description TEXT,
  images      TEXT[] NOT NULL DEFAULT '{}',
  is_live     BOOLEAN NOT NULL DEFAULT false,
  rating      NUMERIC(2,1),
  base_rent   INT,
  promotion_type TEXT NOT NULL DEFAULT 'percentage',
  promotion_value INT NOT NULL DEFAULT 0,
  promotion_expires_on DATE,
  years_old INT,
  contact_phone TEXT,
  contact_email TEXT,
  social_link TEXT,
  pincode TEXT,
  logo_data TEXT,
  gate_open TIME,
  gate_close TIME,
  food_menu_data TEXT,
  food_menu_name TEXT,
  facilities TEXT[] NOT NULL DEFAULT '{}',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE properties ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS amenities TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE properties ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS images TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE properties ADD COLUMN IF NOT EXISTS promotion_type TEXT NOT NULL DEFAULT 'percentage';
ALTER TABLE properties ADD COLUMN IF NOT EXISTS promotion_value INT NOT NULL DEFAULT 0;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS promotion_expires_on DATE;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS years_old INT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS contact_phone TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS contact_email TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS social_link TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS pincode TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS logo_data TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS gate_open TIME;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS gate_close TIME;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS food_menu_data TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS food_menu_name TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS facilities TEXT[] NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS units (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  label       TEXT NOT NULL,
  rent        INT  NOT NULL,
  floor       INT,
  room_type   TEXT,
  bed_statuses TEXT[] NOT NULL DEFAULT '{}',
  status      TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','occupied','notice','blocked'))
);

ALTER TABLE units ADD COLUMN IF NOT EXISTS floor INT;
ALTER TABLE units ADD COLUMN IF NOT EXISTS room_type TEXT;
ALTER TABLE units ADD COLUMN IF NOT EXISTS bed_statuses TEXT[] NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS property_floors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  floor_number INT NOT NULL,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(property_id, floor_number)
);

ALTER TABLE units ADD COLUMN IF NOT EXISTS floor_id UUID REFERENCES property_floors(id) ON DELETE SET NULL;

INSERT INTO property_floors (property_id, floor_number, name)
SELECT DISTINCT property_id, floor, CASE WHEN floor=0 THEN 'Ground Floor' ELSE 'Floor ' || floor END
  FROM units WHERE floor IS NOT NULL
ON CONFLICT (property_id, floor_number) DO NOTHING;

UPDATE units u SET floor_id=f.id
  FROM property_floors f
 WHERE u.floor_id IS NULL AND u.property_id=f.property_id AND u.floor=f.floor_number;

CREATE TABLE IF NOT EXISTS tenancies (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      UUID NOT NULL REFERENCES users(id),
  landlord_id    UUID NOT NULL REFERENCES users(id),
  property_id    UUID NOT NULL REFERENCES properties(id),
  unit_id        UUID NOT NULL REFERENCES units(id),
  rent           INT  NOT NULL,
  move_in        DATE NOT NULL,
  kyc_status     TEXT NOT NULL DEFAULT 'pending' CHECK (kyc_status IN ('pending','verified')),
  agreement      TEXT NOT NULL DEFAULT 'draft'   CHECK (agreement IN ('draft','signed')),
  status         TEXT NOT NULL DEFAULT 'active'  CHECK (status IN ('active','overdue','notice','ended')),
  auto_pay       BOOLEAN NOT NULL DEFAULT false,
  notice_given   DATE,
  checkout_date  DATE
);

CREATE TABLE IF NOT EXISTS tenant_documents (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenancy_id  UUID NOT NULL REFERENCES tenancies(id) ON DELETE CASCADE,
  tenant_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  document_type TEXT NOT NULL,
  mime_type   TEXT NOT NULL CHECK (mime_type IN ('application/pdf','image/jpeg','image/png','image/webp')),
  data_url    TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bookings (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  landlord_id UUID NOT NULL REFERENCES users(id),
  property_id UUID NOT NULL REFERENCES properties(id),
  unit_id     UUID REFERENCES units(id),
  guest_name  TEXT NOT NULL,
  move_in     DATE NOT NULL,
  amount      INT  NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected'))
);

CREATE TABLE IF NOT EXISTS payments (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenancy_id  UUID REFERENCES tenancies(id),
  tenant_id   UUID REFERENCES users(id),
  landlord_id UUID REFERENCES users(id),
  guest_name  TEXT,
  for_label   TEXT NOT NULL,
  amount      INT  NOT NULL,
  mode        TEXT NOT NULL DEFAULT 'UPI',
  gateway     TEXT,
  txn_id      TEXT,
  receipt_no  TEXT,
  screenshot  TEXT,
  paid_on     DATE,
  status      TEXT NOT NULL DEFAULT 'upcoming'
              CHECK (status IN ('paid','overdue','upcoming','pending','failed','awaiting_approval')),
  due_on      DATE,
  late_fee    INT NOT NULL DEFAULT 0 CHECK (late_fee >= 0),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE payments ADD COLUMN IF NOT EXISTS removed_at TIMESTAMPTZ;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS due_on DATE;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS late_fee INT NOT NULL DEFAULT 0;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS late_fee_override INT CHECK (late_fee_override IS NULL OR late_fee_override BETWEEN 0 AND 100000);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS late_fee_applied_on DATE;

CREATE TABLE IF NOT EXISTS landlord_payment_policies (
  landlord_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  late_fee INT NOT NULL DEFAULT 0 CHECK (late_fee >= 0),
  grace_days INT NOT NULL DEFAULT 0 CHECK (grace_days BETWEEN 0 AND 90),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS issues (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  landlord_id UUID NOT NULL REFERENCES users(id),
  tenant_id   UUID NOT NULL REFERENCES users(id),
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  resolution_note TEXT NOT NULL DEFAULT '',
  estimated_resolution_days INT CHECK (estimated_resolution_days IS NULL OR estimated_resolution_days BETWEEN 1 AND 365),
  priority    TEXT NOT NULL DEFAULT 'low' CHECK (priority IN ('high','medium','low')),
  status      TEXT NOT NULL DEFAULT 'open'   CHECK (status IN ('open','pending','resolved')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE issues ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
ALTER TABLE issues ADD COLUMN IF NOT EXISTS resolution_note TEXT NOT NULL DEFAULT '';
ALTER TABLE issues ADD COLUMN IF NOT EXISTS estimated_resolution_days INT;
ALTER TABLE issues DROP CONSTRAINT IF EXISTS issues_estimated_resolution_days_check;
ALTER TABLE issues ADD CONSTRAINT issues_estimated_resolution_days_check CHECK (estimated_resolution_days IS NULL OR estimated_resolution_days BETWEEN 1 AND 365);
UPDATE issues SET priority='low' WHERE priority='medium';
ALTER TABLE issues DROP CONSTRAINT IF EXISTS issues_priority_check;
ALTER TABLE issues ADD CONSTRAINT issues_priority_check CHECK (priority IN ('high','low'));

CREATE TABLE IF NOT EXISTS notices (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  landlord_id UUID NOT NULL REFERENCES users(id),
  title       TEXT NOT NULL,
  audience    TEXT NOT NULL DEFAULT 'All tenants',
  notice_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','sent'))
);

CREATE TABLE IF NOT EXISTS expenses (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  landlord_id UUID NOT NULL REFERENCES users(id),
  property_id UUID NOT NULL REFERENCES properties(id),
  category    TEXT NOT NULL,
  amount      INT  NOT NULL,
  spent_on    DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE IF NOT EXISTS bills (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  landlord_id UUID NOT NULL REFERENCES users(id),
  property_id UUID NOT NULL REFERENCES properties(id),
  bill        TEXT NOT NULL,
  amount      INT  NOT NULL,
  due_on      DATE NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid'))
);
ALTER TABLE bills ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE bills ADD COLUMN IF NOT EXISTS uploaded_bill_id UUID;

CREATE TABLE IF NOT EXISTS electricity_readings (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  landlord_id UUID NOT NULL REFERENCES users(id),
  unit_label  TEXT NOT NULL,
  previous    INT  NOT NULL,
  current     INT  NOT NULL,
  rate        INT  NOT NULL DEFAULT 8,
  read_on     DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE IF NOT EXISTS reviews (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  landlord_id UUID NOT NULL REFERENCES users(id),
  tenant_id   UUID NOT NULL REFERENCES users(id),
  property_id UUID NOT NULL REFERENCES properties(id),
  rating      INT  NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     TEXT
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  landlord_id UUID NOT NULL UNIQUE REFERENCES users(id),
  plan        TEXT NOT NULL CHECK (plan IN ('Silver','Gold','Platinum')),
  auto_pay    BOOLEAN NOT NULL DEFAULT true,
  renews_on   DATE NOT NULL,
  active      BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS saved_properties (
  tenant_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  PRIMARY KEY (tenant_id, property_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id   UUID NOT NULL REFERENCES users(id),
  receiver_id UUID NOT NULL REFERENCES users(id),
  body        TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS coupons (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code          TEXT NOT NULL UNIQUE,
  offer         TEXT NOT NULL,
  discount_type TEXT NOT NULL DEFAULT 'fixed' CHECK (discount_type IN ('fixed','percentage')),
  discount_value INT NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  used          INT  NOT NULL DEFAULT 0,
  usage_limit   INT  NOT NULL DEFAULT 0 CHECK (usage_limit >= 0),
  expires_on    DATE,
  description   TEXT NOT NULL DEFAULT '',
  is_active     BOOLEAN NOT NULL DEFAULT false,
  minimum_purchase_amount INT NOT NULL DEFAULT 0 CHECK (minimum_purchase_amount >= 0),
  per_user_limit INT NOT NULL DEFAULT 1 CHECK (per_user_limit >= 0)
);

ALTER TABLE coupons ADD COLUMN IF NOT EXISTS discount_type TEXT NOT NULL DEFAULT 'fixed';
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS discount_value INT NOT NULL DEFAULT 0;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS usage_limit INT NOT NULL DEFAULT 10000;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE coupons ALTER COLUMN is_active SET DEFAULT false;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS minimum_purchase_amount INT NOT NULL DEFAULT 0;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS per_user_limit INT NOT NULL DEFAULT 1;
ALTER TABLE coupons ALTER COLUMN expires_on DROP NOT NULL;
ALTER TABLE coupons ALTER COLUMN usage_limit SET DEFAULT 0;
ALTER TABLE coupons DROP CONSTRAINT IF EXISTS coupons_usage_limit_check;
ALTER TABLE coupons ADD CONSTRAINT coupons_usage_limit_check CHECK (usage_limit >= 0);
ALTER TABLE coupons DROP CONSTRAINT IF EXISTS coupons_expires_on_check;

CREATE TABLE IF NOT EXISTS coupon_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coupon_id UUID NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  used_count INT NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  last_used_at TIMESTAMPTZ,
  UNIQUE (coupon_id,user_id)
);

UPDATE coupons SET discount_type='percentage', discount_value=10, usage_limit=500
 WHERE code='WELCOME10' AND discount_value=0;
UPDATE coupons SET discount_type='fixed', discount_value=200, usage_limit=250
 WHERE code='TRUST200' AND discount_value=0;
UPDATE coupons SET discount_type='fixed', discount_value=50, usage_limit=500
 WHERE code='FEST50' AND discount_value=0;

CREATE TABLE IF NOT EXISTS refunds (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ref_no    TEXT NOT NULL UNIQUE,
  user_id   UUID NOT NULL REFERENCES users(id),
  amount    INT  NOT NULL,
  reason    TEXT NOT NULL,
  status    TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected'))
);

CREATE TABLE IF NOT EXISTS invoices (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_no  TEXT NOT NULL UNIQUE,
  landlord_id UUID NOT NULL REFERENCES users(id),
  amount      INT  NOT NULL,
  gst_pct     INT  NOT NULL DEFAULT 18,
  issued_on   DATE NOT NULL DEFAULT CURRENT_DATE,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid')),
  supplier_name TEXT NOT NULL DEFAULT 'Renttrust',
  supplier_address TEXT NOT NULL DEFAULT '',
  supplier_gstin TEXT NOT NULL DEFAULT '',
  supplier_state TEXT NOT NULL DEFAULT '',
  supplier_state_code TEXT NOT NULL DEFAULT '',
  recipient_address TEXT NOT NULL DEFAULT '',
  recipient_gstin TEXT NOT NULL DEFAULT '',
  recipient_state TEXT NOT NULL DEFAULT '',
  recipient_state_code TEXT NOT NULL DEFAULT '',
  service_description TEXT NOT NULL DEFAULT 'Landlord subscription service',
  sac_code TEXT NOT NULL DEFAULT ''
);

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS supplier_name TEXT NOT NULL DEFAULT 'Renttrust';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS supplier_address TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS supplier_gstin TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS supplier_state TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS supplier_state_code TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS recipient_address TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS recipient_gstin TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS recipient_state TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS recipient_state_code TEXT NOT NULL DEFAULT '';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS service_description TEXT NOT NULL DEFAULT 'Landlord subscription service';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS sac_code TEXT NOT NULL DEFAULT '';
CREATE SEQUENCE IF NOT EXISTS invoice_serial_seq;

CREATE TABLE IF NOT EXISTS payment_gateway_settings (
  id TEXT PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT false,
  mode TEXT NOT NULL DEFAULT 'test' CHECK (mode IN ('test','live')),
  title TEXT NOT NULL DEFAULT 'Razorpay',
  api_key_encrypted TEXT,
  api_secret_encrypted TEXT,
  logo_data_url TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS third_party_settings (
  provider TEXT PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT false,
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  secret_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Remove encrypted credentials left by the retired WhatsApp integration.
DELETE FROM third_party_settings WHERE provider='whatsapp';

CREATE TABLE IF NOT EXISTS wati_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  event_ref TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS business_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  general JSONB NOT NULL DEFAULT '{}'::jsonb,
  payment_options JSONB NOT NULL DEFAULT '{}'::jsonb,
  invoice JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE payment_gateway_settings DROP CONSTRAINT IF EXISTS payment_gateway_settings_id_check;

CREATE TABLE IF NOT EXISTS blogs (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title        TEXT NOT NULL,
  author       TEXT NOT NULL DEFAULT 'Team',
  body         TEXT,
  published_on DATE,
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  locked       BOOLEAN NOT NULL DEFAULT false
);

ALTER TABLE blogs ADD COLUMN IF NOT EXISTS locked BOOLEAN NOT NULL DEFAULT false;
UPDATE blogs SET locked=true WHERE status='published' AND locked=false;

CREATE TABLE IF NOT EXISTS support_chats (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id),
  last_message TEXT NOT NULL,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  status       TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed'))
);

CREATE TABLE IF NOT EXISTS pending_changes (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requested_by UUID NOT NULL REFERENCES users(id),
  request      TEXT NOT NULL,
  type         TEXT NOT NULL CHECK (type IN ('Property','Listing')),
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_landlord  ON payments(landlord_id, status);
CREATE INDEX IF NOT EXISTS idx_payments_tenant    ON payments(tenant_id);
CREATE INDEX IF NOT EXISTS idx_issues_landlord    ON issues(landlord_id, status);
CREATE INDEX IF NOT EXISTS idx_tenancies_landlord ON tenancies(landlord_id);
CREATE INDEX IF NOT EXISTS idx_messages_pair      ON messages(sender_id, receiver_id);

CREATE TABLE IF NOT EXISTS platform_revenue (
  id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source TEXT NOT NULL CHECK (source IN ('Landlord subscriptions','Top listing ads','Commissions')),
  month  DATE NOT NULL,
  amount INT  NOT NULL,
  UNIQUE (source, month)
);

-- ---------------------------------------------------------------------------
-- File uploads (payment screenshots, KYC documents). Files live on disk under
-- UPLOAD_DIR; this table holds metadata and who may read them.
CREATE TABLE IF NOT EXISTS uploads (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose       TEXT NOT NULL CHECK (purpose IN ('payment-screenshot','kyc-document','kyc-selfie','document','property-image')),
  original_name TEXT NOT NULL,
  mime_type     TEXT NOT NULL,
  size_bytes    INT  NOT NULL CHECK (size_bytes > 0),
  storage_key   TEXT NOT NULL UNIQUE,
  sha256        TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS uploads_owner_idx ON uploads(owner_id, created_at DESC);

-- Razorpay orders created for a rent payment. One payment can have several
-- attempts; the first verified capture marks the payment paid.
CREATE TABLE IF NOT EXISTS gateway_orders (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider            TEXT NOT NULL DEFAULT 'razorpay',
  payment_id          UUID NOT NULL REFERENCES payments(id),
  tenant_id           UUID NOT NULL REFERENCES users(id),
  provider_order_id   TEXT NOT NULL UNIQUE,
  provider_payment_id TEXT,
  amount_paise        INT  NOT NULL CHECK (amount_paise > 0),
  late_fee            INT  NOT NULL DEFAULT 0,
  currency            TEXT NOT NULL DEFAULT 'INR',
  status              TEXT NOT NULL DEFAULT 'created' CHECK (status IN ('created','paid','failed')),
  failure_reason      TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at             TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS gateway_orders_payment_idx ON gateway_orders(payment_id);

-- Social sign-in links (Google, Facebook, Apple) to local accounts.
CREATE TABLE IF NOT EXISTS oauth_accounts (
  provider         TEXT NOT NULL CHECK (provider IN ('google','facebook','apple')),
  provider_user_id TEXT NOT NULL,
  user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email            TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, provider_user_id)
);

-- One row per reminder sent (or attempted) so tenants are not spammed.
CREATE TABLE IF NOT EXISTS payment_reminders (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_id  UUID NOT NULL REFERENCES payments(id),
  channel     TEXT NOT NULL DEFAULT 'whatsapp',
  kind        TEXT NOT NULL CHECK (kind IN ('due_soon','due_today','overdue','manual')),
  status      TEXT NOT NULL CHECK (status IN ('sent','failed','logged')),
  provider_id TEXT,
  error       TEXT,
  sent_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payment_reminders_payment_idx ON payment_reminders(payment_id, sent_at DESC);

-- Admin-configured document checklist and per-user submissions for every portal role.
CREATE TABLE IF NOT EXISTS kyc_document_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role TEXT NOT NULL CHECK (role IN ('tenant','landlord','staff')),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  required BOOLEAN NOT NULL DEFAULT true,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (role, name)
);
-- CREATE TABLE IF NOT EXISTS does not add columns to tables created by an older app version.
ALTER TABLE kyc_document_requirements
  ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS name TEXT NOT NULL DEFAULT 'Required document',
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS required BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE kyc_document_requirements ALTER COLUMN id SET NOT NULL;
DO $$ DECLARE old_pk TEXT; id_is_pk BOOLEAN; BEGIN
  SELECT conname, a.attnum = ANY(c.conkey) INTO old_pk,id_is_pk
    FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attname='id'
   WHERE c.conrelid='kyc_document_requirements'::regclass AND c.contype='p';
  IF old_pk IS NOT NULL AND NOT id_is_pk THEN
    EXECUTE format('ALTER TABLE kyc_document_requirements DROP CONSTRAINT %I',old_pk);
    old_pk := NULL;
  END IF;
  IF old_pk IS NULL THEN ALTER TABLE kyc_document_requirements ADD PRIMARY KEY (id); END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS kyc_document_requirements_id_uidx ON kyc_document_requirements(id);
-- Preserve document names configured by the legacy role + document_types checklist.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='kyc_document_requirements' AND column_name='document_types') THEN
    EXECUTE $sql$
      INSERT INTO kyc_document_requirements (role,name,description,required,active)
      SELECT old.role,initcap(replace(replace(kind,'_',' '),'-',' ')),'',true,true
        FROM kyc_document_requirements old CROSS JOIN LATERAL unnest(old.document_types) AS kind
       WHERE NOT EXISTS (SELECT 1 FROM kyc_document_requirements current WHERE current.role=old.role AND current.name=initcap(replace(replace(kind,'_',' '),'-',' ')))
    $sql$;
    EXECUTE $sql$UPDATE kyc_document_requirements SET active=false WHERE name='Required document' AND cardinality(document_types)>0$sql$;
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS kyc_document_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requirement_id UUID NOT NULL REFERENCES kyc_document_requirements(id),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  upload_id UUID NOT NULL REFERENCES uploads(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  rejection_reason TEXT,
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS kyc_document_submissions_user_idx ON kyc_document_submissions(user_id, created_at DESC);

-- Legacy identity KYC submissions, reviewed by admin/staff or confirmed by a provider webhook.
CREATE TABLE IF NOT EXISTS kyc_requests (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  document_type     TEXT NOT NULL CHECK (document_type IN ('aadhaar','pan','passport','driving_licence','voter_id')),
  document_last4    TEXT NOT NULL,
  document_hash     TEXT NOT NULL,
  full_name         TEXT NOT NULL,
  date_of_birth     DATE,
  front_upload_id   UUID NOT NULL REFERENCES uploads(id),
  back_upload_id    UUID REFERENCES uploads(id),
  selfie_upload_id  UUID REFERENCES uploads(id),
  status            TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  provider          TEXT NOT NULL DEFAULT 'manual',
  provider_ref      TEXT,
  rejection_reason  TEXT,
  reviewed_by       UUID REFERENCES users(id),
  reviewed_at       TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS kyc_requests_user_idx ON kyc_requests(user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS kyc_requests_one_pending ON kyc_requests(user_id) WHERE status='pending';

CREATE TABLE IF NOT EXISTS tenant_bill_uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  landlord_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tenancy_id UUID NOT NULL REFERENCES tenancies(id) ON DELETE CASCADE,
  bill_type TEXT NOT NULL,
  upload_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
