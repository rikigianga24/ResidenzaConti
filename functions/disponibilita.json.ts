// Cloudflare Pages Function: serve /disponibilita.json leggendo l'iCal di Booking.
// Il link iCal è privato: sta SOLO nella variabile segreta ICAL_URL di Cloudflare
// (Pages → Settings → Variables and Secrets), mai nel repository.
// Nel JSON finiscono solo le date occupate (vedi scripts/ical-parser.ts).
import { estraiPeriodi, pulisci } from '../scripts/ical-parser.ts';

const DURATA_CACHE_S = 1800; // 30 minuti: Booking non va interrogato a ogni visita

interface Ambiente { ICAL_URL?: string }

const intestazioni = (cache: string) => ({
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': cache,
});

export const onRequestGet = async (contesto: { request: Request; env: Ambiente }): Promise<Response> => {
  const { request, env } = contesto;
  if (!env.ICAL_URL) {
    return new Response('{"errore":"calendario non configurato"}', { status: 503, headers: intestazioni('no-store') });
  }

  const cache = (caches as unknown as { default: Cache }).default;
  const chiave = new Request(new URL(request.url).origin + '/disponibilita.json');
  const inCache = await cache.match(chiave);
  if (inCache) return inCache;

  try {
    const r = await fetch(env.ICAL_URL, { signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const ics = await r.text();
    if (!ics.includes('BEGIN:VCALENDAR')) throw new Error('risposta non iCal');
    const corpo = JSON.stringify({ aggiornatoIl: new Date().toISOString(), occupati: pulisci(estraiPeriodi(ics)) });
    const risposta = new Response(corpo, { headers: intestazioni(`public, max-age=${DURATA_CACHE_S}`) });
    await cache.put(chiave, risposta.clone());
    return risposta;
  } catch {
    // il calendario non è raggiungibile: la pagina mostra il messaggio di ripiego
    return new Response('{"errore":"calendario non disponibile"}', { status: 503, headers: intestazioni('no-store') });
  }
};
