import { useEffect, useState } from 'react'

/**
 * Hash routes work on any free static host with no server rules. Moving with pushState instead of setting location.hash matters:
 * an installed app on an iPhone can forget that the camera was allowed each time the hash itself changes.
 */
const read = () => location.hash.replace(/^#\/?/, '').split('?')[0].split('/').map(decodeURIComponent)

export function useRoute(): string[] {
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const f = () => {
      setRoute(read())
      window.scrollTo(0, 0)
    }
    addEventListener('popstate', f)
    setRoute(read()) // the address may have changed between the first draw and this line
    return () => removeEventListener('popstate', f)
  }, [])
  return route
}

export const go = (path: string) => {
  const to = `#/${path}`
  if (to === location.hash) return
  history.pushState(null, '', to)
  dispatchEvent(new PopStateEvent('popstate'))
}

// Plain links such as <a href="#/help"> move the same way.
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const href = (e.target as Element | null)?.closest?.('a')?.getAttribute('href')
    if (!href?.startsWith('#/')) return
    e.preventDefault()
    go(href.slice(2))
  })
}
export const goBack = () => (history.length > 1 ? history.back() : go(''))
