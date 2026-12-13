// Orario complessivo evento: inizio del primo momento – fine dell'ultimo
export const getOrarioComplessivo = (momenti = []) => {
  const inizio = momenti.find(m => m?.inizio)?.inizio || '';
  const fine = [...momenti].reverse().find(m => m?.fine)?.fine || '';
  return [inizio, fine].filter(Boolean).join(' – ');
};

export const hasMomentContent = (m) => Boolean(m?.titolo || m?.inizio || m?.fine || m?.descrizione || m?.numPause || m?.minutiPausa);

// Facoltativo: incluso solo se spuntato (dati precedenti senza spunta restano attivi se compilati)
export const hasSetupContent = (m) => Boolean(m?.attivo ?? (m?.inizio || m?.fine || m?.descrizione));
