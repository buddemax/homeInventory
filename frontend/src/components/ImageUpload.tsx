import { useState, useRef, useCallback } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Upload, X, Image as ImageIcon, Loader2, ZoomIn, ChevronLeft, ChevronRight } from 'lucide-react'
import { itemsApi } from '../api/client'

interface ImageUploadProps {
  itemId: string
  images: string[]
}

interface PendingUpload {
  id: string
  file: File
  preview: string
  status: 'pending' | 'uploading' | 'done' | 'error'
}

export default function ImageUpload({ itemId, images }: ImageUploadProps) {
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [pendingUploads, setPendingUploads] = useState<PendingUpload[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)

  const { data: imageUrls } = useQuery({
    queryKey: ['item-images', itemId, images],
    queryFn: async () => {
      const urls = await Promise.all(
        images.map(async (storageId) => {
          try {
            const response = await fetch(`/api/items/${itemId}/images/${storageId}/url`)
            if (response.ok) {
              const data = await response.json()
              return { storageId, url: data.url }
            }
          } catch {
            // Fallback
          }
          return { storageId, url: null }
        })
      )
      return urls.filter((item) => item.url) as { storageId: string; url: string }[]
    },
    enabled: images.length > 0,
  })

  const uploadMutation = useMutation({
    mutationFn: async ({ id, file }: { id: string; file: File }) => {
      setPendingUploads((prev) =>
        prev.map((p) => (p.id === id ? { ...p, status: 'uploading' as const } : p))
      )
      const result = await itemsApi.uploadImage(itemId, file)
      return { id, result }
    },
    onSuccess: ({ id }) => {
      setPendingUploads((prev) => prev.filter((p) => p.id !== id))
      queryClient.invalidateQueries({ queryKey: ['item', itemId] })
      queryClient.invalidateQueries({ queryKey: ['item-images', itemId] })
    },
    onError: (_, { id }) => {
      setPendingUploads((prev) =>
        prev.map((p) => (p.id === id ? { ...p, status: 'error' as const } : p))
      )
    },
  })

  const removeMutation = useMutation({
    mutationFn: (storageId: string) => itemsApi.removeImage(itemId, storageId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['item', itemId] })
      queryClient.invalidateQueries({ queryKey: ['item-images', itemId] })
    },
  })

  const processFiles = useCallback((files: FileList | File[]) => {
    const validFiles: PendingUpload[] = []

    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) {
        continue
      }

      if (file.size > 10 * 1024 * 1024) {
        continue
      }

      const id = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
      const preview = URL.createObjectURL(file)
      validFiles.push({ id, file, preview, status: 'pending' })
    }

    if (validFiles.length > 0) {
      setPendingUploads((prev) => [...prev, ...validFiles])
    }
  }, [])

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files && files.length > 0) {
      processFiles(files)
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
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

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)

    const files = e.dataTransfer.files
    if (files && files.length > 0) {
      processFiles(files)
    }
  }, [processFiles])

  const uploadAll = () => {
    const pending = pendingUploads.filter((p) => p.status === 'pending')
    for (const upload of pending) {
      uploadMutation.mutate({ id: upload.id, file: upload.file })
    }
  }

  const removePending = (id: string) => {
    setPendingUploads((prev) => {
      const upload = prev.find((p) => p.id === id)
      if (upload) {
        URL.revokeObjectURL(upload.preview)
      }
      return prev.filter((p) => p.id !== id)
    })
  }

  const allImages = imageUrls || []
  const hasPending = pendingUploads.some((p) => p.status === 'pending')

  return (
    <div className="space-y-4">
      {/* Existing Images Gallery */}
      {allImages.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {allImages.map(({ storageId, url }, index) => (
            <div key={storageId} className="relative group aspect-square">
              <img
                src={url}
                alt=""
                className="w-full h-full object-cover rounded-lg cursor-pointer transition-transform hover:scale-[1.02]"
                onClick={() => setLightboxIndex(index)}
              />
              <div className="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-20 transition-all rounded-lg flex items-center justify-center">
                <ZoomIn className="w-6 h-6 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  removeMutation.mutate(storageId)
                }}
                disabled={removeMutation.isPending}
                className="absolute top-2 right-2 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Pending Uploads Preview */}
      {pendingUploads.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-medium text-gray-700">
              Zum Hochladen ausgewählt ({pendingUploads.length})
            </h4>
            {hasPending && (
              <button onClick={uploadAll} className="btn btn-primary btn-sm">
                Alle hochladen
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
            {pendingUploads.map((upload) => (
              <div key={upload.id} className="relative aspect-square">
                <img
                  src={upload.preview}
                  alt=""
                  className={`w-full h-full object-cover rounded-lg ${
                    upload.status === 'uploading' ? 'opacity-50' : ''
                  } ${upload.status === 'error' ? 'border-2 border-red-500' : ''}`}
                />
                {upload.status === 'uploading' && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Loader2 className="w-6 h-6 animate-spin text-primary-600" />
                  </div>
                )}
                {upload.status === 'error' && (
                  <div className="absolute inset-0 flex items-center justify-center bg-red-500 bg-opacity-20 rounded-lg">
                    <span className="text-xs text-red-600 font-medium">Fehler</span>
                  </div>
                )}
                {upload.status === 'pending' && (
                  <button
                    onClick={() => removePending(upload.id)}
                    className="absolute top-1 right-1 p-1 bg-gray-800 text-white rounded-full"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Drop Zone / Upload Button */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative border-2 border-dashed rounded-lg p-6 transition-colors ${
          isDragging
            ? 'border-primary-500 bg-primary-50'
            : 'border-gray-300 hover:border-gray-400'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFileSelect}
          className="hidden"
        />
        <div className="text-center">
          <Upload className={`w-8 h-8 mx-auto mb-2 ${isDragging ? 'text-primary-500' : 'text-gray-400'}`} />
          <p className="text-sm text-gray-600 mb-2">
            Bilder hierher ziehen oder{' '}
            <button
              onClick={() => fileInputRef.current?.click()}
              className="text-primary-600 hover:text-primary-700 font-medium"
            >
              auswählen
            </button>
          </p>
          <p className="text-xs text-gray-400">Max. 10MB pro Bild</p>
        </div>
      </div>

      {allImages.length === 0 && pendingUploads.length === 0 && (
        <div className="text-center py-4">
          <ImageIcon className="w-10 h-10 text-gray-300 mx-auto mb-2" />
          <p className="text-sm text-gray-500">Keine Bilder vorhanden</p>
        </div>
      )}

      {/* Lightbox */}
      {lightboxIndex !== null && allImages.length > 0 && (
        <div
          className="fixed inset-0 bg-black bg-opacity-90 z-50 flex items-center justify-center"
          onClick={() => setLightboxIndex(null)}
        >
          <button
            onClick={(e) => {
              e.stopPropagation()
              setLightboxIndex(null)
            }}
            className="absolute top-4 right-4 p-2 text-white hover:text-gray-300"
          >
            <X className="w-8 h-8" />
          </button>

          {allImages.length > 1 && (
            <>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  setLightboxIndex((prev) =>
                    prev !== null ? (prev - 1 + allImages.length) % allImages.length : null
                  )
                }}
                className="absolute left-4 p-2 text-white hover:text-gray-300"
              >
                <ChevronLeft className="w-8 h-8" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  setLightboxIndex((prev) =>
                    prev !== null ? (prev + 1) % allImages.length : null
                  )
                }}
                className="absolute right-4 p-2 text-white hover:text-gray-300"
              >
                <ChevronRight className="w-8 h-8" />
              </button>
            </>
          )}

          <img
            src={allImages[lightboxIndex].url}
            alt=""
            className="max-w-[90vw] max-h-[90vh] object-contain"
            onClick={(e) => e.stopPropagation()}
          />

          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-white text-sm">
            {lightboxIndex + 1} / {allImages.length}
          </div>
        </div>
      )}
    </div>
  )
}
