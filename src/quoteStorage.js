export const createQuoteId = () => `PRV-${globalThis.crypto.randomUUID().toUpperCase()}`;

// Ogni apertura del modulo distingue un nuovo preventivo da una modifica.
// La presenza dello stesso id nell'elenco non autorizza mai un aggiornamento.
export function createQuoteSaveSession(existingId, generateId = createQuoteId) {
  const id = existingId || generateId();
  let persisted = Boolean(existingId);
  let pending = Promise.resolve();

  return {
    id,
    save(quote, persist) {
      if (quote.id !== id) return Promise.reject(new Error('Il codice del preventivo è cambiato. Riapri il modulo.'));
      const saving = pending.then(async () => {
        await persist(quote, { create: !persisted });
        persisted = true;
      });
      // Un errore non blocca i tentativi successivi e non trasforma un insert fallito in update.
      pending = saving.catch(() => {});
      return saving;
    },
  };
}

export async function saveQuoteToDatabase(client, quote, { create }) {
  const { formData, ...rest } = quote;
  const payload = { ...rest, form_data: formData };
  const table = client.from('quotes');
  const query = create ? table.insert(payload) : table.update(payload).eq('id', quote.id);
  // single verifica anche che la riga modificata esista ancora e sia accessibile.
  const { error } = await query.select('id').single();
  if (error) throw error;
}

export function saveQuoteLocally(quotes, quote, { create }) {
  const exists = quotes.some(item => item.id === quote.id);
  if (create && exists) throw new Error('Codice preventivo già esistente. Riapri il modulo per crearne uno nuovo.');
  if (!create && !exists) throw new Error('Preventivo non più disponibile. Ricarica l’elenco.');
  return create ? [...quotes, quote] : quotes.map(item => item.id === quote.id ? quote : item);
}
