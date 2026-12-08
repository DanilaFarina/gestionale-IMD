export const STRUMENTI = [
  'Voce maschile', 'Voce femminile', 'Sax tenore', 'Sax contralto', 'Clarinetto',
  'Tromba', 'Trombone', 'Tuba', 'Sousafono', 'Fisarmonica', 'Diamonica',
  'Pianoforte', 'Organo Hammond', 'Banjo', 'Chitarra elettrica', 'Chitarra acustica',
  'Contrabbasso', 'Basso elettrico', 'Batteria', 'Percussioni', 'Washboard',
  'Violino', 'Viola', 'Violoncello', 'Arpa', 'Cantante lirica uomo',
  'Cantante lirica donna',
];

export function getStrumentiFormazione(formData) {
  if (Array.isArray(formData.formazioneStrumenti)) return formData.formazioneStrumenti;

  const gruppi = [];
  for (const musicista of formData.formazione || []) {
    const strumento = musicista.strumento || '';
    let gruppo = strumento && gruppi.find(item => item.strumento === strumento);
    if (!gruppo) {
      gruppo = { strumento, musicisti: [] };
      gruppi.push(gruppo);
    }
    if (musicista.nome) gruppo.musicisti.push(musicista.nome);
  }
  return gruppi;
}

export function flattenFormazione(gruppi) {
  return gruppi.flatMap(({ strumento, musicisti }) =>
    (musicisti.length ? musicisti : ['']).map(nome => ({ nome, strumento }))
  );
}

export function copyFormazione(source, destination) {
  const { formazione, formazioneStrumenti, ...rest } = destination;
  void formazione;
  void formazioneStrumenti;
  return {
    ...rest,
    ...('formazione' in source ? { formazione: source.formazione } : {}),
    ...('formazioneStrumenti' in source ? { formazioneStrumenti: source.formazioneStrumenti } : {}),
  };
}
