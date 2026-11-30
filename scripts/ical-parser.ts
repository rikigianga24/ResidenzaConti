// Lettura del calendario iCal di Booking: tiene SOLO le date occupate.
// Usato da scripts/sync-ical.ts (job) e da functions/disponibilita.json.ts (Cloudflare Pages).

export interface Periodo {
  dal: string; // AAAA-MM-GG, primo giorno occupato
  al: string; // AAAA-MM-GG, giorno di partenza (escluso)
}

/** Righe iCal "srotolate": le righe che iniziano con spazio continuano la precedente (RFC 5545). */
function righe(testo: string): string[] {
  return testo.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
}

/** DTSTART;VALUE=DATE:20260704 oppure DTSTART:20260704T140000Z → '2026-07-04' */
function data(valore: string): string {
  const m = valore.match(/(\d{4})(\d{2})(\d{2})/);
  if (!m) throw new Error(`Data iCal non valida: ${valore}`);
  return `${m[1]}-${m[2]}-${m[3]}`;
}

export function estraiPeriodi(ics: string): Periodo[] {
  const periodi: Periodo[] = [];
  let corrente: Partial<Periodo> | null = null;
  for (const riga of righe(ics)) {
    if (riga === 'BEGIN:VEVENT') corrente = {};
    else if (riga === 'END:VEVENT') {
      if (corrente?.dal && corrente.al) periodi.push(corrente as Periodo);
      corrente = null;
    } else if (corrente) {
      // si leggono SOLO le date: SUMMARY, DESCRIPTION ecc. vengono ignorati
      const [chiave, ...resto] = riga.split(':');
      const valore = resto.join(':');
      if (chiave.startsWith('DTSTART')) corrente.dal = data(valore);
      else if (chiave.startsWith('DTEND')) corrente.al = data(valore);
    }
  }
  return periodi;
}

/** Tiene solo i periodi non ancora finiti, ordinati e uniti se contigui. */
export function pulisci(periodi: Periodo[]): Periodo[] {
  const oggi = new Date().toISOString().slice(0, 10);
  const ordinati = periodi.filter((p) => p.al > oggi && p.al > p.dal).sort((a, b) => a.dal.localeCompare(b.dal));
  const uniti: Periodo[] = [];
  for (const p of ordinati) {
    const ultimo = uniti.at(-1);
    if (ultimo && p.dal <= ultimo.al) ultimo.al = p.al > ultimo.al ? p.al : ultimo.al;
    else uniti.push({ ...p });
  }
  return uniti;
}
