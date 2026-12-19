-- Company-owned inventory and billing data.
-- Safe to run on a new project or to migrate the earlier single-company schema.

CREATE TABLE IF NOT EXISTS public.products (
  id TEXT NOT NULL,
  owner_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  brand TEXT NOT NULL DEFAULT 'Other',
  barcode TEXT DEFAULT '',
  default_pack_type TEXT NOT NULL DEFAULT 'Single Pc',
  default_multiplier NUMERIC NOT NULL DEFAULT 1,
  mrp NUMERIC NOT NULL DEFAULT 0,
  ptr NUMERIC NOT NULL DEFAULT 0,
  purchase_price NUMERIC NOT NULL DEFAULT 0,
  stock_qty NUMERIC NOT NULL DEFAULT 0,
  low_stock_threshold NUMERIC NOT NULL DEFAULT 12,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.bills (
  id TEXT NOT NULL,
  owner_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  bill_no TEXT NOT NULL,
  retailer_name TEXT DEFAULT 'Cash Sale',
  retailer_phone TEXT DEFAULT '',
  is_cash_sale BOOLEAN NOT NULL DEFAULT TRUE,
  subtotal NUMERIC NOT NULL DEFAULT 0,
  discount NUMERIC NOT NULL DEFAULT 0,
  previous_balance NUMERIC NOT NULL DEFAULT 0,
  grand_total NUMERIC NOT NULL DEFAULT 0,
  total_items INTEGER NOT NULL DEFAULT 0,
  total_base_units NUMERIC NOT NULL DEFAULT 0,
  total_mrp NUMERIC NOT NULL DEFAULT 0,
  notes TEXT DEFAULT '',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.purchase_bills (
  id TEXT NOT NULL,
  owner_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  supplier_name TEXT DEFAULT '',
  invoice_no TEXT DEFAULT '',
  invoice_date TEXT DEFAULT '',
  total_amount NUMERIC NOT NULL DEFAULT 0,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.store_settings (
  id TEXT NOT NULL DEFAULT 'default',
  owner_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  store_name TEXT NOT NULL DEFAULT '',
  store_location TEXT NOT NULL DEFAULT '',
  store_phone TEXT DEFAULT '',
  store_tagline TEXT DEFAULT '',
  invoice_prefix TEXT NOT NULL DEFAULT 'INV',
  thermal_width INTEGER NOT NULL DEFAULT 58,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.bills
  ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.purchase_bills
  ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.store_settings
  ADD COLUMN IF NOT EXISTS owner_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

-- Assign legacy shared rows to the oldest existing account; never expose them to every account.
DO $$
DECLARE
  legacy_owner UUID;
BEGIN
  IF EXISTS (SELECT 1 FROM public.products WHERE owner_id IS NULL)
    OR EXISTS (SELECT 1 FROM public.bills WHERE owner_id IS NULL)
    OR EXISTS (SELECT 1 FROM public.purchase_bills WHERE owner_id IS NULL)
    OR EXISTS (SELECT 1 FROM public.store_settings WHERE owner_id IS NULL) THEN
    SELECT id INTO legacy_owner FROM auth.users ORDER BY created_at, id LIMIT 1;
    IF legacy_owner IS NULL THEN
      RAISE EXCEPTION 'Existing company data needs an authenticated owner. Create the first account, then rerun this schema.';
    END IF;
    UPDATE public.products SET owner_id = legacy_owner WHERE owner_id IS NULL;
    UPDATE public.bills SET owner_id = legacy_owner WHERE owner_id IS NULL;
    UPDATE public.purchase_bills SET owner_id = legacy_owner WHERE owner_id IS NULL;
    UPDATE public.store_settings SET owner_id = legacy_owner WHERE owner_id IS NULL;
  END IF;
END $$;

ALTER TABLE public.products ALTER COLUMN owner_id SET DEFAULT auth.uid();
ALTER TABLE public.products ALTER COLUMN owner_id SET NOT NULL;
ALTER TABLE public.bills ALTER COLUMN owner_id SET DEFAULT auth.uid();
ALTER TABLE public.bills ALTER COLUMN owner_id SET NOT NULL;
ALTER TABLE public.purchase_bills ALTER COLUMN owner_id SET DEFAULT auth.uid();
ALTER TABLE public.purchase_bills ALTER COLUMN owner_id SET NOT NULL;
ALTER TABLE public.store_settings ALTER COLUMN owner_id SET DEFAULT auth.uid();
ALTER TABLE public.store_settings ALTER COLUMN owner_id SET NOT NULL;

-- Keys are scoped by owner so different companies can use the same local IDs and bill numbers.
ALTER TABLE public.products DROP CONSTRAINT IF EXISTS products_pkey;
ALTER TABLE public.products ADD CONSTRAINT products_pkey PRIMARY KEY (owner_id, id);

ALTER TABLE public.bills DROP CONSTRAINT IF EXISTS bills_pkey;
ALTER TABLE public.bills DROP CONSTRAINT IF EXISTS bills_bill_no_key;
ALTER TABLE public.bills DROP CONSTRAINT IF EXISTS bills_owner_bill_no_key;
ALTER TABLE public.bills ADD CONSTRAINT bills_pkey PRIMARY KEY (owner_id, id);
ALTER TABLE public.bills ADD CONSTRAINT bills_owner_bill_no_key UNIQUE (owner_id, bill_no);

ALTER TABLE public.purchase_bills DROP CONSTRAINT IF EXISTS purchase_bills_pkey;
ALTER TABLE public.purchase_bills ADD CONSTRAINT purchase_bills_pkey PRIMARY KEY (owner_id, id);

ALTER TABLE public.store_settings DROP CONSTRAINT IF EXISTS store_settings_pkey;
ALTER TABLE public.store_settings ADD CONSTRAINT store_settings_pkey PRIMARY KEY (owner_id, id);

ALTER TABLE public.store_settings ALTER COLUMN store_name SET DEFAULT '';
ALTER TABLE public.store_settings ALTER COLUMN store_location SET DEFAULT '';
ALTER TABLE public.store_settings ALTER COLUMN invoice_prefix SET DEFAULT 'INV';

CREATE INDEX IF NOT EXISTS idx_products_owner_name ON public.products (owner_id, name);
CREATE INDEX IF NOT EXISTS idx_products_owner_barcode ON public.products (owner_id, barcode);
CREATE INDEX IF NOT EXISTS idx_bills_owner_created_at ON public.bills (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bills_owner_retailer ON public.bills (owner_id, retailer_name);
CREATE INDEX IF NOT EXISTS idx_purchase_bills_owner_created_at ON public.purchase_bills (owner_id, created_at DESC);

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.products, public.bills, public.purchase_bills, public.store_settings
  TO authenticated;

DROP POLICY IF EXISTS "allow_all_products" ON public.products;
DROP POLICY IF EXISTS "allow_all_bills" ON public.bills;
DROP POLICY IF EXISTS "allow_all_purchase_bills" ON public.purchase_bills;
DROP POLICY IF EXISTS "allow_all_store_settings" ON public.store_settings;
DROP POLICY IF EXISTS "admin_only_products" ON public.products;
DROP POLICY IF EXISTS "admin_only_bills" ON public.bills;
DROP POLICY IF EXISTS "admin_only_purchase_bills" ON public.purchase_bills;
DROP POLICY IF EXISTS "admin_only_store_settings" ON public.store_settings;
DROP POLICY IF EXISTS "company_owner_products" ON public.products;
DROP POLICY IF EXISTS "company_owner_bills" ON public.bills;
DROP POLICY IF EXISTS "company_owner_purchase_bills" ON public.purchase_bills;
DROP POLICY IF EXISTS "company_owner_store_settings" ON public.store_settings;

CREATE POLICY "company_owner_products"
  ON public.products FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY "company_owner_bills"
  ON public.bills FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY "company_owner_purchase_bills"
  ON public.purchase_bills FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

CREATE POLICY "company_owner_store_settings"
  ON public.store_settings FOR ALL TO authenticated
  USING (owner_id = (SELECT auth.uid()))
  WITH CHECK (owner_id = (SELECT auth.uid()));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'products'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'bills'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.bills;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'purchase_bills'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.purchase_bills;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'store_settings'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.store_settings;
  END IF;
END $$;
