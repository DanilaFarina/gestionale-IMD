export const PRICE_ROUNDING_STEP = 50;

export function roundPrice(value, step = PRICE_ROUNDING_STEP) {
  const amount = Number(value) || 0;
  if (amount === 0) return 0;

  const lower = Math.floor(amount / step) * step;
  const upper = lower + step;

  return amount - lower < upper - amount ? lower : upper;
}

// Calcoli del preventivo (il "Riepilogo Interno" / Excel) a partire dai dati del form
export function calculateQuote(formData) {
  const n = v => Number(v) || 0;
  const costiMusicisti = n(formData.numMusicisti) * n(formData.cachetMusicista);
  const costoCerimonia = n(formData.costoCerimonia);
  const costoExtra = n(formData.costoExtra);
  const costiImpianti = n(formData.numImpianti) * n(formData.costoImpianto);
  const costoDj = n(formData.costoDj);
  const costoBraniRichiesta = formData.usaBraniRichiesta ? n(formData.costoBraniRichiesta) : 0;
  const costiCoordinator = formData.usaCoordinator ? n(formData.costoCoordinator) : 0;

  // Trasferta
  const distanzaEffettiva = formData.andataRitorno ? n(formData.distanzaKm) * 2 : n(formData.distanzaKm);
  const litriNecessari = n(formData.consumoMedio) > 0 ? distanzaEffettiva / n(formData.consumoMedio) : 0;
  const costoCarburante = formData.usaTrasferta
    ? Math.round(litriNecessari * n(formData.prezzoBenzina) * n(formData.numMacchine))
    : 0;

  // Pedaggio autostradale (~0.08 €/km media autostrade italiane)
  const pedaggioStimato = formData.usaTrasferta && formData.inclPedaggio
    ? (formData.pedaggioAutoCalc
        ? Math.round(distanzaEffettiva * 0.08 * n(formData.numMacchine))
        : n(formData.pedaggioManuale))
    : 0;

  const costoTrasferta = formData.usaTrasferta ? costoCarburante + pedaggioStimato : 0;

  // Pernottamento
  const costoPernottamento = formData.usaPernottamento
    ? n(formData.numNotti) * n(formData.prezzoPerNotte) * n(formData.numMusicisti)
    : 0;

  // Prezzo servizi (base)
  const totaleCostiBase = costiMusicisti + costoCerimonia + costoExtra + costiImpianti + costoDj + costoBraniRichiesta + costiCoordinator;

  // 1. Maggiorazione agenzia come divisore sui servizi
  const prezzoServiziMaggiorato = formData.usaMaggAgenzia
    ? totaleCostiBase / (1 - n(formData.percMaggAgenzia) / 100)
    : totaleCostiBase;
  const maggiorazioneAgenziaVal = prezzoServiziMaggiorato - totaleCostiBase;

  // 2. Prezzo finale = servizi maggiorati + trasferta, FTM prima poi WP
  let prezzoFinaleRaw = prezzoServiziMaggiorato + costoTrasferta + costoPernottamento;
  const preCommFTM = prezzoFinaleRaw;
  if (formData.usaCommFTM) prezzoFinaleRaw = prezzoFinaleRaw / (1 - n(formData.percCommFTM) / 100);
  const commissioneFTMVal = prezzoFinaleRaw - preCommFTM;
  const preCommWP = prezzoFinaleRaw;
  if (formData.usaCommWP) prezzoFinaleRaw = prezzoFinaleRaw / (1 - n(formData.percCommWP) / 100);
  const commissioneWPVal = prezzoFinaleRaw - preCommWP;

  // 3. Tutti i prezzi finali vengono approssimati al multiplo di 50 piu vicino.
  const prezzoFinale = roundPrice(prezzoFinaleRaw);
  const prezzoLordo = roundPrice(prezzoFinale / 0.6);
  const scontoPerTe = roundPrice(prezzoLordo * n(formData.sconto));
  const margineAgenzia = prezzoFinale
    - totaleCostiBase
    - costoTrasferta
    - costoPernottamento
    - commissioneFTMVal
    - commissioneWPVal;

  return {
    costiMusicisti,
    costoCerimonia,
    costoExtra,
    costiImpianti,
    costoDj,
    costoBraniRichiesta,
    costiCoordinator,
    distanzaEffettiva,
    litriNecessari,
    costoCarburante,
    pedaggioStimato,
    costoTrasferta,
    costoPernottamento,
    totaleCostiBase,
    maggiorazioneAgenziaVal,
    commissioneWPVal,
    commissioneFTMVal,
    prezzoFinale,
    prezzoLordo,
    scontoPerTe,
    margineAgenzia
  };
}
