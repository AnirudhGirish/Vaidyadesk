-- ============================================================================
-- VaidyaDesk baseline schema
-- Captured read-only from the original production project on 2026-12-16.
-- This reproduces the schema exactly as it existed; fixes live in later migrations.
-- ============================================================================

-- ---------- Enums ----------
create type public.appointment_status as enum ('scheduled', 'confirmed', 'arrived', 'completed', 'cancelled', 'no_show');
create type public.audit_action as enum ('create', 'update', 'delete');
create type public.discount_type as enum ('flat', 'percentage', 'none');
create type public.duration_type as enum ('single', 'package');
create type public.gender as enum ('male', 'female', 'other');
create type public.medicine_type as enum ('ayurvedic', 'general');
create type public.patient_type as enum ('new', 'returning', 'followup');
create type public.payment_mode as enum ('cash', 'upi', 'card', 'netbanking', 'cheque');
create type public.payment_status as enum ('paid', 'partial', 'due', 'advance');
create type public.payment_type as enum ('payment', 'advance', 'refund');
create type public.treatment_status as enum ('active', 'completed', 'cancelled', 'paused');
create type public.user_role as enum ('doctor', 'frontdesk');
create type public.visit_status as enum ('waiting', 'with_doctor', 'completed', 'cancelled');
create type public.visit_type as enum ('walkin', 'appointment');

-- ---------- Sequences ----------
create sequence if not exists public.uhid_sequence start 1;

-- ---------- Tables ----------
create table public.appointments (
  id uuid default gen_random_uuid() not null,
  patient_id uuid not null,
  appointment_date date not null,
  appointment_time time not null,
  duration_minutes integer default 30 not null,
  status public.appointment_status default 'scheduled'::appointment_status not null,
  notes text,
  created_by uuid,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  constraint appointments_pkey PRIMARY KEY (id)
);

create table public.audit_logs (
  id uuid default gen_random_uuid() not null,
  table_name text not null,
  record_id uuid not null,
  action public.audit_action not null,
  changed_by uuid,
  changed_by_role text,
  old_values jsonb,
  new_values jsonb,
  ip_address text,
  created_at timestamptz default now() not null,
  constraint audit_logs_pkey PRIMARY KEY (id)
);

create table public.bill_number_sequences (
  financial_year text not null,
  last_number integer default 0 not null,
  constraint bill_number_sequences_pkey PRIMARY KEY (financial_year)
);

create table public.bills (
  id uuid default gen_random_uuid() not null,
  bill_number text default ''::text not null,
  patient_id uuid not null,
  visit_id uuid,
  bill_date date default CURRENT_DATE not null,
  bill_items jsonb[] default '{}'::jsonb[] not null,
  subtotal numeric default 0 not null,
  discount_type public.discount_type default 'none'::discount_type not null,
  discount_value numeric default 0 not null,
  discount_amount numeric default 0 not null,
  gst_breakdown jsonb,
  total_amount numeric default 0 not null,
  payment_status public.payment_status default 'due'::payment_status not null,
  notes text,
  created_by uuid,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  constraint bills_pkey PRIMARY KEY (id),
  constraint bills_bill_number_key UNIQUE (bill_number)
);

create table public.catalogue_medicines (
  id uuid default gen_random_uuid() not null,
  name text not null,
  type public.medicine_type default 'ayurvedic'::medicine_type not null,
  form text,
  unit text,
  price_per_unit numeric not null,
  gst_applicable boolean default false not null,
  gst_rate numeric default 18 not null,
  is_active boolean default true not null,
  created_by uuid,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  current_stock integer default 0 not null,
  low_stock_threshold integer default 10 not null,
  track_stock boolean default true not null,
  constraint catalogue_medicines_pkey PRIMARY KEY (id)
);

create table public.catalogue_services (
  id uuid default gen_random_uuid() not null,
  name text not null,
  description text,
  category text,
  duration_type public.duration_type default 'single'::duration_type not null,
  package_days integer,
  base_price numeric not null,
  gst_applicable boolean default false not null,
  gst_rate numeric default 18 not null,
  is_active boolean default true not null,
  created_by uuid,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  current_stock integer default 0 not null,
  low_stock_threshold integer default 5 not null,
  unit character varying default 'units'::character varying not null,
  track_stock boolean default false not null,
  constraint catalogue_services_pkey PRIMARY KEY (id)
);

create table public.clinic_settings (
  id uuid default gen_random_uuid() not null,
  clinic_name text default 'Dr Shetty''s AyurClinic'::text not null,
  address text,
  phone text,
  email text,
  gst_number text,
  logo_url text,
  default_gst_rate numeric default 18 not null,
  max_frontdesk_discount numeric default 10 not null,
  bill_prefix text default 'AYU'::text not null,
  financial_year_start_month integer default 4 not null,
  updated_at timestamptz default now() not null,
  updated_by uuid,
  doctor_qualification text default ''::text not null,
  doctor_registration text default ''::text not null,
  constraint clinic_settings_pkey PRIMARY KEY (id)
);

create table public.patient_clinical_profiles (
  id uuid default gen_random_uuid() not null,
  patient_id uuid not null,
  created_by uuid,
  prakriti text[] default '{}'::text[],
  vikriti text[] default '{}'::text[],
  dosha_analysis jsonb default '{}'::jsonb,
  nadi_pariksha text,
  chronic_diseases text[] default '{}'::text[],
  known_allergies text[] default '{}'::text[],
  lifestyle_notes text,
  diet_recommendations text,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  constraint patient_clinical_profiles_pkey PRIMARY KEY (id),
  constraint patient_clinical_profiles_patient_id_unique UNIQUE (patient_id)
);

create table public.patient_treatments (
  id uuid default gen_random_uuid() not null,
  patient_id uuid not null,
  visit_id uuid,
  service_id uuid not null,
  service_name text not null,
  package_days integer,
  sessions_total integer default 1 not null,
  sessions_consumed integer default 0 not null,
  start_date date default CURRENT_DATE not null,
  end_date date,
  status public.treatment_status default 'active'::treatment_status not null,
  notes text,
  created_by uuid,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  constraint patient_treatments_pkey PRIMARY KEY (id)
);

create table public.patients (
  id uuid default gen_random_uuid() not null,
  uhid text default ''::text not null,
  full_name text not null,
  date_of_birth date not null,
  gender public.gender not null,
  phone text not null,
  email text,
  address text,
  city text,
  patient_type public.patient_type default 'new'::patient_type not null,
  referred_by text,
  blood_group text,
  emergency_contact_name text,
  emergency_contact_phone text,
  is_active boolean default true not null,
  created_by uuid,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  constraint patients_pkey PRIMARY KEY (id),
  constraint patients_uhid_key UNIQUE (uhid)
);

create table public.payments (
  id uuid default gen_random_uuid() not null,
  bill_id uuid not null,
  patient_id uuid not null,
  payment_date date default CURRENT_DATE not null,
  amount numeric not null,
  payment_mode public.payment_mode default 'cash'::payment_mode not null,
  reference_number text,
  payment_type public.payment_type default 'payment'::payment_type not null,
  notes text,
  created_by uuid,
  created_at timestamptz default now() not null,
  constraint payments_pkey PRIMARY KEY (id)
);

create table public.profiles (
  id uuid not null,
  role public.user_role default 'frontdesk'::user_role not null,
  full_name text not null,
  email text not null,
  avatar_url text,
  signature_url text,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  constraint profiles_pkey PRIMARY KEY (id)
);

create table public.stock_transactions (
  id uuid default gen_random_uuid() not null,
  item_type text not null,
  item_id uuid not null,
  item_name text not null,
  transaction_type text not null,
  quantity_change integer not null,
  quantity_before integer not null,
  quantity_after integer not null,
  bill_id uuid,
  notes text,
  performed_by uuid not null,
  created_at timestamptz default now() not null,
  constraint stock_transactions_item_type_check CHECK ((item_type = ANY (ARRAY['medicine'::text, 'service'::text]))),
  constraint stock_transactions_transaction_type_check CHECK ((transaction_type = ANY (ARRAY['stock_in'::text, 'bill_deduct'::text, 'bill_refund'::text, 'adjustment'::text]))),
  constraint stock_transactions_pkey PRIMARY KEY (id)
);

create table public.treatment_sessions (
  id uuid default gen_random_uuid() not null,
  patient_treatment_id uuid not null,
  patient_id uuid not null,
  session_number integer not null,
  session_date date default CURRENT_DATE not null,
  session_time time,
  marked_by uuid,
  notes text,
  created_at timestamptz default now() not null,
  constraint treatment_sessions_pkey PRIMARY KEY (id)
);

create table public.visit_prescriptions (
  id uuid default gen_random_uuid() not null,
  visit_id uuid not null,
  patient_id uuid not null,
  medicines jsonb default '[]'::jsonb,
  treatment_notes text,
  diet_advice text,
  lifestyle_advice text,
  follow_up_notes text,
  created_by uuid,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  constraint visit_prescriptions_pkey PRIMARY KEY (id),
  constraint visit_prescriptions_visit_id_key UNIQUE (visit_id)
);

create table public.visits (
  id uuid default gen_random_uuid() not null,
  patient_id uuid not null,
  visit_date date default CURRENT_DATE not null,
  visit_time time,
  visit_type public.visit_type default 'walkin'::visit_type not null,
  chief_complaint text,
  current_symptoms text,
  doctor_notes text,
  internal_notes text,
  status public.visit_status default 'waiting'::visit_status not null,
  created_by uuid,
  created_at timestamptz default now() not null,
  updated_at timestamptz default now() not null,
  constraint visits_pkey PRIMARY KEY (id)
);

-- ---------- Foreign keys ----------
alter table public.appointments add constraint appointments_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id);
alter table public.appointments add constraint appointments_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.patients(id) ON DELETE CASCADE;
alter table public.audit_logs add constraint audit_logs_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES public.profiles(id);
alter table public.bills add constraint bills_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id);
alter table public.bills add constraint bills_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.patients(id) ON DELETE RESTRICT;
alter table public.bills add constraint bills_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES public.visits(id) ON DELETE SET NULL;
alter table public.catalogue_medicines add constraint catalogue_medicines_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id);
alter table public.catalogue_services add constraint catalogue_services_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id);
alter table public.clinic_settings add constraint clinic_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.profiles(id);
alter table public.patient_clinical_profiles add constraint patient_clinical_profiles_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE SET NULL;
alter table public.patient_clinical_profiles add constraint patient_clinical_profiles_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.patients(id) ON DELETE CASCADE;
alter table public.patient_treatments add constraint patient_treatments_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id);
alter table public.patient_treatments add constraint patient_treatments_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.patients(id) ON DELETE CASCADE;
alter table public.patient_treatments add constraint patient_treatments_service_id_fkey FOREIGN KEY (service_id) REFERENCES public.catalogue_services(id);
alter table public.patient_treatments add constraint patient_treatments_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES public.visits(id) ON DELETE SET NULL;
alter table public.patients add constraint patients_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id);
alter table public.payments add constraint payments_bill_id_fkey FOREIGN KEY (bill_id) REFERENCES public.bills(id) ON DELETE RESTRICT;
alter table public.payments add constraint payments_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id);
alter table public.payments add constraint payments_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.patients(id) ON DELETE RESTRICT;
alter table public.profiles add constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public.stock_transactions add constraint stock_transactions_bill_id_fkey FOREIGN KEY (bill_id) REFERENCES public.bills(id) ON DELETE SET NULL;
alter table public.stock_transactions add constraint stock_transactions_performed_by_fkey FOREIGN KEY (performed_by) REFERENCES public.profiles(id);
alter table public.treatment_sessions add constraint treatment_sessions_marked_by_fkey FOREIGN KEY (marked_by) REFERENCES public.profiles(id);
alter table public.treatment_sessions add constraint treatment_sessions_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.patients(id) ON DELETE CASCADE;
alter table public.treatment_sessions add constraint treatment_sessions_patient_treatment_id_fkey FOREIGN KEY (patient_treatment_id) REFERENCES public.patient_treatments(id) ON DELETE CASCADE;
alter table public.visit_prescriptions add constraint visit_prescriptions_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id);
alter table public.visit_prescriptions add constraint visit_prescriptions_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.patients(id) ON DELETE CASCADE;
alter table public.visit_prescriptions add constraint visit_prescriptions_visit_id_fkey FOREIGN KEY (visit_id) REFERENCES public.visits(id) ON DELETE CASCADE;
alter table public.visits add constraint visits_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(id);
alter table public.visits add constraint visits_patient_id_fkey FOREIGN KEY (patient_id) REFERENCES public.patients(id) ON DELETE CASCADE;

-- ---------- Indexes ----------
CREATE INDEX idx_appointments_date ON public.appointments USING btree (appointment_date);
CREATE INDEX idx_appointments_date_time ON public.appointments USING btree (appointment_date, appointment_time);
CREATE INDEX idx_appointments_patient_id ON public.appointments USING btree (patient_id);
CREATE INDEX idx_appointments_status ON public.appointments USING btree (status);
CREATE INDEX idx_audit_logs_action ON public.audit_logs USING btree (action);
CREATE INDEX idx_audit_logs_changed_by ON public.audit_logs USING btree (changed_by);
CREATE INDEX idx_audit_logs_created_at ON public.audit_logs USING btree (created_at DESC);
CREATE INDEX idx_audit_logs_record_id ON public.audit_logs USING btree (record_id);
CREATE INDEX idx_audit_logs_table_name ON public.audit_logs USING btree (table_name);
CREATE INDEX idx_bills_bill_number ON public.bills USING btree (bill_number);
CREATE INDEX idx_bills_created_at ON public.bills USING btree (created_at DESC);
CREATE INDEX idx_bills_date ON public.bills USING btree (bill_date DESC);
CREATE INDEX idx_bills_patient_id ON public.bills USING btree (patient_id);
CREATE INDEX idx_bills_payment_status ON public.bills USING btree (payment_status);
CREATE INDEX idx_catalogue_medicines_is_active ON public.catalogue_medicines USING btree (is_active);
CREATE INDEX idx_catalogue_medicines_name ON public.catalogue_medicines USING gin (to_tsvector('simple'::regconfig, name));
CREATE INDEX idx_catalogue_medicines_type ON public.catalogue_medicines USING btree (type);
CREATE INDEX idx_catalogue_services_category ON public.catalogue_services USING btree (category);
CREATE INDEX idx_catalogue_services_duration_type ON public.catalogue_services USING btree (duration_type);
CREATE INDEX idx_catalogue_services_is_active ON public.catalogue_services USING btree (is_active);
CREATE INDEX idx_catalogue_services_name ON public.catalogue_services USING gin (to_tsvector('simple'::regconfig, name));
CREATE INDEX idx_patient_treatments_patient_id ON public.patient_treatments USING btree (patient_id);
CREATE INDEX idx_patient_treatments_service_id ON public.patient_treatments USING btree (service_id);
CREATE INDEX idx_patient_treatments_start_date ON public.patient_treatments USING btree (start_date DESC);
CREATE INDEX idx_patient_treatments_status ON public.patient_treatments USING btree (status);
CREATE INDEX idx_patients_created_at ON public.patients USING btree (created_at DESC);
CREATE INDEX idx_patients_is_active ON public.patients USING btree (is_active);
CREATE INDEX idx_patients_name ON public.patients USING gin (to_tsvector('simple'::regconfig, full_name));
CREATE INDEX idx_patients_phone ON public.patients USING btree (phone);
CREATE INDEX idx_patients_uhid ON public.patients USING btree (uhid);
CREATE INDEX idx_payments_bill_id ON public.payments USING btree (bill_id);
CREATE INDEX idx_payments_date ON public.payments USING btree (payment_date DESC);
CREATE INDEX idx_payments_mode ON public.payments USING btree (payment_mode);
CREATE INDEX idx_payments_patient_id ON public.payments USING btree (patient_id);
CREATE INDEX idx_payments_type ON public.payments USING btree (payment_type);
CREATE INDEX idx_profiles_role ON public.profiles USING btree (role);
CREATE INDEX idx_stock_transactions_bill ON public.stock_transactions USING btree (bill_id);
CREATE INDEX idx_stock_transactions_date ON public.stock_transactions USING btree (created_at DESC);
CREATE INDEX idx_stock_transactions_item ON public.stock_transactions USING btree (item_type, item_id);
CREATE INDEX idx_stock_transactions_performed_by ON public.stock_transactions USING btree (performed_by);
CREATE INDEX idx_treatment_sessions_date ON public.treatment_sessions USING btree (session_date DESC);
CREATE INDEX idx_treatment_sessions_patient_id ON public.treatment_sessions USING btree (patient_id);
CREATE INDEX idx_treatment_sessions_patient_treatment_id ON public.treatment_sessions USING btree (patient_treatment_id);
CREATE UNIQUE INDEX idx_treatment_sessions_unique ON public.treatment_sessions USING btree (patient_treatment_id, session_number);
CREATE INDEX idx_visit_prescriptions_patient_id ON public.visit_prescriptions USING btree (patient_id);
CREATE INDEX idx_visit_prescriptions_visit_id ON public.visit_prescriptions USING btree (visit_id);
CREATE INDEX idx_visits_date ON public.visits USING btree (visit_date DESC);
CREATE INDEX idx_visits_date_status ON public.visits USING btree (visit_date, status);
CREATE INDEX idx_visits_patient_id ON public.visits USING btree (patient_id);
CREATE INDEX idx_visits_status ON public.visits USING btree (status);

-- ---------- Functions ----------
CREATE OR REPLACE FUNCTION public.add_stock(p_item_type text, p_item_id uuid, p_quantity integer, p_notes text, p_performed_by uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_current_stock INTEGER;
  v_item_name TEXT;
  v_track_stock BOOLEAN;
  v_new_stock INTEGER;
BEGIN
  IF p_item_type = 'medicine' THEN
    SELECT current_stock, name, track_stock
      INTO v_current_stock, v_item_name, v_track_stock
      FROM catalogue_medicines WHERE id = p_item_id FOR UPDATE;
  ELSIF p_item_type = 'service' THEN
    SELECT current_stock, name, track_stock
      INTO v_current_stock, v_item_name, v_track_stock
      FROM catalogue_services WHERE id = p_item_id FOR UPDATE;
  ELSE
    RETURN jsonb_build_object('success', false, 'error', 'Invalid item type');
  END IF;

  IF NOT v_track_stock THEN
    RETURN jsonb_build_object('success', false, 'error', 'Stock tracking not enabled for this item');
  END IF;

  v_new_stock := v_current_stock + p_quantity;

  IF p_item_type = 'medicine' THEN
    UPDATE catalogue_medicines SET current_stock = v_new_stock WHERE id = p_item_id;
  ELSE
    UPDATE catalogue_services SET current_stock = v_new_stock WHERE id = p_item_id;
  END IF;

  INSERT INTO stock_transactions (
    item_type, item_id, item_name,
    transaction_type, quantity_change,
    quantity_before, quantity_after,
    notes, performed_by
  ) VALUES (
    p_item_type, p_item_id, v_item_name,
    'stock_in', p_quantity,
    v_current_stock, v_new_stock,
    p_notes, p_performed_by
  );

  RETURN jsonb_build_object(
    'success', true,
    'new_stock', v_new_stock,
    'item_name', v_item_name
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.audit_log_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  old_values JSONB;
  new_values JSONB;
  changed_by_id UUID;
  changed_by_role_value TEXT;
  mapped_action audit_action;
BEGIN
  -- Get the current user ID
  changed_by_id := auth.uid();

  -- Get the user's role
  SELECT role INTO changed_by_role_value
  FROM public.profiles
  WHERE id = changed_by_id;

  -- Determine old and new values based on action
  IF TG_OP = 'DELETE' THEN
    old_values := to_jsonb(OLD);
    new_values := NULL;
    mapped_action := 'delete'::audit_action;
  ELSIF TG_OP = 'UPDATE' THEN
    old_values := to_jsonb(OLD);
    new_values := to_jsonb(NEW);
    mapped_action := 'update'::audit_action;
  ELSIF TG_OP = 'INSERT' THEN
    old_values := NULL;
    new_values := to_jsonb(NEW);
    mapped_action := 'create'::audit_action;
  END IF;

  -- Insert audit log entry
  INSERT INTO public.audit_logs (
    table_name,
    record_id,
    action,
    changed_by,
    changed_by_role,
    old_values,
    new_values
  ) VALUES (
    TG_TABLE_NAME,
    COALESCE(NEW.id, OLD.id),
    mapped_action,
    changed_by_id,
    changed_by_role_value,
    old_values,
    new_values
  );

  -- Return appropriate value
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  ELSE
    RETURN NEW;
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION public.deduct_stock(p_item_type text, p_item_id uuid, p_quantity integer, p_bill_id uuid, p_performed_by uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_current_stock INTEGER;
  v_item_name TEXT;
  v_track_stock BOOLEAN;
  v_new_stock INTEGER;
BEGIN
  IF p_item_type = 'medicine' THEN
    SELECT current_stock, name, track_stock
      INTO v_current_stock, v_item_name, v_track_stock
      FROM catalogue_medicines WHERE id = p_item_id FOR UPDATE;
  ELSIF p_item_type = 'service' THEN
    SELECT current_stock, name, track_stock
      INTO v_current_stock, v_item_name, v_track_stock
      FROM catalogue_services WHERE id = p_item_id FOR UPDATE;
  ELSE
    RETURN jsonb_build_object('success', false, 'error', 'Invalid item type');
  END IF;

  IF NOT v_track_stock THEN
    RETURN jsonb_build_object('success', true, 'skipped', true);
  END IF;

  IF v_current_stock < p_quantity THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Insufficient stock',
      'available', v_current_stock,
      'requested', p_quantity
    );
  END IF;

  v_new_stock := v_current_stock - p_quantity;

  IF p_item_type = 'medicine' THEN
    UPDATE catalogue_medicines SET current_stock = v_new_stock WHERE id = p_item_id;
  ELSE
    UPDATE catalogue_services SET current_stock = v_new_stock WHERE id = p_item_id;
  END IF;

  INSERT INTO stock_transactions (
    item_type, item_id, item_name,
    transaction_type, quantity_change,
    quantity_before, quantity_after,
    bill_id, performed_by
  ) VALUES (
    p_item_type, p_item_id, v_item_name,
    'bill_deduct', -p_quantity,
    v_current_stock, v_new_stock,
    p_bill_id, p_performed_by
  );

  RETURN jsonb_build_object(
    'success', true,
    'new_stock', v_new_stock,
    'item_name', v_item_name
  );
END;
$function$;

CREATE OR REPLACE FUNCTION public.generate_bill_number()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  fy_start INTEGER;
  fy_end INTEGER;
  current_month INTEGER;
  current_year INTEGER;
  fy_string TEXT;
  current_sequence INTEGER;
  new_bill_number TEXT;
  bill_prefix_value TEXT;
BEGIN
  current_month := EXTRACT(MONTH FROM CURRENT_DATE);
  current_year := EXTRACT(YEAR FROM CURRENT_DATE);
  
  -- Get bill prefix from settings
  SELECT bill_prefix INTO bill_prefix_value FROM public.clinic_settings LIMIT 1;
  
  -- Calculate financial year
  IF current_month < 4 THEN
    -- Jan-Mar: FY is previous year to current year
    fy_start := current_year - 1;
    fy_end := current_year;
  ELSE
    -- Apr-Dec: FY is current year to next year
    fy_start := current_year;
    fy_end := current_year + 1;
  END IF;
  
  fy_string := fy_start::TEXT || '-' || LPAD((fy_end % 100)::TEXT, 2, '0');
  
  -- Get the next sequence number for this FY
  SELECT COALESCE(MAX(
    CAST(SUBSTRING(bill_number FROM LENGTH(bill_prefix_value) + LENGTH(fy_string) + 4 FOR 4) AS INTEGER)
  ), 0) + 1
  INTO current_sequence
  FROM public.bills
  WHERE bill_number LIKE bill_prefix_value || '/' || fy_string || '/%';
  
  -- Format the new bill number
  new_bill_number := bill_prefix_value || '/' || fy_string || '/' || LPAD(current_sequence::TEXT, 4, '0');
  
  RETURN new_bill_number;
END;
$function$;

CREATE OR REPLACE FUNCTION public.generate_next_bill_number(p_prefix text, p_financial_year text)
 RETURNS text
 LANGUAGE plpgsql
AS $function$
DECLARE
  next_num INT;
BEGIN
  INSERT INTO bill_number_sequences (financial_year, last_number)
  VALUES (p_financial_year, 0)
  ON CONFLICT (financial_year) DO NOTHING;

  UPDATE bill_number_sequences
  SET last_number = last_number + 1
  WHERE financial_year = p_financial_year
  RETURNING last_number INTO next_num;

  RETURN p_prefix || '/' || p_financial_year || '/' || LPAD(next_num::TEXT, 4, '0');
END;
$function$;

CREATE OR REPLACE FUNCTION public.generate_next_uhid()
 RETURNS text
 LANGUAGE plpgsql
AS $function$
DECLARE
  next_val BIGINT;
  current_year TEXT;
BEGIN
  SELECT nextval('uhid_sequence') INTO next_val;
  current_year := EXTRACT(YEAR FROM NOW())::TEXT;
  RETURN 'AYU-' || current_year || '-' || LPAD(next_val::TEXT, 5, '0');
END;
$function$;

CREATE OR REPLACE FUNCTION public.generate_uhid()
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  current_year INTEGER;
  current_sequence INTEGER;
  new_uhid TEXT;
BEGIN
  current_year := EXTRACT(YEAR FROM CURRENT_DATE);
  
  -- Get the next sequence number for this year
  SELECT COALESCE(MAX(
    CAST(SUBSTRING(uhid FROM 10 FOR 5) AS INTEGER)
  ), 0) + 1
  INTO current_sequence
  FROM public.patients
  WHERE uhid LIKE 'AYU-' || current_year || '-%';
  
  -- Format the new UHID
  new_uhid := 'AYU-' || current_year || '-' || LPAD(current_sequence::TEXT, 5, '0');
  
  RETURN new_uhid;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_patient_outstanding(p_patient_id uuid)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  total_billed NUMERIC;
  total_paid NUMERIC;
  outstanding NUMERIC;
BEGIN
  -- Calculate total billed amount for bills with due or partial status
  SELECT COALESCE(SUM(total_amount), 0)
  INTO total_billed
  FROM public.bills
  WHERE patient_id = p_patient_id
  AND payment_status IN ('due', 'partial');
  
  -- Calculate total paid amount
  SELECT COALESCE(SUM(amount), 0)
  INTO total_paid
  FROM public.payments
  WHERE patient_id = p_patient_id
  AND payment_type = 'payment';
  
  outstanding := total_billed - total_paid;
  
  RETURN GREATEST(outstanding, 0);
END;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_bill()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.bill_number = '' OR NEW.bill_number IS NULL THEN
    NEW.bill_number := public.generate_bill_number();
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_patient()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  IF NEW.uhid = '' OR NEW.uhid IS NULL THEN
    NEW.uhid := public.generate_uhid();
  END IF;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    'frontdesk',  -- default role; doctor can change this in the users/settings admin later
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;  -- Don't overwrite existing profiles
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.handle_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.refund_stock(p_item_type text, p_item_id uuid, p_quantity integer, p_bill_id uuid, p_performed_by uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_current_stock INTEGER;
  v_item_name TEXT;
  v_track_stock BOOLEAN;
  v_new_stock INTEGER;
BEGIN
  IF p_item_type = 'medicine' THEN
    SELECT current_stock, name, track_stock
      INTO v_current_stock, v_item_name, v_track_stock
      FROM catalogue_medicines WHERE id = p_item_id FOR UPDATE;
  ELSIF p_item_type = 'service' THEN
    SELECT current_stock, name, track_stock
      INTO v_current_stock, v_item_name, v_track_stock
      FROM catalogue_services WHERE id = p_item_id FOR UPDATE;
  ELSE
    RETURN jsonb_build_object('success', false, 'error', 'Invalid item type');
  END IF;

  IF NOT v_track_stock THEN
    RETURN jsonb_build_object('success', true, 'skipped', true);
  END IF;

  v_new_stock := v_current_stock + p_quantity;

  IF p_item_type = 'medicine' THEN
    UPDATE catalogue_medicines SET current_stock = v_new_stock WHERE id = p_item_id;
  ELSE
    UPDATE catalogue_services SET current_stock = v_new_stock WHERE id = p_item_id;
  END IF;

  INSERT INTO stock_transactions (
    item_type, item_id, item_name,
    transaction_type, quantity_change,
    quantity_before, quantity_after,
    bill_id, performed_by
  ) VALUES (
    p_item_type, p_item_id, v_item_name,
    'bill_refund', p_quantity,
    v_current_stock, v_new_stock,
    p_bill_id, p_performed_by
  );

  RETURN jsonb_build_object('success', true, 'new_stock', v_new_stock);
END;
$function$;

CREATE OR REPLACE FUNCTION public.set_clinical_profile_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$function$;

-- ---------- Triggers ----------
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
CREATE TRIGGER on_appointments_updated BEFORE UPDATE ON public.appointments FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
CREATE TRIGGER audit_bills_insert AFTER INSERT ON public.bills FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();
CREATE TRIGGER audit_bills_update AFTER UPDATE ON public.bills FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();
CREATE TRIGGER on_bill_insert BEFORE INSERT ON public.bills FOR EACH ROW EXECUTE FUNCTION handle_new_bill();
CREATE TRIGGER on_bills_updated BEFORE UPDATE ON public.bills FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
CREATE TRIGGER on_catalogue_medicines_updated BEFORE UPDATE ON public.catalogue_medicines FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
CREATE TRIGGER on_catalogue_services_updated BEFORE UPDATE ON public.catalogue_services FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
CREATE TRIGGER on_clinic_settings_updated BEFORE UPDATE ON public.clinic_settings FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
CREATE TRIGGER trg_clinical_profile_updated_at BEFORE UPDATE ON public.patient_clinical_profiles FOR EACH ROW EXECUTE FUNCTION set_clinical_profile_updated_at();
CREATE TRIGGER audit_patient_treatments_insert AFTER INSERT ON public.patient_treatments FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();
CREATE TRIGGER audit_patient_treatments_update AFTER UPDATE ON public.patient_treatments FOR EACH ROW WHEN (((old.status IS DISTINCT FROM new.status) OR (old.sessions_consumed IS DISTINCT FROM new.sessions_consumed))) EXECUTE FUNCTION audit_log_trigger();
CREATE TRIGGER on_patient_treatments_updated BEFORE UPDATE ON public.patient_treatments FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
CREATE TRIGGER on_patient_insert BEFORE INSERT ON public.patients FOR EACH ROW EXECUTE FUNCTION handle_new_patient();
CREATE TRIGGER on_patients_updated BEFORE UPDATE ON public.patients FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
CREATE TRIGGER audit_payments_insert AFTER INSERT ON public.payments FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();
CREATE TRIGGER on_profiles_updated BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
CREATE TRIGGER audit_stock_transactions_insert AFTER INSERT ON public.stock_transactions FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();
CREATE TRIGGER audit_stock_transactions_update AFTER UPDATE ON public.stock_transactions FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();
CREATE TRIGGER audit_visit_prescriptions_insert AFTER INSERT ON public.visit_prescriptions FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();
CREATE TRIGGER audit_visit_prescriptions_update AFTER UPDATE ON public.visit_prescriptions FOR EACH ROW EXECUTE FUNCTION audit_log_trigger();
CREATE TRIGGER on_visit_prescriptions_updated BEFORE UPDATE ON public.visit_prescriptions FOR EACH ROW EXECUTE FUNCTION handle_updated_at();
CREATE TRIGGER on_visits_updated BEFORE UPDATE ON public.visits FOR EACH ROW EXECUTE FUNCTION handle_updated_at();

-- ---------- Row level security ----------
alter table public.profiles enable row level security;
alter table public.patients enable row level security;
alter table public.patient_treatments enable row level security;
alter table public.audit_logs enable row level security;
alter table public.treatment_sessions enable row level security;
alter table public.bill_number_sequences enable row level security;
alter table public.clinic_settings enable row level security;
alter table public.visits enable row level security;
alter table public.bills enable row level security;
alter table public.payments enable row level security;
alter table public.visit_prescriptions enable row level security;
alter table public.appointments enable row level security;
alter table public.catalogue_services enable row level security;
alter table public.patient_clinical_profiles enable row level security;
alter table public.catalogue_medicines enable row level security;
alter table public.stock_transactions enable row level security;

create policy "All staff can create appointments" on public.appointments as permissive for insert to public
  with check (((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))) AND (created_by = auth.uid())));
create policy "All staff can update appointments" on public.appointments as permissive for update to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))))
  with check ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))));
create policy "All staff can view appointments" on public.appointments as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))));
create policy "Doctors can view audit logs" on public.audit_logs as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))));
create policy "No public access to bill_number_sequences" on public.bill_number_sequences as permissive for all to public
  using (false)
  with check (false);
create policy "All staff can create bills" on public.bills as permissive for insert to public
  with check (((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))) AND (created_by = auth.uid())));
create policy "All staff can view bills" on public.bills as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))));
create policy "Doctors can update bills" on public.bills as permissive for update to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))))
  with check ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))));
create policy "All staff can view medicines" on public.catalogue_medicines as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))));
create policy "Doctors can create medicines" on public.catalogue_medicines as permissive for insert to public
  with check (((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))) AND (created_by = auth.uid())));
create policy "Doctors can update medicines" on public.catalogue_medicines as permissive for update to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))))
  with check ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))));
create policy "All staff can view services" on public.catalogue_services as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))));
create policy "Doctors can create services" on public.catalogue_services as permissive for insert to public
  with check (((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))) AND (created_by = auth.uid())));
create policy "Doctors can update services" on public.catalogue_services as permissive for update to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))))
  with check ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))));
create policy "All staff can view settings" on public.clinic_settings as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))));
create policy "Doctors can insert settings" on public.clinic_settings as permissive for insert to public
  with check ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))));
create policy "Doctors can update settings" on public.clinic_settings as permissive for update to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))))
  with check ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))));
create policy "Doctors can read clinical profiles" on public.patient_clinical_profiles as permissive for select to authenticated
  using ((EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = 'doctor'::user_role)))));
create policy "Doctors can update clinical profiles" on public.patient_clinical_profiles as permissive for update to authenticated
  using ((EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = 'doctor'::user_role)))));
create policy "Doctors can upsert clinical profiles" on public.patient_clinical_profiles as permissive for insert to authenticated
  with check ((EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = 'doctor'::user_role)))));
create policy "All staff can create treatments" on public.patient_treatments as permissive for insert to public
  with check (((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))) AND (created_by = auth.uid())));
create policy "All staff can update treatments" on public.patient_treatments as permissive for update to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))))
  with check ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))));
create policy "All staff can view treatments" on public.patient_treatments as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))));
create policy "All staff can create patients" on public.patients as permissive for insert to public
  with check (((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))) AND (created_by = auth.uid())));
create policy "All staff can update patients" on public.patients as permissive for update to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))))
  with check ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))));
create policy "All staff can view patients" on public.patients as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))));
create policy "All staff can create payments" on public.payments as permissive for insert to public
  with check (((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))) AND (created_by = auth.uid())));
create policy "All staff can view payments" on public.payments as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))));
create policy "Doctors can update any profile" on public.profiles as permissive for update to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))))
  with check ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))));
create policy "Doctors can view all profiles" on public.profiles as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))));
create policy "Users can insert own profile" on public.profiles as permissive for insert to public
  with check ((auth.uid() = id));
create policy "Users can update own profile" on public.profiles as permissive for update to public
  using ((auth.uid() = id))
  with check (((auth.uid() = id) AND (role = ( SELECT profiles_1.role
   FROM profiles profiles_1
  WHERE (profiles_1.id = auth.uid())))));
create policy "Users can view own profile" on public.profiles as permissive for select to public
  using ((auth.uid() = id));
create policy "doctor_update_stock_transactions" on public.stock_transactions as permissive for update to public
  using ((EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = 'doctor'::user_role)))));
create policy "staff_insert_stock_transactions" on public.stock_transactions as permissive for insert to public
  with check ((EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = ANY (ARRAY['doctor'::user_role, 'frontdesk'::user_role]))))));
create policy "staff_read_stock_transactions" on public.stock_transactions as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = ANY (ARRAY['doctor'::user_role, 'frontdesk'::user_role]))))));
create policy "All staff can create sessions" on public.treatment_sessions as permissive for insert to public
  with check (((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))) AND (marked_by = auth.uid())));
create policy "All staff can view sessions" on public.treatment_sessions as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))));
create policy "Doctors can create prescriptions" on public.visit_prescriptions as permissive for insert to public
  with check (((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))) AND (created_by = auth.uid())));
create policy "Doctors can update prescriptions" on public.visit_prescriptions as permissive for update to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))))
  with check ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))));
create policy "Doctors can view prescriptions" on public.visit_prescriptions as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND (p.role = 'doctor'::user_role)))));
create policy "All staff can create visits" on public.visits as permissive for insert to public
  with check (((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))) AND (created_by = auth.uid())));
create policy "All staff can update visits" on public.visits as permissive for update to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))))
  with check ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))));
create policy "All staff can view visits" on public.visits as permissive for select to public
  using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE (p.id = auth.uid()))));

-- ---------- Storage ----------
insert into storage.buckets (id, name, public) values ('signatures', 'signatures', false) on conflict (id) do nothing;
