import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getEventMoments, getMomentLineups, groupsToMusicians, serializeMomentLineups } from './eventLineup.js';

const quote = {
  formData: {
    formazioneStrumenti: [{ strumento: 'Arpa', musicisti: ['Luca'] }],
    momenti: [
      { titolo: 'Cerimonia', inizio: '16:00', fine: '17:00' },
      { titolo: '', inizio: '', fine: '' },
      { titolo: 'Cena', inizio: '20:00', fine: '22:00' },
    ],
  },
};

test('i momenti vuoti sono esclusi ma gli indici originali restano', () => {
  assert.deepEqual(getEventMoments(quote).map(({ index, titolo }) => [index, titolo]), [[0, 'Cerimonia'], [2, 'Cena']]);
});

test('il contratto modificato ha la precedenza sui momenti del preventivo', () => {
  const withContract = { formData: { ...quote.formData, contractData: { momenti: [{ titolo: 'Brindisi' }] } } };
  assert.deepEqual(getEventMoments(withContract).map(({ titolo }) => titolo), ['Brindisi']);
});

test('dalla formazione per strumento nasce una riga per musicista, con più strumenti e strumenti senza musicista', () => {
  const rows = groupsToMusicians([
    { strumento: 'Sax tenore', musicisti: ['Anna', 'Luca'], compensi: ['250', ''] },
    { strumento: 'Clarinetto', musicisti: ['Anna'], compensi: ['100'] },
    { strumento: 'Arpa', musicisti: [] },
    { strumento: 'Tromba', musicisti: [''] },
    { strumento: 'Basso', musicisti: [''] },
  ]);
  assert.deepEqual(rows, [
    { nome: 'Anna', strumenti: ['Sax tenore', 'Clarinetto'], compenso: '350' },
    { nome: 'Luca', strumenti: ['Sax tenore'], compenso: '' },
    { nome: '', strumenti: ['Arpa'], compenso: '' },
    { nome: '', strumenti: ['Tromba'], compenso: '' },
    { nome: '', strumenti: ['Basso'], compenso: '' },
  ]);
});

test('senza formazione salvata ogni momento parte dal preventivo, in copie indipendenti', () => {
  const byMoment = getMomentLineups(quote);
  assert.deepEqual(byMoment, { 0: [{ nome: 'Luca', strumenti: ['Arpa'], compenso: '' }], 2: [{ nome: 'Luca', strumenti: ['Arpa'], compenso: '' }] });
  byMoment[0][0].strumenti.push('Voce');
  assert.deepEqual(byMoment[2][0].strumenti, ['Arpa']);
  assert.deepEqual(quote.formData.formazioneStrumenti[0], { strumento: 'Arpa', musicisti: ['Luca'] });
});

test('la formazione salvata per momento ha la precedenza, in qualsiasi formato, e i momenti nuovi usano il preventivo', () => {
  const rows = [{ nome: 'Anna', strumenti: ['Sax tenore', 'Clarinetto'], compenso: '250' }];
  const saved = serializeMomentLineups({ 0: rows, 1: [{ strumento: 'Tromba', musicisti: ['Paolo'], compensi: ['100'] }] });
  const byMoment = getMomentLineups(quote, saved, [{ index: 0 }, { index: 1 }, { index: 2 }]);
  assert.deepEqual(byMoment[0], rows);
  assert.deepEqual(byMoment[1], [{ nome: 'Paolo', strumenti: ['Tromba'], compenso: '100' }]);
  assert.deepEqual(byMoment[2], [{ nome: 'Luca', strumenti: ['Arpa'], compenso: '' }]);
});

test('una formazione salvata in precedenza (unico elenco) vale per ogni momento', () => {
  const legacy = [{ strumento: 'Tromba', musicisti: ['Paolo'], compensi: ['100'] }];
  const expected = [{ nome: 'Paolo', strumenti: ['Tromba'], compenso: '100' }];
  assert.deepEqual(getMomentLineups(quote, legacy), { 0: expected, 2: expected });
});
