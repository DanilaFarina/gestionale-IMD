import { getStrumentiFormazione } from './formazione.js';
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

// Musicisti di ogni momento, per indice. Le formazioni salvate in precedenza (per strumento, o un unico
// elenco per tutto l'evento) e i momenti mai salvati partono dalla formazione del preventivo.
export function getMomentLineups(quote, savedLineup, moments = getEventSections(quote)) {
  const saved = savedLineup && !Array.isArray(savedLineup) ? savedLineup.momenti || {} : {};
  const fallback = Array.isArray(savedLineup) ? savedLineup : getStrumentiFormazione(quote.formData || {});
  return Object.fromEntries(moments.map(({ index }) => [index, toMusicianRows(saved[index] ?? fallback)]));
}

// momentiEvento: solo per gli eventi senza preventivo (Fix The Music), i cui momenti si scrivono a mano
export function serializeMomentLineups(byMoment, momentiEvento) {
  return momentiEvento ? { momenti: byMoment, momentiEvento } : { momenti: byMoment };
}
