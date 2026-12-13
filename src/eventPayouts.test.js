import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPayoutSummary, formatLongDate } from './eventPayouts.js';

const fees = (overrides = {}) => ({ cachet: '', dj: '', eventCoordinator: '', service: '', extra: '', ...overrides });

test('la data è scritta per esteso e una data non valida resta com\'è', () => {
  assert.equal(formatLongDate('2026-06-13'), '13 Giugno 2026');
  assert.equal(formatLongDate('da definire'), 'da definire');
});

test('il riepilogo elenca i compensi per ruolo, spese viaggio, cachet raggruppati, divisioni e quanto resta', () => {
  const text = buildPayoutSummary({
    date: '2026-06-13',
    location: 'Argentario',
    type: 'Matrimonio',
    people: [
      { name: 'Mario', fees: fees({ eventCoordinator: '150', service: '150' }), travel: 0 },
      { name: 'Alessandra', fees: fees({ cachet: '300' }), travel: 30 },
      { name: 'Mauro', fees: fees({ cachet: '300' }), travel: 0 },
      { name: 'Glauco', fees: fees({ cachet: '300', extra: '100' }), travel: 20 },
      { name: 'Hugolini', fees: fees({ cachet: '300' }), travel: 50 },
      { name: 'Gianni', fees: fees({ dj: '500' }), travel: 0 },
    ],
    extraFees: [{ voce: 'Cerimonia', compenso: '200' }, { voce: 'Brani', compenso: '' }],
    total: 3500,
    deposit: { amount: 1000, paid: true },
  });
  assert.equal(text, [
    '**EVENTO 13 Giugno 2026 - Argentario - Matrimonio**',
    '',
    'Event Coordinator: Mario 150€',
    'Service (fonica): Mario 150€',
    'Spese viaggio: 100€ (Alessandra 30€ - Glauco 20€ - Hugolini 50€)',
    'Cerimonia: 200€',
    'Paga 4 musicisti: 300€ a testa - 1200€',
    'Extra: Glauco 100€',
    'DJ: Gianni 500€',
    '',
    'TOT: 2400€',
    '**TOT da ricevere 2500€**',
    '',
    'Divisioni',
    'Mario: 300€',
    'Alessandra: 300€ + 30€ macchina',
    'Mauro: 300€',
    'Glauco: 400€ + 20€ macchina',
    'Hugolini: 300€ + 50€ macchina',
    'Gianni: 500€',
    'Cerimonia: 200€',
    '',
    'Acconto 1000€ (già pagato)',
    'Totale evento 3500€ - compensi 2400€ = resta 1100€',
  ].join('\n'));
});

test('cachet diversi restano righe separate; senza incasso noto mancano ricevuto e resto', () => {
  const text = buildPayoutSummary({
    date: '',
    location: 'Roma',
    type: '',
    people: [{ name: 'Anna', fees: fees({ cachet: '250' }), travel: 0 }, { name: 'Luca', fees: fees({ cachet: '300' }), travel: 0 }],
  });
  assert.match(text, /^\*\*EVENTO Roma\*\*/);
  assert.match(text, /Cachet Anna: 250€\nCachet Luca: 300€/);
  assert.ok(!text.includes('da ricevere') && !text.includes('resta'));
});
