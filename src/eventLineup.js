import { getStrumentiFormazione } from './formazione.js';
import { calculateQuote } from './quoteCalc.js';
import { hasMomentContent } from './quoteProgram.js';

// Momenti dell'evento con il loro indice originale: il contratto, se esiste, ha la precedenza sul preventivo
export function getEventMoments(quote) {
  const fd = quote.formData || {};
  const contractMoments = fd.contractData?.momenti;
  const momenti = contractMoments?.length ? contractMoments : fd.momenti;
  return (momenti || []).flatMap((momento, index) => hasMomentContent(momento)
    ? [{ index, titolo: momento.titolo || `Momento ${index + 1}`, inizio: momento.inizio || '', fine: momento.fine || '' }]
    : []);
}

// Sezioni della scheda evento: i momenti, o un'unica sezione "Evento" se il preventivo non ne ha
export function getEventSections(quote) {
  const moments = getEventMoments(quote);
  return moments.length ? moments : [{ index: 0, titolo: 'Evento', inizio: '', fine: '' }];
}

const clone = value => JSON.parse(JSON.stringify(value));

const addFee = (a, b) => {
  if (a === '' || a === undefined) return b ?? '';
  if (b === '' || b === undefined) return a;
  const total = Number(a) + Number(b);
  return Number.isNaN(total) ? a : String(total);
};

// Dalla formazione per strumento (preventivo e salvataggi precedenti) a una riga per musicista:
// chi compare con più strumenti diventa una sola riga (compensi sommati); gli strumenti senza musicista restano righe senza nome
export function groupsToMusicians(gruppi) {
  const rows = [];
  const byName = new Map();
  for (const { strumento, musicisti = [], compensi = [] } of gruppi) {
    if (!musicisti.length && strumento) rows.push({ nome: '', strumenti: [strumento], compenso: '' });
    musicisti.forEach((nome, j) => {
      const key = nome.trim();
      const existing = key && byName.get(key);
      if (existing) {
        if (strumento && !existing.strumenti.includes(strumento)) existing.strumenti.push(strumento);
        existing.compenso = addFee(existing.compenso, compensi[j] ?? '');
        return;
      }
      const row = { nome, strumenti: strumento ? [strumento] : [], compenso: compensi[j] ?? '' };
      rows.push(row);
      if (key) byName.set(key, row);
    });
  }
  return rows;
}

const toMusicianRows = entry => entry.some(row => 'strumenti' in row) ? clone(entry) : groupsToMusicians(entry);

const n = value => Number(value) || 0;

// Compensi del preventivo legati a un ruolo: event coordinator, service (impianti audio), extra e DJ
export function getRoleFees(formData = {}) {
  return {
    eventCoordinator: formData.usaCoordinator ? n(formData.costoCoordinator) : 0,
    service: n(formData.numImpianti) * n(formData.costoImpianto),
    extra: n(formData.costoExtra),
    dj: n(formData.costoDj),
  };
}

// Musicisti di ogni momento, per indice. Le formazioni salvate in precedenza (per strumento, o un unico
// elenco per tutto l'evento) e i momenti mai salvati partono dalla formazione del preventivo.
export function getMomentLineups(quote, savedLineup, moments = getEventSections(quote)) {
  const saved = savedLineup && !Array.isArray(savedLineup) ? savedLineup.momenti || {} : {};
  const fallback = Array.isArray(savedLineup) ? savedLineup : getStrumentiFormazione(quote.formData || {});
  return Object.fromEntries(moments.map(({ index }) => [index, toMusicianRows(saved[index] ?? fallback)]));
}

export const FEE_ROLES = [['dj', 'DJ'], ['eventCoordinator', 'Event coordinator'], ['service', 'Service'], ['extra', 'Extra']];

// Le persone coinvolte nell'evento, una volta sola a prescindere dai momenti, con gli strumenti e i ruoli che ricoprono.
// I musicisti ancora da definire (senza nome) non hanno un compenso: ne viene restituito il numero (il massimo tra i momenti)
export function getEventPeople(byMoment) {
  const people = new Map();
  let unnamed = 0;
  for (const rows of Object.values(byMoment)) {
    unnamed = Math.max(unnamed, rows.filter(row => !row.nome.trim()).length);
    for (const row of rows) {
      const name = row.nome.trim();
      if (!name) continue;
      if (!people.has(name)) people.set(name, { name, instruments: [], dj: false, eventCoordinator: false, service: false, extra: false });
      const person = people.get(name);
      for (const strumento of row.strumenti) if (!person.instruments.includes(strumento)) person.instruments.push(strumento);
      person.dj ||= row.strumenti.includes('DJ');
      person.eventCoordinator ||= Boolean(row.eventCoordinator);
      person.service ||= Boolean(row.service);
      person.extra ||= Boolean(row.extra);
    }
  }
  return { people: [...people.values()], unnamed };
}

// Compensi di una persona, ognuno separato dagli altri: cachet (strumenti) e un compenso per ogni ruolo.
// Quelli non ancora modificati partono dal preventivo; chi fa solo il DJ non ha cachet.
export function getPersonFees(person, compensi, formData = {}) {
  const roleFees = getRoleFees(formData);
  const onlyDj = person.dj && person.instruments.every(strumento => strumento === 'DJ');
  const defaults = {
    cachet: onlyDj || !n(formData.cachetMusicista) ? '' : String(n(formData.cachetMusicista)),
    ...Object.fromEntries(FEE_ROLES.map(([role]) => [role, person[role] && roleFees[role] ? String(roleFees[role]) : ''])),
  };
  return { ...defaults, ...compensi[person.name] };
}

// Rimborso delle spese di trasferta di una persona (a parte dai compensi): se attivo, l'importo parte dal costo di trasferta
// del preventivo per auto (carburante e pedaggio diviso il numero di auto)
export function getTravelRefund(person, compensi, formData = {}) {
  const entry = compensi[person.name] || {};
  const cars = formData.usaTrasferta ? n(formData.numMacchine) : 0;
  const perCar = cars > 0 ? Math.round(calculateQuote(formData).costoTrasferta / cars) : 0;
  return { active: Boolean(entry.rimborsoTrasferta), amount: entry.trasferta ?? (perCar ? String(perCar) : '') };
}

// Compensi per persona già inseriti: quelli salvati; altrimenti, per le formazioni salvate prima che i compensi
// fossero separati, il totale dei compensi scritti accanto ai musicisti (preventivo compreso)
export function getSavedFees(quote, savedLineup) {
  if (savedLineup && !Array.isArray(savedLineup) && savedLineup.compensi) return clone(savedLineup.compensi);
  const savedMoments = savedLineup && !Array.isArray(savedLineup) ? Object.values(savedLineup.momenti || {}) : [];
  const sources = Array.isArray(savedLineup) ? [savedLineup] : savedMoments.length ? savedMoments : [getStrumentiFormazione(quote.formData || {})];
  const totals = {};
  for (const source of sources) {
    for (const { nome = '', compenso = '' } of toMusicianRows(source)) {
      const name = nome.trim();
      if (name && compenso !== '') totals[name] = { cachet: addFee(totals[name]?.cachet, compenso) };
    }
  }
  return totals;
}

// Se in un momento un musicista viene sostituito da un altro (e il primo non compare altrove), il compenso passa al nuovo nome
export function renameFees(compensi, before, after) {
  const names = byMoment => new Set(getEventPeople(byMoment).people.map(({ name }) => name));
  const [previous, next] = [names(before), names(after)];
  const gone = [...previous].filter(name => !next.has(name));
  const added = [...next].filter(name => !previous.has(name));
  if (gone.length !== 1 || added.length !== 1 || !compensi[gone[0]] || compensi[added[0]]) return compensi;
  const { [gone[0]]: moved, ...rest } = compensi;
  return { ...rest, [added[0]]: moved };
}

// Compensi dell'evento non legati a un musicista (cerimonia, brani su richiesta): quelli salvati, altrimenti quelli del preventivo
export function getExtraFees(quote, savedLineup) {
  if (savedLineup && !Array.isArray(savedLineup) && Array.isArray(savedLineup.altriCompensi)) return clone(savedLineup.altriCompensi);
  const fd = quote.formData || {};
  return [
    ['Cerimonia', fd.costoCerimonia],
    ['Brani su richiesta', fd.usaBraniRichiesta ? fd.costoBraniRichiesta : 0],
  ].filter(([, amount]) => n(amount) > 0).map(([voce, amount]) => ({ voce, compenso: String(n(amount)) }));
}

// Ruoli con un compenso nel preventivo che nessun musicista di nessun momento ricopre
export function getUnassignedRoleFees(byMoment, fees) {
  const rows = Object.values(byMoment).flat();
  return [
    ['Event coordinator', fees.eventCoordinator, row => row.eventCoordinator],
    ['Service (impianti audio)', fees.service, row => row.service],
    ['Extra', fees.extra, row => row.extra],
    ['DJ', fees.dj, row => row.strumenti.includes('DJ')],
  ].filter(([, amount, hasRole]) => amount > 0 && !rows.some(hasRole)).map(([label, amount]) => ({ label, amount }));
}

// momentiEvento: solo per gli eventi senza preventivo (Fix The Music), i cui momenti si scrivono a mano
// compensi: per persona; altriCompensi: voci non legate a una persona
export function serializeMomentLineups(byMoment, { momentiEvento, compensi, altriCompensi } = {}) {
  return { momenti: byMoment, ...(momentiEvento && { momentiEvento }), ...(compensi && { compensi }), ...(altriCompensi && { altriCompensi }) };
}
