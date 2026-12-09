-- Formazione e compensi gestiti dal Gestionale eventi, separati dai preventivi:
-- salvarli non modifica né preventivi né contratti (né il calendario, che legge i preventivi).
create table if not exists public.event_lineups (
  group_id             text primary key,
  formazione_strumenti jsonb not null default '[]'::jsonb,
  updated_at           timestamptz not null default now()
);

alter table public.event_lineups enable row level security;

-- Accesso solo a chi vede già un preventivo dell'evento: eredita la policy di quotes
-- (con le email autorizzate, che non sta nel repo) senza ripeterla qui.
create policy "event_lineups_follow_quotes" on public.event_lineups
  for all to authenticated
  using (exists (select 1 from public.quotes q where public.quote_group_id(q) = event_lineups.group_id))
  with check (exists (select 1 from public.quotes q where public.quote_group_id(q) = event_lineups.group_id));

grant select, insert, update, delete on public.event_lineups to authenticated;
