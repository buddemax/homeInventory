import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { X, Loader2, CheckCircle, AlertCircle, Camera, Sparkles, Edit3 } from 'lucide-react'
import { itemsApi, locationsApi } from '../api/client'
import type { ImageAnalysisResult, Location } from '../types'
import ImageCapture from './ImageCapture'

type Step = 'capture' | 'analyzing' | 'review' | 'done'

interface ImageAnalysisModalProps {
  onClose: () => void
  onItemCreated?: (itemId: string) => void
}

export default function ImageAnalysisModal({ onClose, onItemCreated }: ImageAnalysisModalProps) {
  const queryClient = useQueryClient()
  const [step, setStep] = useState<Step>('capture')
  const [selectedFiles, setSelectedFiles] = useState<File[]>([])
  const [analysisResult, setAnalysisResult] = useState<ImageAnalysisResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [createdItemId, setCreatedItemId] = useState<string | null>(null)

  // Editable form data
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    tags: '',
    price: '',
    barcode: '',
    location_id: '',
  })

  const { data: locations } = useQuery({
    queryKey: ['locations'],
    queryFn: locationsApi.list,
  })

  const analyzeMutation = useMutation({
    mutationFn: (files: File[]) => itemsApi.analyzeImages(files),
    onSuccess: (result) => {
      setAnalysisResult(result)
      setFormData({
        name: result.name || '',
        description: result.description || '',
        tags: result.tags?.join(', ') || '',
        price: result.estimated_price?.toString() || '',
        barcode: result.barcode || '',
        location_id: '',
      })
      setStep('review')
    },
    onError: (err: Error) => {
      setError(err.message || 'Bildanalyse fehlgeschlagen')
      setStep('capture')
    },
  })

  const createMutation = useMutation({
    mutationFn: () =>
      itemsApi.create({
        name: formData.name,
        description: formData.description || undefined,
        location_id: formData.location_id || undefined,
        barcode: formData.barcode || undefined,
        tags: formData.tags ? formData.tags.split(',').map((t) => t.trim()).filter(Boolean) : undefined,
      }),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['items'] })
      setCreatedItemId(result.id)
      setStep('done')
      onItemCreated?.(result.id)
    },
    onError: (err: Error) => {
      setError(err.message || 'Artikel konnte nicht erstellt werden')
    },
  })

  const handleImagesSelected = (files: File[]) => {
    setSelectedFiles(files)
    setError(null)
  }

  const handleAnalyze = () => {
    if (selectedFiles.length === 0) {
      setError('Bitte wähle mindestens ein Bild aus')
      return
    }
    setError(null)
    setStep('analyzing')
    analyzeMutation.mutate(selectedFiles)
  }

  const handleRetry = () => {
    setStep('capture')
    setAnalysisResult(null)
    setError(null)
  }

  const handleCreateItem = () => {
    if (!formData.name.trim()) {
      setError('Name ist erforderlich')
      return
    }
    setError(null)
    createMutation.mutate()
  }

  const confidenceColor = (confidence: number) => {
    if (confidence >= 0.8) return 'text-green-600'
    if (confidence >= 0.5) return 'text-yellow-600'
    return 'text-red-600'
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg w-full max-w-lg max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary-600" />
            <h2 className="text-lg font-semibold">Foto-Scan</h2>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {/* Step: Capture */}
          {step === 'capture' && (
            <div className="space-y-4">
              <p className="text-sm text-gray-600">
                Fotografiere einen Artikel oder wähle Bilder aus. Die KI erkennt automatisch Name, Beschreibung und weitere Details.
              </p>

              {error && (
                <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-lg text-sm">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  {error}
                </div>
              )}

              <ImageCapture
                onImagesSelected={handleImagesSelected}
                selectedImages={selectedFiles}
                maxImages={5}
              />

              {selectedFiles.length > 0 && (
                <button
                  onClick={handleAnalyze}
                  className="btn btn-primary w-full flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  {selectedFiles.length === 1 ? 'Bild analysieren' : `${selectedFiles.length} Bilder analysieren`}
                </button>
              )}
            </div>
          )}

          {/* Step: Analyzing */}
          {step === 'analyzing' && (
            <div className="flex flex-col items-center justify-center py-12 space-y-4">
              <Loader2 className="w-12 h-12 text-primary-600 animate-spin" />
              <p className="text-gray-600">Analysiere Bilder...</p>
              <p className="text-sm text-gray-400">Dies kann einige Sekunden dauern</p>
            </div>
          )}

          {/* Step: Review */}
          {step === 'review' && analysisResult && (
            <div className="space-y-4">
              {/* Confidence indicator */}
              <div className="flex items-center justify-between bg-gray-50 rounded-lg p-3">
                <span className="text-sm text-gray-600">Erkennungssicherheit</span>
                <span className={`font-medium ${confidenceColor(analysisResult.confidence)}`}>
                  {Math.round(analysisResult.confidence * 100)}%
                </span>
              </div>

              {error && (
                <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-lg text-sm">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  {error}
                </div>
              )}

              {/* Image preview */}
              {selectedFiles.length > 0 && (
                <div className="flex gap-2 overflow-x-auto pb-2">
                  {selectedFiles.map((file, index) => (
                    <img
                      key={index}
                      src={URL.createObjectURL(file)}
                      alt={`Vorschau ${index + 1}`}
                      className="w-20 h-20 object-cover rounded-lg flex-shrink-0"
                    />
                  ))}
                </div>
              )}

              {/* Editable form */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm text-gray-500">
                  <Edit3 className="w-4 h-4" />
                  Erkannte Daten (bearbeitbar)
                </div>

                <div>
                  <label className="label">Name *</label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="input"
                    required
                  />
                </div>

                <div>
                  <label className="label">Beschreibung</label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="input"
                    rows={2}
                  />
                </div>

                <div>
                  <label className="label">Tags</label>
                  <input
                    type="text"
                    value={formData.tags}
                    onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                    className="input"
                    placeholder="Werkzeug, Elektro, etc."
                  />
                  <p className="text-xs text-gray-400 mt-1">Mehrere Tags mit Komma trennen</p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">Geschätzter Preis (€)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formData.price}
                      onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                      className="input"
                      placeholder="0.00"
                    />
                  </div>
                  <div>
                    <label className="label">Barcode</label>
                    <input
                      type="text"
                      value={formData.barcode}
                      onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
                      className="input"
                      placeholder="EAN..."
                    />
                  </div>
                </div>

                <div>
                  <label className="label">Standort</label>
                  <select
                    value={formData.location_id}
                    onChange={(e) => setFormData({ ...formData, location_id: e.target.value })}
                    className="input"
                  >
                    <option value="">Kein Standort</option>
                    {locations?.map((loc: Location) => (
                      <option key={loc._id} value={loc._id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-gray-400 mt-1">Standort muss manuell gewählt werden</p>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-2 pt-2">
                <button
                  onClick={handleRetry}
                  className="btn btn-secondary flex-1 flex items-center justify-center gap-2"
                >
                  <Camera className="w-4 h-4" />
                  Erneut scannen
                </button>
                <button
                  onClick={handleCreateItem}
                  disabled={createMutation.isPending}
                  className="btn btn-primary flex-1 flex items-center justify-center gap-2"
                >
                  {createMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Erstellen...
                    </>
                  ) : (
                    'Artikel erstellen'
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Step: Done */}
          {step === 'done' && (
            <div className="flex flex-col items-center justify-center py-12 space-y-4">
              <CheckCircle className="w-16 h-16 text-green-500" />
              <h3 className="text-lg font-medium">Artikel erstellt!</h3>
              <p className="text-gray-600 text-center">
                Der Artikel "{formData.name}" wurde erfolgreich angelegt.
              </p>
              <div className="flex gap-3 pt-4">
                <button
                  onClick={() => {
                    setStep('capture')
                    setSelectedFiles([])
                    setAnalysisResult(null)
                    setFormData({
                      name: '',
                      description: '',
                      tags: '',
                      price: '',
                      barcode: '',
                      location_id: '',
                    })
                  }}
                  className="btn btn-secondary"
                >
                  Weiteren Artikel scannen
                </button>
                {createdItemId && (
                  <a
                    href={`/items/${createdItemId}`}
                    className="btn btn-primary"
                  >
                    Artikel ansehen
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
