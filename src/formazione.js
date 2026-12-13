export const STRUMENTI = [
  'Voce maschile', 'Voce femminile', 'Sax tenore', 'Sax contralto', 'Clarinetto',
  'Tromba', 'Trombone', 'Tuba', 'Sousafono', 'Fisarmonica', 'Diamonica',
  'Pianoforte', 'Organo Hammond', 'Banjo', 'Chitarra elettrica', 'Chitarra acustica',
  'Contrabbasso', 'Basso elettrico', 'Batteria', 'Percussioni', 'Washboard',
  'Violino', 'Viola', 'Violoncello', 'Arpa', 'Cantante lirica uomo',
  'Cantante lirica donna', 'DJ',
];

export const MUSICISTI = [
  'Giovanni Gargini', 'Matteo Spolveri', 'Mario Evangelista', 'Federico Calabretta',
  'Bernardo Sacconi', 'Charles Ferris', 'Glauco Benedetti', 'Moraldo Marcheschi',
  'Alessandra Cecala', 'Manrico Seghi', 'Lorenzo Ugolini', 'Pierre Do Sameiro',
  'Vittorio Fioramonti', 'Margherita Giorgi', 'Emiliano Tozzi', 'Jacopo Rugiadi',
  'Gabriele Stoppa', 'Alessio Bianchi', 'Giulia Galliani',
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
