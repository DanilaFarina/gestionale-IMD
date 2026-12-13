import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getEventMoments, getEventPeople, getExtraFees, getMomentLineups, getPersonFees, getRoleFees, getSavedFees, getTravelRefund, getUnassignedRoleFees, groupsToMusicians, renameFees, serializeMomentLineups } from './eventLineup.js';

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

const pricedQuote = {
  formData: {
    cachetMusicista: 200,
    usaCoordinator: true,
    costoCoordinator: 50,
    numImpianti: 2,
    costoImpianto: 50,
    costoDj: 150,
    costoCerimonia: 300,
    costoExtra: 80,
    usaBraniRichiesta: true,
    costoBraniRichiesta: 50,
    formazioneStrumenti: [{ strumento: 'Sax tenore', musicisti: ['Anna', 'Luca'] }, { strumento: 'Clarinetto', musicisti: ['Anna'] }, { strumento: 'DJ', musicisti: ['Gianni'] }, { strumento: 'Arpa', musicisti: [] }],
    momenti: [{ titolo: 'Cerimonia' }, { titolo: 'Cena' }],
  },
};

test('le persone coinvolte compaiono una volta sola a prescindere dai momenti, con strumenti e ruoli', () => {
  const byMoment = {
    0: [{ nome: 'Anna', strumenti: ['Sax tenore'] }, { nome: '', strumenti: ['Arpa'] }],
    1: [{ nome: ' Anna ', strumenti: ['Clarinetto'], eventCoordinator: true }, { nome: 'Gianni', strumenti: ['DJ'] }, { nome: '', strumenti: [] }, { nome: '', strumenti: [] }],
  };
  const { people, unnamed } = getEventPeople(byMoment);
  assert.deepEqual(people, [
    { name: 'Anna', instruments: ['Sax tenore', 'Clarinetto'], dj: false, eventCoordinator: true, service: false, extra: false },
    { name: 'Gianni', instruments: ['DJ'], dj: true, eventCoordinator: false, service: false, extra: false },
  ]);
  assert.equal(unnamed, 2);
});

test('cachet e compensi di ruolo sono separati e partono dal preventivo; chi fa solo il DJ non ha cachet', () => {
  const fd = pricedQuote.formData;
  const anna = { name: 'Anna', instruments: ['Sax tenore'], dj: false, eventCoordinator: true, service: true, extra: true };
  assert.deepEqual(getPersonFees(anna, {}, fd), { cachet: '200', dj: '', eventCoordinator: '50', service: '100', extra: '80' });
  const gianni = { name: 'Gianni', instruments: ['DJ'], dj: true, eventCoordinator: false, service: false };
  assert.deepEqual(getPersonFees(gianni, {}, fd), { cachet: '', dj: '150', eventCoordinator: '', service: '', extra: '' });
  const djAndSax = { ...gianni, instruments: ['DJ', 'Sax tenore'] };
  assert.deepEqual(getPersonFees(djAndSax, {}, fd), { cachet: '200', dj: '150', eventCoordinator: '', service: '', extra: '' });
  assert.deepEqual(getPersonFees(anna, { Anna: { cachet: '', service: '80' } }, fd), { cachet: '', dj: '', eventCoordinator: '50', service: '80', extra: '80' });
  assert.equal(getPersonFees(anna, {}, {}).cachet, '');
  assert.equal(getRoleFees({ usaCoordinator: false, costoCoordinator: 50 }).eventCoordinator, 0);
});

test('i compensi salvati hanno la precedenza; le formazioni salvate prima sommano i compensi scritti per persona', () => {
  assert.deepEqual(getSavedFees(pricedQuote, serializeMomentLineups({}, { compensi: { Anna: { cachet: '10' } } })), { Anna: { cachet: '10' } });
  assert.deepEqual(getSavedFees(pricedQuote), {});
  const legacy = serializeMomentLineups({
    0: [{ nome: 'Anna', strumenti: ['Sax tenore'], compenso: '250' }, { nome: 'Luca', strumenti: [], compenso: '' }],
    1: [{ nome: 'Anna', strumenti: ['Sax tenore'], compenso: '100' }],
  });
  assert.deepEqual(getSavedFees(pricedQuote, legacy), { Anna: { cachet: '350' } });
});

test('se un musicista viene sostituito da un altro il compenso lo segue, altrimenti resta dov\'è', () => {
  const before = { 0: [{ nome: 'Anna', strumenti: [] }], 1: [{ nome: 'Luca', strumenti: [] }] };
  const compensi = { Anna: { cachet: '200' } };
  assert.deepEqual(renameFees(compensi, before, { ...before, 0: [{ nome: 'Anna Rossi', strumenti: [] }] }), { 'Anna Rossi': { cachet: '200' } });
  assert.equal(renameFees(compensi, before, { ...before, 1: [{ nome: 'Luca', strumenti: [] }, { nome: 'Paolo', strumenti: [] }] }), compensi);
  assert.equal(renameFees(compensi, before, { ...before, 1: [{ nome: 'Anna', strumenti: [] }] }), compensi);
});

test('i compensi extra (cerimonia, brani su richiesta; l\'extra è un ruolo) partono dal preventivo; quelli salvati hanno la precedenza', () => {
  assert.deepEqual(getExtraFees(pricedQuote), [{ voce: 'Cerimonia', compenso: '300' }, { voce: 'Brani su richiesta', compenso: '50' }]);
  assert.deepEqual(getExtraFees(pricedQuote, serializeMomentLineups({}, { altriCompensi: [{ voce: 'Altro', compenso: '10' }] })), [{ voce: 'Altro', compenso: '10' }]);
  assert.deepEqual(getExtraFees(pricedQuote, serializeMomentLineups({}, { altriCompensi: [] })), []);
});

test('i ruoli del preventivo senza musicista assegnato vengono segnalati', () => {
  const fees = getRoleFees(pricedQuote.formData);
  assert.deepEqual(fees, { eventCoordinator: 50, service: 100, extra: 80, dj: 150 });
  const rows = { 0: [{ nome: 'Gianni', strumenti: ['DJ'], eventCoordinator: true }], 1: [] };
  assert.deepEqual(getUnassignedRoleFees(rows, fees), [{ label: 'Service (impianti audio)', amount: 100 }, { label: 'Extra', amount: 80 }]);
});

test('il rimborso trasferta è per persona e, se attivo, parte dal costo di trasferta del preventivo per auto', () => {
  const fd = { usaTrasferta: true, numMacchine: 2, distanzaKm: 100, andataRitorno: true, consumoMedio: 20, prezzoBenzina: 2 };
  const anna = { name: 'Anna' };
  assert.deepEqual(getTravelRefund(anna, {}, fd), { active: false, amount: '20' });
  assert.deepEqual(getTravelRefund(anna, { Anna: { rimborsoTrasferta: true, trasferta: '35' } }, fd), { active: true, amount: '35' });
  assert.deepEqual(getTravelRefund(anna, { Anna: { rimborsoTrasferta: true } }, { ...fd, usaTrasferta: false }), { active: true, amount: '' });
});
