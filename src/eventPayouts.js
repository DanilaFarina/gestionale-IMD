const n = value => Number(value) || 0;
const money = value => `${n(value).toLocaleString('it-IT', { maximumFractionDigits: 2 })}€`;

const MONTHS = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];

// "2026-06-13" -> "13 Giugno 2026"; una data non valida resta com'è
export function formatLongDate(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate || '');
  return match ? `${Number(match[3])} ${MONTHS[Number(match[2]) - 1]} ${match[1]}` : isoDate || '';
}

const FEE_FIELDS = ['cachet', 'dj', 'eventCoordinator', 'service', 'extra'];
const personFee = person => FEE_FIELDS.reduce((acc, field) => acc + n(person.fees[field]), 0);

// Somma di tutti i compensi: per persona (ruoli e cachet, più rimborso trasferta) e voci non legate a una persona
export function getPayoutTotal({ people, extraFees = [] }) {
  return people.reduce((acc, person) => acc + personFee(person) + n(person.travel), 0) + extraFees.reduce((acc, item) => acc + n(item.compenso), 0);
}

// Utile per l'agenzia: ciò che resta del totale dell'evento dopo compensi e costi (commissioni, pernottamento)
export function getAgencyProfit(total, payouts, costs = []) {
  return n(total) - n(payouts) - costs.reduce((acc, cost) => acc + n(cost.amount), 0);
}

const ROLE_LINES = [['eventCoordinator', 'Event Coordinator'], ['service', 'Service (fonica)']];
const LATE_ROLE_LINES = [['extra', 'Extra'], ['dj', 'DJ']];

// Riepilogo dei soldi da dare a ciascuno, come testo da copiare.
// people: [{ name, fees: { cachet, dj, eventCoordinator, service, extra }, travel }]; extraFees: [{ voce, compenso }]
// Il testo va mandato alle persone: niente utile dell'agenzia né costi interni (commissioni, pernottamento).
// total è l'incasso dell'evento e deposit l'acconto ({ amount, paid }); omessi per gli eventi senza un incasso noto
export function buildPayoutSummary({ date, location, type, people, extraFees = [], total = null, deposit = null }) {
  const lines = [`**EVENTO ${[formatLongDate(date), location, type].filter(Boolean).join(' - ')}**`, ''];
  const roleLine = ([role, label]) => {
    const entries = people.filter(person => n(person.fees[role]) > 0);
    if (!entries.length) return [];
    const sum = entries.reduce((acc, person) => acc + n(person.fees[role]), 0);
    return [`${label}: ${entries.map(person => `${person.name} ${money(person.fees[role])}`).join(' - ')}${entries.length > 1 ? ` (${money(sum)})` : ''}`];
  };

  const travelers = people.filter(person => n(person.travel) > 0);
  const extras = extraFees.filter(fee => n(fee.compenso) > 0);
  const cachets = people.filter(person => n(person.fees.cachet) > 0);
  const cachetGroups = new Map();
  for (const person of cachets) {
    const amount = n(person.fees.cachet);
    cachetGroups.set(amount, [...(cachetGroups.get(amount) || []), person]);
  }

  lines.push(...ROLE_LINES.flatMap(roleLine));
  if (travelers.length) lines.push(`Spese viaggio: ${money(travelers.reduce((acc, person) => acc + n(person.travel), 0))} (${travelers.map(person => `${person.name} ${money(person.travel)}`).join(' - ')})`);
  lines.push(...extras.map(fee => `${fee.voce.trim() || 'Altro'}: ${money(fee.compenso)}`));
  for (const [amount, group] of cachetGroups) {
    lines.push(group.length > 1
      ? `Paga ${group.length} musicisti: ${money(amount)} a testa - ${money(amount * group.length)}`
      : `Cachet ${group[0].name}: ${money(amount)}`);
  }
  lines.push(...LATE_ROLE_LINES.flatMap(roleLine));

  const totalPayouts = getPayoutTotal({ people, extraFees });
  lines.push('', `TOT: ${money(totalPayouts)}`);
  if (total !== null) lines.push(`**TOT da ricevere ${money(total - n(deposit?.amount))}**`);

  lines.push('', 'Divisioni');
  for (const person of people) {
    const amount = personFee(person);
    if (!amount && !n(person.travel)) continue;
    lines.push(`${person.name}: ${[amount && money(amount), n(person.travel) && `${money(person.travel)} macchina`].filter(Boolean).join(' + ')}`);
  }
  lines.push(...extras.map(item => `${item.voce.trim() || 'Altro'}: ${money(item.compenso)}`));

  if (total !== null && deposit) lines.push('', `Acconto ${money(deposit.amount)} (${deposit.paid ? 'già pagato' : 'non ancora pagato'})`);
  return lines.join('\n');
}
