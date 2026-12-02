import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import type { SupabaseClient } from '@supabase/supabase-js'
import { deleteReceiptImage, detectImageType, saveReceiptImage } from './upload'

export interface ReceiptStorage {
  save(buffer: Buffer): Promise<{ filename: string; mime: string }>
  read(filename: string): Promise<Buffer>
  remove(filename: string): Promise<void>
}

export function createLocalReceiptStorage(uploadsDir: string): ReceiptStorage {
  return {
    save(buffer: Buffer) {
      return saveReceiptImage(uploadsDir, buffer)
    },

    read(filename: string) {
      const safeName = path.basename(filename)
      return fs.readFile(path.join(uploadsDir, safeName))
    },

    remove(filename: string) {
      return deleteReceiptImage(uploadsDir, filename)
    },
  }
}

export function createSupabaseReceiptStorage(
  client: SupabaseClient,
  bucket = 'receipts',
): ReceiptStorage {
  return {
    async save(buffer: Buffer) {
      const detected = detectImageType(buffer)
      if (!detected) {
        throw new Error('Invalid receipt image. Please upload a PNG, JPEG, or WebP file.')
      }

      const filename = `${crypto.randomUUID()}.${detected.ext}`
      const { error } = await client.storage.from(bucket).upload(filename, buffer, {
        contentType: detected.mime,
        upsert: false,
      })

      if (error) {
        throw new Error(`Failed to store receipt image: ${error.message}`)
      }

      return { filename, mime: detected.mime }
    },

    async read(filename: string) {
      const safeName = path.basename(filename)
      const { data, error } = await client.storage.from(bucket).download(safeName)
      if (error || !data) {
        throw new Error(error?.message ?? 'Receipt image not found')
      }
      return Buffer.from(await data.arrayBuffer())
    },

    async remove(filename: string) {
      const safeName = path.basename(filename)
      if (!safeName) return
      await client.storage.from(bucket).remove([safeName]).catch(() => undefined)
    },
  }
}
