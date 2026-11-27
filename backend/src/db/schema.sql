CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role          TEXT NOT NULL CHECK (role IN ('landlord','tenant','owner')),
  full_name     TEXT NOT NULL,
  phone         TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  city          TEXT,
  property_type TEXT,
  looking_for   TEXT,
  verification  TEXT NOT NULL DEFAULT 'pending' CHECK (verification IN ('pending','verified')),
  onboarding    TEXT NOT NULL DEFAULT 'pending' CHECK (onboarding IN ('pending','approved','rejected')),
  status        TEXT NOT NULL DEFAULT 'active',
  trust_score   INT  NOT NULL DEFAULT 70,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL CHECK (role IN ('landlord','tenant','owner')),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at    TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_user_created
  ON password_reset_tokens(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS properties (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  landlord_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  type        TEXT NOT NULL CHECK (type IN ('PG','Hostel','Rooms','Apartment','Co-living','Studio','RK','Co-work')),
  city        TEXT NOT NULL,
  is_live     BOOLEAN NOT NULL DEFAULT false,
  rating      NUMERIC(2,1),
  base_rent   INT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS units (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  label       TEXT NOT NULL,
  rent        INT  NOT NULL,
  status      TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','occupied','notice','blocked'))
);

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
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS issues (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  landlord_id UUID NOT NULL REFERENCES users(id),
  tenant_id   UUID NOT NULL REFERENCES users(id),
  title       TEXT NOT NULL,
  priority    TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high','medium','low')),
  status      TEXT NOT NULL DEFAULT 'open'   CHECK (status IN ('open','pending','resolved')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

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
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code       TEXT NOT NULL UNIQUE,
  offer      TEXT NOT NULL,
  used       INT  NOT NULL DEFAULT 0,
  expires_on DATE NOT NULL
);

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
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','paid'))
);

CREATE TABLE IF NOT EXISTS blogs (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title        TEXT NOT NULL,
  author       TEXT NOT NULL DEFAULT 'Team',
  body         TEXT,
  published_on DATE,
  status       TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published'))
);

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
