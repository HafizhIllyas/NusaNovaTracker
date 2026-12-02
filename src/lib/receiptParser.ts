import type {
  AmountCandidate,
  CurrencyCode,
  ParsedReceiptResult,
} from '../../shared/types'

const CURRENCY_PATTERNS: ReadonlyArray<{
  readonly code: CurrencyCode
  readonly regex: RegExp
}> = [
  { code: 'SGD', regex: /\bSGD\b|S\$/i },
  { code: 'RM', regex: /\b(?:RM|MYR)\b/i },
  { code: 'EUR', regex: /\bEUR\b|€/i },
  { code: 'GBP', regex: /\bGBP\b|£/i },
  { code: 'USD', regex: /\bUSD\b|\$/i },
]

function detectCurrency(text: string): CurrencyCode | null {
  for (const { code, regex } of CURRENCY_PATTERNS) {
    if (regex.test(text)) {
      return code
    }
  }
  return null
}

function normalizeDate(rawDate: string): string | null {
  const isoMatch = rawDate.match(/\b(\d{4})-(\d{2})-(\d{2})\b/)
  if (isoMatch) {
    const [, y, m, d] = isoMatch
    const month = Number(m)
    const day = Number(d)
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${m}-${d}`
    }
  }

  const dmyMatch = rawDate.match(/\b(\d{2})[/-](\d{2})[/-](\d{4})\b/)
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch
    const month = Number(m)
    const day = Number(d)
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${y}-${m}-${d}`
    }
  }

  return null
}

function extractReceiptDate(lines: readonly string[]): string | null {
  for (const line of lines) {
    const found = normalizeDate(line)
    if (found) return found
  }
  return null
}

function extractMerchant(lines: readonly string[]): string | null {
  const skipRegex =
    /^(?:tax\s*invoice|receipt|invoice|official\s*receipt|date|time|tel|phone|fax|gst|sst|reg\s*no|inv\s*no|cashier|welcome)/i

  for (const line of lines.slice(0, 6)) {
    const cleaned = line.trim().replace(/\s+/g, ' ')
    if (cleaned.length < 3 || cleaned.length > 80) continue
    if (skipRegex.test(cleaned)) continue
    if (normalizeDate(cleaned)) continue
    // Must contain at least two letters and not be mostly digits/punctuation
    const letters = (cleaned.match(/[a-zA-Z]/g) ?? []).length
    const digits = (cleaned.match(/\d/g) ?? []).length
    if (letters >= 2 && digits < cleaned.length * 0.5) {
      return cleaned
    }
  }

  return null
}

function stripNonAmountTokens(line: string): string {
  return line
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, ' ')
    .replace(/\b\d{2}[/-]\d{2}[/-]\d{4}\b/g, ' ')
    .replace(/\b\d{2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(/\b\d+(?:\.\d+)?%/g, ' ')
}

function extractDecimalPrices(line: string): number[] {
  const cleaned = stripNonAmountTokens(line)
  const matches = cleaned.matchAll(/(?<![\d.])(\d{1,3}(?:,\d{3})+|\d+)\.(\d{2})(?![\d.])/g)
  const values: number[] = []

  for (const match of matches) {
    const numericStr = `${match[1].replace(/,/g, '')}.${match[2]}`
    const parsed = Number(numericStr)
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 1_000_000) {
      values.push(Math.round(parsed * 100) / 100)
    }
  }

  return values
}

function scoreLine(line: string, index: number, totalLines: number): {
  score: number
  label: string
} {
  const lower = line.toLowerCase()

  if (/\b(?:tel|phone|fax|receipt\s*no|inv\s*no|invoice\s*no|order\s*no|ref\s*no|gst\s*id|sst\s*id)\b/.test(lower)) {
    return { score: -120, label: 'Metadata' }
  }

  if (/\b(?:total\s*items?|item\s*count|total\s*qty|qty)\b/.test(lower)) {
    return { score: -110, label: 'Item count' }
  }

  let score = 0
  let label = 'Line amount'

  if (/\b(?:grand\s*total|total\s*due|amount\s*due|net+\s*total|total\s*payable|balance\s*due)\b/.test(lower)) {
    score += 120
    label = 'Grand Total'
  } else if (/\bamount\s*paid\b/.test(lower)) {
    score += 95
    label = 'Amount Paid'
  } else if (/\b(?:sub[-\s]*total)\b/.test(lower)) {
    score -= 45
    label = 'Subtotal'
  } else if (/\btotal\b/.test(lower)) {
    score += 75
    label = 'Total'
  }

  if (/\b(?:change|bal(?:ance)?\s*(?:due\s*to\s*cust|returned)?|cash\s*back)\b/.test(lower) && !/balance\s*due/.test(lower)) {
    score -= 100
    label = 'Change'
  } else if (/\b(?:cash|tendered|tender|visa|mastercard|debit|credit\s*card)\b/.test(lower)) {
    score -= 80
    label = 'Tendered'
  }

  if (/\b(?:sst|gst|vat|tax|service\s*charge|svc\s*chg|rounding)\b/.test(lower)) {
    score -= 60
    label = 'Tax / Fee'
  }

  if (/\b(?:discount|promo|voucher|save)\b/.test(lower)) {
    score -= 55
    label = 'Discount'
  }

  if (detectCurrency(line) !== null) {
    score += 15
  }

  // Totals tend to appear toward the lower half of a receipt
  const positionRatio = totalLines > 1 ? index / (totalLines - 1) : 0
  score += Math.round(positionRatio * 10)

  return { score, label }
}

export function parseReceiptText(rawText: string): ParsedReceiptResult {
  const normalizedRaw = rawText.trim()
  if (!normalizedRaw) {
    return {
      amount: null,
      currency: null,
      merchant: null,
      receiptDate: null,
      confidence: 'low',
      candidates: [],
      rawText: '',
    }
  }

  const lines = normalizedRaw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  const currency = detectCurrency(normalizedRaw)
  const merchant = extractMerchant(lines)
  const receiptDate = extractReceiptDate(lines)

  const bestByValue = new Map<number, AmountCandidate>()

  lines.forEach((line, index) => {
    const prices = extractDecimalPrices(line)
    if (prices.length === 0) return

    const { score, label } = scoreLine(line, index, lines.length)
    // If multiple numbers appear on one line (e.g., unit price & line total), pick the rightmost
    const lineValue = prices[prices.length - 1]
    const totalScore = score + 20 // decimal price bonus

    const existing = bestByValue.get(lineValue)
    if (!existing || totalScore > existing.score) {
      bestByValue.set(lineValue, {
        value: lineValue,
        label,
        score: totalScore,
        line,
      })
    }
  })

  const candidates = Array.from(bestByValue.values()).sort((a, b) => b.score - a.score)
  const top = candidates[0]

  if (!top || top.score <= 0) {
    return {
      amount: null,
      currency,
      merchant,
      receiptDate,
      confidence: 'low',
      candidates,
      rawText: normalizedRaw,
    }
  }

  const confidence: ParsedReceiptResult['confidence'] =
    top.score >= 85 ? 'high' : top.score >= 30 ? 'medium' : 'low'

  return {
    amount: top.value,
    currency,
    merchant,
    receiptDate,
    confidence,
    candidates,
    rawText: normalizedRaw,
  }
}
