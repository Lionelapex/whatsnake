import type { KeyValueStore } from './storage'
import type { Failure, FailReason, Result, ScanResult } from './types'

const KEY = 'snakeid.helperKey'
const LIST = 'snakeid.removers'

/** Snake removers and experts who signed up. There are no passwords: a random key on the phone is the proof. */
export interface HelperForm {
  name: string
  phone: string
  country: string
  area: string
  about: string
  removesSnakes: boolean
  namesPhotos: boolean
  otherHelp: boolean
  /** Show name, country, link and picture on the Thank you page. */
  thankMe: boolean
  link: string
  avatar: string | null
  charges: 'free' | 'fee' | 'depends'
  /** phone: where the phone was. area: the middle of a province or country. */
  place?: { lat: number; lon: number; from: 'phone' | 'area' }
}
export type HelperStatus = 'waiting' | 'approved' | 'refused'
export interface MyHelper extends HelperForm { status: HelperStatus; named: number; isOwner: boolean }
export interface Remover { name: string; phone: string; country: string; area: string; charges: HelperForm['charges'] | null; lat: number; lon: number; exact: boolean }
/** Somebody who signed up, as the owner of the app sees them. */
export interface SignUp { id: string; at: string; status: HelperStatus; name: string; phone: string | null; country: string; area: string; about: string | null; removesSnakes: boolean; namesPhotos: boolean; otherHelp: boolean; thankMe: boolean; link: string | null; avatar: string | null; named: number }
export interface Thanked { name: string; country: string; link: string | null; avatar: string | null; removesSnakes: boolean; namesPhotos: boolean; otherHelp: boolean; named: number }
/** Photos that everyone may see. `guess` is what the app thought, `classId` what two experts agreed on. */
export interface PublicPhotos { waiting: { file: string; url: string; guess: string }[]; named: { file: string; url: string; classId: string }[] }
export interface PhotoToName { file: string; url: string; results: ScanResult[]; suggested: string | null; lat: number | null; lon: number | null }
export type NameResult = 'saved' | 'agreed' | 'closed'

export const HELPER_TERMS = '2026-12-25'
const isKey = (k: string | null | undefined): k is string => !!k && /^[0-9a-f]{64}$/.test(k)
const fail = (reason: FailReason, message: string = reason): Failure => ({ ok: false, reason, message })

interface Deps {
  isConfigured: boolean
  store: KeyValueStore
  rpc: (name: string, args: object) => Promise<Result<unknown>>
  fn: (name: string, body?: object) => Promise<Result<unknown>>
}

export function createHelpers({ isConfigured, store, rpc, fn }: Deps) {
  const helperKey = () => { const k = store.getItem(KEY); return isKey(k) ? k : null }

  async function call<T>(name: string, args: object, turn: (data: any) => T): Promise<Result<T>> {
    if (!isConfigured) return fail('not_configured')
    const r = await rpc(name, args)
    return r.ok ? { ok: true, data: turn(r.data) } : r
  }

  async function join(f: HelperForm): Promise<Result<HelperStatus>> {
    if (!isConfigured) return fail('not_configured')
    const key = helperKey() ?? Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('')
    store.setItem(KEY, key) // before sending: if the answer gets lost, the same key is used again
    return call('register_helper', {
      p_key: key, p_name: f.name, p_phone: f.phone || null, p_country: f.country, p_area: f.area, p_about: f.about || null,
      p_removes_snakes: f.removesSnakes, p_names_photos: f.namesPhotos, p_other_help: f.otherHelp, p_charges: f.removesSnakes ? f.charges : null,
      p_thank_me: f.thankMe, p_link: f.link || null, p_avatar: f.avatar,
      p_lat: f.place?.lat ?? null, p_lon: f.place?.lon ?? null, p_place_from: f.place?.from ?? null, p_consent_version: HELPER_TERMS,
    }, (d) => d as HelperStatus)
  }

  /** Null: this phone has not signed up, or the sign-up is gone. */
  async function me(): Promise<Result<MyHelper | null>> {
    const key = helperKey()
    if (!key) return { ok: true, data: null }
    return call('my_helper', { p_key: key }, (d) => d && {
      status: d.status, name: d.name, phone: d.phone ?? '', country: d.country, area: d.area, about: d.about ?? '', isOwner: d.is_owner,
      removesSnakes: d.removes_snakes, namesPhotos: d.names_photos, otherHelp: d.other_help, thankMe: d.thank_me, link: d.link ?? '', avatar: d.avatar, charges: d.charges ?? 'depends', named: d.named,
      place: d.place_from ? { lat: d.lat, lon: d.lon, from: d.place_from } : undefined,
    })
  }

  async function leave(): Promise<Result<null>> {
    const key = helperKey()
    if (!key) return { ok: true, data: null }
    const r = await call('delete_helper', { p_key: key }, () => null)
    if (r.ok) store.removeItem(KEY)
    return r
  }

  /** For opening the sign-up on another phone. True if the key looks right. */
  function useHelperKey(key: string): boolean {
    if (!isKey(key)) return false
    store.setItem(KEY, key)
    return true
  }

  /** Approved removers. The last list stays on the phone, so it also works without signal. */
  async function removers(): Promise<Remover[]> {
    const r = await call('snake_removers', {}, (d) => (d as any[]).map((x): Remover => ({
      name: x.name, phone: x.phone, country: x.country, area: x.area, charges: x.charges, lat: Number(x.lat), lon: Number(x.lon), exact: x.place_from === 'phone',
    })))
    if (r.ok) {
      store.setItem(LIST, JSON.stringify(r.data))
      return r.data
    }
    try {
      const old: unknown = JSON.parse(store.getItem(LIST) ?? '[]')
      return Array.isArray(old) ? old : []
    } catch {
      return []
    }
  }

  async function photosToName(): Promise<Result<{ total: number; photos: PhotoToName[] }>> {
    const key = helperKey()
    if (!isConfigured) return fail('not_configured')
    if (!key) return fail('forbidden')
    const r = await fn('photos-to-name', { key })
    return r.ok ? { ok: true, data: r.data as { total: number; photos: PhotoToName[] } } : r
  }

  /** `classId` null: the expert cannot tell. */
  const namePhoto = async (file: string, classId: string | null): Promise<Result<NameResult>> =>
    call('name_photo', { p_key: helperKey(), p_file: file, p_class_id: classId }, (d) => d as NameResult)

  const publicPhotos = async (): Promise<Result<PublicPhotos>> => {
    if (!isConfigured) return fail('not_configured')
    const r = await fn('photos-to-name')
    return r.ok ? { ok: true, data: {
      waiting: (r.data as any).waiting,
      named: (r.data as any).named.map((p: any) => ({ file: p.file, url: p.url, classId: p.class_id })),
    } } : r
  }

  const thanks = () => call('people_to_thank', {}, (d) => (d as any[]).map((x): Thanked => ({
    name: x.name, country: x.country, link: x.link, avatar: x.avatar, removesSnakes: x.removes_snakes, namesPhotos: x.names_photos, otherHelp: x.other_help, named: x.named,
  })))

  /** Only for the owner of the app. */
  const signUps = () => call('owner_sign_ups', { p_key: helperKey() }, (d) => (d as any[]).map((x): SignUp => ({
    id: x.id, at: x.created_at, status: x.status, name: x.name, phone: x.phone, country: x.country, area: x.area, about: x.about,
    removesSnakes: x.removes_snakes, namesPhotos: x.names_photos, otherHelp: x.other_help, thankMe: x.thank_me, link: x.link, avatar: x.avatar, named: x.named,
  })))
  const decide = (id: string, approve: boolean) => call('owner_decide', { p_key: helperKey(), p_id: id, p_approve: approve }, (d) => d as boolean)

  return { publicPhotos, thanks, signUps, decide, join, me, leave, helperKey, useHelperKey, removers, photosToName, namePhoto }
}
