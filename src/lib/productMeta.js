const SIZE_RE = /(\d+(?:\.\d+)?)\s*(?:["”″]|inch(?:es)?|\bin\b)/i

const SERIES_PATTERNS = [
  [/copper\s*wood/i, 'Copper Wood'],
  [/copper\s*black/i, 'Copper Black'],
  [/cp\s*wood/i, 'CP Wood'],
  [/cp\s*black/i, 'CP Black'],
  [/\bpvc\b/i, 'PVC'],
  [/\bnylon\b/i, 'Nylon'],
  [/\btpr\b/i, 'TPR'],
  [/\bpu\b/i, 'PU'],
]

export function formatSizeLabel(raw) {
  const text = String(raw || '').trim()
  if (!text) return ''
  const match = text.match(/(\d+(?:\.\d+)?)/)
  if (!match) return text
  const number = match[1].replace(/\.0$/, '')
  return `${number}"`
}

export function sizeSortValue(label) {
  const match = String(label || '').match(/(\d+(?:\.\d+)?)/)
  return match ? Number(match[1]) : Number.POSITIVE_INFINITY
}

export const SERIES_OPTIONS = ['PVC', 'Nylon', 'TPR', 'PU', 'Copper Wood', 'Copper Black', 'CP Wood', 'CP Black']

export function productSizes(product) {
  const explicit = formatSizeLabel(product?.size)
  if (explicit) return [explicit]
  const fromVariants = (product?.product_variants || [])
    .map((variant) => formatSizeLabel(variant.size))
    .filter(Boolean)
  if (fromVariants.length) return [...new Set(fromVariants)]
  const match = String(product?.name || '').match(SIZE_RE)
  return match ? [formatSizeLabel(match[1])] : []
}

export function productSeries(product) {
  const explicit = String(product?.series || '').trim()
  if (explicit) return explicit
  const name = `${product?.name || ''} ${product?.description || ''}`
  for (const [pattern, label] of SERIES_PATTERNS) {
    if (pattern.test(name)) return label
  }
  return ''
}

export function collectSizes(products) {
  const set = new Set()
  products.forEach((product) => productSizes(product).forEach((size) => set.add(size)))
  return [...set].sort((a, b) => sizeSortValue(a) - sizeSortValue(b))
}

export function collectSeries(products) {
  const set = new Set()
  products.forEach((product) => {
    const series = productSeries(product)
    if (series) set.add(series)
  })
  return [...set].sort((a, b) => a.localeCompare(b))
}

export function matchesSize(product, size) {
  if (!size || size === 'all') return true
  return productSizes(product).includes(size)
}

export function matchesSeries(product, series) {
  if (!series || series === 'all') return true
  return productSeries(product) === series
}

export function availableUnits(product, variant) {
  if (variant) return Number(variant.stock) || 0
  return Number(product?.stock) || 0
}

export const WHEEL_PCS_PER_SET = 4

export function isCasterWheel(product) {
  if (product?.isWheel === true) return true
  const blob = [
    product?.category,
    product?.categoryName,
    product?.categorySlug,
    product?.categories?.name,
    product?.categories?.slug,
  ].filter(Boolean).join(' ')
  return /caster|কাস্টার/i.test(blob)
}

function formatCount(value, lang) {
  return new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
    maximumFractionDigits: 0,
  }).format(Number(value) || 0)
}

export function priceUnitLabel(product, lang = 'bn') {
  if (isCasterWheel(product)) return lang === 'bn' ? '/ সেট (৪ পিস)' : '/ set (4 pcs)'
  const text = `${product?.unit || ''} ${product?.name || ''} ${product?.title || ''}`
  if (/ডজন|dozen/i.test(text)) return lang === 'bn' ? '/ ডজন' : '/ dozen'
  return lang === 'bn' ? '/ পিস' : '/ pc'
}

export function minLotText(product, lotSize, lang = 'bn') {
  if (isCasterWheel(product)) return lang === 'bn' ? '১ সেট (৪ পিস)' : '1 set (4 pcs)'
  const count = Math.max(1, Number(lotSize) || 1)
  return `${formatCount(count, lang)} ${lang === 'bn' ? 'পিস' : 'pcs'}`
}

export function quantityPackLabel(product, qty, lang = 'bn') {
  const count = Math.max(0, Number(qty) || 0)
  if (!isCasterWheel(product)) {
    return `${formatCount(count, lang)} ${lang === 'bn' ? 'পিস' : (count === 1 ? 'pc' : 'pcs')}`
  }
  const pieces = count * WHEEL_PCS_PER_SET
  const sets = formatCount(count, lang)
  const pcs = formatCount(pieces, lang)
  if (lang === 'bn') return `${sets} সেট (${pcs} পিস)`
  return `${count} ${count === 1 ? 'set' : 'sets'} (${pieces} pcs)`
}

export function productSearchText(product) {
  return [product?.name, product?.description, product?.product_code, productSeries(product), ...productSizes(product)]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
}
