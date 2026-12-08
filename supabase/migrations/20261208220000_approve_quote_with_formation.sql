-- Trasferimento della formazione e approvazione devono riuscire o fallire insieme.
create or replace function public.approve_quote_with_formation(p_id text, p_source_id text)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_group text;
  v_source jsonb;
  v_source_status text;
begin
  select public.quote_group_id(q) into v_group from public.quotes q where q.id = p_id;
  if v_group is null then
    raise exception 'Preventivo % non trovato', p_id;
  end if;

  perform 1 from public.quotes q
  where public.quote_group_id(q) = v_group
  order by q.id
  for update;

  select coalesce(q.form_data, '{}'::jsonb), q.status into v_source, v_source_status
  from public.quotes q
  where q.id = p_source_id and public.quote_group_id(q) = v_group and q.status <> 'Archiviato';
  if not found then
    raise exception 'Preventivo di origine % non disponibile per questo evento', p_source_id;
  end if;
  if v_source_status <> 'Approvato' and exists (
    select 1 from public.quotes q
    where public.quote_group_id(q) = v_group and q.status = 'Approvato'
  ) then
    raise exception 'Lo stato dell''evento è cambiato; aggiorna e riprova';
  end if;

  if p_id <> p_source_id then
    update public.quotes q
    set form_data = (coalesce(q.form_data, '{}'::jsonb) - 'formazione' - 'formazioneStrumenti')
      || (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb)
          from jsonb_each(v_source)
          where key in ('formazione', 'formazioneStrumenti'))
    where q.id = p_id;
  end if;

  perform public.approve_quote(p_id);
end;
$$;

grant execute on function public.approve_quote_with_formation(text, text) to authenticated;
