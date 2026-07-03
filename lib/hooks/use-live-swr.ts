'use client'

import useSWR, { type SWRResponse } from 'swr'
import { useEffect } from 'react'

const fetcher = (url: string) => fetch(url).then((res) => res.json())

export function useLiveSWR<T>(key: string): SWRResponse<T> {
  const response = useSWR<T>(key, fetcher)

  useEffect(() => {
    const source = new EventSource('/api/stream')
    source.onmessage = () => response.mutate()
    return () => source.close()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return response
}
