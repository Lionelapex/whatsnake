/**
 * One camera connection for the whole app. Android remembers "allow", so there the camera closes as soon as its screen does.
 * iPhones can ask again each time the camera is opened, so there it is paused instead, and closed for good after a short while.
 */
const KEEP_MS = 3 * 60_000
const live = (s: MediaStream) => s.getVideoTracks().some((t) => t.readyState === 'live')

let current: Promise<MediaStream> | null = null
let users = 0
let timer: ReturnType<typeof setTimeout> | undefined

const remembered = async () => {
  try {
    return (await navigator.permissions.query({ name: 'camera' as PermissionName })).state === 'granted'
  } catch {
    return false
  }
}

const close = () => {
  clearTimeout(timer)
  const old = current
  current = null
  old?.then((s) => s.getTracks().forEach((t) => t.stop())).catch(() => {})
}

const open = () => {
  const p = navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } },
  })
  current = p
  p.catch(() => { if (current === p) current = null })
  return p
}

/** Each call needs one matching releaseCamera(), also when it fails. */
export async function openCamera(): Promise<MediaStream> {
  users++
  clearTimeout(timer)
  let s = await (current ?? open())
  if (!live(s)) s = await open()
  if (users) s.getVideoTracks().forEach((t) => { t.enabled = true })
  return s
}

export async function releaseCamera(): Promise<void> {
  users = Math.max(0, users - 1)
  if (users) return
  const s = await current?.catch(() => null)
  if (!s || users) return
  s.getVideoTracks().forEach((t) => { t.enabled = false })
  const forget = (await remembered()) || document.hidden
  if (users) return
  if (forget) close()
  else {
    clearTimeout(timer)
    timer = setTimeout(() => { if (!users) close() }, KEEP_MS)
  }
}

// Never keep a paused camera while the app is in the background.
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden && !users) close() })
