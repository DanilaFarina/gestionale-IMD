import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createQuoteId, createQuoteSaveSession, saveQuoteLocally, saveQuoteToDatabase } from './quoteStorage.js';
import { getEventOverviewQuote, getNextQuoteVersion, getQuoteGroupId } from './quoteVersions.js';

const quote = (id, client = 'Nuovo cliente') => ({ id, client, status: 'In attesa', formData: { client } });

// Riproduce il vincolo primary key e la risposta single di Supabase, senza rete.
function database(initial = []) {
  const rows = new Map(initial.map(item => [item.id, structuredClone(item)]));
  const calls = [];
  return {
    rows,
    calls,
    from(table) {
      assert.equal(table, 'quotes');
      let operation;
      let payload;
      let target;
      const query = {
        insert(value) { operation = 'insert'; payload = value; return query; },
        update(value) { operation = 'update'; payload = value; return query; },
        eq(column, value) { assert.equal(column, 'id'); target = value; return query; },
        select(columns) { assert.equal(columns, 'id'); return query; },
        async single() {
          calls.push(operation);
          if (operation === 'insert' && rows.has(payload.id)) {
            return { error: { code: '23505', message: 'duplicate key' } };
          }
          if (operation === 'update' && !rows.has(target)) {
            return { error: { code: 'PGRST116', message: 'no rows' } };
          }
          rows.set(payload.id, { ...rows.get(payload.id), ...structuredClone(payload) });
          return { data: { id: payload.id }, error: null };
        },
      };
      return query;
    },
  };
}

test('i nuovi codici usano UUID e restano stabili nella sessione', () => {
  const first = createQuoteSaveSession();
  const second = createQuoteSaveSession();
  const pattern = /^PRV-[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/;
  assert.match(first.id, pattern);
  assert.match(createQuoteId(), pattern);
  assert.notEqual(first.id, second.id);
});

test('una collisione non sovrascrive il preventivo esistente, neppure ritentando', async () => {
  const original = quote('PRV-514', 'Cliente precedente');
  const db = database([original]);
  const session = createQuoteSaveSession(null, () => original.id);
  const save = () => session.save(quote(session.id), (value, options) => saveQuoteToDatabase(db, value, options));
  for (let attempt = 0; attempt < 2; attempt++) {
    await assert.rejects(save(), { code: '23505' });
  }
  assert.deepEqual(db.calls, ['insert', 'insert']);
  assert.deepEqual(db.rows.get(original.id), original);
});

test('dopo il primo inserimento aggiorna solo il preventivo della stessa sessione', async () => {
  const db = database();
  const session = createQuoteSaveSession();
  const persist = (value, options) => saveQuoteToDatabase(db, value, options);
  await session.save(quote(session.id), persist);
  await session.save(quote(session.id, 'Cliente aggiornato'), persist);
  assert.deepEqual(db.calls, ['insert', 'update']);
  assert.equal(db.rows.size, 1);
  assert.equal(db.rows.get(session.id).form_data.client, 'Cliente aggiornato');
  assert.equal('formData' in db.rows.get(session.id), false);
});

for (const originalId of ['PRV-514', createQuoteId()]) {
  test(`versioni dello stesso evento restano distinte nel salvataggio (${originalId})`, async () => {
    const original = { ...quote(originalId, 'Versione A'), status: 'Approvato' };
    const db = database([{ ...original, form_data: original.formData }]);
    const session = createQuoteSaveSession();
    const alternative = {
      ...quote(session.id, 'Versione B'),
      formData: { _quoteGroupId: getQuoteGroupId(original), _quoteVersion: 2 },
    };
    const persist = (value, options) => saveQuoteToDatabase(db, value, options);
    await session.save(alternative, persist);
    await session.save({ ...alternative, total: 1500 }, persist);

    const restored = [...db.rows.values()].map(({ form_data, ...rest }) => ({ ...rest, formData: form_data }));
    assert.equal(restored.length, 2);
    assert.equal(getQuoteGroupId(restored[0]), getQuoteGroupId(restored[1]));
    assert.notEqual(restored[0].id, restored[1].id);
    assert.deepEqual(restored[0], original);
    assert.equal(restored[1].total, 1500);
    assert.equal(getNextQuoteVersion(restored, original), 3);
    assert.equal(getEventOverviewQuote(restored).id, original.id);
  });
}

test('salvataggio manuale e automatico in contemporanea aspettano il primo insert', async () => {
  const session = createQuoteSaveSession();
  const writes = [];
  let release;
  const blocked = new Promise(resolve => { release = resolve; });
  const persist = async (value, { create }) => {
    writes.push({ client: value.client, create });
    if (create) await blocked;
  };
  const autosave = session.save(quote(session.id, 'Autosalvataggio'), persist);
  const manual = session.save(quote(session.id, 'Salvataggio manuale'), persist);
  await Promise.resolve();
  assert.deepEqual(writes, [{ client: 'Autosalvataggio', create: true }]);
  release();
  await Promise.all([autosave, manual]);
  assert.deepEqual(writes, [
    { client: 'Autosalvataggio', create: true },
    { client: 'Salvataggio manuale', create: false },
  ]);
});

test('un insert fallito non autorizza update nei salvataggi già in attesa', async () => {
  const session = createQuoteSaveSession();
  const operations = [];
  const persist = async (value, { create }) => {
    operations.push(create);
    if (operations.length === 1) throw new Error('Errore di rete');
  };
  const first = session.save(quote(session.id), persist);
  const second = session.save(quote(session.id), persist);
  await assert.rejects(first, /Errore di rete/);
  await second;
  assert.deepEqual(operations, [true, true]);
});

for (const existingId of ['PRV-514', 'PRV-MXG1ZMRM']) {
  test(`continua a modificare il codice esistente ${existingId}`, async () => {
    const db = database([quote(existingId, 'Prima')]);
    const session = createQuoteSaveSession(existingId);
    await session.save(quote(session.id, 'Dopo'), (value, options) => saveQuoteToDatabase(db, value, options));
    assert.equal(session.id, existingId);
    assert.deepEqual(db.calls, ['update']);
    assert.equal(db.rows.get(existingId).client, 'Dopo');
  });
}

test('se una riga modificata è stata eliminata segnala errore senza ricrearla', async () => {
  const db = database();
  const session = createQuoteSaveSession('PRV-514');
  await assert.rejects(
    session.save(quote(session.id), (value, options) => saveQuoteToDatabase(db, value, options)),
    { code: 'PGRST116' },
  );
  assert.deepEqual(db.calls, ['update']);
  assert.equal(db.rows.size, 0);
});

test('rifiuta un codice diverso da quello assegnato al modulo', async () => {
  const session = createQuoteSaveSession('PRV-514');
  await assert.rejects(session.save(quote('PRV-999'), () => assert.fail('Nessuna scrittura consentita')), /codice/);
});

test('anche in locale una collisione lascia intatto il preventivo precedente', () => {
  const original = quote('PRV-514', 'Cliente precedente');
  const rows = [original];
  assert.throws(() => saveQuoteLocally(rows, quote(original.id), { create: true }), /già esistente/);
  assert.deepEqual(rows, [original]);
});

test('in locale inserisce e aggiorna, segnalando le modifiche a righe mancanti', () => {
  const original = quote('PRV-514');
  const rows = saveQuoteLocally([], original, { create: true });
  const updated = saveQuoteLocally(rows, quote(original.id, 'Dopo'), { create: false });
  assert.equal(rows[0].client, original.client);
  assert.equal(updated[0].client, 'Dopo');
  assert.throws(() => saveQuoteLocally([], original, { create: false }), /non più disponibile/);
});
