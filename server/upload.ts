import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import multer from 'multer'

export const MAX_RECEIPT_BYTES = 10 * 1024 * 1024 // 10 MB

export interface DetectedImage {
  readonly ext: 'png' | 'jpg' | 'webp'
  readonly mime: 'image/png' | 'image/jpeg' | 'image/webp'
}

export function detectImageType(buffer: Buffer): DetectedImage | null {
  if (buffer.length < 12) return null

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' }
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' }
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' }
  }

  return null
}

export const receiptUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_RECEIPT_BYTES,
    files: 1,
  },
})

export async function saveReceiptImage(
  uploadsDir: string,
  buffer: Buffer,
): Promise<{ filename: string; mime: string }> {
  const detected = detectImageType(buffer)
  if (!detected) {
    throw new Error('Invalid receipt image. Please upload a PNG, JPEG, or WebP file.')
  }

  await fs.mkdir(uploadsDir, { recursive: true })
  const filename = `${crypto.randomUUID()}.${detected.ext}`
  const targetPath = path.join(uploadsDir, path.basename(filename))
  await fs.writeFile(targetPath, buffer)

  return { filename, mime: detected.mime }
}

export async function deleteReceiptImage(uploadsDir: string, filename: string): Promise<void> {
  const safeName = path.basename(filename)
  if (!safeName) return
  try {
    await fs.unlink(path.join(uploadsDir, safeName))
  } catch {
    // Ignore missing file on cleanup
  }
}
