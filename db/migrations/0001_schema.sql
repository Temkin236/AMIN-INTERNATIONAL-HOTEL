-- Amin International Hotel: core schema (PostgreSQL 15+)
create extension if not exists btree_gist;
create extension if not exists citext;
create extension if not exists pgcrypto;

-- ───────────── identity & access
create table roles (
  key text primary key, name text not null, description text not null default '', rank int not null default 100
);
create table permissions (key text primary key, description text not null);
create table role_permissions (
  role_key text not null references roles on delete cascade,
  permission_key text not null references permissions on delete cascade,
  primary key (role_key, permission_key)
);
create table users (
  id uuid primary key default gen_random_uuid(),
  email citext not null unique,
  full_name text not null,
  phone text,
  password_hash text not null,
  kind text not null default 'guest' check (kind in ('guest','staff')),
  role_key text references roles,
  locale text not null default 'en' check (locale in ('en','am','om')),
  is_active boolean not null default true,
  must_change_password boolean not null default false,
  failed_logins int not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  check ((kind = 'staff') = (role_key is not null))
);
create table sessions (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  ip text, user_agent text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on sessions (user_id);
create index on sessions (expires_at);
create table password_resets (
  token_hash text primary key, user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null, used_at timestamptz
);
create table rate_limits (
  key text not null, window_start timestamptz not null, count int not null default 1,
  primary key (key, window_start)
);
create table audit_logs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid references users on delete set null,
  actor_label text not null default 'system',
  action text not null,
  entity text not null,
  entity_id text,
  detail jsonb not null default '{}',
  ip text
);
create index on audit_logs (entity, entity_id);
create index on audit_logs (at desc);
create function forbid_change() returns trigger language plpgsql as $$
begin
  -- on delete set null for actor_id is the only permitted change
  if tg_op = 'UPDATE' and new.actor_id is null and (to_jsonb(new) - 'actor_id') = (to_jsonb(old) - 'actor_id') then return new; end if;
  raise exception '% is append-only', tg_table_name;
end $$;
create trigger audit_append_only before update or delete on audit_logs for each row execute function forbid_change();

create table hotel_settings (
  key text primary key, value jsonb not null, updated_at timestamptz not null default now(), updated_by uuid references users on delete set null
);
create table fx_rates (
  id bigint generated always as identity primary key,
  currency char(3) not null, etb_per_unit numeric(14,4) not null check (etb_per_unit > 0),
  effective_at timestamptz not null default now(), set_by uuid references users on delete set null
);
create index on fx_rates (currency, effective_at desc);

-- ───────────── media
create table media_assets (
  id uuid primary key default gen_random_uuid(),
  path text not null, kind text not null default 'image' check (kind in ('image','video','document')),
  title text not null default '', alt jsonb not null default '{}',
  width int, height int, bytes int, mime text,
  origin text not null default 'regional' check (origin in ('hotel','regional','illustration','private')),
  author text, source_url text, license text, license_url text,
  tags text[] not null default '{}',
  uploaded_by uuid references users on delete set null,
  created_at timestamptz not null default now(),
  -- anything that is not the hotel's own work must carry its provenance
  check (origin <> 'regional' or (author is not null and source_url is not null and license is not null))
);

-- ───────────── people
create table departments (id int generated always as identity primary key, key text not null unique, name text not null);
create table employees (
  id uuid primary key default gen_random_uuid(),
  employee_no text not null unique,
  user_id uuid unique references users on delete set null,
  full_name text not null, department_id int not null references departments, position text not null default '',
  phone text, email citext, emergency_contact text,
  status text not null default 'active' check (status in ('active','on_leave','suspended','left')),
  hired_on date, responsibilities text not null default '', notes text not null default '',
  created_at timestamptz not null default now()
);
create table shifts (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees on delete cascade,
  starts_at timestamptz not null, ends_at timestamptz not null, note text not null default '',
  check (ends_at > starts_at),
  exclude using gist (employee_id with =, tstzrange(starts_at, ends_at) with &&)
);
create table attendance (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees on delete cascade,
  clock_in timestamptz not null default now(), clock_out timestamptz, note text not null default '',
  check (clock_out is null or clock_out >= clock_in)
);
create unique index one_open_attendance on attendance (employee_id) where clock_out is null;
create table leave_requests (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees on delete cascade,
  kind text not null default 'annual' check (kind in ('annual','sick','maternity','paternity','unpaid','other')),
  starts_on date not null, ends_on date not null, reason text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','declined')),
  decided_by uuid references users on delete set null, decided_at timestamptz,
  created_at timestamptz not null default now(), check (ends_on >= starts_on)
);
create table performance_reviews (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references employees on delete cascade,
  reviewed_on date not null default current_date, score int not null check (score between 1 and 5),
  summary text not null, reviewer_id uuid references users on delete set null
);

create table corporate_accounts (
  id uuid primary key default gen_random_uuid(), name text not null unique, contact_name text not null default '',
  email citext, phone text, tin text, discount_percent numeric(5,2) not null default 0 check (discount_percent between 0 and 100),
  credit_limit numeric(14,2) not null default 0, is_active boolean not null default true, notes text not null default '',
  created_at timestamptz not null default now()
);
create table guests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references users on delete set null,
  full_name text not null, email citext, phone text, nationality text,
  id_type text check (id_type in ('passport','national_id','kebele_id','driving_licence','other')), id_number text,
  is_vip boolean not null default false, preferences text not null default '', notes text not null default '',
  marketing_opt_in boolean not null default false,
  created_at timestamptz not null default now()
);
create index on guests (email); create index on guests (phone); create index on guests (lower(full_name));
create table loyalty_entries (
  id bigint generated always as identity primary key, guest_id uuid not null references guests on delete cascade,
  points int not null, reason text not null, reservation_id uuid, created_at timestamptz not null default now()
);

-- ───────────── rooms
create table room_types (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name jsonb not null, summary jsonb not null default '{}', description jsonb not null default '{}',
  max_adults int not null default 2 check (max_adults > 0), max_children int not null default 0 check (max_children >= 0),
  max_occupancy int not null default 2 check (max_occupancy > 0),
  beds text not null default '', size_sqm numeric(6,1),
  base_price numeric(12,2) not null check (base_price >= 0),
  sale_price numeric(12,2) check (sale_price >= 0 and sale_price <= base_price),
  is_published boolean not null default false,     -- hotel has confirmed it exists and may be sold online
  is_sample boolean not null default false,        -- demonstration data
  sort int not null default 0, created_at timestamptz not null default now()
);
create table room_amenities (id int generated always as identity primary key, key text not null unique, name jsonb not null, icon text not null default 'check');
create table room_type_amenities (
  room_type_id uuid not null references room_types on delete cascade, amenity_id int not null references room_amenities on delete cascade,
  primary key (room_type_id, amenity_id)
);
create table room_images (
  room_type_id uuid not null references room_types on delete cascade, media_id uuid not null references media_assets on delete cascade,
  sort int not null default 0, primary key (room_type_id, media_id)
);
create table rooms (
  id uuid primary key default gen_random_uuid(),
  number text not null unique, name text not null default '', floor int not null default 1,
  room_type_id uuid not null references room_types,
  housekeeping text not null default 'clean' check (housekeeping in ('clean','dirty','in_progress','inspected','maintenance','out_of_service')),
  is_active boolean not null default true, notes text not null default '',
  updated_at timestamptz not null default now()
);
create index on rooms (room_type_id);

create table seasonal_rates (
  id uuid primary key default gen_random_uuid(), room_type_id uuid not null references room_types on delete cascade,
  name text not null, starts_on date not null, ends_on date not null, price numeric(12,2) not null check (price >= 0),
  check (ends_on >= starts_on),
  exclude using gist (room_type_id with =, daterange(starts_on, ends_on, '[]') with &&)
);

create table coupons (
  id uuid primary key default gen_random_uuid(), code citext not null unique, description text not null default '',
  kind text not null check (kind in ('percent','fixed')), value numeric(12,2) not null check (value > 0),
  min_nights int not null default 1, starts_on date, ends_on date, max_uses int, used int not null default 0,
  room_type_id uuid references room_types on delete cascade, is_active boolean not null default true,
  created_at timestamptz not null default now(),
  check (kind <> 'percent' or value <= 100), check (max_uses is null or used <= max_uses)
);
create table promotions (
  id uuid primary key default gen_random_uuid(), title jsonb not null, body jsonb not null default '{}',
  coupon_id uuid references coupons on delete set null, media_id uuid references media_assets on delete set null,
  starts_on date, ends_on date, is_published boolean not null default false, sort int not null default 0,
  created_at timestamptz not null default now()
);

-- ───────────── reservations
create sequence booking_seq start 1001;
create table reservations (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  access_hash text not null,                       -- hash of the secret in the guest's booking link
  guest_id uuid not null references guests,
  source text not null default 'web' check (source in ('web','walk_in','phone','email','corporate','agent')),
  status text not null default 'pending' check (status in ('pending','confirmed','checked_in','checked_out','cancelled','no_show')),
  check_in date not null, check_out date not null, nights int generated always as (check_out - check_in) stored,
  adults int not null check (adults > 0), children int not null default 0 check (children >= 0),
  subtotal numeric(14,2) not null, discount numeric(14,2) not null default 0,
  service_charge numeric(14,2) not null default 0, tax numeric(14,2) not null default 0, total numeric(14,2) not null,
  rate_snapshot jsonb not null default '{}',
  coupon_id uuid references coupons on delete set null, corporate_id uuid references corporate_accounts on delete set null,
  group_name text, payment_method text not null default 'chapa', display_currency char(3) not null default 'ETB',
  hold_expires_at timestamptz, eta text, special_requests text not null default '', internal_notes text not null default '',
  locale text not null default 'en', approved_by uuid references users on delete set null,
  cancelled_at timestamptz, cancel_reason text, reminder_sent_at timestamptz,
  created_by uuid references users on delete set null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (check_out > check_in), check (discount <= subtotal), check (total >= 0)
);
create index on reservations (check_in); create index on reservations (check_out); create index on reservations (status);
create index on reservations (guest_id); create index on reservations (created_at desc);

create table reservation_rooms (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references reservations on delete cascade,
  room_type_id uuid not null references room_types, room_id uuid not null references rooms,
  check_in date not null, check_out date not null, nightly jsonb not null default '[]', amount numeric(14,2) not null,
  active boolean not null default true, check (check_out > check_in)
);
create index on reservation_rooms (reservation_id);
create table room_blocks (
  id uuid primary key default gen_random_uuid(), room_id uuid not null references rooms on delete cascade,
  starts_on date not null, ends_on date not null, reason text not null default '', active boolean not null default true,
  created_by uuid references users on delete set null, created_at timestamptz not null default now(), check (ends_on > starts_on)
);
-- Single source of truth for "is this room taken". Both reservations and maintenance blocks land
-- here, and the exclusion constraint makes an overlapping row impossible whatever the code does.
create table room_calendar (
  source text not null check (source in ('reservation','block')), source_id uuid not null,
  room_id uuid not null references rooms on delete cascade, during daterange not null,
  primary key (source, source_id),
  constraint room_no_overlap exclude using gist (room_id with =, during with &&)
);
create function sync_calendar_reservation() returns trigger language plpgsql as $$
begin
  if tg_op in ('UPDATE','DELETE') then delete from room_calendar where source='reservation' and source_id=old.id; end if;
  if tg_op in ('INSERT','UPDATE') and new.active then
    insert into room_calendar values ('reservation', new.id, new.room_id, daterange(new.check_in, new.check_out)); end if;
  return null;
end $$;
create trigger reservation_rooms_calendar after insert or update or delete on reservation_rooms for each row execute function sync_calendar_reservation();
create function sync_calendar_block() returns trigger language plpgsql as $$
begin
  if tg_op in ('UPDATE','DELETE') then delete from room_calendar where source='block' and source_id=old.id; end if;
  if tg_op in ('INSERT','UPDATE') and new.active then
    insert into room_calendar values ('block', new.id, new.room_id, daterange(new.starts_on, new.ends_on)); end if;
  return null;
end $$;
create trigger room_blocks_calendar after insert or update or delete on room_blocks for each row execute function sync_calendar_block();

create table check_ins (
  reservation_id uuid primary key references reservations on delete cascade, at timestamptz not null default now(),
  by_user uuid references users on delete set null, id_verified boolean not null default false, note text not null default ''
);
create table check_outs (
  reservation_id uuid primary key references reservations on delete cascade, at timestamptz not null default now(),
  by_user uuid references users on delete set null, balance_at_checkout numeric(14,2) not null default 0, note text not null default ''
);
create table guest_requests (
  id uuid primary key default gen_random_uuid(), reservation_id uuid not null references reservations on delete cascade,
  kind text not null check (kind in ('change','cancel','early_checkin','late_checkout','airport_pickup','room_service','housekeeping','other')),
  details text not null default '', status text not null default 'open' check (status in ('open','approved','declined','done')),
  response text not null default '', handled_by uuid references users on delete set null, handled_at timestamptz,
  created_at timestamptz not null default now()
);
create index on guest_requests (status, created_at);

-- ───────────── restaurant
create table restaurant_tables (
  id uuid primary key default gen_random_uuid(), name text not null unique, seats int not null default 4, area text not null default 'Dining room', is_active boolean not null default true
);
create table menu_categories (id uuid primary key default gen_random_uuid(), name jsonb not null, sort int not null default 0, is_active boolean not null default true);
create table menu_items (
  id uuid primary key default gen_random_uuid(), category_id uuid not null references menu_categories, name jsonb not null, description jsonb not null default '{}',
  price numeric(12,2) not null check (price >= 0), station text not null default 'kitchen' check (station in ('kitchen','bar','coffee')),
  is_fasting boolean not null default false, is_available boolean not null default true, is_published boolean not null default false, is_sample boolean not null default false,
  media_id uuid references media_assets on delete set null, sort int not null default 0
);
create sequence order_seq start 1;
create table restaurant_orders (
  id uuid primary key default gen_random_uuid(), number int not null default nextval('order_seq') unique,
  type text not null default 'dine_in' check (type in ('dine_in','takeaway','room_service')),
  table_id uuid references restaurant_tables on delete set null, reservation_id uuid references reservations on delete set null,
  status text not null default 'open' check (status in ('open','in_kitchen','ready','served','paid','charged','cancelled')),
  subtotal numeric(14,2) not null default 0, service_charge numeric(14,2) not null default 0, tax numeric(14,2) not null default 0, total numeric(14,2) not null default 0,
  note text not null default '', opened_by uuid references users on delete set null, opened_at timestamptz not null default now(), closed_at timestamptz
);
create index on restaurant_orders (status); create index on restaurant_orders (opened_at desc);
create table restaurant_order_items (
  id uuid primary key default gen_random_uuid(), order_id uuid not null references restaurant_orders on delete cascade,
  menu_item_id uuid not null references menu_items, name text not null, qty int not null check (qty > 0), unit_price numeric(12,2) not null,
  station text not null default 'kitchen', status text not null default 'new' check (status in ('new','preparing','ready','served','cancelled')),
  note text not null default '', sent_at timestamptz
);
create index on restaurant_order_items (order_id);

-- ───────────── money
create table payments (
  id uuid primary key default gen_random_uuid(),
  tx_ref text not null unique,
  reservation_id uuid references reservations on delete restrict, order_id uuid references restaurant_orders on delete restrict,
  method text not null check (method in ('chapa','telebirr','cbe_birr','bank_transfer','cash','card_terminal','sandbox')),
  status text not null default 'pending' check (status in ('pending','succeeded','failed','cancelled')),
  currency char(3) not null default 'ETB', amount numeric(14,2) not null check (amount > 0),
  fx_rate numeric(14,4) not null default 1, amount_etb numeric(14,2) not null check (amount_etb > 0),
  refunded_etb numeric(14,2) not null default 0 check (refunded_etb >= 0),
  provider_ref text, checkout_url text, payer_reference text, proof_media_id uuid references media_assets on delete set null, failure_reason text,
  received_by uuid references users on delete set null, created_at timestamptz not null default now(), paid_at timestamptz,
  check (refunded_etb <= amount_etb), check (reservation_id is not null or order_id is not null)
);
create index on payments (reservation_id); create index on payments (status); create index on payments (paid_at);
create unique index one_provider_ref on payments (method, provider_ref) where provider_ref is not null and status = 'succeeded';
create table payment_transactions (
  id bigint generated always as identity primary key, payment_id uuid references payments on delete restrict,
  kind text not null, provider text not null, outcome text not null, payload jsonb not null default '{}', at timestamptz not null default now()
);
create index on payment_transactions (payment_id);
create trigger payment_tx_append_only before update or delete on payment_transactions for each row execute function forbid_change();
create table webhook_events (
  provider text not null, event_hash text not null, received_at timestamptz not null default now(), outcome text not null default 'received', primary key (provider, event_hash)
);
create table refunds (
  id uuid primary key default gen_random_uuid(), payment_id uuid not null references payments on delete restrict,
  amount_etb numeric(14,2) not null check (amount_etb > 0), reason text not null,
  status text not null default 'requested' check (status in ('requested','processing','completed','failed','declined')),
  requested_by uuid references users on delete set null, approved_by uuid references users on delete set null, provider_ref text,
  created_at timestamptz not null default now(), completed_at timestamptz
);
create table folio_charges (
  id uuid primary key default gen_random_uuid(), reservation_id uuid not null references reservations on delete restrict,
  kind text not null check (kind in ('restaurant','service','laundry','transport','event','adjustment','other')),
  description text not null, net numeric(14,2) not null, service_charge numeric(14,2) not null default 0, tax numeric(14,2) not null default 0, total numeric(14,2) not null,
  order_id uuid unique references restaurant_orders on delete restrict, voided_at timestamptz, void_reason text,
  posted_by uuid references users on delete set null, posted_at timestamptz not null default now()
);
create index on folio_charges (reservation_id);
create sequence invoice_seq start 1;
create table invoices (
  id uuid primary key default gen_random_uuid(), number text not null unique, reservation_id uuid not null references reservations on delete restrict,
  snapshot jsonb not null, total numeric(14,2) not null, issued_by uuid references users on delete set null, issued_at timestamptz not null default now()
);
create view reservation_balances as
select r.id as reservation_id, r.total as room_total, coalesce(f.extras,0)::numeric(14,2) as extras,
  case when r.status in ('cancelled','no_show') then coalesce(f.extras,0) else r.total + coalesce(f.extras,0) end::numeric(14,2) as due,
  coalesce(p.paid,0)::numeric(14,2) as paid,
  (case when r.status in ('cancelled','no_show') then coalesce(f.extras,0) else r.total + coalesce(f.extras,0) end - coalesce(p.paid,0))::numeric(14,2) as balance,
  case when coalesce(p.refunded,0) > 0 and coalesce(p.paid,0) = 0 then 'refunded'
       when coalesce(p.paid,0) = 0 and coalesce(p.failed,0) > 0 and coalesce(p.pending,0) = 0 then 'failed'
       when coalesce(p.paid,0) = 0 then 'unpaid'
       when coalesce(p.paid,0) < r.total + coalesce(f.extras,0) then 'partial' else 'paid' end as payment_status
from reservations r
left join lateral (select sum(total) extras from folio_charges where reservation_id=r.id and voided_at is null) f on true
left join lateral (select sum(amount_etb - refunded_etb) filter (where status='succeeded') paid, sum(refunded_etb) refunded,
  count(*) filter (where status='failed') failed, count(*) filter (where status='pending') pending from payments where reservation_id=r.id) p on true;

create table suppliers (
  id uuid primary key default gen_random_uuid(), name text not null unique, contact_name text not null default '', phone text, email citext, tin text,
  address text not null default '', supplies text not null default '', is_active boolean not null default true
);
create table inventory_items (
  id uuid primary key default gen_random_uuid(), sku text not null unique, name text not null,
  category text not null check (category in ('food','beverage','cleaning','toiletries','linen','equipment','maintenance')),
  unit text not null default 'pc', on_hand numeric(14,3) not null default 0 check (on_hand >= 0), reorder_level numeric(14,3) not null default 0,
  unit_cost numeric(12,2) not null default 0, location text not null default 'Main store', supplier_id uuid references suppliers on delete set null,
  is_active boolean not null default true
);
create table inventory_batches (
  id uuid primary key default gen_random_uuid(), item_id uuid not null references inventory_items on delete cascade,
  remaining numeric(14,3) not null check (remaining >= 0), expires_on date, received_at timestamptz not null default now()
);
create index on inventory_batches (item_id, expires_on);
create table purchase_orders (
  id uuid primary key default gen_random_uuid(), number text not null unique, supplier_id uuid not null references suppliers,
  status text not null default 'draft' check (status in ('draft','ordered','received','cancelled')), expected_on date, note text not null default '',
  total numeric(14,2) not null default 0, created_by uuid references users on delete set null, created_at timestamptz not null default now(), received_at timestamptz
);
create sequence po_seq start 1;
create table purchase_order_items (
  id uuid primary key default gen_random_uuid(), purchase_order_id uuid not null references purchase_orders on delete cascade,
  item_id uuid not null references inventory_items, qty numeric(14,3) not null check (qty > 0), unit_cost numeric(12,2) not null check (unit_cost >= 0), expires_on date
);
create table inventory_movements (
  id bigint generated always as identity primary key, item_id uuid not null references inventory_items on delete restrict,
  kind text not null check (kind in ('receive','use','waste','adjust','sale','return')), qty numeric(14,3) not null check (qty <> 0),
  balance_after numeric(14,3) not null, note text not null default '', purchase_order_id uuid references purchase_orders on delete set null,
  order_id uuid references restaurant_orders on delete set null, by_user uuid references users on delete set null, at timestamptz not null default now()
);
create index on inventory_movements (item_id, at desc);
create table recipe_items (
  menu_item_id uuid not null references menu_items on delete cascade, inventory_item_id uuid not null references inventory_items on delete cascade,
  qty numeric(14,3) not null check (qty > 0), primary key (menu_item_id, inventory_item_id)
);
create table expenses (
  id uuid primary key default gen_random_uuid(), spent_on date not null default current_date,
  category text not null check (category in ('supplies','payroll','utilities','maintenance','marketing','transport','taxes','rent','bank_fees','other')),
  description text not null, amount numeric(14,2) not null check (amount > 0), paid_from text not null default 'cash' check (paid_from in ('cash','bank')),
  supplier_id uuid references suppliers on delete set null, purchase_order_id uuid references purchase_orders on delete set null, reference text not null default '',
  voided_at timestamptz, recorded_by uuid references users on delete set null, created_at timestamptz not null default now()
);
create index on expenses (spent_on);
create table other_income (
  id uuid primary key default gen_random_uuid(), received_on date not null default current_date, description text not null,
  amount numeric(14,2) not null check (amount > 0), paid_to text not null default 'cash' check (paid_to in ('cash','bank')),
  recorded_by uuid references users on delete set null, created_at timestamptz not null default now()
);
create table cash_reconciliations (
  business_date date primary key, opening numeric(14,2) not null, expected numeric(14,2) not null, counted numeric(14,2) not null,
  difference numeric(14,2) generated always as (counted - expected) stored, note text not null default '',
  closed_by uuid references users on delete set null, closed_at timestamptz not null default now()
);

-- ───────────── housekeeping & maintenance
create table housekeeping_tasks (
  id uuid primary key default gen_random_uuid(), room_id uuid not null references rooms on delete cascade,
  kind text not null default 'checkout_clean' check (kind in ('checkout_clean','stayover','deep_clean','inspection','turndown')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  assigned_to uuid references employees on delete set null, status text not null default 'open' check (status in ('open','in_progress','done','inspected','cancelled')),
  notes text not null default '', due_on date not null default current_date, started_at timestamptz, completed_at timestamptz,
  created_by uuid references users on delete set null, created_at timestamptz not null default now()
);
create index on housekeeping_tasks (status, due_on);
create table maintenance_requests (
  id uuid primary key default gen_random_uuid(), room_id uuid references rooms on delete set null, area text not null default '',
  title text not null, description text not null default '', priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  status text not null default 'open' check (status in ('open','scheduled','in_progress','resolved','cancelled')),
  scheduled_for date, assigned_to uuid references employees on delete set null, block_id uuid references room_blocks on delete set null, cost numeric(12,2),
  reported_by uuid references users on delete set null, created_at timestamptz not null default now(), resolved_at timestamptz
);
create table lost_and_found (
  id uuid primary key default gen_random_uuid(), item text not null, found_at_place text not null default '', found_on date not null default current_date,
  room_id uuid references rooms on delete set null, description text not null default '', status text not null default 'stored' check (status in ('stored','returned','disposed')),
  returned_to text not null default '', recorded_by uuid references users on delete set null, created_at timestamptz not null default now()
);

-- ───────────── content, marketing, communication
create table destinations (
  id uuid primary key default gen_random_uuid(), slug text not null unique, title jsonb not null, summary jsonb not null default '{}', body jsonb not null default '{}',
  travel jsonb not null default '{}', activities jsonb not null default '{}', responsible jsonb not null default '{}', lat numeric(8,5), lng numeric(8,5),
  media_id uuid references media_assets on delete set null, sources text[] not null default '{}', sort int not null default 0, is_published boolean not null default true
);
create table tour_operators (
  id uuid primary key default gen_random_uuid(), name text not null, contact text not null default '', licence_no text not null default '',
  is_verified boolean not null default false, notes text not null default ''
);
create table experiences (
  id uuid primary key default gen_random_uuid(), operator_id uuid references tour_operators on delete set null, destination_id uuid references destinations on delete set null,
  title jsonb not null, description jsonb not null default '{}', price numeric(12,2), is_published boolean not null default false
);
create table experience_requests (
  id uuid primary key default gen_random_uuid(), destination_id uuid references destinations on delete set null, experience_id uuid references experiences on delete set null,
  name text not null, email citext, phone text, wanted_on date, party int not null default 1, message text not null default '',
  status text not null default 'new' check (status in ('new','contacted','arranged','closed')), created_at timestamptz not null default now()
);
create table event_spaces (id uuid primary key default gen_random_uuid(), name text not null unique, capacity int, description text not null default '', is_published boolean not null default false);
create table event_bookings (
  id uuid primary key default gen_random_uuid(), space_id uuid references event_spaces on delete set null, title text not null, contact_name text not null, email citext, phone text,
  starts_at timestamptz not null, ends_at timestamptz not null, attendees int not null default 1, needs text not null default '', quote numeric(14,2),
  status text not null default 'inquiry' check (status in ('inquiry','quoted','confirmed','completed','cancelled')), created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  exclude using gist (space_id with =, tstzrange(starts_at, ends_at) with &&) where (status = 'confirmed' and space_id is not null)
);
create table inquiries (
  id uuid primary key default gen_random_uuid(), name text not null, email citext, phone text, subject text not null default '', message text not null,
  status text not null default 'new' check (status in ('new','replied','closed')), handled_by uuid references users on delete set null, created_at timestamptz not null default now()
);
create table newsletter_subscribers (email citext primary key, locale text not null default 'en', unsubscribe_token uuid not null default gen_random_uuid(), created_at timestamptz not null default now(), unsubscribed_at timestamptz);
create table reviews (
  id uuid primary key default gen_random_uuid(), reservation_id uuid not null unique references reservations on delete cascade, -- only real, completed stays can review
  rating int not null check (rating between 1 and 5), title text not null default '', body text not null default '',
  status text not null default 'pending' check (status in ('pending','published','hidden')), reply text not null default '', created_at timestamptz not null default now()
);
create table social_accounts (
  id uuid primary key default gen_random_uuid(), platform text not null check (platform in ('instagram','facebook','tiktok','youtube')), handle text not null, url text not null default '',
  is_official boolean not null default false, unique (platform, handle)
);
create table marketing_campaigns (
  id uuid primary key default gen_random_uuid(), name text not null, goal text not null default '', starts_on date, ends_on date, coupon_id uuid references coupons on delete set null,
  status text not null default 'planned' check (status in ('planned','active','finished')), created_at timestamptz not null default now()
);
create table post_templates (id uuid primary key default gen_random_uuid(), key text not null unique, name text not null, category text not null, caption text not null);
create table marketing_posts (
  id uuid primary key default gen_random_uuid(), campaign_id uuid references marketing_campaigns on delete set null, platforms text[] not null default '{}',
  title text not null, caption text not null default '', media_id uuid references media_assets on delete set null, scheduled_at timestamptz,
  status text not null default 'draft' check (status in ('draft','scheduled','needs_manual','published','failed')),
  results jsonb not null default '{}', created_by uuid references users on delete set null, created_at timestamptz not null default now()
);
create table notifications (
  id uuid primary key default gen_random_uuid(), permission_key text references permissions on delete cascade, user_id uuid references users on delete cascade,
  kind text not null, title text not null, body text not null default '', link text, created_at timestamptz not null default now()
);
create index on notifications (created_at desc);
create table notification_reads (notification_id uuid references notifications on delete cascade, user_id uuid references users on delete cascade, primary key (notification_id, user_id));
create table notification_templates (
  key text not null, channel text not null check (channel in ('email','sms','whatsapp')), locale text not null, subject text not null default '', body text not null,
  is_reviewed boolean not null default false, primary key (key, channel, locale)
);
create table outbound_messages (
  id uuid primary key default gen_random_uuid(), dedupe_key text not null unique, channel text not null, recipient text not null, subject text not null default '', body text not null,
  reservation_id uuid references reservations on delete set null, status text not null default 'queued' check (status in ('queued','sending','sent','failed','skipped')),
  attempts int not null default 0, error text, created_at timestamptz not null default now(), sent_at timestamptz, next_attempt_at timestamptz not null default now()
);
create index on outbound_messages (status, next_attempt_at);
create table job_runs (id bigint generated always as identity primary key, job text not null, started_at timestamptz not null default now(), finished_at timestamptz, result jsonb);
create table error_events (id bigint generated always as identity primary key, at timestamptz not null default now(), scope text not null, message text not null, detail text not null default '');

-- Supabase exposes the public schema over its own REST API. The app connects as the table owner,
-- so enabling row level security with no policies shuts that second door completely.
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;
alter view reservation_balances set (security_invoker = true);
