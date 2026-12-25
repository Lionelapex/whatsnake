import type { Remover } from './backend'

/** Kilometres between two places on the ground. */
export function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = Math.PI / 180
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Further than this, a remover is no real help. */
export const TOO_FAR = 150

/** The closest removers first. Somebody whose exact area is unknown counts when their province is close enough. */
export function closest(list: Remover[], me: { lat: number; lon: number }, max = 5): (Remover & { km: number })[] {
  return list
    .map((r) => ({ ...r, km: km(me, r) }))
    .filter((r) => r.km <= (r.exact ? TOO_FAR : TOO_FAR * 2))
    .sort((a, b) => Number(b.exact) - Number(a.exact) || a.km - b.km)
    .slice(0, max)
}

/** Places are rounded, so a distance is never shown as exact. */
export const about = (n: number) => (n < 15 ? 'less than 15 km away' : `about ${Math.round(n / 10) * 10} km away`)

/** "+27 (0)82 123-4567" becomes "+27821234567". Null if it is not a number with a country code. */
export function cleanPhone(text: string): string | null {
  const n = text.replace(/\(0\)/g, '').replace(/[\s().\-]/g, '').replace(/^00/, '+')
  return /^\+[1-9]\d{7,14}$/.test(n) ? n : null
}

/** A link people can add to the Thank you page. "facebook.com/me" becomes "https://facebook.com/me". Null if it is not a web address. */
export function cleanLink(text: string): string | null {
  const t = text.trim().replace(/^http:\/\//i, 'https://')
  const link = /^https:\/\//i.test(t) ? t.replace(/^https/i, 'https') : `https://${t}`
  return link.length <= 200 && /^https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}(\/[^\s<>"]*)?$/.test(link) ? link : null
}

export const DIAL: Record<string, string> = {
  DZ: '213', AO: '244', BJ: '229', BW: '267', BF: '226', BI: '257', CM: '237', CV: '238', CF: '236', TD: '235', KM: '269', CG: '242',
  CD: '243', CI: '225', DJ: '253', EG: '20', GQ: '240', ER: '291', SZ: '268', ET: '251', GA: '241', GM: '220', GH: '233', GN: '224',
  GW: '245', KE: '254', LS: '266', LR: '231', LY: '218', MG: '261', MW: '265', ML: '223', MR: '222', MU: '230', MA: '212', MZ: '258',
  NA: '264', NE: '227', NG: '234', RW: '250', ST: '239', SN: '221', SC: '248', SL: '232', SO: '252', ZA: '27', SS: '211', SD: '249',
  TZ: '255', TG: '228', TN: '216', UG: '256', ZM: '260', ZW: '263',
}
