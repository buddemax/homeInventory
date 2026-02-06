import { useState, useCallback, useEffect } from 'react'
import { nfcApi } from '../api/client'
import type { Item } from '../types'

interface UseNFCOptions {
  onRead?: (serialNumber: string, item: Item | null) => void
  onError?: (error: Error) => void
}

export function useNFC(options: UseNFCOptions = {}) {
  const [isSupported, setIsSupported] = useState(false)
  const [isScanning, setIsScanning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastRead, setLastRead] = useState<string | null>(null)

  useEffect(() => {
    setIsSupported('NDEFReader' in window)
  }, [])

  const startScanning = useCallback(async () => {
    if (!isSupported) {
      setError('NFC is not supported on this device')
      return
    }

    try {
      setError(null)
      // @ts-expect-error - Web NFC API types
      const ndef = new NDEFReader()

      await ndef.scan()
      setIsScanning(true)

      ndef.addEventListener('reading', async ({ serialNumber }: { serialNumber: string }) => {
        setLastRead(serialNumber)

        try {
          const result = await nfcApi.getByTag(serialNumber)
          options.onRead?.(serialNumber, result.found ? result.item || null : null)
        } catch (err) {
          const error = err instanceof Error ? err : new Error('Failed to fetch item')
          options.onError?.(error)
        }
      })

      ndef.addEventListener('readingerror', () => {
        setError('Cannot read data from NFC tag')
        options.onError?.(new Error('Cannot read data from NFC tag'))
      })
    } catch (err) {
      const error = err instanceof Error ? err : new Error('NFC scan failed')
      setError(error.message)
      setIsScanning(false)
      options.onError?.(error)
    }
  }, [isSupported, options])

  const stopScanning = useCallback(() => {
    setIsScanning(false)
  }, [])

  const toggleCheckout = useCallback(async (tagId: string, note?: string) => {
    try {
      const result = await nfcApi.toggleCheckout(tagId, note)
      return result
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Toggle checkout failed')
      setError(error.message)
      throw error
    }
  }, [])

  const assignTag = useCallback(async (itemId: string, tagId: string) => {
    try {
      await nfcApi.assign(itemId, tagId)
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to assign NFC tag')
      setError(error.message)
      throw error
    }
  }, [])

  return {
    isSupported,
    isScanning,
    error,
    lastRead,
    startScanning,
    stopScanning,
    toggleCheckout,
    assignTag,
  }
}
