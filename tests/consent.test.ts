import { expect, test } from 'vitest'
import { parseAgreement, TERMS_VERSION } from '../src/lib/consent'

const at = '2026-12-24T10:00:00.000Z'
test('nothing saved, or a damaged record, never counts as agreeing', () => {
  for (const raw of [null, '', '{', '[]', 'true', '{}', JSON.stringify({ version: TERMS_VERSION })])
    expect(parseAgreement(raw)).toBeNull()
})
test('agreeing to older terms is asked again', () => {
  expect(parseAgreement(JSON.stringify({ version: '2020-01-01', at }))).toBeNull()
})
test('agreeing is remembered', () => {
  expect(parseAgreement(JSON.stringify({ version: TERMS_VERSION, at }))).toEqual({ version: TERMS_VERSION, at })
})
