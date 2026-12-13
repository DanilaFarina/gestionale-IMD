import { getEventMoments, getMomentLineups } from './eventLineup.js';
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

// Musicisti coinvolti in almeno un momento, senza ripetizioni e senza compensi
function getFormationNames(quote, lineup) {
  const names = Object.values(getMomentLineups(quote, lineup)).flat().map(({ nome }) => nome.trim()).filter(Boolean);
  return [...new Set(names)];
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
    service: [...getMomentLines(quote), ...(Number(fd.costoDj) > 0 ? ['DJ set'] : [])],
    formation: getFormationNames(quote, lineup),
  };
}

// Prezzi come li mostrano contratto e preventivo, letti dai dati salvati (nessun ricalcolo):
// con un contratto vale il suo compenso, altrimenti i tre prezzi del preventivo
export function getEventPrices(quote) {
  const fd = quote.formData || {};
  const compenso = fd.contractData?.compensoTotale;
  if (compenso !== undefined && compenso !== null && compenso !== '') {
    return { source: 'contract', contract: Number(compenso) };
  }
  const gross = roundPrice(quote.prezzoLordo ?? (quote.total / 0.6));
  return {
    source: 'quote',
    final: Number(quote.total) || 0,
    gross,
    net: roundPrice(quote.scontoPerTe ?? (gross * Number(fd.sconto || 0.65))),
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
    fd.usaMaggAgenzia && { label: 'Maggiorazione agenzia', percent: n(fd.percMaggAgenzia), amount: Math.round(calc.maggiorazioneAgenziaVal) },
  ].filter(Boolean);
  const moments = getEventMoments(quote);
  const setup = hasSetupContent(fd.montaggio) ? formatTimes(fd.montaggio) : '';

  return {
    prices: getEventPrices(quote),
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

const toHourMinute = value => String(value || '').slice(0, 5);

// Un evento FixTheMusic non ha preventivo: lo si presenta come un evento con un solo momento (la fascia oraria della richiesta),
// così la scheda evento e l'editor di musicisti e compensi funzionano come per gli altri eventi
export function getFtmEventQuote(event) {
  return {
    client: event.enquiry_client_name || '',
    location: event.enquiry_location || '',
    formData: { momenti: [{ titolo: 'Evento', inizio: toHourMinute(event.enquiry_from), fine: toHourMinute(event.enquiry_to) }] },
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
