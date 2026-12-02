export function createSampleReceiptFile(): Promise<File> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas')
    canvas.width = 560
    canvas.height = 700
    const ctx = canvas.getContext('2d')

    if (!ctx) {
      reject(new Error('Canvas context unavailable'))
      return
    }

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    ctx.fillStyle = '#111111'
    ctx.textBaseline = 'top'

    ctx.font = 'bold 28px monospace'
    ctx.fillText('KOPI & CO. CAFE', 48, 44)

    ctx.font = '18px monospace'
    ctx.fillText('LOT 12, JALAN AMPANG, KL', 48, 88)
    ctx.fillText('DATE: 2026-12-01', 48, 118)
    ctx.fillText('--------------------------------------', 48, 152)

    ctx.font = '20px monospace'
    ctx.fillText('2x Iced Latte              24.00', 48, 194)
    ctx.fillText('1x Butter Croissant        16.09', 48, 232)
    ctx.fillText('--------------------------------------', 48, 274)

    ctx.fillText('SUBTOTAL                   40.09', 48, 314)
    ctx.fillText('SST (6%)                    2.41', 48, 352)
    ctx.fillText('--------------------------------------', 48, 392)

    ctx.font = 'bold 26px monospace'
    ctx.fillText('GRAND TOTAL     RM 42.50', 48, 434)

    ctx.font = '20px monospace'
    ctx.fillText('CASH            RM 50.00', 48, 492)
    ctx.fillText('CHANGE           RM 7.50', 48, 530)

    ctx.font = '18px monospace'
    ctx.fillText('THANK YOU FOR YOUR VISIT!', 48, 600)

    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Failed to generate sample receipt PNG'))
        return
      }
      resolve(new File([blob], 'sample-kopi-receipt.png', { type: 'image/png' }))
    }, 'image/png')
  })
}
