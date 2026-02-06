import { useState, useRef, useCallback } from 'react'
import { Camera, Upload, X, Image as ImageIcon, FolderOpen } from 'lucide-react'

interface ImageCaptureProps {
  onImagesSelected: (files: File[]) => void
  maxImages?: number
  maxSizeBytes?: number
  selectedImages?: File[]
}

export default function ImageCapture({
  onImagesSelected,
  maxImages = 5,
  maxSizeBytes = 10 * 1024 * 1024,
  selectedImages = [],
}: ImageCaptureProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [previews, setPreviews] = useState<{ file: File; url: string }[]>(() =>
    selectedImages.map((file) => ({ file, url: URL.createObjectURL(file) }))
  )

  const validateAndAddFiles = useCallback(
    (files: FileList | File[]) => {
      setError(null)
      const fileArray = Array.from(files)
      const validFiles: File[] = []
      const newPreviews: { file: File; url: string }[] = []

      for (const file of fileArray) {
        if (previews.length + validFiles.length >= maxImages) {
          setError(`Maximal ${maxImages} Bilder erlaubt`)
          break
        }

        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
        if (!allowedTypes.includes(file.type)) {
          setError(`Ungültiges Format: ${file.name}. Erlaubt: JPEG, PNG, WebP, HEIC`)
          continue
        }

        if (file.size > maxSizeBytes) {
          setError(`${file.name} ist zu groß. Maximal ${Math.round(maxSizeBytes / 1024 / 1024)}MB erlaubt.`)
          continue
        }

        validFiles.push(file)
        newPreviews.push({ file, url: URL.createObjectURL(file) })
      }

      if (validFiles.length > 0) {
        const updatedPreviews = [...previews, ...newPreviews]
        setPreviews(updatedPreviews)
        onImagesSelected(updatedPreviews.map((p) => p.file))
      }
    },
    [previews, maxImages, maxSizeBytes, onImagesSelected]
  )

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files && files.length > 0) {
      validateAndAddFiles(files)
    }
    if (e.target === fileInputRef.current) {
      fileInputRef.current.value = ''
    }
    if (e.target === cameraInputRef.current) {
      cameraInputRef.current.value = ''
    }
  }

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setIsDragging(false)
      const files = e.dataTransfer.files
      if (files && files.length > 0) {
        validateAndAddFiles(files)
      }
    },
    [validateAndAddFiles]
  )

  const removeImage = (index: number) => {
    const preview = previews[index]
    URL.revokeObjectURL(preview.url)
    const updated = previews.filter((_, i) => i !== index)
    setPreviews(updated)
    onImagesSelected(updated.map((p) => p.file))
    setError(null)
  }

  const clearAll = () => {
    previews.forEach((p) => URL.revokeObjectURL(p.url))
    setPreviews([])
    onImagesSelected([])
    setError(null)
  }

  return (
    <div className="space-y-4">
      {/* Hidden inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        multiple
        onChange={handleFileSelect}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileSelect}
        className="hidden"
      />

      {/* Error message */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-2 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* Preview Grid */}
      {previews.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-600">
              {previews.length} von {maxImages} Bildern ausgewählt
            </span>
            <button
              onClick={clearAll}
              className="text-sm text-red-600 hover:text-red-700"
            >
              Alle entfernen
            </button>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
            {previews.map((preview, index) => (
              <div key={index} className="relative aspect-square">
                <img
                  src={preview.url}
                  alt={`Bild ${index + 1}`}
                  className="w-full h-full object-cover rounded-lg"
                />
                <button
                  onClick={() => removeImage(index)}
                  className="absolute top-1 right-1 p-1 bg-red-500 text-white rounded-full hover:bg-red-600"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Action Buttons */}
      {previews.length < maxImages && (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-lg p-6 transition-colors ${
            isDragging
              ? 'border-primary-500 bg-primary-50'
              : 'border-gray-300 hover:border-gray-400'
          }`}
        >
          <div className="text-center space-y-4">
            {previews.length === 0 ? (
              <ImageIcon className={`w-12 h-12 mx-auto ${isDragging ? 'text-primary-500' : 'text-gray-400'}`} />
            ) : (
              <Upload className={`w-8 h-8 mx-auto ${isDragging ? 'text-primary-500' : 'text-gray-400'}`} />
            )}

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="btn btn-primary flex items-center gap-2 w-full sm:w-auto"
              >
                <Camera className="w-4 h-4" />
                Foto aufnehmen
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn btn-secondary flex items-center gap-2 w-full sm:w-auto"
              >
                <FolderOpen className="w-4 h-4" />
                Aus Galerie
              </button>
            </div>

            <p className="text-xs text-gray-400">
              oder Bilder hierher ziehen (JPEG, PNG, WebP, HEIC, max. {Math.round(maxSizeBytes / 1024 / 1024)}MB)
            </p>
          </div>
        </div>
      )}

      {previews.length === maxImages && (
        <p className="text-sm text-gray-500 text-center">
          Maximale Anzahl Bilder erreicht
        </p>
      )}
    </div>
  )
}
