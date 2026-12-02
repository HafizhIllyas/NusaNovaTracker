import { describe, expect, it } from 'vitest'
import { parseReceiptText } from './receiptParser'

describe('parseReceiptText', () => {
  it('extracts GRAND TOTAL in RM and ignores CASH and CHANGE lines', () => {
    const ocr = `
      KOPI & CO. CAFE
      LOT 12, JALAN AMPANG
      TEL: 03-21456789
      DATE: 2026-11-28
      2x Iced Latte          24.00
      1x Croissant           16.09
      SUBTOTAL               40.09
      SST (6%)                2.41
      GRAND TOTAL         RM 42.50
      CASH                RM 50.00
      CHANGE               RM 7.50
      THANK YOU!
    `
    const result = parseReceiptText(ocr)

    expect(result.amount).toBe(42.5)
    expect(result.currency).toBe('RM')
    expect(result.merchant).toBe('KOPI & CO. CAFE')
    expect(result.receiptDate).toBe('2026-11-28')
    expect(result.confidence).toBe('high')
  })

  it('extracts MYR total and normalizes currency to RM', () => {
    const ocr = `
      SPEEDMART 99 SDN BHD
      INV NO: 882314221
      28/11/2026
      Subtotal: MYR 120.00
      Tax 8.90
      Total: MYR 128.90
    `
    const result = parseReceiptText(ocr)

    expect(result.amount).toBe(128.9)
    expect(result.currency).toBe('RM')
    expect(result.receiptDate).toBe('2026-11-28')
    expect(result.merchant).toBe('SPEEDMART 99 SDN BHD')
  })

  it('extracts TOTAL when followed by CASH and CHANGE without GRAND prefix', () => {
    const ocr = `
      NASI KANDAR PELITA
      01-12-2026
      TOTAL 15.00
      CASH 50.00
      CHANGE 35.00
    `
    const result = parseReceiptText(ocr)

    expect(result.amount).toBe(15.0)
    expect(result.receiptDate).toBe('2026-12-01')
  })

  it('supports USD, SGD, EUR, and GBP receipts including comma thousand separators', () => {
    const usd = parseReceiptText('ACME HARDWARE\nSubtotal $80.00\nTax $9.45\nTotal Due $89.45')
    expect(usd.amount).toBe(89.45)
    expect(usd.currency).toBe('USD')

    const sgd = parseReceiptText('YA KUN KAYA TOAST\nNETT TOTAL S$24.80\nThank you')
    expect(sgd.amount).toBe(24.8)
    expect(sgd.currency).toBe('SGD')

    const eur = parseReceiptText('BERLIN TECH GMBH\nTOTAL €1,234.56')
    expect(eur.amount).toBe(1234.56)
    expect(eur.currency).toBe('EUR')

    const gbp = parseReceiptText('LONDON BOOKS LTD\nAMOUNT DUE £39.99')
    expect(gbp.amount).toBe(39.99)
    expect(gbp.currency).toBe('GBP')
  })

  it('prefers GRAND TOTAL or TOTAL DUE over SUBTOTAL and SST/GST/TAX', () => {
    const ocr = `
      OFFICE SUPPLIES MART
      SUBTOTAL 100.00
      GST 8.00
      TOTAL DUE 108.00
    `
    const result = parseReceiptText(ocr)
    expect(result.amount).toBe(108.0)
    expect(result.confidence).toBe('high')
  })

  it('ignores phone numbers, receipt/invoice numbers, and Total Items counts', () => {
    const ocr = `
      TECH STORE
      TEL: 60123456789
      RECEIPT NO: 2026112801
      Total Items: 3
      Amount Paid: 75.50
    `
    const result = parseReceiptText(ocr)
    expect(result.amount).toBe(75.5)
  })

  it('returns null amount and low confidence for empty or non-numeric OCR text', () => {
    const empty = parseReceiptText('   \n  ')
    expect(empty.amount).toBeNull()
    expect(empty.confidence).toBe('low')
    expect(empty.candidates).toEqual([])

    const garbage = parseReceiptText('blurry image unreadable text only')
    expect(garbage.amount).toBeNull()
    expect(garbage.confidence).toBe('low')
  })

  it('returns deduplicated candidates sorted by score descending', () => {
    const ocr = `
      BISTRO ONE
      SUBTOTAL 30.00
      TAX 1.80
      GRAND TOTAL RM 31.80
      CASH RM 50.00
    `
    const result = parseReceiptText(ocr)

    expect(result.candidates.length).toBeGreaterThanOrEqual(2)
    expect(result.candidates[0]?.value).toBe(31.8)
    const values = result.candidates.map((c) => c.value)
    expect(new Set(values).size).toBe(values.length)
  })
})
