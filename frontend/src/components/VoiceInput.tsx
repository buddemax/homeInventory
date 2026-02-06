import { useState } from 'react'
import { Mic, MicOff, X, Loader2, CheckCircle, AlertCircle, Package, MapPin, Check } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useVoice } from '../hooks/useVoice'
import { voiceApi } from '../api/client'
import type { VoiceProcessResult, VoiceActionResult, VoiceExtraction, Location } from '../types'

const LOCATION_TYPE_LABELS: Record<Location['type'], string> = {
  building: 'Gebäude',
  floor: 'Etage',
  room: 'Raum',
  area: 'Bereich',
  storage: 'Lagerort',
}

interface VoiceInputProps {
  onResult: (result: VoiceProcessResult) => void
  onClose: () => void
}

type Step = 'recording' | 'confirming' | 'executing' | 'done'

export default function VoiceInput({ onResult, onClose }: VoiceInputProps) {
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>('recording')
  const [transcription, setTranscription] = useState<string | null>(null)
  const [editedExtraction, setEditedExtraction] = useState<VoiceExtraction | null>(null)
  const [actionResult, setActionResult] = useState<VoiceActionResult | null>(null)

  const { isRecording, isProcessing, error, toggleRecording } = useVoice({
    autoExecute: false,
    onTranscription: (result) => {
      setTranscription(result.transcription.text)
      setEditedExtraction(result.extraction)
      setStep('confirming')
    },
    onError: (err) => {
      console.error('Voice error:', err)
    },
  })

  const handleConfirm = async () => {
    if (!editedExtraction) return

    setStep('executing')

    try {
      const result = await voiceApi.executeAction(editedExtraction)
      setActionResult(result)
      setStep('done')

      onResult({
        transcription: { text: transcription || '' },
        extraction: editedExtraction,
        action_result: result,
      })
    } catch (err) {
      console.error('Execute error:', err)
      setActionResult({
        action_executed: 'error',
        message: `Fehler bei der Ausführung: ${err}`,
      })
      setStep('done')
    }
  }

  const handleEdit = (field: keyof VoiceExtraction, value: string | null) => {
    if (!editedExtraction) return
    setEditedExtraction({
      ...editedExtraction,
      [field]: value || null,
    })
  }

  const handleReset = () => {
    setTranscription(null)
    setEditedExtraction(null)
    setActionResult(null)
    setStep('recording')
  }

  const getActionIcon = () => {
    if (!actionResult?.action_executed) return null

    const successActions = ['created', 'found', 'moved', 'loaned', 'returned', 'checked_in', 'checked_out', 'location_created']
    if (successActions.includes(actionResult.action_executed)) {
      return <CheckCircle className="w-5 h-5 text-success-500" />
    }
    if (actionResult.action_executed === 'found_existing') {
      return <AlertCircle className="w-5 h-5 text-warning-500" />
    }
    return <AlertCircle className="w-5 h-5 text-danger-500" />
  }

  const getActionColor = () => {
    if (!actionResult?.action_executed) return 'bg-surface-50'

    const successActions = ['created', 'found', 'moved', 'loaned', 'returned', 'checked_in', 'checked_out', 'location_created']
    if (successActions.includes(actionResult.action_executed)) {
      return 'bg-success-50 border border-success-200'
    }
    if (actionResult.action_executed === 'found_existing') {
      return 'bg-warning-50 border border-warning-200'
    }
    return 'bg-danger-50 border border-danger-200'
  }

  const handleViewItem = () => {
    if (actionResult?.item?._id) {
      onClose()
      navigate(`/items/${actionResult.item._id}`)
    }
  }

  const handleViewLocations = () => {
    onClose()
    navigate('/locations')
  }

  return (
    <div className="modal-overlay">
      <div className="modal-content max-w-lg">
        <div className="modal-header">
          <h2 className="text-lg font-semibold text-surface-900">
            {step === 'recording' && 'Spracheingabe'}
            {step === 'confirming' && 'Daten bestätigen'}
            {step === 'executing' && 'Wird ausgeführt...'}
            {step === 'done' && 'Ergebnis'}
          </h2>
          <button onClick={onClose} className="btn btn-ghost btn-icon-sm">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="modal-body">
          {/* Step 1: Recording */}
          {step === 'recording' && (
            <div className="flex flex-col items-center space-y-6 py-4">
              <button
                onClick={toggleRecording}
                disabled={isProcessing}
                className={`w-24 h-24 rounded-2xl flex items-center justify-center transition-all duration-200 ${
                  isRecording
                    ? 'bg-danger-500 hover:bg-danger-600 animate-pulse shadow-soft-lg'
                    : isProcessing
                    ? 'bg-surface-300'
                    : 'bg-primary-500 hover:bg-primary-600 shadow-soft-lg hover:shadow-soft-xl hover:scale-105 active:scale-95'
                }`}
              >
                {isProcessing ? (
                  <Loader2 className="w-10 h-10 text-white animate-spin" />
                ) : isRecording ? (
                  <MicOff className="w-10 h-10 text-white" />
                ) : (
                  <Mic className="w-10 h-10 text-white" />
                )}
              </button>

              <p className="text-center text-surface-600">
                {isProcessing
                  ? 'Verarbeite...'
                  : isRecording
                  ? 'Aufnahme läuft... Tippe zum Beenden'
                  : 'Tippe zum Starten der Aufnahme'}
              </p>

              {error && (
                <div className="w-full alert alert-danger">
                  <AlertCircle className="w-5 h-5 text-danger-600" />
                  <span className="text-sm">{error}</span>
                </div>
              )}

              <div className="w-full p-4 bg-surface-50 rounded-xl">
                <p className="text-sm font-medium text-surface-700 mb-2">Beispiele:</p>
                <ul className="text-sm text-surface-500 space-y-1.5">
                  <li>"Erstelle einen neuen Artikel Bohrmaschine im Keller"</li>
                  <li>"Suche nach Hammer"</li>
                  <li>"Verleihe Stichsäge an Thomas"</li>
                  <li>"Erstelle einen Raum namens Arbeitszimmer"</li>
                </ul>
              </div>
            </div>
          )}

          {/* Step 2: Confirming */}
          {step === 'confirming' && editedExtraction && (
            <div className="space-y-4">
              <div>
                <label className="label">Erkannter Text</label>
                <div className="p-3 bg-surface-50 rounded-xl text-sm text-surface-700">
                  {transcription}
                </div>
              </div>

              <div>
                <label className="label">Aktion</label>
                <select
                  value={editedExtraction.action || ''}
                  onChange={(e) => handleEdit('action', e.target.value || null)}
                  className="input"
                >
                  <option value="">-- Aktion wählen --</option>
                  <option value="create">Artikel erstellen</option>
                  <option value="find">Artikel suchen</option>
                  <option value="move">Artikel verschieben</option>
                  <option value="loan">Artikel verleihen</option>
                  <option value="return">Artikel zurückgeben</option>
                  <option value="check_in">Einchecken</option>
                  <option value="check_out">Auschecken</option>
                  <option value="create_location">Standort erstellen</option>
                </select>
              </div>

              <div>
                <label className="label flex items-center gap-2">
                  Artikel
                  {editedExtraction.item_id && (
                    <span className="badge badge-success text-xs font-normal">in Datenbank gefunden</span>
                  )}
                  {!editedExtraction.item_id && editedExtraction.item_name && (
                    <span className="badge badge-primary text-xs font-normal">wird neu erstellt</span>
                  )}
                </label>
                <input
                  type="text"
                  value={editedExtraction.item_name || ''}
                  onChange={(e) => handleEdit('item_name', e.target.value)}
                  className="input"
                  placeholder="Name des Artikels"
                />
              </div>

              {editedExtraction.action === 'create' && (
                <div>
                  <label className="label">Beschreibung (optional)</label>
                  <textarea
                    value={editedExtraction.description || ''}
                    onChange={(e) => handleEdit('description', e.target.value)}
                    className="input"
                    rows={2}
                    placeholder="Beschreibung des Artikels"
                  />
                </div>
              )}

              {(editedExtraction.action === 'create' || editedExtraction.action === 'move') && (
                <div>
                  <label className="label flex items-center gap-2">
                    Standort
                    {editedExtraction.location_id && (
                      <span className="badge badge-success text-xs font-normal">in Datenbank gefunden</span>
                    )}
                    {!editedExtraction.location_id && (editedExtraction.location_name || editedExtraction.location) && (
                      <span className="badge badge-primary text-xs font-normal">wird neu erstellt</span>
                    )}
                  </label>
                  <input
                    type="text"
                    value={editedExtraction.location_name || editedExtraction.location || ''}
                    onChange={(e) => {
                      handleEdit('location_name', e.target.value)
                      handleEdit('location', e.target.value)
                    }}
                    className="input"
                    placeholder="Name des Standorts"
                  />
                </div>
              )}

              {editedExtraction.action === 'loan' && (
                <div>
                  <label className="label">Ausleiher</label>
                  <input
                    type="text"
                    value={editedExtraction.borrower_name || ''}
                    onChange={(e) => handleEdit('borrower_name', e.target.value)}
                    className="input"
                    placeholder="Name des Ausleihers"
                  />
                </div>
              )}

              {editedExtraction.action === 'create_location' && (
                <>
                  <div>
                    <label className="label">Standortname</label>
                    <input
                      type="text"
                      value={editedExtraction.new_location_name || ''}
                      onChange={(e) => handleEdit('new_location_name', e.target.value)}
                      className="input"
                      placeholder="Name des neuen Standorts"
                    />
                  </div>

                  <div>
                    <label className="label">Standort-Typ</label>
                    <select
                      value={editedExtraction.new_location_type || ''}
                      onChange={(e) => handleEdit('new_location_type', e.target.value || null)}
                      className="input"
                    >
                      <option value="">-- Typ wählen --</option>
                      <option value="building">Gebäude</option>
                      <option value="floor">Etage</option>
                      <option value="room">Raum</option>
                      <option value="area">Bereich</option>
                      <option value="storage">Lagerort (Regal, Schrank, etc.)</option>
                    </select>
                  </div>

                  <div>
                    <label className="label">Beschreibung (optional)</label>
                    <textarea
                      value={editedExtraction.new_location_description || ''}
                      onChange={(e) => handleEdit('new_location_description', e.target.value)}
                      className="input"
                      rows={2}
                      placeholder="Beschreibung des Standorts"
                    />
                  </div>

                  <div>
                    <label className="label flex items-center gap-2">
                      Übergeordneter Standort (optional)
                      {editedExtraction.parent_location_id && (
                        <span className="badge badge-success text-xs font-normal">gefunden</span>
                      )}
                      {!editedExtraction.parent_location_id && editedExtraction.parent_location_name && (
                        <span className="badge badge-warning text-xs font-normal">nicht gefunden</span>
                      )}
                    </label>
                    <input
                      type="text"
                      value={editedExtraction.parent_location_name || ''}
                      onChange={(e) => handleEdit('parent_location_name', e.target.value)}
                      className="input"
                      placeholder="Name des übergeordneten Standorts"
                    />
                  </div>
                </>
              )}

              <div className="alert alert-info">
                <p className="text-sm font-medium text-primary-800">
                  {editedExtraction.action === 'create' && (
                    <>
                      Artikel "<strong>{editedExtraction.item_name}</strong>" wird erstellt
                      {(editedExtraction.location_name || editedExtraction.location) && (
                        <> am Standort "<strong>{editedExtraction.location_name || editedExtraction.location}</strong>"</>
                      )}
                    </>
                  )}
                  {editedExtraction.action === 'find' && (
                    <>Suche nach "<strong>{editedExtraction.item_name}</strong>"</>
                  )}
                  {editedExtraction.action === 'move' && (
                    <>
                      Artikel "<strong>{editedExtraction.item_name}</strong>" wird nach "
                      <strong>{editedExtraction.location_name || editedExtraction.location}</strong>" verschoben
                    </>
                  )}
                  {editedExtraction.action === 'loan' && (
                    <>
                      Artikel "<strong>{editedExtraction.item_name}</strong>" wird an "
                      <strong>{editedExtraction.borrower_name}</strong>" verliehen
                    </>
                  )}
                  {editedExtraction.action === 'return' && (
                    <>Artikel "<strong>{editedExtraction.item_name}</strong>" wird zurückgegeben</>
                  )}
                  {editedExtraction.action === 'check_in' && (
                    <>Artikel "<strong>{editedExtraction.item_name}</strong>" wird eingecheckt</>
                  )}
                  {editedExtraction.action === 'check_out' && (
                    <>Artikel "<strong>{editedExtraction.item_name}</strong>" wird ausgecheckt</>
                  )}
                  {editedExtraction.action === 'create_location' && (
                    <>
                      Standort "<strong>{editedExtraction.new_location_name}</strong>" wird erstellt
                      {editedExtraction.new_location_type && (
                        <> (Typ: {LOCATION_TYPE_LABELS[editedExtraction.new_location_type]})</>
                      )}
                      {editedExtraction.parent_location_name && (
                        <> unter "<strong>{editedExtraction.parent_location_name}</strong>"</>
                      )}
                    </>
                  )}
                </p>
              </div>
            </div>
          )}

          {/* Step 3: Executing */}
          {step === 'executing' && (
            <div className="flex flex-col items-center space-y-4 py-12">
              <div className="spinner w-12 h-12"></div>
              <p className="text-surface-600">Aktion wird ausgeführt...</p>
            </div>
          )}

          {/* Step 4: Done */}
          {step === 'done' && actionResult && (
            <div className="space-y-4">
              {transcription && (
                <div>
                  <label className="label">Erkannter Text</label>
                  <div className="p-3 bg-surface-50 rounded-xl text-sm text-surface-700">
                    {transcription}
                  </div>
                </div>
              )}

              <div>
                <label className="label">Ergebnis</label>
                <div className={`p-4 rounded-xl ${getActionColor()}`}>
                  <div className="flex items-start gap-3">
                    {getActionIcon()}
                    <div className="flex-1">
                      <p className="font-medium text-surface-800">{actionResult.message}</p>

                      {actionResult.item && (
                        <div className="mt-3 p-3 bg-white rounded-xl border border-surface-200">
                          <div className="flex items-center gap-2 mb-2">
                            <Package className="w-4 h-4 text-surface-400" />
                            <span className="font-medium text-surface-800">{actionResult.item.name}</span>
                          </div>
                          {actionResult.item.description && (
                            <p className="text-sm text-surface-500 mb-2">{actionResult.item.description}</p>
                          )}
                          <button
                            onClick={handleViewItem}
                            className="text-sm text-primary-600 hover:text-primary-700 font-medium"
                          >
                            Artikel anzeigen →
                          </button>
                        </div>
                      )}

                      {actionResult.location && (
                        <div className="mt-3 p-3 bg-white rounded-xl border border-surface-200">
                          <div className="flex items-center gap-2 mb-2">
                            <MapPin className="w-4 h-4 text-surface-400" />
                            <span className="font-medium text-surface-800">{actionResult.location.name}</span>
                            <span className="badge badge-neutral text-xs">
                              {LOCATION_TYPE_LABELS[actionResult.location.type] || actionResult.location.type}
                            </span>
                          </div>
                          {actionResult.action_executed === 'location_created' && (
                            <button
                              onClick={handleViewLocations}
                              className="text-sm text-primary-600 hover:text-primary-700 font-medium"
                            >
                              Standorte anzeigen →
                            </button>
                          )}
                        </div>
                      )}

                      {actionResult.similar_items && actionResult.similar_items.length > 0 && (
                        <div className="mt-3">
                          <p className="text-sm text-surface-500 mb-2">Ähnliche Artikel:</p>
                          <ul className="space-y-1">
                            {actionResult.similar_items.map((item) => (
                              <li key={item._id} className="text-sm">
                                <button
                                  onClick={() => {
                                    onClose()
                                    navigate(`/items/${item._id}`)
                                  }}
                                  className="text-primary-600 hover:underline"
                                >
                                  {item.name}
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        {(step === 'confirming' || step === 'done') && (
          <div className="modal-footer">
            <button
              onClick={step === 'done' ? handleReset : handleReset}
              className="btn btn-secondary"
            >
              {step === 'done' ? 'Neue Aufnahme' : 'Abbrechen'}
            </button>
            {step === 'confirming' ? (
              <button
                onClick={handleConfirm}
                disabled={
                  !editedExtraction?.action ||
                  (editedExtraction?.action === 'create_location'
                    ? !editedExtraction?.new_location_name
                    : !editedExtraction?.item_name)
                }
                className="btn btn-primary"
              >
                <Check className="w-4 h-4 mr-2" />
                Bestätigen
              </button>
            ) : (
              <button onClick={onClose} className="btn btn-primary">
                Fertig
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
