import { useEffect, useRef, useState } from 'react'
import { Html5QrcodeScanner, Html5QrcodeScanType } from 'html5-qrcode'
import { X, QrCode } from 'lucide-react'

interface QRScannerProps {
  onScan: (code: string) => void
  onClose: () => void
}

export default function QRScanner({ onScan, onClose }: QRScannerProps) {
  const scannerRef = useRef<Html5QrcodeScanner | null>(null)
  const [manualCode, setManualCode] = useState('')
  const [isScanning] = useState(true)

  useEffect(() => {
    if (!isScanning) return

    const scanner = new Html5QrcodeScanner(
      'qr-reader',
      {
        fps: 10,
        qrbox: { width: 250, height: 250 },
        supportedScanTypes: [Html5QrcodeScanType.SCAN_TYPE_CAMERA],
        rememberLastUsedCamera: true,
      },
      false
    )

    scanner.render(
      (decodedText) => {
        scanner.clear()
        onScan(decodedText)
      },
      () => {
        // Ignore scan errors (they happen continuously until a code is found)
      }
    )

    scannerRef.current = scanner

    return () => {
      if (scannerRef.current) {
        scannerRef.current.clear().catch(() => {})
      }
    }
  }, [onScan, isScanning])

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (manualCode.trim()) {
      onScan(manualCode.trim())
    }
  }

  return (
    <div className="fixed inset-0 bg-surface-900/95 flex items-center justify-center z-50">
      <div className="w-full max-w-lg p-4">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center">
              <QrCode className="w-5 h-5 text-white" />
            </div>
            <h2 className="text-lg font-semibold text-white">QR-Code / Barcode scannen</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Scanner Area */}
        <div className="bg-white rounded-2xl overflow-hidden mb-6 shadow-soft-xl">
          <div id="qr-reader" className="w-full"></div>
        </div>

        {/* Manual Input */}
        <div className="card">
          <p className="text-sm text-surface-500 mb-3">Oder Code manuell eingeben:</p>
          <form onSubmit={handleManualSubmit} className="flex gap-3">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="QR-Code oder Barcode"
              className="input flex-1"
            />
            <button type="submit" className="btn btn-primary">
              Suchen
            </button>
          </form>
        </div>

        {/* Info */}
        <div className="mt-6 text-center">
          <p className="text-sm text-white/50">
            Unterstützt QR-Codes, EAN-13, EAN-8, Code 128 und mehr
          </p>
        </div>
      </div>
    </div>
  )
}
