import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flattenFormazione, getStrumentiFormazione } from './formazione.js';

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
