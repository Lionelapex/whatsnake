export const COUNTRIES: Record<string, string> = {
  DZ: 'Algeria', AO: 'Angola', BJ: 'Benin', BW: 'Botswana', BF: 'Burkina Faso', BI: 'Burundi', CM: 'Cameroon', CV: 'Cape Verde',
  CF: 'Central African Republic', TD: 'Chad', KM: 'Comoros', CG: 'Congo', CD: 'Congo (DRC)', CI: 'Côte d’Ivoire', DJ: 'Djibouti',
  EG: 'Egypt', GQ: 'Equatorial Guinea', ER: 'Eritrea', SZ: 'Eswatini', ET: 'Ethiopia', GA: 'Gabon', GM: 'Gambia', GH: 'Ghana',
  GN: 'Guinea', GW: 'Guinea-Bissau', KE: 'Kenya', LS: 'Lesotho', LR: 'Liberia', LY: 'Libya', MG: 'Madagascar', MW: 'Malawi',
  ML: 'Mali', MR: 'Mauritania', MU: 'Mauritius', MA: 'Morocco', MZ: 'Mozambique', NA: 'Namibia', NE: 'Niger', NG: 'Nigeria',
  RW: 'Rwanda', ST: 'São Tomé and Príncipe', SN: 'Senegal', SC: 'Seychelles', SL: 'Sierra Leone', SO: 'Somalia', ZA: 'South Africa',
  SS: 'South Sudan', SD: 'Sudan', TZ: 'Tanzania', TG: 'Togo', TN: 'Tunisia', UG: 'Uganda', ZM: 'Zambia', ZW: 'Zimbabwe',
}

const ZONES: Record<string, string> = {
  Algiers: 'DZ', Luanda: 'AO', 'Porto-Novo': 'BJ', Gaborone: 'BW', Ouagadougou: 'BF', Bujumbura: 'BI', Douala: 'CM', Cape_Verde: 'CV',
  Bangui: 'CF', Ndjamena: 'TD', Comoro: 'KM', Brazzaville: 'CG', Kinshasa: 'CD', Lubumbashi: 'CD', Djibouti: 'DJ', Cairo: 'EG',
  Malabo: 'GQ', Asmara: 'ER', Asmera: 'ER', Mbabane: 'SZ', Addis_Ababa: 'ET', Libreville: 'GA', Banjul: 'GM', Accra: 'GH',
  Conakry: 'GN', Bissau: 'GW', Maseru: 'LS', Monrovia: 'LR', Tripoli: 'LY', Antananarivo: 'MG', Blantyre: 'MW', Bamako: 'ML',
  Nouakchott: 'MR', Mauritius: 'MU', Casablanca: 'MA', Windhoek: 'NA', Niamey: 'NE', Kigali: 'RW', Sao_Tome: 'ST', Dakar: 'SN',
  Mahe: 'SC', Freetown: 'SL', Mogadishu: 'SO', Juba: 'SS', Khartoum: 'SD', Dar_es_Salaam: 'TZ', Lome: 'TG', Tunis: 'TN',
  Kampala: 'UG', Lusaka: 'ZM', Harare: 'ZW',
}

/**
 * The phone's clock setting says more about where it is than its language: many phones in Zambia are set to UK or US English.
 * Some phones report one city for several countries (Nairobi, Lagos, Abidjan, Maputo and Johannesburg are the usual ones). For
 * those the language region must agree, or the person is asked: another country's number is worse than none.
 */
export function guessCountry(timeZone: string, language: string): string | null {
  const known = ZONES[timeZone.split('/').pop() ?? '']
  if (known) return known
  const region = language.split('-').pop()?.toUpperCase() ?? ''
  return language.includes('-') && COUNTRIES[region] ? region : null
}
