import { describe, expect, it } from 'vitest'
import { detectImageType } from './upload'

describe('upload magic-byte detection', () => {
  it('accepts valid PNG, JPEG, and WebP buffers', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d])
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01])
    const webp = Buffer.from('RIFF\x00\x00\x00\x00WEBP', 'binary')

    expect(detectImageType(png)).toEqual({ ext: 'png', mime: 'image/png' })
    expect(detectImageType(jpeg)).toEqual({ ext: 'jpg', mime: 'image/jpeg' })
    expect(detectImageType(webp)).toEqual({ ext: 'webp', mime: 'image/webp' })
  })

  it('rejects spoofed text, HTML, executable, or empty buffers', () => {
    expect(detectImageType(Buffer.from('<html><script>alert(1)</script></html>'))).toBeNull()
    expect(detectImageType(Buffer.from('MZ\x90\x00\x03\x00\x00\x00'))).toBeNull()
    expect(detectImageType(Buffer.alloc(4))).toBeNull()
  })
})
