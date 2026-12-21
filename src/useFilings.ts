import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { tickers, fetchAsset, type Asset, type Ticker } from './finance'

export function useFilings(ids: Ticker[]) {
  const [results, set] = useState<Partial<Record<Ticker, Asset | null>>>({})
  const controllers = useRef(new Map<Ticker, AbortController>())
  const load = useCallback((id: Ticker) => {
    controllers.current.get(id)?.abort()
    const task = new AbortController()
    controllers.current.set(id, task)
    set((old) => ({ ...old, [id]: undefined }))
    const timer = setTimeout(() => task.abort('timeout'), 10000)
    fetchAsset(id, task.signal)
      .then((value) => {
        if (!task.signal.aborted) set((old) => ({ ...old, [id]: value }))
      })
      .catch(() => {
        if (!task.signal.aborted || task.signal.reason === 'timeout')
          set((old) => ({ ...old, [id]: null }))
      })
      .finally(() => clearTimeout(timer))
  }, [])
  useEffect(() => {
    const tasks = controllers.current
    tickers.forEach(load)
    return () => {
      tasks.forEach((task) => task.abort())
      tasks.clear()
    }
  }, [load])
  const assets = useMemo(() => ids.flatMap((id) => results[id] ?? []), [ids, results])
  function simulateFailure(id: Ticker) {
    controllers.current.get(id)?.abort()
    set((old) => ({ ...old, [id]: null }))
  }
  return {
    assets,
    simulateFailure,
    all: tickers.flatMap((id) => results[id] ?? []),
    failed: ids.filter((id) => results[id] === null),
    loading: ids.some((id) => results[id] === undefined),
    load,
  }
}
