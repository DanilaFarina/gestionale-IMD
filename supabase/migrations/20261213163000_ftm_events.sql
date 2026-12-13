-- Eventi prenotati importati da FixTheMusic (Musician API, GET /events/{event_ref}/).
-- Tabella separata da quotes: serve solo come archivio di consultazione per il Gestionale eventi.
-- enquiry_secret dell'API non viene salvato di proposito. I dati dei clienti non vanno committati (repo pubblico).
create table if not exists public.ftm_events (
  event_ref                   text primary key,
  status                      integer,
  enquiry_state               text,
  enquiry_client_name         text,
  enquiry_date                date,
  enquiry_from                time,
  enquiry_to                  time,
  enquiry_performance_length  text,
  enquiry_location            text,
  enquiry_place_id            text,
  enquiry_lat                 double precision,
  enquiry_lng                 double precision,
  enquiry_requirements        text,
  enquiry_time_created        timestamptz,
  band_confirmed_at           timestamptz,
  imported_at                 timestamptz not null default now()
);

alter table public.ftm_events enable row level security;

-- Accesso solo a chi vede già dei preventivi: eredita la policy di quotes (con le email autorizzate,
-- che non sta nel repo) senza ripeterla qui.
create policy "ftm_events_follow_quotes" on public.ftm_events
  for all to authenticated
  using (exists (select 1 from public.quotes))
  with check (exists (select 1 from public.quotes));

grant select, insert, update, delete on public.ftm_events to authenticated;
