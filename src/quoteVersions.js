export const getQuoteGroupId = (quote) => quote.formData?._quoteGroupId || quote.id;
export const getQuoteVersion = (quote) => Number(quote.formData?._quoteVersion) || 1;

const statusPriority = { 'Approvato': 0, 'In attesa': 1, 'Archiviato': 2 };
const createdAt = (quote) => Date.parse(quote.formData?._createdAt || '') || 0;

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
