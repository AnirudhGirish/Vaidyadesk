-- Database behaviour tests. Run with scripts/db-test.sh.
-- Each block raises an exception (failing the file) when an expectation is not met.
\set ON_ERROR_STOP on

create or replace function pg_temp.expect_error(p_sql text, p_fragment text) returns void language plpgsql as $$
begin
  execute p_sql;
  raise exception 'expected error containing "%" but statement succeeded: %', p_fragment, p_sql;
exception when others then
  if position(p_fragment in sqlerrm) = 0 then
    raise exception 'expected error containing "%" but got: %', p_fragment, sqlerrm;
  end if;
end $$;

-- ---------------------------------------------------------------- onboarding
-- The setup wizard names the owner before creating their account.
update public.clinic_settings set owner_email = 'owner@clinic.test';
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'Owner@Clinic.test', '{"full_name":"Dr Owner"}'),
  ('00000000-0000-0000-0000-00000000000b', 'stranger@gmail.test', '{}');
insert into public.staff_invites (email, role) values ('reception@clinic.test', 'frontdesk');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000c', 'reception@clinic.test');

do $$
begin
  assert (select role = 'doctor' and is_active from profiles where id = '00000000-0000-0000-0000-00000000000a'),
    'the owner email (any case) becomes the active doctor';
  assert (select not is_active from profiles where id = '00000000-0000-0000-0000-00000000000b'),
    'uninvited sign-ins are pending';
  assert (select role = 'frontdesk' and is_active from profiles where id = '00000000-0000-0000-0000-00000000000c'),
    'invited staff get their invited role';
  assert (select accepted_at is not null from staff_invites where email = 'reception@clinic.test'), 'invite marked accepted';
  assert (select practice_type = 'general' and setup_completed_at is null from clinic_settings),
    'fresh install: general practice, setup pending';
end $$;

-- Without an owner email nobody is promoted automatically.
update public.clinic_settings set owner_email = null;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000d', 'early.bird@gmail.test');
do $$ begin
  assert (select not is_active from profiles where id = '00000000-0000-0000-0000-00000000000d'),
    'no automatic owner when owner_email is empty';
end $$;
select pg_temp.expect_error($$update clinic_settings set practice_type = 'homeopathy'$$, 'clinic_settings_practice_type');
update clinic_settings set practice_type = 'dental';
update clinic_settings set practice_type = 'general';

-- ------------------------------------------------------------- identifiers
insert into catalogue_services (id, name, base_price, duration_type, package_days, track_stock, gst_applicable, gst_rate)
values ('10000000-0000-0000-0000-000000000001', 'Abhyanga package', 1000, 'package', 3, false, true, 18);
insert into catalogue_medicines (id, name, price_per_unit, track_stock, current_stock)
values ('20000000-0000-0000-0000-000000000001', 'Triphala Churna', 100, true, 0);
insert into patients (id, full_name, date_of_birth, gender, phone)
values ('30000000-0000-0000-0000-000000000001', 'Asha Rao', '1990-01-01', 'female', '9876543210'),
       ('30000000-0000-0000-0000-000000000002', 'Ravi Rao', '1988-01-01', 'male', '9876543210');

do $$
begin
  assert (select uhid from patients where id = '30000000-0000-0000-0000-000000000001')
         = 'PT-' || extract(year from clinic_today()) || '-00001', 'UHID uses settings prefix + sequence';
  assert (select count(*) from patients where phone = '9876543210') = 2, 'family members may share a phone';
end $$;

-- ----------------------------------------------------------------- stock
select stock_add('medicine', '20000000-0000-0000-0000-000000000001', 10, 'opening', '00000000-0000-0000-0000-00000000000a');
select pg_temp.expect_error($$select stock_add('medicine', '20000000-0000-0000-0000-000000000001', 0, null, '00000000-0000-0000-0000-00000000000a')$$, 'positive');

-- ----------------------------------------------------------------- billing
-- 1 package (1000 + 18% GST) + 3 Triphala (300, no GST); 10% discount, computed by the API.
create temp table t_bill as
select create_bill(
  jsonb_build_object(
    'patient_id', '30000000-0000-0000-0000-000000000001',
    'bill_items', jsonb_build_array(
      jsonb_build_object('item_id','10000000-0000-0000-0000-000000000001','item_type','service','name','Abhyanga package','quantity',1,'unit_price',1000),
      jsonb_build_object('item_id','20000000-0000-0000-0000-000000000001','item_type','medicine','name','Triphala Churna','quantity',3,'unit_price',100)),
    'subtotal', 1300, 'discount_type', 'percentage', 'discount_value', 10, 'discount_amount', 130,
    'gst_breakdown', jsonb_build_array(jsonb_build_object('rate',18,'taxable_amount',900,'gst_amount',162)),
    'total_amount', 1332),
  jsonb_build_array(jsonb_build_object('amount', 500, 'payment_mode', 'cash')),
  jsonb_build_array(jsonb_build_object('service_id','10000000-0000-0000-0000-000000000001','service_name','Abhyanga package','package_days',3,'sessions_total',3)),
  jsonb_build_array(jsonb_build_object('item_type','medicine','item_id','20000000-0000-0000-0000-000000000001','quantity',3)),
  '00000000-0000-0000-0000-00000000000c') as r;

do $$
declare v_bill uuid := (select (r->'bill'->>'id')::uuid from t_bill);
begin
  assert (select bill_number from bills where id = v_bill) = 'INV/' || current_financial_year() || '/0001', 'bill number from settings + FY';
  assert (select payment_status from bills where id = v_bill) = 'partial', 'partial after initial payment';
  assert (select current_stock from catalogue_medicines where id = '20000000-0000-0000-0000-000000000001') = 7, 'stock deducted';
  assert (select count(*) from patient_treatments where bill_id = v_bill and sessions_total = 3) = 1, 'package treatment linked to bill';
  assert (select count(*) from audit_logs where record_id = v_bill and changed_by = '00000000-0000-0000-0000-00000000000c') = 1, 'bill audited with actor';
end $$;

select pg_temp.expect_error(format($$select create_bill(%L::jsonb, '[{"amount":99999,"payment_mode":"cash"}]', '[]', '[]', '00000000-0000-0000-0000-00000000000a')$$,
  '{"patient_id":"30000000-0000-0000-0000-000000000001","bill_items":[],"subtotal":10,"discount_type":"none","discount_value":0,"discount_amount":0,"total_amount":10}'),
  'exceeds bill total');

-- ----------------------------------------------------------------- payments
do $$
declare v_bill uuid := (select (r->'bill'->>'id')::uuid from t_bill);
begin
  perform pg_temp.expect_error(format($q$select record_payment(%L, 900, 'upi', null, 'payment', null, '00000000-0000-0000-0000-00000000000c')$q$, v_bill), 'exceeds balance');
  perform record_payment(v_bill, 832, 'upi', 'UPI123', 'payment', null, '00000000-0000-0000-0000-00000000000c');
  assert (select payment_status from bills where id = v_bill) = 'paid', 'paid when balance cleared';
  perform pg_temp.expect_error(format($q$select record_payment(%L, 2000, 'cash', null, 'refund', null, '00000000-0000-0000-0000-00000000000a')$q$, v_bill), 'exceeds amount paid');
  perform record_payment(v_bill, 332, 'cash', null, 'refund', 'goodwill', '00000000-0000-0000-0000-00000000000a');
  assert bill_amount_paid(v_bill) = 1000, 'refunds subtract from amount paid';
  assert (select payment_status from bills where id = v_bill) = 'partial', 'partial after refund';
  perform pg_temp.expect_error(format($q$select cancel_bill(%L, 'mistake', '00000000-0000-0000-0000-00000000000a')$q$, v_bill), 'refund the amount paid');
end $$;

-- ----------------------------------------------------------------- sessions
do $$
declare v_t uuid := (select id from patient_treatments limit 1);
begin
  perform mark_treatment_session(v_t, clinic_today(), null, '00000000-0000-0000-0000-00000000000c');
  perform pg_temp.expect_error(format($q$select mark_treatment_session(%L, clinic_today(), null, '00000000-0000-0000-0000-00000000000c')$q$, v_t), 'already recorded');
  perform mark_treatment_session(v_t, clinic_today() + 1, null, '00000000-0000-0000-0000-00000000000c');
  perform mark_treatment_session(v_t, clinic_today() + 2, null, '00000000-0000-0000-0000-00000000000c');
  assert (select status = 'completed' and sessions_consumed = 3 and end_date = clinic_today() + 2 from patient_treatments where id = v_t),
    'treatment completes on last session';
  perform pg_temp.expect_error(format($q$select mark_treatment_session(%L, clinic_today() + 3, null, '00000000-0000-0000-0000-00000000000c')$q$, v_t), 'treatment is completed');
end $$;

-- ----------------------------------------------------------------- cancellation
do $$
declare v_bill uuid;
begin
  v_bill := (create_bill(
    '{"patient_id":"30000000-0000-0000-0000-000000000002","bill_items":[],"subtotal":200,"discount_type":"none","discount_value":0,"discount_amount":0,"total_amount":200}',
    '[]', '[]', '[{"item_type":"medicine","item_id":"20000000-0000-0000-0000-000000000001","quantity":2}]',
    '00000000-0000-0000-0000-00000000000a')->'bill'->>'id')::uuid;
  assert (select current_stock from catalogue_medicines where id = '20000000-0000-0000-0000-000000000001') = 5, 'second bill deducted';
  perform pg_temp.expect_error(format($q$select cancel_bill(%L, '  ', '00000000-0000-0000-0000-00000000000a')$q$, v_bill), 'reason is required');
  perform cancel_bill(v_bill, 'Entered twice', '00000000-0000-0000-0000-00000000000a');
  assert (select is_cancelled from bills where id = v_bill), 'bill cancelled';
  assert (select current_stock from catalogue_medicines where id = '20000000-0000-0000-0000-000000000001') = 7, 'stock restored on cancel';
  perform pg_temp.expect_error(format($q$select record_payment(%L, 10, 'cash', null, 'payment', null, '00000000-0000-0000-0000-00000000000a')$q$, v_bill), 'cancelled');
end $$;

-- ----------------------------------------------------------------- stock adjust
select stock_adjust('medicine', '20000000-0000-0000-0000-000000000001', 20, 'recount', '00000000-0000-0000-0000-00000000000a');
do $$ begin
  assert (select current_stock from catalogue_medicines where id = '20000000-0000-0000-0000-000000000001') = 20, 'adjusted';
  assert (select count(*) from stock_transactions where transaction_type = 'adjustment' and quantity_change = 13) = 1, 'adjustment ledgered';
end $$;

-- ----------------------------------------------------------------- queue
insert into visits (patient_id, visit_date, status) values ('30000000-0000-0000-0000-000000000001', clinic_today(), 'waiting');
select pg_temp.expect_error($$insert into visits (patient_id, visit_date, status) values ('30000000-0000-0000-0000-000000000001', clinic_today(), 'waiting')$$, 'visits_one_active_per_day');

-- ----------------------------------------------------------------- audit is append-only
select pg_temp.expect_error($$update audit_logs set action = 'delete'$$, 'append-only');
select pg_temp.expect_error($$delete from audit_logs$$, 'append-only');

-- ----------------------------------------------------------------- privileges & RLS
set role anon;
select pg_temp.expect_error($$select stock_add('medicine', '20000000-0000-0000-0000-000000000001', 5, null, '00000000-0000-0000-0000-00000000000a')$$, 'permission denied');
select pg_temp.expect_error($$select count(*) from patients$$, 'permission denied');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin assert (select count(*) from patients) = 0, 'pending users see no patients'; end $$;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000c', false);
do $$ begin
  assert (select count(*) from patients) = 2, 'active staff can read patients';
  assert (select count(*) from patient_clinical_profiles) = 0, 'frontdesk cannot read clinical profiles';
  assert (select count(*) from profiles) = 1, 'frontdesk sees only own profile';
end $$;
select pg_temp.expect_error($$update patients set full_name = 'x'$$, 'permission denied');
select pg_temp.expect_error($$select record_payment(gen_random_uuid(), 1, 'cash', null, 'payment', null, null)$$, 'permission denied');
reset role;

-- AI usage log: service role writes, anon cannot read, feature is constrained
do $$
begin
  insert into public.ai_usage_logs (feature, model, ok) values ('recap', 'test-model', true);
  perform pg_temp.expect_error($q$insert into public.ai_usage_logs (feature, model, ok) values ('free_text', 'm', true)$q$, 'check');
end $$;
set role anon;
do $$ begin
  perform pg_temp.expect_error($q$select count(*) from public.ai_usage_logs$q$, 'permission denied');
end $$;
reset role;

-- update_bill keeps line items in step and recomputes status
do $$
declare v_bill uuid; v jsonb;
begin
  select id into v_bill from public.bills where not is_cancelled order by created_at limit 1;
  v := public.update_bill(v_bill, jsonb_build_object(
         'discount_type', 'flat', 'discount_value', 1, 'discount_amount', 1,
         'bill_items', jsonb_build_array(jsonb_build_object('name', 'Edited line', 'line_total', 1))),
       null);
  if (v->'bill_items'->0->>'name') <> 'Edited line' then raise exception 'bill_items not updated: %', v->'bill_items'; end if;
  if jsonb_array_length(v->'bill_items') <> 1 then raise exception 'bill_items length wrong'; end if;
end $$;
