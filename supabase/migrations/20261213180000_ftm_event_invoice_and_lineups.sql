-- Prezzi inseriti su FixTheMusic (Musician API, GET /invoices/): fattura dell'evento, null se non ancora creata.
alter table public.ftm_events add column if not exists invoice jsonb;

-- Gli eventi FixTheMusic non hanno preventivi: la loro formazione si salva in event_lineups
-- con group_id 'ftm-<event_ref>' (gli id dei preventivi non iniziano mai così).
-- Stessa regola di prima per i preventivi; per questi eventi basta vedere dei preventivi, come per ftm_events.
drop policy if exists "event_lineups_follow_quotes" on public.event_lineups;

create policy "event_lineups_follow_quotes" on public.event_lineups
  for all to authenticated
  using (
    exists (select 1 from public.quotes q where public.quote_group_id(q) = event_lineups.group_id)
    or (event_lineups.group_id like 'ftm-%' and exists (select 1 from public.quotes))
  )
  with check (
    exists (select 1 from public.quotes q where public.quote_group_id(q) = event_lineups.group_id)
    or (event_lineups.group_id like 'ftm-%' and exists (select 1 from public.quotes))
  );
