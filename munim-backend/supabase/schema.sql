-- Munim Production PostgreSQL Schema (Supabase Ready)
-- Includes all 11 core tables with an immutable accounting ledger.

create table if not exists users (
  id text primary key,
  email text unique not null,
  full_name text not null,
  supabase_uid text unique,
  created_at timestamptz default now()
);

create table if not exists shops (
  id text primary key,
  owner_id text not null references users(id),
  name text not null default 'Shree Ganesh Kirana Store',
  default_language text not null default 'hi-IN',
  created_at timestamptz default now()
);

create table if not exists customers (
  id text primary key,
  shop_id text not null references shops(id),
  name text not null,
  phone text default '',
  language text default 'hi-IN',
  created_at timestamptz default now()
);

create table if not exists products (
  id text primary key,
  shop_id text not null references shops(id),
  name text not null,
  aliases text default '',
  unit text default 'pcs',
  price double precision default 0,
  stock double precision default 0,
  low_stock_threshold double precision default 5,
  updated_at timestamptz default now()
);

create table if not exists transactions (
  id text primary key,
  shop_id text not null references shops(id),
  customer_id text references customers(id),
  tx_type text not null default 'sale',
  total_amount double precision not null,
  cash_amount double precision default 0,
  upi_amount double precision default 0,
  credit_amount double precision default 0,
  title text default '',
  raw_transcript text default '',
  created_at timestamptz default now()
);

create table if not exists transaction_items (
  id text primary key,
  transaction_id text not null references transactions(id) on delete cascade,
  product_id text references products(id),
  product_name text not null,
  qty double precision default 1,
  unit text default 'pcs',
  line_total double precision default 0
);

create table if not exists payments (
  id text primary key,
  shop_id text not null references shops(id),
  customer_id text references customers(id),
  transaction_id text references transactions(id),
  mode text not null default 'cash',
  amount double precision not null,
  created_at timestamptz default now()
);

-- Immutable accounting ledger: never overwrite balances
create table if not exists ledger_entries (
  id text primary key,
  shop_id text not null references shops(id),
  customer_id text not null references customers(id),
  transaction_id text references transactions(id),
  entry_type text not null check (entry_type in ('debit', 'credit', 'correction')),
  amount double precision not null,
  note text default '',
  created_at timestamptz default now()
);

create table if not exists repayment_promises (
  id text primary key,
  shop_id text not null references shops(id),
  customer_id text not null references customers(id),
  token text unique not null,
  amount double precision,
  due_date text,
  date_label text,
  tier text default 'soft',
  status text default 'awaiting_customer',
  raw_transcript text default '',
  created_at timestamptz default now(),
  responded_at timestamptz
);

create table if not exists disputes (
  id text primary key,
  shop_id text not null references shops(id),
  customer_id text not null references customers(id),
  transaction_id text references transactions(id),
  reason text not null,
  status text default 'open',
  resolution_note text default '',
  created_at timestamptz default now()
);

create table if not exists audit_logs (
  id text primary key,
  shop_id text not null references shops(id),
  action text not null,
  entity_type text not null,
  entity_id text not null,
  details text default '',
  created_at timestamptz default now()
);
