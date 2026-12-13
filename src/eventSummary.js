import { getEventMoments, getEventSections, getMomentLineups } from './eventLineup.js';
import { calculateQuote, roundPrice } from './quoteCalc.js';
import { getOrarioComplessivo, hasSetupContent } from './quoteProgram.js';
import { getEventDate } from './quoteVersions.js';

const EVENT_TYPE_ABBREVIATIONS = {
  Matrimonio: 'MAT',
  Aziendale: 'AZI',
  Compleanno: 'COMPL',
  Capodanno: 'CAP',
  Concerto: 'CON',
};

const formatTimes = ({ inizio, fine }) => [inizio, fine].filter(Boolean).join('–');

// Momenti musicali dell'evento, uno per riga: "Titolo (inizio–fine)"
function getMomentLines(quote) {
  return getEventMoments(quote).map(momento => {
    const times = formatTimes(momento);
    return times ? `${momento.titolo} (${times})` : momento.titolo;
  });
}

const ROLE_LABELS = [['eventCoordinator', 'Event coordinator'], ['service', 'Service']];

// Musicisti di un momento, ciascuno con ruoli e strumenti (anche event coordinator e service); gli strumenti senza musicista finiscono sotto "Da definire"
function groupByMusician(rows) {
  const musicians = new Map();
  for (const row of rows) {
    const name = row.nome.trim() || 'Da definire';
    if (!musicians.has(name)) musicians.set(name, []);
    const roles = musicians.get(name);
    const labels = [...ROLE_LABELS.filter(([field]) => row[field]).map(([, label]) => label), ...row.strumenti];
    for (const label of labels) if (!roles.includes(label)) roles.push(label);
  }
  return [...musicians].map(([name, roles]) => ({ name, roles }));
}

// Programma dell'evento per il riepilogo: per ogni momento i musicisti con ruoli e strumenti (event coordinator e service compresi), senza compensi.
// Un evento senza momenti ha una sezione unica, mostrata solo se ha musicisti.
function getProgram(quote, lineup) {
  const fd = quote.formData || {};
  const lineups = getMomentLineups(quote, lineup);
  const hasMoments = getEventMoments(quote).length > 0;
  const program = getEventSections(quote)
    .map(({ index, titolo, inizio, fine }) => ({
      title: hasMoments ? [titolo, formatTimes({ inizio, fine }) && `(${formatTimes({ inizio, fine })})`].filter(Boolean).join(' ') : '',
      musicians: groupByMusician(lineups[index]),
    }))
    .filter(({ musicians }) => hasMoments || musicians.length);
  if (Number(fd.costoDj) > 0) program.push({ title: fd.djConFiato ? 'DJ set con fiato' : 'DJ set', musicians: [] });
  return program;
}

// Riga riepilogativa di un evento; non include i compensi dei musicisti
// lineup: formazione salvata nel Gestionale eventi; se manca si usa quella del preventivo
export function getEventSummary(quote, lineup) {
  const fd = quote.formData || {};
  const contract = fd.contractData || {};
  const isoDate = getEventDate(quote);
  return {
    date: isoDate ? isoDate.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1') : 'Da definire',
    client: contract.nomeCliente || quote.client || 'Cliente da definire',
    location: contract.nomeLocation || fd.nomeLocation || contract.indirizzoLocation || fd.address || quote.location || 'Da definire',
    confirmed: quote.status === 'Approvato',
    frontman: contract.nomeFrontman || fd.nomeFrontman || 'Da definire',
    type: EVENT_TYPE_ABBREVIATIONS[quote.type] || quote.type || 'Da definire',
    moments: getMomentLines(quote),
    program: getProgram(quote, lineup),
  };
}

// Prezzi come li mostrano contratto e preventivo, letti dai dati salvati (nessun ricalcolo):
// i tre prezzi del preventivo, più il compenso del contratto se l'evento è approvato
export function getEventPrices(quote) {
  const fd = quote.formData || {};
  const compenso = fd.contractData?.compensoTotale;
  const hasContract = quote.status === 'Approvato' && compenso !== undefined && compenso !== null && compenso !== '';
  const gross = roundPrice(quote.prezzoLordo ?? (quote.total / 0.6));
  return {
    final: Number(quote.total) || 0,
    gross,
    net: roundPrice(quote.scontoPerTe ?? (gross * Number(fd.sconto || 0.65))),
    contract: hasContract ? Number(compenso) : null,
  };
}

// Acconto previsto (quello del contratto se c'è, altrimenti del preventivo) e se è già stato pagato (spunta del Gestionale saldi); null se non c'è acconto
export function getEventDeposit(quote) {
  const fd = quote.formData || {};
  const contractAmount = fd.contractData?.importoAcconto;
  const amount = Number(contractAmount !== undefined && contractAmount !== null && contractAmount !== '' ? contractAmount : fd.acconto) || 0;
  return amount > 0 ? { amount, paid: Boolean(fd.balanceTracking?.depositPaid) } : null;
}

// Voci di costo del preventivo, come nel "Riepilogo Interno": servizi, trasferta e pernottamento
function getCostBreakdown(fd, calc) {
  const n = value => Number(value) || 0;
  const items = entries => entries.filter(([, amount]) => amount > 0).map(([label, amount]) => ({ label, amount }));
  return {
    services: items([
      [`Cachet musicisti (${n(fd.numMusicisti)})`, calc.costiMusicisti],
      ['Cerimonia', calc.costoCerimonia],
      ['Extra', calc.costoExtra],
      [`Impianti audio (${n(fd.numImpianti)})`, calc.costiImpianti],
      ['DJ', calc.costoDj],
      ['Brani su richiesta', calc.costoBraniRichiesta],
      ['Event coordinator', calc.costiCoordinator],
    ]),
    servicesTotal: calc.totaleCostiBase,
    expenses: items([
      ['Carburante', calc.costoCarburante],
      ['Pedaggio', calc.pedaggioStimato],
      ['Pernottamento', calc.costoPernottamento],
    ]),
  };
}

// Riepilogo economico e logistico mostrato nella scheda dell'evento
export function getEventOverview(quote) {
  const fd = quote.formData || {};
  const calc = calculateQuote(fd);
  const n = value => Number(value) || 0;
  const commissions = [
    fd.usaCommWP && { label: 'Wedding planner', percent: n(fd.percCommWP), amount: Math.round(calc.commissioneWPVal) },
    fd.usaCommFTM && { label: 'Fix The Music', percent: n(fd.percCommFTM), amount: Math.round(calc.commissioneFTMVal) },
  ].filter(Boolean);
  const moments = getEventMoments(quote);
  const setup = hasSetupContent(fd.montaggio) ? formatTimes(fd.montaggio) : '';

  // Costi dell'evento oltre ai compensi: la commissione dell'agenzia non c'è, è l'utile che resta
  const otherCosts = [
    ...commissions.map(({ label, amount }) => ({ label, amount })),
    ...(fd.usaPernottamento && calc.costoPernottamento > 0 ? [{ label: 'Pernottamento', amount: calc.costoPernottamento }] : []),
  ];

  return {
    prices: getEventPrices(quote),
    otherCosts,
    deposit: getEventDeposit(quote),
    breakdown: getCostBreakdown(fd, calc),
    commissions,
    times: {
      setup,
      event: getOrarioComplessivo(moments),
    },
    expenses: {
      accommodation: fd.usaPernottamento
        ? { nights: n(fd.numNotti), pricePerNight: n(fd.prezzoPerNotte), people: n(fd.numMusicisti), total: calc.costoPernottamento }
        : null,
      cars: fd.usaTrasferta ? n(fd.numMacchine) : 0,
      travelCost: calc.costoTrasferta,
    },
    distance: fd.usaTrasferta && n(fd.distanzaKm) > 0 ? { km: n(fd.distanzaKm), roundTrip: Boolean(fd.andataRitorno) } : null,
  };
}

export const FTM_GROUP_PREFIX = 'ftm-';
export const getFtmGroupId = event => `${FTM_GROUP_PREFIX}${event.event_ref}`;

// Un evento FixTheMusic non ha preventivo né momenti: i momenti si scrivono a mano nel gestionale
// (salvati con la formazione, in momentiEvento) e da qui in poi l'evento si tratta come gli altri
export function getFtmEventQuote(event, lineup) {
  const momentiEvento = lineup && !Array.isArray(lineup) ? lineup.momentiEvento : null;
  return {
    client: event.enquiry_client_name || '',
    location: event.enquiry_location || '',
    formData: { momenti: momentiEvento || [] },
  };
}

const REMAINDER_METHODS = { ST: 'Online (carta)', BT: 'Bonifico', CA: 'Contanti' };
const INVOICE_STATUSES = { paid: 'Pagata', deposit_paid: 'Acconto pagato', unpaid: 'Da pagare', pending: 'Da pagare' };

// Prezzi inseriti su FixTheMusic (fattura dell'evento); null se non è ancora stata creata
export function getFtmEventPrices(event) {
  const invoice = event.invoice;
  if (!invoice) return null;
  const money = value => (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) ? null : Number(value);
  const status = invoice.status ? String(invoice.status) : '';
  return {
    currency: invoice.currency || 'EUR',
    total: money(invoice.amount),
    bandFee: money(invoice.band_fee),
    bookingFee: money(invoice.booking_fee),
    bandNetFee: money(invoice.band_net_fee),
    bandPaid: money(invoice.band_paid_amount),
    deposit: money(invoice.deposit_amount),
    depositPercentage: money(invoice.deposit_percentage),
    remainderMethod: REMAINDER_METHODS[invoice.remainder_payment_method] || invoice.remainder_payment_method || '',
    status: INVOICE_STATUSES[status.toLowerCase()] || status,
    dueDate: invoice.due_date || '',
  };
}

// Riepilogo di un evento FixTheMusic: sempre confermato, senza tipo né frontman
export function getFtmEventSummary(event, lineup) {
  const quote = getFtmEventQuote(event, lineup);
  return {
    date: event.enquiry_date ? event.enquiry_date.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1') : 'Da definire',
    client: event.enquiry_client_name || 'Cliente da definire',
    location: event.enquiry_location || 'Da definire',
    confirmed: true,
    frontman: 'Da definire',
    type: 'Da definire',
    moments: getMomentLines(quote),
    program: getProgram(quote, lineup),
  };
}
