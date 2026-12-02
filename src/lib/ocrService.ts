import { createWorker } from 'tesseract.js'
import type { ParsedReceiptResult } from '../../shared/types'
import { parseReceiptText } from './receiptParser'

export async function extractReceiptFromFile(
  file: File,
  onProgress?: (progressPct: number, statusText: string) => void,
): Promise<ParsedReceiptResult> {
  const worker = await createWorker('eng', 1, {
    logger: (info) => {
      if (onProgress && typeof info.progress === 'number') {
        const pct = Math.min(100, Math.max(0, Math.round(info.progress * 100)))
        onProgress(pct, info.status || 'Reading receipt')
      }
    },
  })

  try {
    const result = await worker.recognize(file)
    return parseReceiptText(result.data.text ?? '')
  } finally {
    await worker.terminate()
  }
}
