export const getQuoteGroupId = (quote) => quote.formData?._quoteGroupId || quote.id;
export const getQuoteVersion = (quote) => Number(quote.formData?._quoteVersion) || 1;

const statusPriority = { 'Approvato': 0, 'In attesa': 1, 'Archiviato': 2 };
const createdAt = (quote) => Date.parse(quote.formData?._createdAt || '') || 0;

// Ultima creazione o modifica del preventivo, per mettere in cima gli ultimi toccati
export const getQuoteLastActivity = (quote) =>
  Math.max(createdAt(quote), Date.parse(quote.formData?._updatedAt || '') || 0);
export const getGroupLastActivity = (list) => Math.max(0, ...list.map(getQuoteLastActivity));

export const pickGroupRepresentative = (list) => [...list].sort((a, b) =>
  (statusPriority[a.status] ?? 3) - (statusPriority[b.status] ?? 3)
  || Number(Boolean(b.formData?.contractData)) - Number(Boolean(a.formData?.contractData))
  || getQuoteVersion(b) - getQuoteVersion(a)
  || createdAt(b) - createdAt(a))[0];

export const getEventOverviewQuote = (list) => {
  const active = list.filter(quote => quote.status !== 'Archiviato');
  const approved = active.filter(quote => quote.status === 'Approvato');
  if (approved.length) return pickGroupRepresentative(approved);
  return [...active].sort((a, b) =>
    getQuoteVersion(b) - getQuoteVersion(a) || createdAt(b) - createdAt(a))[0];
};

export const getNextQuoteVersion = (quotes, quote) => {
  const groupId = getQuoteGroupId(quote);
  return quotes.reduce((highest, current) => (
    getQuoteGroupId(current) === groupId
      ? Math.max(highest, getQuoteVersion(current))
      : highest
  ), getQuoteVersion(quote)) + 1;
};

// Normalizza una data evento (YYYY-MM-DD o GG/MM/AAAA) in ISO; null se non valida
export const parseEventDate = (value) => {
  const text = String(value || '').trim();
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  const dmy = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  const [year, month, day] = iso ? [iso[1], iso[2], iso[3]] : dmy ? [dmy[3], dmy[2], dmy[1]] : [];
  if (!year) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== Number(day)) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

export const getEventDate = (quote) =>
  parseEventDate(quote.formData?.contractData?.dataEvento) || parseEventDate(quote.date);

// Data crescente; gli eventi senza data valida vanno in fondo
export const sortEventsByDate = (events) => [...events].sort((a, b) => {
  const first = getEventDate(a.quote);
  const second = getEventDate(b.quote);
  if (first === second) return 0;
  if (!first) return 1;
  if (!second) return -1;
  return first.localeCompare(second);
});
