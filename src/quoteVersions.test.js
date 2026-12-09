import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getEventOverviewQuote, getGroupLastActivity, getNextQuoteVersion, getQuoteLastActivity, sortEventsByDate } from './quoteVersions.js';

const quote = (id, groupId, version, status = 'In attesa') => ({
  id,
  status,
  formData: { _quoteGroupId: groupId, _quoteVersion: version },
});

test('assegna la versione successiva alla più alta del gruppo, da qualsiasi preventivo', () => {
  const quotes = [
    quote('a', 'event', 1),
    quote('b', 'event', 2),
    quote('c', 'event', 3),
    quote('other', 'another-event', 20),
  ];
  for (const source of quotes.slice(0, 3)) {
    assert.equal(getNextQuoteVersion(quotes, source), 4);
  }
});

test('considera versioni archiviate, lacune e numeri duplicati esistenti', () => {
  const quotes = [
    quote('a', 'event', 1),
    quote('b', 'event', 2),
    quote('b2', 'event', 2),
    quote('e', 'event', 5, 'Archiviato'),
  ];
  assert.equal(getNextQuoteVersion(quotes, quotes[0]), 6);
});

test('gestisce preventivi precedenti senza gruppo o versione', () => {
  const original = { id: 'legacy', formData: {} };
  const duplicate = quote('duplicate', 'legacy', 2);
  assert.equal(getNextQuoteVersion([original], original), 2);
  assert.equal(getNextQuoteVersion([original, duplicate], original), 3);
});

test('continua la progressione oltre la Z', () => {
  const original = quote('a', 'event', 1);
  const last = quote('z', 'event', 26);
  assert.equal(getNextQuoteVersion([original, last], original), 27);
});

test('la vista eventi sceglie il preventivo approvato anche se esistono versioni successive', () => {
  const approved = quote('b', 'event', 2, 'Approvato');
  assert.equal(getEventOverviewQuote([quote('c', 'event', 3), approved]), approved);
});

test('senza approvazione mostra la versione attiva più recente ed esclude gli archiviati', () => {
  const older = quote('a', 'event', 1);
  older.formData.contractData = {};
  const latest = quote('b', 'event', 2);
  const archived = quote('c', 'event', 3, 'Archiviato');
  assert.equal(getEventOverviewQuote([older, latest, archived]), latest);
  assert.equal(getEventOverviewQuote([archived]), undefined);
});

test('ordina gli eventi per data crescente, con le date mancanti in fondo', () => {
  const event = (id, date, dataEvento) => ({ id, quote: { date, formData: dataEvento ? { contractData: { dataEvento } } : {} } });
  const sorted = sortEventsByDate([
    event('nodate', 'Da definire'),
    event('late', '2027-03-10'),
    event('contract', '2027-09-01', '05/02/2027'),
    event('early', '2026-12-31'),
  ]);
  assert.deepEqual(sorted.map(item => item.id), ['early', 'contract', 'late', 'nodate']);
});

test('ordina per ultima creazione o modifica', () => {
  const created = { formData: { _createdAt: '2026-12-01T10:00:00Z' } };
  const edited = { formData: { _createdAt: '2026-11-01T10:00:00Z', _updatedAt: '2026-12-05T10:00:00Z' } };
  assert.equal(getQuoteLastActivity(created), Date.parse('2026-12-01T10:00:00Z'));
  assert.equal(getQuoteLastActivity(edited), Date.parse('2026-12-05T10:00:00Z'));
  assert.equal(getGroupLastActivity([created, edited]), Date.parse('2026-12-05T10:00:00Z'));
  assert.equal(getGroupLastActivity([{ formData: {} }]), 0);
});
