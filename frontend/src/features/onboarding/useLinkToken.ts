import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

export function useLinkToken() {
  const { hash } = useLocation()
  const [token] = useState(() =>
    new URLSearchParams(hash.slice(1)).get('token'),
  )

  useEffect(() => {
    if (window.location.hash) {
      const { pathname, search } = window.location
      window.history.replaceState(window.history.state, '', pathname + search)
    }
  }, [])

  return token
}
