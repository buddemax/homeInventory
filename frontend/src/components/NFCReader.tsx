import { useEffect } from 'react'
import { X, Wifi, WifiOff } from 'lucide-react'
import { useNFC } from '../hooks/useNFC'
import type { Item } from '../types'

interface NFCReaderProps {
  onRead: (tagId: string, item: Item | null) => void
  onClose: () => void
}

export default function NFCReader({ onRead, onClose }: NFCReaderProps) {
  const { isSupported, isScanning, error, lastRead, startScanning, stopScanning } = useNFC({
    onRead: (tagId, item) => {
      onRead(tagId, item)
    },
  })

  useEffect(() => {
    if (isSupported) {
      startScanning()
    }

    return () => {
      stopScanning()
    }
  }, [isSupported, startScanning, stopScanning])

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg p-6 w-full max-w-md">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold">NFC-Tag lesen</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col items-center space-y-6">
          {!isSupported ? (
            <div className="text-center">
              <WifiOff className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-600">NFC wird auf diesem Gerät nicht unterstützt.</p>
              <p className="text-sm text-gray-400 mt-2">
                Verwende Chrome auf einem Android-Gerät mit NFC-Unterstützung.
              </p>
            </div>
          ) : (
            <>
              <div className={`w-24 h-24 rounded-full flex items-center justify-center ${
                isScanning ? 'bg-primary-100 animate-pulse' : 'bg-gray-100'
              }`}>
                <Wifi className={`w-12 h-12 ${isScanning ? 'text-primary-600' : 'text-gray-400'}`} />
              </div>

              <div className="text-center">
                {isScanning ? (
                  <>
                    <p className="text-gray-700 font-medium">Bereit zum Scannen</p>
                    <p className="text-sm text-gray-500 mt-1">
                      Halte einen NFC-Tag an die Rückseite deines Geräts
                    </p>
                  </>
                ) : (
                  <p className="text-gray-500">Initialisiere NFC...</p>
                )}
              </div>

              {error && (
                <div className="w-full p-3 bg-red-50 text-red-700 rounded-lg text-sm">
                  {error}
                </div>
              )}

              {lastRead && (
                <div className="w-full p-3 bg-green-50 text-green-700 rounded-lg text-sm">
                  <p className="font-medium">Tag erkannt!</p>
                  <p className="text-xs mt-1 font-mono">{lastRead}</p>
                </div>
              )}
            </>
          )}
        </div>

        <div className="mt-6 pt-4 border-t border-gray-100">
          <button onClick={onClose} className="btn btn-secondary w-full">
            Schließen
          </button>
        </div>
      </div>
    </div>
  )
}
