import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getEventDeposit, getEventOverview, getEventPrices, getEventSummary, getFtmEventPrices, getFtmEventSummary, getFtmGroupId } from './eventSummary.js';

test('il riepilogo evento non espone i compensi dei musicisti', () => {
  const summary = getEventSummary({
    status: 'Approvato',
    client: 'Rossi',
    date: '2027-05-01',
    formData: {
      nomeFrontman: 'Joe Valentino',
      formazioneStrumenti: [
        { strumento: 'Sax tenore', musicisti: ['Anna', ' '], compensi: ['250', '100'] },
      ],
    },
  });
  assert.deepEqual(summary, {
    date: '01/05/2027',
    client: 'Rossi',
    location: 'Da definire',
    confirmed: true,
    frontman: 'Joe Valentino',
    type: 'Da definire',
    moments: [],
    program: [{ title: '', musicians: [{ name: 'Anna', roles: ['Sax tenore'] }, { name: 'Da definire', roles: ['Sax tenore'] }] }],
  });
  assert.ok(!JSON.stringify(summary).includes('250'));
});

test('il riepilogo mostra tipo abbreviato e momenti dell\'evento', () => {
  const summary = getEventSummary({
    type: 'Compleanno',
    formData: {
      momenti: [
        { titolo: 'Cena', inizio: '20:00', fine: '22:00' },
        { titolo: '', inizio: '', fine: '' },
        { titolo: 'Dj set', inizio: '23:00', fine: '' },
      ],
    },
  });
  assert.equal(summary.type, 'COMPL');
  assert.deepEqual(summary.moments, ['Cena (20:00–22:00)', 'Dj set (23:00)']);
  assert.equal(getEventSummary({ type: 'Matrimonio' }).type, 'MAT');
  assert.equal(getEventSummary({ type: 'Aziendale' }).type, 'AZI');
  assert.equal(getEventSummary({ type: 'Concerto' }).type, 'CON');
});

test('il riepilogo della scheda evento raccoglie prezzo, commissioni, orari, spese e distanza', () => {
  const overview = getEventOverview({
    total: 2000,
    prezzoLordo: 3300,
    formData: {
      momenti: [{ titolo: 'Cena', inizio: '20:00', fine: '22:00' }, { titolo: 'Festa', inizio: '22:30', fine: '01:00' }],
      montaggio: { attivo: true, inizio: '18:00', fine: '19:30' },
      numMusicisti: 4,
      cachetMusicista: 300,
      usaCommWP: true,
      percCommWP: 10,
      usaPernottamento: true,
      numNotti: 1,
      prezzoPerNotte: 80,
      usaTrasferta: true,
      distanzaKm: 100,
      andataRitorno: true,
      numMacchine: 2,
    },
  });
  assert.deepEqual(overview.prices, { final: 2000, gross: 3300, net: 2150, contract: null });
  assert.deepEqual(overview.breakdown.services, [{ label: 'Cachet musicisti (4)', amount: 1200 }]);
  assert.equal(overview.breakdown.servicesTotal, 1200);
  assert.deepEqual(overview.breakdown.expenses.map(({ label }) => label), ['Pernottamento']);
  assert.deepEqual(overview.commissions.map(({ label, percent }) => [label, percent]), [['Wedding planner', 10]]);
  assert.deepEqual(overview.otherCosts.map(({ label }) => label), ['Wedding planner', 'Pernottamento']);
  assert.ok(overview.commissions[0].amount > 0);
  assert.deepEqual(overview.times, { setup: '18:00–19:30', event: '20:00 – 01:00' });
  assert.deepEqual(overview.expenses.accommodation, { nights: 1, pricePerNight: 80, people: 4, total: 320 });
  assert.equal(overview.expenses.cars, 2);
  assert.deepEqual(overview.distance, { km: 100, roundTrip: true });
});

test('senza trasferta, pernottamento e commissioni il riepilogo non riporta spese né distanza', () => {
  const overview = getEventOverview({ total: 1500, formData: { usaTrasferta: false, distanzaKm: 80 } });
  assert.deepEqual(overview.prices, { final: 1500, gross: 2500, net: 1650, contract: null });
  assert.deepEqual(overview.commissions, []);
  assert.deepEqual(overview.expenses, { accommodation: null, cars: 0, travelCost: 0 });
  assert.equal(overview.distance, null);
});

test('se approvato, oltre ai prezzi del preventivo c\'è il compenso del contratto, senza ricalcoli né modifiche ai dati', () => {
  const quote = { status: 'Approvato', total: 2000, prezzoLordo: 3300, scontoPerTe: 2150, formData: { contractData: { compensoTotale: '3400.5' } } };
  const before = JSON.stringify(quote);
  assert.deepEqual(getEventPrices(quote), { final: 2000, gross: 3300, net: 2150, contract: 3400.5 });
  assert.equal(JSON.stringify(quote), before);
});

test('il contratto non conta se senza compenso o se il preventivo non è approvato', () => {
  const quote = { total: 2000, prezzoLordo: 3300, scontoPerTe: 2100, formData: { contractData: { compensoTotale: '' } } };
  assert.deepEqual(getEventPrices(quote), { final: 2000, gross: 3300, net: 2100, contract: null });
  assert.equal(getEventPrices({ ...quote, status: 'Approvato' }).contract, null);
  assert.equal(getEventPrices({ ...quote, formData: { contractData: { compensoTotale: '900' } } }).contract, null);
});

test('programma: per ogni momento i musicisti con ruoli e strumenti (event coordinator e service compresi), più DJ set se previsto, senza compensi', () => {
  const quote = {
    formData: {
      costoDj: 200,
      momenti: [{ titolo: 'Cena', inizio: '20:00', fine: '22:00' }, { titolo: 'Festa' }],
      formazioneStrumenti: [{ strumento: 'Arpa', musicisti: ['Luca'] }],
    },
  };
  assert.deepEqual(getEventSummary(quote).program, [
    { title: 'Cena (20:00–22:00)', musicians: [{ name: 'Luca', roles: ['Arpa'] }] },
    { title: 'Festa', musicians: [{ name: 'Luca', roles: ['Arpa'] }] },
    { title: 'DJ set', musicians: [] },
  ]);
  const lineup = { momenti: {
    0: [
      { nome: 'Anna', strumenti: ['Sax tenore', 'Voce'], compenso: '250', eventCoordinator: true },
      { nome: 'Piero', strumenti: ['Sax tenore'], compenso: '', service: true },
      { nome: '', strumenti: ['Arpa'], compenso: '', service: true },
      { nome: 'Marco', strumenti: [], compenso: '' },
    ],
    1: [],
  } };
  const summary = getEventSummary(quote, lineup);
  assert.deepEqual(summary.program[0], {
    title: 'Cena (20:00–22:00)',
    musicians: [
      { name: 'Anna', roles: ['Event coordinator', 'Sax tenore', 'Voce'] },
      { name: 'Piero', roles: ['Service', 'Sax tenore'] },
      { name: 'Da definire', roles: ['Service', 'Arpa'] },
      { name: 'Marco', roles: [] },
    ],
  });
  assert.deepEqual(summary.program[1], { title: 'Festa', musicians: [] });
  assert.ok(!JSON.stringify(summary).includes('250'));
  assert.deepEqual(getEventSummary({ formData: { costoDj: 0 } }).program, []);
});

test('un evento FixTheMusic usa i momenti scritti a mano e si riepiloga come gli altri', () => {
  const event = { event_ref: 'abc', enquiry_date: '2027-05-01', enquiry_client_name: 'Verdi', enquiry_location: 'Roma' };
  assert.equal(getFtmGroupId(event), 'ftm-abc');
  assert.deepEqual(getFtmEventSummary(event).program, []);
  const lineup = {
    momentiEvento: [{ titolo: 'Cena', inizio: '20:00', fine: '22:00' }],
    momenti: { 0: [{ nome: 'Anna', strumenti: ['Voce'], compenso: '100' }] },
  };
  assert.deepEqual(getFtmEventSummary(event, lineup), {
    date: '01/05/2027', client: 'Verdi', location: 'Roma', confirmed: true, frontman: 'Da definire', type: 'Da definire',
    moments: ['Cena (20:00–22:00)'],
    program: [{ title: 'Cena (20:00–22:00)', musicians: [{ name: 'Anna', roles: ['Voce'] }] }],
  });
});

test('i prezzi FixTheMusic vengono dalla fattura, null senza fattura', () => {
  assert.equal(getFtmEventPrices({ invoice: null }), null);
  assert.deepEqual(getFtmEventPrices({
    invoice: { currency: 'EUR', amount: '1500.00', band_fee: '1300.00', booking_fee: '200.00', band_net_fee: null, deposit_amount: '300', deposit_percentage: 20, remainder_payment_method: 'CA', status: 'paid', due_date: '2027-05-01' },
  }), {
    currency: 'EUR', total: 1500, bandFee: 1300, bookingFee: 200, bandNetFee: null, bandPaid: null,
    deposit: 300, depositPercentage: 20, remainderMethod: 'Contanti', status: 'Pagata', dueDate: '2027-05-01',
  });
});

test('acconto: importo del contratto (o del preventivo) e se è stato pagato; nessun acconto se zero', () => {
  assert.deepEqual(getEventDeposit({ formData: { acconto: 500 } }), { amount: 500, paid: false });
  assert.deepEqual(getEventDeposit({ formData: { acconto: 500, contractData: { importoAcconto: '800' }, balanceTracking: { depositPaid: true } } }), { amount: 800, paid: true });
  assert.deepEqual(getEventDeposit({ formData: { acconto: 500, contractData: { importoAcconto: '' } } }), { amount: 500, paid: false });
  assert.equal(getEventDeposit({ formData: { acconto: 500, contractData: { importoAcconto: 0 } } }), null);
  assert.equal(getEventDeposit({ formData: {} }), null);
});

test('la maggiorazione agenzia del preventivo non è tra le commissioni: l\'agenzia guadagna ciò che resta', () => {
  const overview = getEventOverview({ total: 1500, formData: { usaMaggAgenzia: true, percMaggAgenzia: 25, numMusicisti: 3, cachetMusicista: 300 } });
  assert.deepEqual(overview.commissions, []);
  assert.deepEqual(overview.otherCosts, []);
});
