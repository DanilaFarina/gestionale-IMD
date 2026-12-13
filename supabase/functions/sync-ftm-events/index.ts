// Aggiorna la tabella ftm_events con gli eventi futuri prenotati su FixTheMusic (Musician API).
// Chiamata dal pulsante "Aggiorna" del Gestionale eventi; il token FixTheMusic resta qui come secret FTM_API_TOKEN.
// Può essere eseguita solo da un utente autenticato che vede già i preventivi (RLS di quotes).
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const API = 'https://www.fixthemusic.com/musician-api/v0';
const FTM_TOKEN = Deno.env.get('FTM_API_TOKEN') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// L'API risponde 429 se si fanno molte richieste ravvicinate: si riprova rispettando Retry-After
async function ftmGet(path: string) {
  for (let attempt = 1; attempt <= 6; attempt++) {
    const res = await fetch(`${API}${path}`, { headers: { 'X-API-Token': FTM_TOKEN } });
    if (res.status === 429) {
      await sleep((Number(res.headers.get('Retry-After')) || 2 * attempt) * 1000);
      continue;
    }
    if (!res.ok) throw new Error(`FixTheMusic ${res.status} su ${path}`);
    return res.json();
  }
  throw new Error('FixTheMusic: troppe richieste, riprova tra poco');
}

// Fatture dei tuoi eventi (qui ci sono i prezzi inseriti su FixTheMusic), una pagina da 100 alla volta
async function listInvoices() {
  const invoices: Record<string, unknown>[] = [];
  for (let page = 1; ; page++) {
    const batch = await ftmGet(`/invoices/?page_size=100&page=${page}`);
    invoices.push(...batch);
    if (batch.length < 100) return invoices;
    await sleep(300);
  }
}

const pickInvoice = (i: Record<string, unknown>) => ({
  currency: i.currency,
  amount: i.amount,
  booking_fee: i.booking_fee,
  band_fee: i.band_fee,
  band_net_fee: i.band_net_fee,
  band_paid_amount: i.band_paid_amount,
  deposit_amount: i.deposit_amount,
  deposit_percentage: i.deposit_percentage,
  remainder_payment_method: i.remainder_payment_method,
  status: i.status,
  due_date: i.due_date,
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!FTM_TOKEN) return json({ error: 'FTM_API_TOKEN non configurato' }, 500);

  const authorization = req.headers.get('Authorization') ?? '';
  const userClient = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: userData } = await userClient.auth.getUser();
  if (!userData.user) return json({ error: 'Unauthorized' }, 401);
  const { data: visibleQuote } = await userClient.from('quotes').select('id').limit(1);
  if (!visibleQuote?.length) return json({ error: 'Forbidden' }, 403);

  try {
    const list = await ftmGet('/events/?booked_only=true&scope=future&page_size=200&order_by=2');
    const invoices = new Map<string, ReturnType<typeof pickInvoice>>();
    for (const invoice of await listInvoices()) invoices.set(String(invoice.event_ref), pickInvoice(invoice));
    const rows = [];
    for (const { event_ref } of list) {
      const d = await ftmGet(`/events/${event_ref}/`);
      rows.push({
        event_ref: d.event_ref,
        status: d.status,
        enquiry_state: d.enquiry_state,
        enquiry_client_name: d.enquiry_client_name,
        enquiry_date: d.enquiry_date,
        enquiry_from: d.enquiry_from,
        enquiry_to: d.enquiry_to,
        enquiry_performance_length: d.enquiry_performance_length,
        enquiry_location: d.enquiry_location,
        enquiry_place_id: d.enquiry_place_id,
        enquiry_lat: d.enquiry_lat,
        enquiry_lng: d.enquiry_lng,
        enquiry_requirements: d.enquiry_requirements,
        enquiry_time_created: d.enquiry_time_created,
        band_confirmed_at: d.band_confirmed_at,
        invoice: invoices.get(d.event_ref) ?? null,
        imported_at: new Date().toISOString(),
      });
      await sleep(300);
    }

    const admin = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
    if (rows.length) {
      const { error } = await admin.from('ftm_events').upsert(rows, { onConflict: 'event_ref' });
      if (error) throw error;
    }

    // Gli eventi futuri non più prenotati (annullati) escono dalla tabella; quelli passati restano
    const today = new Date().toISOString().slice(0, 10);
    const keep = rows.map(row => row.event_ref);
    let removal = admin.from('ftm_events').delete().gte('enquiry_date', today);
    if (keep.length) removal = removal.not('event_ref', 'in', `(${keep.join(',')})`);
    const { error: removeError } = await removal;
    if (removeError) throw removeError;

    return json({ count: rows.length });
  } catch (err) {
    const message = err instanceof Error ? err.message : String((err as { message?: string })?.message ?? err);
    console.error('Aggiornamento eventi FixTheMusic fallito:', message);
    return json({ error: message }, 502);
  }
});
