import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFormazione, flattenFormazione, getStrumentiFormazione } from './formazione.js';

test('raggruppa i dati precedenti senza perdere strumenti o nomi', () => {
  const formazione = [
    { nome: 'Anna', strumento: 'Sax' },
    { nome: 'Luca', strumento: 'Tromba' },
    { nome: 'Sara', strumento: 'Sax' },
    { nome: 'Paolo', strumento: '' },
    { nome: '', strumento: 'Arpa' },
  ];
  assert.deepEqual(getStrumentiFormazione({ formazione }), [
    { strumento: 'Sax', musicisti: ['Anna', 'Sara'] },
    { strumento: 'Tromba', musicisti: ['Luca'] },
    { strumento: '', musicisti: ['Paolo'] },
    { strumento: 'Arpa', musicisti: [] },
  ]);
});

test('mantiene strumenti senza musicisti e più musicisti per il calendario', () => {
  const gruppi = [
    { strumento: 'Sax tenore', musicisti: ['Anna', 'Luca'] },
    { strumento: 'Arpa', musicisti: [] },
  ];
  assert.deepEqual(flattenFormazione(gruppi), [
    { nome: 'Anna', strumento: 'Sax tenore' },
    { nome: 'Luca', strumento: 'Sax tenore' },
    { nome: '', strumento: 'Arpa' },
  ]);
  assert.deepEqual(getStrumentiFormazione({ formazioneStrumenti: gruppi }), gruppi);
});

test('trasferisce formazione e compensi senza toccare gli altri dati della versione', () => {
  const source = { formazione: [{ nome: 'Anna', strumento: 'Sax' }], formazioneStrumenti: [{ strumento: 'Sax', musicisti: ['Anna'], compensi: ['250'] }] };
  const target = { formazione: [{ nome: 'Luca', strumento: 'Arpa' }], client: 'Cliente', musicianPayments: [{ base: 100 }] };
  assert.deepEqual(copyFormazione(source, target), { ...source, client: 'Cliente', musicianPayments: [{ base: 100 }] });
  assert.deepEqual(copyFormazione({}, target), { client: 'Cliente', musicianPayments: [{ base: 100 }] });
});
