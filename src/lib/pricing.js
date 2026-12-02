import { finiteNumber, formatTaka } from './format'

export const CART_OFFER_ID = 'cart_offer'

export function cleanDiscountPrice(value) {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  if (!text) return null
  const amount = Number(text)
  if (!Number.isFinite(amount) || amount <= 0) return null
  return amount
}

export function resolvePrice(product, variant) {
  const regular = finiteNumber(variant?.price ?? product?.price, 0)
  const raw = product?.discount_price
  const discount = raw === null || raw === undefined || raw === '' ? null : Number(raw)
  const hasDiscount = discount != null && Number.isFinite(discount) && discount > 0 && discount < regular
  return {
    regular,
    selling: hasDiscount ? discount : regular,
    saved: hasDiscount ? regular - discount : 0,
    hasDiscount,
  }
}

export function savingsLabel(regular, selling, lang = 'bn') {
  const saved = Math.max(0, finiteNumber(regular) - finiteNumber(selling))
  const base = finiteNumber(regular)
  const pct = base > 0 ? Math.round((saved / base) * 100) : 0
  if (pct >= 1) {
    const pctText = new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-US').format(pct)
    return lang === 'bn' ? `${pctText}% সাশ্রয়` : `Save ${pct}%`
  }
  return `-${formatTaka(saved, lang)}`
}

export function quotePromo(subtotal, promo, now = new Date()) {
  const base = Math.max(0, finiteNumber(subtotal))
  if (!promo) return { amount: 0, blocked: null, min: 0 }
  if (promo.is_active === false) return { amount: 0, blocked: 'invalid', min: 0 }
  if (promo.expires_at && new Date(promo.expires_at).getTime() < now.getTime()) {
    return { amount: 0, blocked: 'expired', min: 0 }
  }
  const min = Math.max(0, finiteNumber(promo.min_order_amount))
  if (base < min) return { amount: 0, blocked: 'min', min }
  let amount = promo.discount_type === 'percentage'
    ? (base * finiteNumber(promo.discount_value)) / 100
    : finiteNumber(promo.discount_value)
  const cap = Number(promo.max_discount)
  if (Number.isFinite(cap) && cap > 0) amount = Math.min(amount, cap)
  amount = Math.min(Math.max(0, amount), base)
  return { amount: Math.round(amount * 100) / 100, blocked: null, min }
}

export function normalizeCartOffer(value) {
  let source = value
  if (typeof source === 'string') {
    try {
      source = JSON.parse(source)
    } catch {
      return null
    }
  }
  if (!source || typeof source !== 'object') return null
  const threshold = finiteNumber(source.threshold_amount, 0)
  return {
    is_active: source.is_active === true || source.is_active === 'true',
    threshold_amount: threshold,
    offer_title_bn: String(source.offer_title_bn || 'ফ্রি ডেলিভারি').trim() || 'ফ্রি ডেলিভারি',
    offer_title_en: String(source.offer_title_en || 'Free Delivery').trim() || 'Free Delivery',
  }
}
