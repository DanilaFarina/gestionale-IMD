import { getStrumentiFormazione } from './formazione.js';
import { getEventDate } from './quoteVersions.js';

// Riga riepilogativa di un evento; non include i compensi dei musicisti
// lineup: formazione salvata nel Gestionale eventi; se manca si usa quella del preventivo
export function getEventSummary(quote, lineup) {
  const fd = quote.formData || {};
  const contract = fd.contractData || {};
  const isoDate = getEventDate(quote);
  return {
    date: isoDate ? isoDate.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$3/$2/$1') : 'Da definire',
    client: contract.nomeCliente || quote.client || 'Cliente da definire',
    location: contract.nomeLocation || fd.nomeLocation || contract.indirizzoLocation || fd.address || quote.location || 'Da definire',
    confirmed: quote.status === 'Approvato',
    frontman: contract.nomeFrontman || fd.nomeFrontman || 'Da definire',
    formation: (lineup || getStrumentiFormazione(fd)).map(({ strumento, musicisti }) => {
      const names = musicisti.filter(nome => nome.trim());
      return `${strumento || 'Strumento da definire'}: ${names.length ? names.join(', ') : 'Musicisti da definire'}`;
    }),
  };
}
