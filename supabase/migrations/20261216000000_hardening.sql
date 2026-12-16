-- ============================================================================
-- VaidyaDesk production hardening
--
--  1. Function privileges: nothing in public is callable by anon/authenticated
--     unless explicitly granted (the browser holds the anon key).
--  2. Staff access control: new sign-ins are pending until approved or invited.
--  3. RLS: recursion-free role helpers, policies rewritten on top of them.
--  4. White-label settings (UHID prefix, branding, timezone, AI opt-in).
--  5. ID generation: sequence-based UHID and bill numbers driven by settings.
--  6. Billing integrity: cancellation fields, bill-linked treatments.
--  7. Transactional RPCs for every multi-step write, with audit inside.
--  8. Append-only audit log; table triggers replaced by explicit audit.
--  9. Realtime publication for the live queue; integrity indexes.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Settings: white-label + operational columns
-- ---------------------------------------------------------------------------
alter table public.clinic_settings
  alter column clinic_name set default 'My Clinic',
  alter column bill_prefix set default 'INV',
  add column if not exists uhid_prefix text not null default 'PT',
  add column if not exists tagline text,
  add column if not exists brand_primary_color text not null default '#1A3D2B',
  add column if not exists brand_accent_color text not null default '#B8922A',
  add column if not exists timezone text not null default 'Asia/Kolkata',
  add column if not exists owner_email text,
  add column if not exists ai_enabled boolean not null default false,
  add column if not exists invoice_footer text;

-- A fresh install starts with one default settings row.
insert into public.clinic_settings (clinic_name)
select 'My Clinic' where not exists (select 1 from public.clinic_settings);

-- Existing deployments keep their historical UHID prefix.
update public.clinic_settings s set uhid_prefix = coalesce(
  (select substring(uhid from '^([A-Za-z0-9]+)-') from public.patients where uhid <> '' order by created_at limit 1),
  s.uhid_prefix);

-- Exactly one settings row per deployment.
create unique index if not exists clinic_settings_singleton on public.clinic_settings ((true));

alter table public.clinic_settings
  add constraint clinic_settings_color_hex check (brand_primary_color ~ '^#[0-9A-Fa-f]{6}$' and brand_accent_color ~ '^#[0-9A-Fa-f]{6}$'),
  add constraint clinic_settings_prefixes check (bill_prefix ~ '^[A-Za-z0-9]{1,10}$' and uhid_prefix ~ '^[A-Za-z0-9]{1,10}$'),
  add constraint clinic_settings_fy_month check (financial_year_start_month between 1 and 12),
  add constraint clinic_settings_discount check (max_frontdesk_discount between 0 and 100);

create or replace function public.clinic_today() returns date
language sql stable set search_path = public as $$
  select (now() at time zone coalesce((select timezone from clinic_settings limit 1), 'Asia/Kolkata'))::date
$$;

-- ---------------------------------------------------------------------------
-- 2. Staff access control
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists is_active boolean not null default false,
  add column if not exists approved_by uuid references public.profiles(id),
  add column if not exists approved_at timestamptz;

-- Everyone who already has a profile keeps access.
update public.profiles set is_active = true, approved_at = coalesce(approved_at, now()) where not is_active;

create table if not exists public.staff_invites (
  email text primary key check (email = lower(email)),
  role public.user_role not null default 'frontdesk',
  invited_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  accepted_at timestamptz
);
alter table public.staff_invites enable row level security;

-- New auth user → profile. Active only if invited, the configured owner, or the
-- very first user of a fresh deployment with no owner configured.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_email text := lower(new.email);
  v_invite public.staff_invites%rowtype;
  v_owner text;
  v_role public.user_role := 'frontdesk';
  v_active boolean := false;
begin
  select * into v_invite from public.staff_invites where email = v_email and accepted_at is null;
  select lower(owner_email) into v_owner from public.clinic_settings limit 1;

  if v_invite.email is not null then
    v_role := v_invite.role; v_active := true;
    update public.staff_invites set accepted_at = now() where email = v_email;
  end if;

  if v_owner is not null and v_owner = v_email then
    v_role := 'doctor'; v_active := true;
  elsif v_owner is null and not exists (select 1 from public.profiles where is_active) then
    v_role := 'doctor'; v_active := true;  -- bootstrap: first user owns a fresh install
  end if;

  insert into public.profiles (id, email, full_name, role, avatar_url, is_active, approved_at)
  values (
    new.id, v_email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(v_email, '@', 1)),
    v_role, new.raw_user_meta_data->>'avatar_url', v_active,
    case when v_active then now() end
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- 3. RLS helpers (security definer → no recursion through profiles policies)
-- ---------------------------------------------------------------------------
create or replace function public.current_staff_role() returns public.user_role
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;
create or replace function public.is_staff() returns boolean
language sql stable as $$ select public.current_staff_role() is not null $$;
create or replace function public.is_doctor() returns boolean
language sql stable as $$ select public.current_staff_role() = 'doctor' $$;

do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- Read access for active staff on operational tables (realtime + defence in depth).
-- All writes go through the server (service role), so no write policies exist.
create policy staff_read on public.patients for select to authenticated using (public.is_staff());
create policy staff_read on public.visits for select to authenticated using (public.is_staff());
create policy staff_read on public.appointments for select to authenticated using (public.is_staff());
create policy staff_read on public.patient_treatments for select to authenticated using (public.is_staff());
create policy staff_read on public.treatment_sessions for select to authenticated using (public.is_staff());
create policy staff_read on public.bills for select to authenticated using (public.is_staff());
create policy staff_read on public.payments for select to authenticated using (public.is_staff());
create policy staff_read on public.catalogue_services for select to authenticated using (public.is_staff());
create policy staff_read on public.catalogue_medicines for select to authenticated using (public.is_staff());
create policy staff_read on public.clinic_settings for select to authenticated using (public.is_staff());
create policy staff_read on public.stock_transactions for select to authenticated using (public.is_staff());
create policy doctor_read on public.patient_clinical_profiles for select to authenticated using (public.is_doctor());
create policy doctor_read on public.visit_prescriptions for select to authenticated using (public.is_doctor());
create policy doctor_read on public.audit_logs for select to authenticated using (public.is_doctor());
create policy self_read on public.profiles for select to authenticated using (id = auth.uid() or public.is_doctor());
-- bill_number_sequences, staff_invites: no policies → service role only.

-- ---------------------------------------------------------------------------
-- 4. Identifier generation
-- ---------------------------------------------------------------------------
do $$
begin
  perform setval('public.uhid_sequence', greatest(
    coalesce((select max(substring(uhid from '(\d+)$')::bigint) from public.patients where uhid ~ '\d+$'), 0), 1),
    exists (select 1 from public.patients));
end $$;

create or replace function public.generate_next_uhid() returns text
language plpgsql set search_path = public as $$
declare v_prefix text;
begin
  select uhid_prefix into v_prefix from public.clinic_settings limit 1;
  return coalesce(v_prefix, 'PT') || '-' || extract(year from public.clinic_today())::text
         || '-' || lpad(nextval('public.uhid_sequence')::text, 5, '0');
end $$;

create or replace function public.current_financial_year() returns text
language plpgsql stable set search_path = public as $$
declare
  v_today date := public.clinic_today();
  v_start_month int;
  v_start_year int;
begin
  select financial_year_start_month into v_start_month from public.clinic_settings limit 1;
  v_start_month := coalesce(v_start_month, 4);
  v_start_year := case when extract(month from v_today) >= v_start_month
                       then extract(year from v_today)::int else extract(year from v_today)::int - 1 end;
  if v_start_month = 1 then
    return v_start_year::text;
  end if;
  return right(v_start_year::text, 2) || '-' || right((v_start_year + 1)::text, 2);
end $$;

create or replace function public.generate_next_bill_number(p_prefix text, p_financial_year text) returns text
language plpgsql set search_path = public as $$
declare next_num int;
begin
  insert into public.bill_number_sequences (financial_year, last_number)
  values (p_financial_year, 0) on conflict (financial_year) do nothing;
  update public.bill_number_sequences set last_number = last_number + 1
  where financial_year = p_financial_year returning last_number into next_num;
  return p_prefix || '/' || p_financial_year || '/' || lpad(next_num::text, 4, '0');
end $$;

create or replace function public.handle_new_patient() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.uhid is null or new.uhid = '' then new.uhid := public.generate_next_uhid(); end if;
  return new;
end $$;

create or replace function public.handle_new_bill() returns trigger
language plpgsql set search_path = public as $$
declare v_prefix text;
begin
  if new.bill_number is null or new.bill_number = '' then
    select bill_prefix into v_prefix from public.clinic_settings limit 1;
    new.bill_number := public.generate_next_bill_number(coalesce(v_prefix, 'INV'), public.current_financial_year());
  end if;
  return new;
end $$;

-- Legacy MAX()-scan generators were race-prone and are no longer used.
drop function if exists public.generate_uhid();
drop function if exists public.generate_bill_number();
drop function if exists public.get_patient_outstanding(uuid);

-- ---------------------------------------------------------------------------
-- 5. Billing / treatment / visit integrity columns and indexes
-- ---------------------------------------------------------------------------
alter table public.bills
  add column if not exists is_cancelled boolean not null default false,
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references public.profiles(id),
  add column if not exists cancel_reason text,
  add column if not exists updated_by uuid references public.profiles(id),
  add constraint bills_amounts_nonnegative check (subtotal >= 0 and discount_amount >= 0 and total_amount >= 0);

alter table public.payments add constraint payments_amount_positive check (amount > 0);

alter table public.patient_treatments
  add column if not exists bill_id uuid references public.bills(id) on delete set null,
  add constraint patient_treatments_sessions_valid check (sessions_total > 0 and sessions_consumed between 0 and sessions_total);
create index if not exists idx_patient_treatments_bill_id on public.patient_treatments (bill_id);

-- One active queue entry per patient per day (closes the check-then-insert race).
create unique index if not exists visits_one_active_per_day
  on public.visits (patient_id, visit_date) where status in ('waiting', 'with_doctor');

-- Fast case-insensitive search for patients by name / phone / UHID.
create index if not exists idx_patients_name_lower on public.patients (lower(full_name) text_pattern_ops);

-- ---------------------------------------------------------------------------
-- 6. Audit: explicit, append-only, always with an actor
-- ---------------------------------------------------------------------------
drop trigger if exists audit_bills_insert on public.bills;
drop trigger if exists audit_bills_update on public.bills;
drop trigger if exists audit_patient_treatments_insert on public.patient_treatments;
drop trigger if exists audit_patient_treatments_update on public.patient_treatments;
drop trigger if exists audit_payments_insert on public.payments;
drop trigger if exists audit_stock_transactions_insert on public.stock_transactions;
drop trigger if exists audit_stock_transactions_update on public.stock_transactions;
drop trigger if exists audit_visit_prescriptions_insert on public.visit_prescriptions;
drop trigger if exists audit_visit_prescriptions_update on public.visit_prescriptions;
drop function if exists public.audit_log_trigger();

create or replace function public.write_audit(
  p_table text, p_record uuid, p_action public.audit_action, p_actor uuid,
  p_old jsonb default null, p_new jsonb default null
) returns void
language sql set search_path = public as $$
  insert into public.audit_logs (table_name, record_id, action, changed_by, changed_by_role, old_values, new_values)
  values (p_table, p_record, p_action, p_actor,
          (select role::text from public.profiles where id = p_actor), p_old, p_new)
$$;

create or replace function public.audit_logs_immutable() returns trigger
language plpgsql as $$
begin
  raise exception 'audit_logs is append-only';
end $$;
create trigger audit_logs_no_update before update or delete on public.audit_logs
  for each row execute function public.audit_logs_immutable();

-- ---------------------------------------------------------------------------
-- 7. Stock primitives (lock row, write ledger)
-- ---------------------------------------------------------------------------
create or replace function public.apply_stock_change(
  p_item_type text, p_item_id uuid, p_change integer, p_txn_type text,
  p_bill_id uuid, p_notes text, p_actor uuid, p_allow_negative boolean default false
) returns jsonb
language plpgsql set search_path = public as $$
declare
  v_current int; v_name text; v_track boolean; v_new int;
begin
  if p_item_type = 'medicine' then
    select current_stock, name, track_stock into v_current, v_name, v_track
      from public.catalogue_medicines where id = p_item_id for update;
  elsif p_item_type = 'service' then
    select current_stock, name, track_stock into v_current, v_name, v_track
      from public.catalogue_services where id = p_item_id for update;
  else
    raise exception 'VALIDATION: invalid item type %', p_item_type;
  end if;

  if not found then raise exception 'NOT_FOUND: catalogue item % not found', p_item_id; end if;
  if not v_track then return jsonb_build_object('skipped', true, 'item_name', v_name); end if;

  v_new := v_current + p_change;
  if v_new < 0 and not p_allow_negative then
    raise exception 'INSUFFICIENT_STOCK: % has % in stock', v_name, v_current;
  end if;

  if p_item_type = 'medicine' then
    update public.catalogue_medicines set current_stock = v_new where id = p_item_id;
  else
    update public.catalogue_services set current_stock = v_new where id = p_item_id;
  end if;

  insert into public.stock_transactions (item_type, item_id, item_name, transaction_type,
    quantity_change, quantity_before, quantity_after, bill_id, notes, performed_by)
  values (p_item_type, p_item_id, v_name, p_txn_type, p_change, v_current, v_new, p_bill_id, p_notes, p_actor);

  return jsonb_build_object('skipped', false, 'item_name', v_name,
                            'quantity_before', v_current, 'quantity_after', v_new);
end $$;

drop function if exists public.add_stock(text, uuid, integer, text, uuid);
drop function if exists public.deduct_stock(text, uuid, integer, uuid, uuid);
drop function if exists public.refund_stock(text, uuid, integer, uuid, uuid);

create or replace function public.stock_add(
  p_item_type text, p_item_id uuid, p_quantity integer, p_notes text, p_actor uuid
) returns jsonb
language plpgsql set search_path = public as $$
declare v jsonb;
begin
  if p_quantity <= 0 then raise exception 'VALIDATION: quantity must be positive'; end if;
  v := public.apply_stock_change(p_item_type, p_item_id, p_quantity, 'stock_in', null, p_notes, p_actor);
  if (v->>'skipped')::boolean then raise exception 'VALIDATION: stock tracking is off for %', v->>'item_name'; end if;
  return v;
end $$;

create or replace function public.stock_adjust(
  p_item_type text, p_item_id uuid, p_new_quantity integer, p_notes text, p_actor uuid
) returns jsonb
language plpgsql set search_path = public as $$
declare v_current int; v jsonb;
begin
  if p_new_quantity < 0 then raise exception 'VALIDATION: quantity cannot be negative'; end if;
  if p_item_type = 'medicine' then
    select current_stock into v_current from public.catalogue_medicines where id = p_item_id for update;
  else
    select current_stock into v_current from public.catalogue_services where id = p_item_id for update;
  end if;
  if not found then raise exception 'NOT_FOUND: catalogue item % not found', p_item_id; end if;
  v := public.apply_stock_change(p_item_type, p_item_id, p_new_quantity - v_current, 'adjustment', null, p_notes, p_actor, true);
  if (v->>'skipped')::boolean then raise exception 'VALIDATION: stock tracking is off for %', v->>'item_name'; end if;
  perform public.write_audit('stock_adjustment', p_item_id, 'update', p_actor,
    jsonb_build_object('quantity', v->'quantity_before'), jsonb_build_object('quantity', v->'quantity_after', 'notes', p_notes));
  return v;
end $$;

-- ---------------------------------------------------------------------------
-- 8. Payments
-- ---------------------------------------------------------------------------
create or replace function public.bill_amount_paid(p_bill_id uuid) returns numeric
language sql stable set search_path = public as $$
  select coalesce(sum(case when payment_type = 'refund' then -amount else amount end), 0)
  from public.payments where bill_id = p_bill_id
$$;

create or replace function public.compute_payment_status(p_total numeric, p_paid numeric)
returns public.payment_status language sql immutable as $$
  select case
    when p_paid <= 0 then 'due'
    when p_paid > p_total then 'advance'
    when p_paid = p_total then 'paid'
    else 'partial' end::public.payment_status
$$;

create or replace function public.record_payment(
  p_bill_id uuid, p_amount numeric, p_mode public.payment_mode, p_reference text,
  p_type public.payment_type, p_notes text, p_actor uuid
) returns jsonb
language plpgsql set search_path = public as $$
declare
  v_bill public.bills%rowtype; v_paid numeric; v_payment public.payments%rowtype; v_status public.payment_status;
begin
  select * into v_bill from public.bills where id = p_bill_id for update;
  if not found then raise exception 'NOT_FOUND: bill not found'; end if;
  if v_bill.is_cancelled and p_type <> 'refund' then raise exception 'CONFLICT: bill is cancelled'; end if;
  if p_amount <= 0 then raise exception 'VALIDATION: amount must be positive'; end if;

  v_paid := public.bill_amount_paid(p_bill_id);
  if p_type = 'refund' and p_amount > v_paid then
    raise exception 'VALIDATION: refund (%) exceeds amount paid (%)', p_amount, v_paid;
  end if;
  if p_type = 'payment' and v_paid + p_amount > v_bill.total_amount then
    raise exception 'VALIDATION: payment (%) exceeds balance due (%)', p_amount, v_bill.total_amount - v_paid;
  end if;

  insert into public.payments (bill_id, patient_id, payment_date, amount, payment_mode, reference_number, payment_type, notes, created_by)
  values (p_bill_id, v_bill.patient_id, public.clinic_today(), p_amount, p_mode, nullif(p_reference, ''), p_type, nullif(p_notes, ''), p_actor)
  returning * into v_payment;

  v_status := public.compute_payment_status(v_bill.total_amount, public.bill_amount_paid(p_bill_id));
  update public.bills set payment_status = v_status where id = p_bill_id;

  perform public.write_audit('payments', v_payment.id, 'create', p_actor, null, to_jsonb(v_payment));
  return jsonb_build_object('payment', to_jsonb(v_payment), 'payment_status', v_status,
                            'amount_paid', public.bill_amount_paid(p_bill_id));
end $$;

-- ---------------------------------------------------------------------------
-- 9. Bills
-- ---------------------------------------------------------------------------
-- p_bill:       { patient_id, visit_id, bill_date, bill_items[], subtotal, discount_type,
--                 discount_value, discount_amount, gst_breakdown[], total_amount, notes }
--               (amounts are computed server-side from catalogue prices by the API)
-- p_payments:   [{ amount, payment_mode, reference_number }]
-- p_treatments: [{ service_id, service_name, package_days, sessions_total }]
-- p_stock:      [{ item_type, item_id, quantity }]
create or replace function public.create_bill(
  p_bill jsonb, p_payments jsonb, p_treatments jsonb, p_stock jsonb, p_actor uuid
) returns jsonb
language plpgsql set search_path = public as $$
declare
  v_bill public.bills%rowtype;
  v_paid numeric := 0;
  v_pay jsonb; v_t jsonb; v_s jsonb; v_res jsonb;
  v_warnings jsonb := '[]'::jsonb;
  v_bill_date date := coalesce((p_bill->>'bill_date')::date, public.clinic_today());
begin
  if not exists (select 1 from public.patients where id = (p_bill->>'patient_id')::uuid and is_active) then
    raise exception 'NOT_FOUND: patient not found';
  end if;

  select coalesce(sum((x->>'amount')::numeric), 0) into v_paid from jsonb_array_elements(coalesce(p_payments, '[]')) x;
  if v_paid > (p_bill->>'total_amount')::numeric then
    raise exception 'VALIDATION: initial payment (%) exceeds bill total (%)', v_paid, p_bill->>'total_amount';
  end if;

  insert into public.bills (patient_id, visit_id, bill_date, bill_items, subtotal, discount_type, discount_value,
    discount_amount, gst_breakdown, total_amount, payment_status, notes, created_by)
  values (
    (p_bill->>'patient_id')::uuid, nullif(p_bill->>'visit_id', '')::uuid, v_bill_date,
    array(select jsonb_array_elements(p_bill->'bill_items')),
    (p_bill->>'subtotal')::numeric, (p_bill->>'discount_type')::public.discount_type,
    (p_bill->>'discount_value')::numeric, (p_bill->>'discount_amount')::numeric,
    p_bill->'gst_breakdown', (p_bill->>'total_amount')::numeric,
    public.compute_payment_status((p_bill->>'total_amount')::numeric, v_paid),
    nullif(p_bill->>'notes', ''), p_actor)
  returning * into v_bill;

  for v_pay in select * from jsonb_array_elements(coalesce(p_payments, '[]')) loop
    insert into public.payments (bill_id, patient_id, payment_date, amount, payment_mode, reference_number, payment_type, created_by)
    values (v_bill.id, v_bill.patient_id, v_bill_date, (v_pay->>'amount')::numeric,
            (v_pay->>'payment_mode')::public.payment_mode, nullif(v_pay->>'reference_number', ''), 'payment', p_actor);
  end loop;

  for v_t in select * from jsonb_array_elements(coalesce(p_treatments, '[]')) loop
    insert into public.patient_treatments (patient_id, visit_id, bill_id, service_id, service_name, package_days,
      sessions_total, sessions_consumed, start_date, status, notes, created_by)
    values (v_bill.patient_id, v_bill.visit_id, v_bill.id, (v_t->>'service_id')::uuid, v_t->>'service_name',
      (v_t->>'package_days')::int, (v_t->>'sessions_total')::int, 0, v_bill_date, 'active',
      'Created from bill ' || v_bill.bill_number, p_actor);
  end loop;

  for v_s in select * from jsonb_array_elements(coalesce(p_stock, '[]')) loop
    v_res := public.apply_stock_change(v_s->>'item_type', (v_s->>'item_id')::uuid, -(v_s->>'quantity')::int,
                                       'bill_deduct', v_bill.id, null, p_actor, true);
    if not (v_res->>'skipped')::boolean and (v_res->>'quantity_after')::int < 0 then
      v_warnings := v_warnings || to_jsonb(format('%s is now below zero in stock (%s). Please reconcile.',
                                                  v_res->>'item_name', v_res->>'quantity_after'));
    end if;
  end loop;

  perform public.write_audit('bills', v_bill.id, 'create', p_actor, null, to_jsonb(v_bill));
  return jsonb_build_object('bill', to_jsonb(v_bill), 'stock_warnings', v_warnings);
end $$;

-- Doctor edits (discount / notes). Totals are recomputed by the API and passed in.
create or replace function public.update_bill(p_bill_id uuid, p_fields jsonb, p_actor uuid) returns jsonb
language plpgsql set search_path = public as $$
declare v_old public.bills%rowtype; v_new public.bills%rowtype;
begin
  select * into v_old from public.bills where id = p_bill_id for update;
  if not found then raise exception 'NOT_FOUND: bill not found'; end if;
  if v_old.is_cancelled then raise exception 'CONFLICT: bill is cancelled'; end if;

  update public.bills set
    discount_type   = coalesce((p_fields->>'discount_type')::public.discount_type, discount_type),
    discount_value  = coalesce((p_fields->>'discount_value')::numeric, discount_value),
    discount_amount = coalesce((p_fields->>'discount_amount')::numeric, discount_amount),
    total_amount    = coalesce((p_fields->>'total_amount')::numeric, total_amount),
    gst_breakdown   = coalesce(p_fields->'gst_breakdown', gst_breakdown),
    bill_items      = case when jsonb_typeof(p_fields->'bill_items') = 'array'
                           then array(select jsonb_array_elements(p_fields->'bill_items')) else bill_items end,
    notes           = case when p_fields ? 'notes' then nullif(p_fields->>'notes', '') else notes end,
    updated_by      = p_actor
  where id = p_bill_id returning * into v_new;

  update public.bills set payment_status = public.compute_payment_status(v_new.total_amount, public.bill_amount_paid(p_bill_id))
  where id = p_bill_id returning * into v_new;

  perform public.write_audit('bills', p_bill_id, 'update', p_actor, to_jsonb(v_old), to_jsonb(v_new));
  return to_jsonb(v_new);
end $$;

-- GST invoices are never deleted: cancel instead. Requires money to be refunded first.
create or replace function public.cancel_bill(p_bill_id uuid, p_reason text, p_actor uuid) returns jsonb
language plpgsql set search_path = public as $$
declare v_old public.bills%rowtype; v_new public.bills%rowtype; v_txn record;
begin
  select * into v_old from public.bills where id = p_bill_id for update;
  if not found then raise exception 'NOT_FOUND: bill not found'; end if;
  if v_old.is_cancelled then raise exception 'CONFLICT: bill is already cancelled'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'VALIDATION: a cancellation reason is required'; end if;
  if public.bill_amount_paid(p_bill_id) > 0 then
    raise exception 'CONFLICT: refund the amount paid before cancelling this bill';
  end if;
  if exists (select 1 from public.patient_treatments where bill_id = p_bill_id and sessions_consumed > 0) then
    raise exception 'CONFLICT: a treatment from this bill already has sessions recorded';
  end if;

  for v_txn in select item_type, item_id, -quantity_change as qty from public.stock_transactions
               where bill_id = p_bill_id and transaction_type = 'bill_deduct' loop
    perform public.apply_stock_change(v_txn.item_type, v_txn.item_id, v_txn.qty, 'bill_refund', p_bill_id,
                                      'Bill cancelled', p_actor, true);
  end loop;

  update public.patient_treatments set status = 'cancelled' where bill_id = p_bill_id;

  update public.bills set is_cancelled = true, cancelled_at = now(), cancelled_by = p_actor,
    cancel_reason = p_reason, payment_status = 'due', updated_by = p_actor
  where id = p_bill_id returning * into v_new;

  perform public.write_audit('bills', p_bill_id, 'update', p_actor, to_jsonb(v_old), to_jsonb(v_new));
  return to_jsonb(v_new);
end $$;

-- ---------------------------------------------------------------------------
-- 10. Treatment sessions
-- ---------------------------------------------------------------------------
create or replace function public.mark_treatment_session(
  p_treatment_id uuid, p_session_date date, p_notes text, p_actor uuid
) returns jsonb
language plpgsql set search_path = public as $$
declare
  v_t public.patient_treatments%rowtype; v_new public.patient_treatments%rowtype;
  v_session public.treatment_sessions%rowtype; v_date date := coalesce(p_session_date, public.clinic_today());
begin
  select * into v_t from public.patient_treatments where id = p_treatment_id for update;
  if not found then raise exception 'NOT_FOUND: treatment not found'; end if;
  if v_t.status <> 'active' then raise exception 'CONFLICT: treatment is %', v_t.status; end if;
  if v_t.sessions_consumed >= v_t.sessions_total then raise exception 'CONFLICT: all sessions already used'; end if;
  if exists (select 1 from public.treatment_sessions where patient_treatment_id = p_treatment_id and session_date = v_date) then
    raise exception 'CONFLICT: a session is already recorded for %', v_date;
  end if;

  insert into public.treatment_sessions (patient_treatment_id, patient_id, session_number, session_date, marked_by, notes)
  values (p_treatment_id, v_t.patient_id, v_t.sessions_consumed + 1, v_date, p_actor, nullif(p_notes, ''))
  returning * into v_session;

  update public.patient_treatments set
    sessions_consumed = sessions_consumed + 1,
    status = case when sessions_consumed + 1 >= sessions_total then 'completed' else status end,
    end_date = case when sessions_consumed + 1 >= sessions_total then v_date else end_date end
  where id = p_treatment_id returning * into v_new;

  perform public.write_audit('treatment_sessions', v_session.id, 'create', p_actor, null, to_jsonb(v_session));
  return jsonb_build_object('session', to_jsonb(v_session), 'treatment', to_jsonb(v_new));
end $$;

-- ---------------------------------------------------------------------------
-- 11. Realtime for the live queue
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
                     and schemaname = 'public' and tablename = 'visits') then
    alter publication supabase_realtime add table public.visits;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 12. Privileges: lock every function, then grant what the browser needs
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
-- RLS helpers are evaluated in policies on behalf of signed-in users.
grant execute on function public.current_staff_role(), public.is_staff(), public.is_doctor() to authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- Tables: the browser only ever reads (realtime); writes are server-side.
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
revoke all on all tables in schema public from anon;
grant select on all tables in schema public to authenticated;
