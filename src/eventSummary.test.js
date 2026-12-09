import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getEventSummary } from './eventSummary.js';

test('il riepilogo evento non espone i compensi dei musicisti', () => {
  const summary = getEventSummary({
    status: 'Approvato',
    client: 'Rossi',
    date: '2027-05-01',
    formData: {
      nomeFrontman: 'Joe Valentino',
      formazioneStrumenti: [
        { strumento: 'Sax tenore', musicisti: ['Anna', ' '], compensi: ['250', '100'] },
        { strumento: '', musicisti: [] },
      ],
    },
  });
  assert.deepEqual(summary, {
    date: '01/05/2027',
    client: 'Rossi',
    location: 'Da definire',
    confirmed: true,
    frontman: 'Joe Valentino',
    formation: ['Sax tenore: Anna', 'Strumento da definire: Musicisti da definire'],
  });
  assert.ok(!JSON.stringify(summary).includes('250'));
});

test('la formazione del gestionale eventi ha la precedenza su quella del preventivo', () => {
  const quote = { formData: { formazioneStrumenti: [{ strumento: 'Arpa', musicisti: ['Luca'] }] } };
  assert.deepEqual(getEventSummary(quote).formation, ['Arpa: Luca']);
  assert.deepEqual(getEventSummary(quote, [{ strumento: 'Sax tenore', musicisti: ['Anna'], compensi: ['250'] }]).formation, ['Sax tenore: Anna']);
});
