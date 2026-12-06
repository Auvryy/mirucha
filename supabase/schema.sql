-- Zeezty point of sale: database.
-- Paste the whole file into the Supabase SQL Editor and press Run. Safe to run again.
--
-- How access works:
--   * The tables live in the "pos" schema, which the public API cannot reach.
--   * The app only calls the public pos_* functions below. Each one checks the
--     staff session (and the admin role where needed) before touching data.
--   * PINs are stored as bcrypt hashes. Five wrong PINs lock that person for a minute.
--   * Prices are worked out here at checkout, never trusted from the browser.

create extension if not exists pgcrypto with schema extensions;

create schema if not exists pos;
revoke all on schema pos from public, anon, authenticated;

-- ---------------------------------------------------------------- tables

create table if not exists pos.staff (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 24),
  role text not null check (role in ('cashier', 'owner')),
  pin_hash text not null,
  active boolean not null default true,
  failed int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists pos.sessions (
  token uuid primary key default gen_random_uuid(),
  staff_id uuid not null references pos.staff (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create table if not exists pos.settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'
);

create table if not exists pos.prices (
  product_id text primary key,
  regular int not null check (regular >= 0),
  large int not null check (large >= 0),
  available boolean not null default true
);

create table if not exists pos.addon_prices (
  addon_id text primary key,
  price int not null check (price >= 0)
);

create table if not exists pos.stock (
  item_id text primary key,
  qty numeric not null default 0 check (qty >= 0),
  low numeric not null default 0 check (low >= 0)
);

create table if not exists pos.orders (
  id uuid primary key default gen_random_uuid(),
  no int not null,                      -- starts at 1 each day (Manila time)
  day date not null,
  at timestamptz not null default now(),
  staff_id uuid references pos.staff (id) on delete set null,
  name text not null default '',
  lines jsonb not null,
  usage jsonb not null default '{}',    -- stock taken, put back on void
  total numeric not null,
  cash numeric not null default 0,
  gcash numeric not null default 0,
  gcash_ref text not null default '',
  change numeric not null default 0,
  status text not null default 'paid' check (status in ('paid', 'void')),
  stage text not null default 'making' check (stage in ('making', 'ready', 'done')),
  ready_at timestamptz,
  unique (day, no)
);
create index if not exists orders_at on pos.orders (at desc);

alter table pos.staff enable row level security;
alter table pos.sessions enable row level security;
alter table pos.settings enable row level security;
alter table pos.prices enable row level security;
alter table pos.addon_prices enable row level security;
alter table pos.stock enable row level security;
alter table pos.orders enable row level security;
revoke all on all tables in schema pos from public, anon, authenticated;

-- ---------------------------------------------------------------- helpers (not reachable from the API)

create or replace function pos.today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Manila')::date
$$;

create or replace function pos.order_json(o pos.orders) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', o.id, 'no', o.no, 'at', (extract(epoch from o.at) * 1000)::bigint,
    'staff', coalesce(o.staff_id::text, ''), 'name', o.name, 'lines', o.lines,
    'total', o.total, 'cash', o.cash, 'gcash', o.gcash, 'gcashRef', o.gcash_ref,
    'change', o.change, 'status', o.status, 'stage', o.stage,
    'readyAt', case when o.ready_at is null then null else (extract(epoch from o.ready_at) * 1000)::bigint end)
$$;

-- everything the app shows, for the signed-in person
create or replace function pos.state(p_me pos.staff) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'me', jsonb_build_object('id', p_me.id, 'name', p_me.name, 'role', p_me.role),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'role', s.role, 'active', s.active) order by s.created_at), '[]')
              from pos.staff s),
    'settings', coalesce((select data from pos.settings where id = 1), '{}'),
    'prices', (select coalesce(jsonb_object_agg(product_id, jsonb_build_object('regular', regular, 'large', large)), '{}') from pos.prices),
    'off', (select coalesce(jsonb_agg(product_id), '[]') from pos.prices where not available),
    'addonPrices', (select coalesce(jsonb_object_agg(addon_id, price), '{}') from pos.addon_prices),
    'stock', (select coalesce(jsonb_object_agg(item_id, qty), '{}') from pos.stock),
    'low', (select coalesce(jsonb_object_agg(item_id, low), '{}') from pos.stock),
    'orders', (select coalesce(jsonb_agg(pos.order_json(o) order by o.at desc), '[]')
               from pos.orders o where o.at > now() - interval '15 days'),
    'nextNo', (select coalesce(max(no), 0) + 1 from pos.orders where day = pos.today()))
$$;

-- the signed-in person, or an error the app treats as "sign in again"
create or replace function pos.auth(p_token uuid, p_admin boolean default false) returns pos.staff
language plpgsql set search_path = '' as $$
declare
  s pos.staff;
begin
  delete from pos.sessions where last_seen < now() - interval '14 days';
  select st.* into s from pos.sessions se join pos.staff st on st.id = se.staff_id
   where se.token = p_token and st.active;
  if not found then
    raise exception 'signed_out';
  end if;
  if p_admin and s.role <> 'owner' then
    raise exception 'admin_only';
  end if;
  update pos.sessions set last_seen = now() where token = p_token;
  return s;
end
$$;

-- starting menu prices and stock from the app; only fills what is missing
create or replace function pos.seed(p jsonb) returns void
language plpgsql set search_path = '' as $$
begin
  if p is null then return; end if;
  insert into pos.prices (product_id, regular, large)
    select key, (value ->> 'regular')::int, (value ->> 'large')::int from jsonb_each(coalesce(p -> 'prices', '{}'))
    on conflict do nothing;
  insert into pos.addon_prices (addon_id, price)
    select key, value::text::int from jsonb_each(coalesce(p -> 'addonPrices', '{}'))
    on conflict do nothing;
  insert into pos.stock (item_id, qty, low)
    select key, (value ->> 'qty')::numeric, (value ->> 'low')::numeric from jsonb_each(coalesce(p -> 'stock', '{}'))
    on conflict do nothing;
  insert into pos.settings (id, data) values (1, coalesce(p -> 'settings', '{}'))
    on conflict do nothing;
end
$$;

create or replace function pos.valid_pin(p text) returns boolean
language sql immutable set search_path = '' as $$ select p ~ '^[0-9]{4}$' $$;

revoke all on all functions in schema pos from public, anon, authenticated;

-- ---------------------------------------------------------------- the API

-- sign-in screen: who can sign in, and whether the admin still has to be created
create or replace function public.pos_bootstrap() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'needsSetup', not exists (select 1 from pos.staff),
    'shop', coalesce((select data ->> 'shop' from pos.settings where id = 1), ''),
    'staff', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role) order by created_at), '[]')
              from pos.staff where active))
$$;

-- first visit only: create the admin
create or replace function public.pos_setup(p_name text, p_pin text, p_defaults jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s pos.staff;
  t uuid;
begin
  lock table pos.staff in exclusive mode;
  if exists (select 1 from pos.staff) then raise exception 'already_set_up'; end if;
  if not pos.valid_pin(p_pin) or char_length(trim(coalesce(p_name, ''))) = 0 then raise exception 'bad_input'; end if;
  insert into pos.staff (name, role, pin_hash)
    values (left(trim(p_name), 24), 'owner', extensions.crypt(p_pin, extensions.gen_salt('bf', 8)))
    returning * into s;
  perform pos.seed(p_defaults);
  insert into pos.sessions (staff_id) values (s.id) returning token into t;
  return jsonb_build_object('token', t, 'state', pos.state(s));
end
$$;

create or replace function public.pos_login(p_staff uuid, p_pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s pos.staff;
  t uuid;
begin
  select * into s from pos.staff where id = p_staff and active for update;
  if not found then return jsonb_build_object('error', 'wrong_pin'); end if;
  if s.locked_until is not null and s.locked_until > now() then
    return jsonb_build_object('error', 'locked', 'seconds', ceil(extract(epoch from s.locked_until - now())));
  end if;
  if s.pin_hash <> extensions.crypt(coalesce(p_pin, ''), s.pin_hash) then
    -- the fifth miss in a row locks this person for a minute
    update pos.staff set
      locked_until = case when failed + 1 >= 5 then now() + interval '1 minute' else null end,
      failed = case when failed + 1 >= 5 then 0 else failed + 1 end
     where id = s.id;
    return jsonb_build_object('error', 'wrong_pin');
  end if;
  update pos.staff set failed = 0, locked_until = null where id = s.id;
  insert into pos.sessions (staff_id) values (s.id) returning token into t;
  return jsonb_build_object('token', t, 'state', pos.state(s));
end
$$;

create or replace function public.pos_logout(p_token uuid) returns void
language sql security definer set search_path = '' as $$
  delete from pos.sessions where token = p_token
$$;

-- p_defaults: the admin's app fills in prices and stock for drinks added since
create or replace function public.pos_state(p_token uuid, p_defaults jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me pos.staff := pos.auth(p_token);
begin
  if me.role = 'owner' then perform pos.seed(p_defaults); end if;
  return pos.state(me);
end
$$;

create or replace function public.pos_checkout(
  p_token uuid, p_lines jsonb, p_usage jsonb, p_cash numeric, p_gcash numeric, p_ref text, p_name text
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me pos.staff := pos.auth(p_token);
  l jsonb;
  a text;
  pr pos.prices;
  ap int;
  unit int;
  n_qty int;
  total numeric := 0;
  lines jsonb := '[]';
  k text;
  v text;
  d date := pos.today();
  n int;
  o pos.orders;
begin
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'empty_order'; end if;
  for l in select * from jsonb_array_elements(p_lines) loop
    n_qty := (l ->> 'qty')::int;
    if n_qty is null or n_qty < 1 or n_qty > 50 then raise exception 'bad_qty'; end if;
    select * into pr from pos.prices where product_id = l ->> 'productId';
    if not found or not pr.available then raise exception 'unavailable'; end if;
    unit := case l ->> 'size' when 'regular' then pr.regular when 'large' then pr.large end;
    if unit is null then raise exception 'bad_size'; end if;
    for a in select jsonb_array_elements_text(coalesce(l -> 'addons', '[]')) loop
      select price into ap from pos.addon_prices where addon_id = a;
      if not found then raise exception 'bad_addon'; end if;
      unit := unit + ap;
    end loop;
    total := total + unit * n_qty;
    lines := lines || jsonb_build_array(l || jsonb_build_object('unit', unit));
  end loop;

  p_cash := coalesce(p_cash, 0);
  p_gcash := coalesce(p_gcash, 0);
  if p_cash < 0 or p_gcash < 0 or p_gcash > total or p_cash + p_gcash < total then raise exception 'bad_payment'; end if;
  if p_gcash > 0 and char_length(trim(coalesce(p_ref, ''))) < 4 then raise exception 'gcash_ref'; end if;

  -- one checkout at a time, so order numbers never clash
  perform pg_advisory_xact_lock(hashtext('zeezty-order-no'));
  select coalesce(max(no), 0) + 1 into n from pos.orders where day = d;

  for k, v in select key, value::text from jsonb_each(coalesce(p_usage, '{}')) loop
    if v::numeric < 0 then raise exception 'bad_usage'; end if;
    update pos.stock set qty = greatest(0, qty - v::numeric) where item_id = k;
  end loop;

  insert into pos.orders (no, day, staff_id, name, lines, usage, total, cash, gcash, gcash_ref, change)
    values (n, d, me.id, left(trim(coalesce(p_name, '')), 20), lines, coalesce(p_usage, '{}'), total, p_cash, p_gcash,
            case when p_gcash > 0 then trim(p_ref) else '' end, p_cash + p_gcash - total)
    returning * into o;
  return jsonb_build_object('order', pos.order_json(o), 'state', pos.state(me));
end
$$;

create or replace function public.pos_stage(p_token uuid, p_order uuid, p_stage text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me pos.staff := pos.auth(p_token);
begin
  if p_stage not in ('making', 'ready', 'done') then raise exception 'bad_stage'; end if;
  update pos.orders set stage = p_stage, ready_at = case when p_stage = 'ready' then now() else ready_at end
   where id = p_order and status = 'paid';
  return pos.state(me);
end
$$;

create or replace function public.pos_void(p_token uuid, p_order uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me pos.staff := pos.auth(p_token, true);
  o pos.orders;
  k text;
  v text;
begin
  select * into o from pos.orders where id = p_order and status = 'paid' for update;
  if found then
    for k, v in select key, value::text from jsonb_each(o.usage) loop
      update pos.stock set qty = qty + v::numeric where item_id = k;
    end loop;
    update pos.orders set status = 'void' where id = o.id;
  end if;
  return pos.state(me);
end
$$;

create or replace function public.pos_set_price(p_token uuid, p_product text, p_size text, p_price int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me pos.staff := pos.auth(p_token, true);
begin
  if p_price < 0 then raise exception 'bad_price'; end if;
  if p_size = 'regular' then update pos.prices set regular = p_price where product_id = p_product;
  elsif p_size = 'large' then update pos.prices set large = p_price where product_id = p_product;
  else raise exception 'bad_size'; end if;
  return pos.state(me);
end
$$;

create or replace function public.pos_set_available(p_token uuid, p_product text, p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me pos.staff := pos.auth(p_token, true);
begin
  update pos.prices set available = p_on where product_id = p_product;
  return pos.state(me);
end
$$;

create or replace function public.pos_set_addon_price(p_token uuid, p_addon text, p_price int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me pos.staff := pos.auth(p_token, true);
begin
  if p_price < 0 then raise exception 'bad_price'; end if;
  update pos.addon_prices set price = p_price where addon_id = p_addon;
  return pos.state(me);
end
$$;

create or replace function public.pos_restock(p_token uuid, p_item text, p_amount numeric) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me pos.staff := pos.auth(p_token, true);
begin
  if p_amount <= 0 then raise exception 'bad_amount'; end if;
  update pos.stock set qty = qty + p_amount where item_id = p_item;
  return pos.state(me);
end
$$;

create or replace function public.pos_set_low(p_token uuid, p_item text, p_low numeric) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me pos.staff := pos.auth(p_token, true);
begin
  if p_low < 0 then raise exception 'bad_amount'; end if;
  update pos.stock set low = p_low where item_id = p_item;
  return pos.state(me);
end
$$;

create or replace function public.pos_add_staff(p_token uuid, p_name text, p_role text, p_pin text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me pos.staff := pos.auth(p_token, true);
begin
  if not pos.valid_pin(p_pin) or char_length(trim(coalesce(p_name, ''))) = 0 or p_role not in ('cashier', 'owner') then
    raise exception 'bad_input';
  end if;
  insert into pos.staff (name, role, pin_hash)
    values (left(trim(p_name), 24), p_role, extensions.crypt(p_pin, extensions.gen_salt('bf', 8)));
  return pos.state(me);
end
$$;

-- p_patch may hold name, role, pin, active. The admin cannot switch themselves off or drop their own admin role.
create or replace function public.pos_update_staff(p_token uuid, p_staff uuid, p_patch jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me pos.staff := pos.auth(p_token, true);
begin
  if p_staff = me.id and ((p_patch ->> 'active')::boolean is false or p_patch ->> 'role' = 'cashier') then
    raise exception 'not_yourself';
  end if;
  if p_patch ? 'name' and char_length(trim(p_patch ->> 'name')) > 0 then
    update pos.staff set name = left(trim(p_patch ->> 'name'), 24) where id = p_staff;
  end if;
  if p_patch ->> 'role' in ('cashier', 'owner') then
    update pos.staff set role = p_patch ->> 'role' where id = p_staff;
  end if;
  if p_patch ? 'pin' then
    if not pos.valid_pin(p_patch ->> 'pin') then raise exception 'bad_pin'; end if;
    update pos.staff set pin_hash = extensions.crypt(p_patch ->> 'pin', extensions.gen_salt('bf', 8)), failed = 0, locked_until = null
     where id = p_staff;
  end if;
  if p_patch ? 'active' then
    update pos.staff set active = (p_patch ->> 'active')::boolean where id = p_staff;
    if (p_patch ->> 'active')::boolean is false then delete from pos.sessions where staff_id = p_staff; end if;
  end if;
  return pos.state(me);
end
$$;

create or replace function public.pos_set_settings(p_token uuid, p_patch jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me pos.staff := pos.auth(p_token, true);
  clean jsonb;
begin
  -- only the known fields, as short text
  select coalesce(jsonb_object_agg(key, left(value #>> '{}', 60)), '{}') into clean
    from jsonb_each(coalesce(p_patch, '{}')) where key in ('shop', 'address', 'gcash', 'footer');
  insert into pos.settings (id, data) values (1, clean)
    on conflict (id) do update set data = pos.settings.data || clean;
  return pos.state(me);
end
$$;

-- clears orders and goes back to the starting menu and stock; staff and shop details stay
create or replace function public.pos_reset(p_token uuid, p_defaults jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me pos.staff := pos.auth(p_token, true);
begin
  -- "where true": Supabase refuses a delete without a where clause
  delete from pos.orders where true;
  delete from pos.prices where true;
  delete from pos.addon_prices where true;
  delete from pos.stock where true;
  perform pos.seed(p_defaults - 'settings');
  return pos.state(me);
end
$$;

-- only the pos_* functions are callable from the app
do $$
declare
  f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'pos\_%' loop
    execute format('revoke all on function %s from public', f.sig);
    execute format('grant execute on function %s to anon, authenticated', f.sig);
  end loop;
end
$$;
