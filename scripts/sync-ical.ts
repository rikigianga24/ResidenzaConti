// Job sul VPS: scarica il calendario iCal di Booking.com e scrive disponibilita.json
// con SOLO le date occupate (nessun dato degli ospiti).
//
// Perché sul server e non nel browser: Booking blocca le richieste cross-origin (CORS)
// e il link iCal è privato, quindi non deve mai finire nel codice del sito.
//
// Uso (Node ≥ 22.18 esegue TypeScript direttamente):
//   node scripts/sync-ical.ts
// Variabili d'ambiente (file .env fuori dal repository, MAI committato):
//   ICAL_URL      link iCal esportato da Booking (Extranet → Tariffe e disponibilità → Sincronizza calendari)
//   OUTPUT_FILE   percorso del JSON da scrivere (es. /var/www/residenzaconti/disponibilita.json)
// Con cron, ogni 30 minuti, come utente non privilegiato:
//   */30 * * * * cd /opt/residenzaconti && node --env-file=.env scripts/sync-ical.ts
import { writeFile, rename } from 'node:fs/promises';
import { estraiPeriodi, pulisci } from './ical-parser.ts';

const ICAL_URL = process.env.ICAL_URL;
const OUTPUT_FILE = process.env.OUTPUT_FILE ?? 'public/disponibilita.json';

if (!ICAL_URL) {
  console.error('Manca ICAL_URL (vedi commento in testa al file).');
  process.exit(1);
}

const risposta = await fetch(ICAL_URL, { signal: AbortSignal.timeout(30_000) });
if (!risposta.ok) {
  // in caso di errore NON si sovrascrive il file: resta l'ultimo calendario valido
  console.error(`Download iCal fallito: HTTP ${risposta.status}`);
  process.exit(1);
}
const ics = await risposta.text();
if (!ics.includes('BEGIN:VCALENDAR')) {
  console.error('La risposta non sembra un calendario iCal.');
  process.exit(1);
}

const json = JSON.stringify({ aggiornatoIl: new Date().toISOString(), occupati: pulisci(estraiPeriodi(ics)) }, null, 2);
// scrittura atomica: prima un file temporaneo, poi rename (nginx non legge mai un file a metà)
const tmp = `${OUTPUT_FILE}.tmp`;
await writeFile(tmp, json + '\n', 'utf8');
await rename(tmp, OUTPUT_FILE);
console.log(`Scritto ${OUTPUT_FILE}`);
