import { useEffect, useState } from 'react'

/** Hash routes work on any free static host with no server rules. */
const read = () => location.hash.replace(/^#\/?/, '').split('?')[0].split('/').map(decodeURIComponent)

export function useRoute(): string[] {
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const f = () => {
      setRoute(read())
      window.scrollTo(0, 0)
    }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])
  return route
}

export const go = (path: string) => {
  location.hash = `/${path}`
}
export const goBack = () => (history.length > 1 ? history.back() : go(''))
