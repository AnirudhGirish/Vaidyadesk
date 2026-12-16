-- AI usage log: one row per model call. Holds counts and timings only —
-- never prompt or response text — so it is safe to keep and to show.

create table if not exists public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  feature text not null check (feature in ('enhance', 'recap', 'rx_match', 'ask')),
  actor uuid references public.profiles(id) on delete set null,
  model text not null,
  input_chars integer not null default 0 check (input_chars >= 0),
  output_chars integer not null default 0 check (output_chars >= 0),
  prompt_tokens integer,
  output_tokens integer,
  latency_ms integer not null default 0,
  ok boolean not null,
  error_code text,
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_usage_actor_time on public.ai_usage_logs (actor, created_at desc);
create index if not exists idx_ai_usage_time on public.ai_usage_logs (created_at desc);

alter table public.ai_usage_logs enable row level security;

drop policy if exists doctor_read on public.ai_usage_logs;
create policy doctor_read on public.ai_usage_logs for select to authenticated using (public.is_doctor());

revoke all on public.ai_usage_logs from anon;
revoke insert, update, delete on public.ai_usage_logs from authenticated;
grant select on public.ai_usage_logs to authenticated;
grant all on public.ai_usage_logs to service_role;
