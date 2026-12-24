export type Danger = 'deadly' | 'dangerous' | 'mild' | 'harmless' | 'unknown'

export interface Species {
  id: string
  scientificName: string
  commonName: string
  otherNames: string[]
  afrikaansName: string | null
  family: string
  danger: Danger
  venomType: string | null
  medicalNote: string | null
  adultLengthCm: [number, number] | null
  lookFor: string[]
  habitat: string
  range: string
  behaviour: string
  confusedWith: string[]
  sources: string[]
}

export interface Group {
  id: string
  name: string
  description: string
  danger: Danger
  note: string | null
}

export interface PhotoCredit {
  file: string
  credit: string
  license: string
  sourceUrl: string
}

export interface Guess {
  id: string
  p: number
}
