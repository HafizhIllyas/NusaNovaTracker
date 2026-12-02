import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileImage,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react'
import {
  CURRENCIES,
  EXPENSE_CATEGORIES,
  type CurrencyCode,
  type ExpenseCategory,
  type ParsedReceiptResult,
} from '../../shared/types'
import { submitClaim } from '../lib/api'
import { formatMoney } from '../lib/format'
import { extractReceiptFromFile } from '../lib/ocrService'
import { createSampleReceiptFile } from '../lib/sampleReceipt'

interface ReceiptUploadCardProps {
  readonly onClaimCreated: () => void
}

export function ReceiptUploadCard({ onClaimCreated }: ReceiptUploadCardProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)

  const [scanning, setScanning] = useState(false)
  const [scanProgress, setScanProgress] = useState(0)
  const [parsedResult, setParsedResult] = useState<ParsedReceiptResult | null>(null)
  const [showRawOcr, setShowRawOcr] = useState(false)

  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState<CurrencyCode>('RM')
  const [merchant, setMerchant] = useState('')
  const [receiptDate, setReceiptDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [category, setCategory] = useState<ExpenseCategory>('Meals')
  const [notes, setNotes] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  async function processFile(selected: File) {
    setError(null)
    setSuccessMsg(null)
    setFile(selected)
    setParsedResult(null)
    setScanning(true)
    setScanProgress(5)

    try {
      const result = await extractReceiptFromFile(selected, (pct) => {
        setScanProgress(pct)
      })
      setParsedResult(result)
      if (result.amount !== null) {
        setAmount(result.amount.toFixed(2))
      }
      if (result.currency) {
        setCurrency(result.currency)
      }
      if (result.merchant && !merchant.trim()) {
        setMerchant(result.merchant)
      }
      if (result.receiptDate) {
        setReceiptDate(result.receiptDate)
      }
    } catch {
      setError('Could not read receipt text automatically — please enter the amount manually.')
    } finally {
      setScanning(false)
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0]
    if (selected) {
      void processFile(selected)
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    const dropped = event.dataTransfer.files?.[0]
    if (dropped) {
      void processFile(dropped)
    }
  }

  async function handleTrySample() {
    setError(null)
    try {
      const sampleFile = await createSampleReceiptFile()
      await processFile(sampleFile)
    } catch {
      setError('Could not generate sample receipt.')
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setSuccessMsg(null)

    if (!file) {
      setError('Please upload a receipt photo first.')
      return
    }

    const numericAmount = Number(amount)
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Please enter a valid positive amount.')
      return
    }

    if (!merchant.trim()) {
      setError('Please enter the merchant or store name.')
      return
    }

    setSubmitting(true)
    try {
      await submitClaim({
        file,
        amount: numericAmount,
        currency,
        merchant: merchant.trim(),
        receiptDate,
        category,
        notes: notes.trim(),
        ocrRawText: parsedResult?.rawText ?? '',
        ocrDetectedAmount: parsedResult?.amount ?? null,
      })

      setSuccessMsg(`Claim for ${formatMoney(numericAmount, currency)} submitted with receipt proof.`)
      setFile(null)
      setParsedResult(null)
      setAmount('')
      setMerchant('')
      setNotes('')
      setShowRawOcr(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
      onClaimCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit claim')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="card card-pad" aria-label="Upload Receipt">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '1rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 650, letterSpacing: '-0.015em' }}>
            Upload Receipt
          </h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.83rem', color: 'var(--text-muted)' }}>
            Auto-reads the amount spent and saves proof
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={handleTrySample}
          disabled={scanning || submitting}
        >
          <Sparkles size={14} />
          <span>Try Sample Receipt</span>
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={handleFileChange}
        style={{ display: 'none' }}
        aria-label="Receipt image file"
      />

      {!file ? (
        <div
          className={`dropzone ${dragging ? 'dragging' : ''}`}
          role="button"
          tabIndex={0}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              fileInputRef.current?.click()
            }
          }}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <Upload size={24} color="var(--accent)" style={{ marginBottom: '0.45rem' }} />
          <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>
            Drop receipt photo or click to browse
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
            PNG, JPEG, or WebP up to 10 MB
          </div>
        </div>
      ) : (
        <div className="receipt-preview-box">
          {previewUrl ? (
            <img src={previewUrl} alt="Uploaded receipt preview" className="receipt-preview-thumb" />
          ) : (
            <FileImage size={28} />
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: '0.88rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {file.name}
            </div>
            {scanning ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', color: 'var(--accent)', marginTop: '0.25rem' }}>
                <Loader2 size={14} className="spin" />
                <span>Reading receipt amount… {scanProgress}%</span>
              </div>
            ) : parsedResult?.amount !== null && parsedResult?.amount !== undefined ? (
              <div style={{ fontSize: '0.8rem', color: 'var(--reimbursed-fg)', marginTop: '0.25rem', fontWeight: 550 }}>
                Detected {formatMoney(parsedResult.amount, parsedResult.currency ?? currency)} ({parsedResult.confidence} confidence)
              </div>
            ) : (
              <div style={{ fontSize: '0.8rem', color: 'var(--pending-fg)', marginTop: '0.25rem' }}>
                No total auto-detected — confirm amount below
              </div>
            )}
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={scanning || submitting}
          >
            Replace
          </button>
        </div>
      )}

      {parsedResult && parsedResult.candidates.length > 1 && (
        <div style={{ marginTop: '0.75rem' }}>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
            Other amounts found on receipt:
          </div>
          <div className="candidate-chips">
            {parsedResult.candidates.slice(0, 5).map((cand) => (
              <button
                key={`${cand.value}-${cand.label}`}
                type="button"
                className={`chip-btn tabular ${Number(amount) === cand.value ? 'active' : ''}`}
                onClick={() => setAmount(cand.value.toFixed(2))}
              >
                {cand.label}: {cand.value.toFixed(2)}
              </button>
            ))}
          </div>
        </div>
      )}

      {parsedResult && parsedResult.rawText && (
        <div style={{ marginTop: '0.65rem' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowRawOcr((v) => !v)}
            style={{ fontSize: '0.76rem' }}
          >
            {showRawOcr ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            <span>{showRawOcr ? 'Hide Raw OCR Text' : 'View Raw OCR Text'}</span>
          </button>
          {showRawOcr && (
            <pre
              style={{
                marginTop: '0.5rem',
                padding: '0.65rem',
                borderRadius: '10px',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-hairline)',
                fontSize: '0.74rem',
                maxHeight: '140px',
                overflow: 'auto',
                whiteSpace: 'pre-wrap',
              }}
            >
              {parsedResult.rawText}
            </pre>
          )}
        </div>
      )}

      {error && (
        <div className="alert alert-error" role="alert" style={{ marginTop: '0.9rem' }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="alert alert-success" role="status" style={{ marginTop: '0.9rem' }}>
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <div className="form-grid-2">
          <label className="field">
            <span className="field-label">Amount Spent</span>
            <input
              className="input tabular"
              name="amount"
              type="number"
              step="0.01"
              min="0.01"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </label>

          <label className="field">
            <span className="field-label">Currency</span>
            <select
              className="select"
              name="currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field">
          <span className="field-label">Merchant / Store</span>
          <input
            className="input"
            name="merchant"
            placeholder="e.g. Kopi & Co. Cafe"
            value={merchant}
            onChange={(e) => setMerchant(e.target.value)}
            required
          />
        </label>

        <div className="form-grid-2">
          <label className="field">
            <span className="field-label">Receipt Date</span>
            <input
              className="input"
              name="receiptDate"
              type="date"
              value={receiptDate}
              onChange={(e) => setReceiptDate(e.target.value)}
              required
            />
          </label>

          <label className="field">
            <span className="field-label">Category</span>
            <select
              className="select"
              name="category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            >
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field">
          <span className="field-label">Notes (optional)</span>
          <textarea
            className="textarea"
            name="notes"
            rows={2}
            placeholder="What was this expense for?"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>

        <button
          type="submit"
          className="btn btn-primary"
          disabled={submitting || scanning}
        >
          {submitting ? 'Submitting Claim...' : 'Submit Reimbursement Claim'}
        </button>
      </form>
    </section>
  )
}
