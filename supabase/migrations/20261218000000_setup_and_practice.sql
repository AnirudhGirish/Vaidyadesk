-- First-run setup and practice type.
--
-- * practice_type: 'general' (default), 'ayurveda' or 'dental'. Ayurveda adds
--   the prakriti / vikriti / nadi fields; dental adds a tooth chart. The data
--   columns exist either way, so a clinic can switch without losing data.
-- * setup_completed_at: set by the setup wizard. Until then the app sends
--   visitors to /setup instead of the sign-in page.
-- * Ownership is now explicit: only the owner_email (set by the setup wizard)
--   or an invited email gets access on first sign-in. The old "first person to
--   sign in becomes the doctor" rule is removed: on a public URL anyone could
--   have claimed the clinic.

alter table public.clinic_settings
  add column if not exists practice_type text not null default 'general',
  add column if not exists setup_completed_at timestamptz;

alter table public.clinic_settings drop constraint if exists clinic_settings_practice_type;
alter table public.clinic_settings
  add constraint clinic_settings_practice_type check (practice_type in ('general', 'ayurveda', 'dental'));

-- Installs already in use count as set up.
update public.clinic_settings
   set setup_completed_at = now()
 where setup_completed_at is null
   and exists (select 1 from public.profiles where is_active and role = 'doctor');

-- Keep the Ayurveda fields visible for clinics that already use them.
update public.clinic_settings
   set practice_type = 'ayurveda'
 where exists (
   select 1 from public.patient_clinical_profiles
    where coalesce(cardinality(prakriti), 0) > 0
       or coalesce(cardinality(vikriti), 0) > 0
       or nullif(trim(nadi_pariksha), '') is not null
 );

alter table public.catalogue_medicines alter column type set default 'general';

-- Dental tooth chart: { "<FDI tooth number>": { "status": "...", "note": "..." } }
alter table public.patient_clinical_profiles
  add column if not exists dental_chart jsonb not null default '{}'::jsonb;
alter table public.patient_clinical_profiles drop constraint if exists patient_clinical_profiles_dental_chart_object;
alter table public.patient_clinical_profiles
  add constraint patient_clinical_profiles_dental_chart_object check (jsonb_typeof(dental_chart) = 'object');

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
  end if;

  insert into public.profiles (id, email, full_name, role, avatar_url, is_active, approved_at)
  values (
    new.id, v_email,
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), new.raw_user_meta_data->>'name', split_part(v_email, '@', 1)),
    v_role, new.raw_user_meta_data->>'avatar_url', v_active,
    case when v_active then now() end
  )
  on conflict (id) do nothing;
  return new;
end $$;

-- The app reads this to tell which migrations a database still needs.
-- Every later migration must redefine it with its own version number.
create or replace function public.schema_version() returns text
language sql stable set search_path = public as $$ select '20261218000000'::text $$;
revoke all on function public.schema_version() from public;
grant execute on function public.schema_version() to anon, authenticated, service_role;
