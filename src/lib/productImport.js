import { formatSizeLabel } from './productMeta.js'

const HEADER_ALIASES = [
  ['image', ['image url', 'image link', 'picture url', 'photo url', 'ছবির লিংক', 'ছবির লিঙ্ক', 'ইমেজ লিংক', 'image', 'picture', 'photo', 'ছবি', 'ইমেজ']],
  ['name', ['product name', 'item name', 'পণ্যের নাম', 'পণ্য নাম', 'প্রোডাক্ট নাম', 'পণ্য', 'নাম', 'name', 'title']],
  ['category', ['category', 'ক্যাটাগরি', 'ক্যাটেগরি', 'বিভাগ']],
  ['series', ['series', 'সিরিজ']],
  ['size', ['size', 'সাইজ', 'মাপ']],
  ['code', ['product code', 'item code', 'sku', 'এসকেইউ', 'পণ্য কোড', 'কোড', 'code']],
  ['price', ['wholesale price', 'regular price', 'unit price', 'price', 'rate', 'পাইকারি দর', 'পাইকারি মূল্য', 'নিয়মিত মূল্য', 'দাম', 'দর', 'মূল্য', 'রেট']],
  ['discount', ['discount price', 'sale price', 'offer price', 'ছাড়মূল্য', 'ছাড় মূল্য', 'discount']],
  ['stock', ['opening stock', 'stock qty', 'stock', 'quantity', 'qty', 'স্টক', 'মজুদ']],
  ['minLot', ['min wholesale', 'min lot', 'minimum lot', 'minimum', 'মিনিমাম লট', 'ন্যূনতম লট', 'ন্যূনতম', 'মিন লট', 'lot']],
  ['description', ['description', 'details', 'বিবরণ', 'বর্ণনা']],
]

const SAMPLE_ROWS = [
  ['পণ্যের নাম | Product Name', 'ক্যাটাগরি | Category', 'সিরিজ | Series', 'সাইজ | Size', 'এসকেইউ | SKU', 'দাম | Price', 'ছাড়মূল্য | Discount Price', 'স্টক | Stock', 'মিনিমাম লট | Min Lot', 'বিবরণ | Description', 'ছবির লিংক | Image URL'],
  ['2\'\' Black PVC Heavy Duty Caster 4 pcs', 'Caster Wheels', 'Black PVC', '2"', 'BLK-PVC-2', 500, 450, 40, 4, '2 break + 2 non-break', ''],
  ['3\'\' SB White Nylon Heavy Duty Caster 4 pcs', 'Caster Wheels', 'SB White Nylon', '3"', 'NYL-WHT-3', 1200, '', 24, 4, '2 break + 2 non-break', ''],
]

function normHeader(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function matchField(header) {
  const text = normHeader(header)
  if (!text) return ''
  let best = null
  for (const [field, aliases] of HEADER_ALIASES) {
    for (const alias of aliases) {
      const needle = normHeader(alias)
      if (!needle) continue
      if (text === needle || text.includes(needle)) {
        if (!best || needle.length > best.length) best = { field, length: needle.length }
      }
    }
  }
  return best?.field || ''
}

function parseNumber(value) {
  const text = String(value ?? '')
    .trim()
    .replace(/[০-৯]/g, (digit) => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)))
    .replace(/,/g, '')
  if (!text) return null
  const cleaned = text.replace(/[^\d.]/g, '')
  if (!cleaned || cleaned === '.') return null
  const number = Number(cleaned)
  return Number.isFinite(number) ? number : null
}

export function categoryAssignments(rows, categories) {
  const list = Array.isArray(categories) ? categories : []
  const byName = new Map()
  list.forEach((category) => {
    byName.set(String(category.name || '').trim().toLowerCase(), category)
    if (category.slug) byName.set(String(category.slug).trim().toLowerCase(), category)
  })
  const caster = list.find((category) => /caster|wheel/i.test(`${category.slug || ''} ${category.name || ''}`)) || null
  const seriesLike = /pvc|nylon|tpr|\bpu\b|cream|tair|tyre|tire|caster|custer|wheel/i
  const ids = new Map()
  const create = []
  const names = [...new Set(rows.map((row) => String(row.categoryName || '').trim()).filter(Boolean))]
  names.forEach((name) => {
    const key = name.toLowerCase()
    const found = byName.get(key) || byName.get(slugify(name))
    if (found) {
      ids.set(key, found.id)
      return
    }
    if (caster && seriesLike.test(name)) {
      ids.set(key, caster.id)
      return
    }
    create.push(name)
  })
  return { ids, create }
}

export function slugify(value) {
  const ascii = String(value || '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (ascii) return ascii.slice(0, 60)
  const local = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}-]+/gu, '')
    .replace(/^-+|-+$/g, '')
  return (local || 'item').slice(0, 60)
}

function uniqueCode(seed, used) {
  const base = slugify(seed).slice(0, 48) || 'item'
  let code = base
  let n = 2
  while (used.has(code.toLowerCase())) {
    code = `${base}-${n}`.slice(0, 60)
    n += 1
  }
  used.add(code.toLowerCase())
  return code
}

async function inflateRaw(data) {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

async function readZip(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const files = new Map()
  let offset = 0
  while (offset + 30 <= bytes.length) {
    if (view.getUint32(offset, true) !== 0x04034b50) break
    const flags = view.getUint16(offset + 6, true)
    const method = view.getUint16(offset + 8, true)
    let compSize = view.getUint32(offset + 18, true)
    const nameLen = view.getUint16(offset + 26, true)
    const extraLen = view.getUint16(offset + 28, true)
    const nameStart = offset + 30
    const name = new TextDecoder().decode(bytes.subarray(nameStart, nameStart + nameLen))
    const dataStart = nameStart + nameLen + extraLen
    if (flags & 0x8) break
    const compressed = bytes.subarray(dataStart, dataStart + compSize)
    let data = compressed
    if (method === 8) data = await inflateRaw(compressed)
    else if (method !== 0) data = null
    if (data && name && !name.endsWith('/')) files.set(name.replace(/\\/g, '/'), data)
    offset = dataStart + compSize
  }
  return files
}

function mimeFor(path) {
  const lower = path.toLowerCase()
  if (lower.endsWith('.png')) return 'image/png'
  if (lower.endsWith('.webp')) return 'image/webp'
  if (lower.endsWith('.gif')) return 'image/gif'
  return 'image/jpeg'
}

function parseAnchors(xml, rels) {
  const relMap = new Map()
  for (const match of rels.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)) {
    const target = match[2].replace(/\\/g, '/')
    const path = target.startsWith('../') ? `xl/${target.slice(3)}` : target.replace(/^\//, '')
    relMap.set(match[1], path)
  }
  const anchors = []
  for (const block of xml.split(/<xdr:(?:twoCellAnchor|oneCellAnchor)\b/).slice(1)) {
    const rows = [...block.matchAll(/<xdr:row>(\d+)<\/xdr:row>/g)].map((match) => Number(match[1]))
    const embed = block.match(/\br:embed="([^"]+)"/)
    if (!embed || !rows.length) continue
    const target = relMap.get(embed[1])
    if (!target) continue
    anchors.push({ fromRow: rows[0], toRow: rows[1] ?? rows[0], target })
  }
  return anchors
}

async function embeddedImages(buffer, filename) {
  const lower = String(filename || '').toLowerCase()
  const bytes = new Uint8Array(buffer)
  const zipped = lower.endsWith('.xlsx') || (bytes[0] === 0x50 && bytes[1] === 0x4b)
  if (!zipped || lower.endsWith('.csv')) return new Map()
  let files
  try {
    files = await readZip(buffer)
  } catch {
    return new Map()
  }
  const anchors = []
  for (const [path, data] of files) {
    if (!/^xl\/drawings\/drawing\d+\.xml$/i.test(path)) continue
    const relPath = path.replace(/\/([^/]+)$/, '/_rels/$1.rels')
    const rels = files.get(relPath)
    if (!rels) continue
    anchors.push(...parseAnchors(new TextDecoder().decode(data), new TextDecoder().decode(rels)))
  }
  anchors.sort((a, b) => a.fromRow - b.fromRow || a.toRow - b.toRow)
  const used = new Set()
  const images = new Map()
  for (const anchor of anchors) {
    let row = anchor.fromRow
    if (used.has(row)) row = anchor.toRow
    if (used.has(row)) continue
    const media = files.get(anchor.target)
    if (!media) continue
    used.add(row)
    const type = mimeFor(anchor.target)
    images.set(row, new File([media], anchor.target.split('/').pop() || 'product.jpg', { type }))
  }
  return images
}

function columnMap(headerRow) {
  const map = {}
  headerRow.forEach((cell, index) => {
    const field = matchField(cell)
    if (field && map[field] === undefined) map[field] = index
  })
  return map
}

function findHeader(matrix) {
  let best = null
  const limit = Math.min(matrix.length, 15)
  for (let index = 0; index < limit; index += 1) {
    const map = columnMap(matrix[index] || [])
    if (map.name === undefined || map.price === undefined) continue
    const score = Object.keys(map).length
    if (!best || score > best.score) best = { index, map, score }
  }
  return best
}

function cell(row, index) {
  if (index === undefined || index === null) return ''
  return row[index]
}

function httpUrl(value) {
  const text = String(value || '').trim()
  if (/^https?:\/\//i.test(text)) return text
  return ''
}

export async function parseProductFile(buffer, filename = 'products.xlsx') {
  const XLSX = await import('xlsx')
  const book = XLSX.read(buffer, { type: 'array', cellDates: true })
  const sheetName = book.SheetNames[0]
  if (!sheetName) {
    return { sheetName: '', columns: {}, rows: [], imageCount: 0 }
  }
  const matrix = XLSX.utils.sheet_to_json(book.Sheets[sheetName], { header: 1, defval: '', raw: false })
  const header = findHeader(matrix)
  if (!header) {
    return { sheetName, columns: {}, rows: [], imageCount: 0, missingHeader: true }
  }
  const images = await embeddedImages(buffer, filename)
  const columns = header.map
  const usedCodes = new Set()
  const rows = []
  for (let index = header.index + 1; index < matrix.length; index += 1) {
    const source = matrix[index] || []
    const name = String(cell(source, columns.name) || '').trim().replace(/\s+/g, ' ')
    const categoryName = String(cell(source, columns.category) || '').trim().replace(/\s+/g, ' ')
    const seriesCell = String(cell(source, columns.series) || '').trim().replace(/\s+/g, ' ')
    const series = seriesCell || categoryName
    const size = formatSizeLabel(cell(source, columns.size))
    const description = String(cell(source, columns.description) || '').trim()
    const imageUrl = httpUrl(cell(source, columns.image))
    const explicitCode = String(cell(source, columns.code) || '').trim()
    const price = columns.price === undefined ? null : parseNumber(cell(source, columns.price))
    const discountPrice = columns.discount === undefined ? undefined : parseNumber(cell(source, columns.discount))
    const stock = columns.stock === undefined ? null : parseNumber(cell(source, columns.stock))
    const minLot = columns.minLot === undefined ? null : parseNumber(cell(source, columns.minLot))
    const blank = !name && !categoryName && !seriesCell && !size && price == null && discountPrice == null && !explicitCode && !description && !imageUrl
    if (blank) continue
    const issues = []
    if (!name) issues.push('name')
    if (price == null || price < 0) issues.push('price')
    const cleanDiscount = discountPrice != null && discountPrice <= 0 ? null : discountPrice
    if (cleanDiscount != null && cleanDiscount >= price) issues.push('discount')
    const seed = [series || categoryName, size].filter(Boolean).join(' ') || name || `row-${index + 1}`
    let productCode = explicitCode
    if (!productCode) {
      productCode = uniqueCode(seed, usedCodes)
    } else if (usedCodes.has(productCode.toLowerCase())) {
      productCode = uniqueCode(productCode, usedCodes)
    } else {
      usedCodes.add(productCode.toLowerCase())
    }
    rows.push({
      sheetRow: index + 1,
      name,
      categoryName,
      series,
      size,
      productCode,
      codeFromFile: Boolean(explicitCode),
      price,
      discountPrice: columns.discount === undefined ? undefined : cleanDiscount,
      stock: stock == null ? null : Math.max(0, Math.round(stock)),
      minLot: minLot == null ? null : Math.max(1, Math.round(minLot)),
      description,
      imageUrl,
      imageFile: imageUrl ? null : (images.get(index) || null),
      issues,
      valid: issues.length === 0,
    })
  }
  const imageCount = rows.filter((row) => row.imageFile || row.imageUrl).length
  return {
    sheetName,
    columns,
    rows,
    imageCount,
    missingHeader: false,
  }
}

export async function downloadSampleTemplate() {
  const XLSX = await import('xlsx')
  const sheet = XLSX.utils.aoa_to_sheet(SAMPLE_ROWS)
  sheet['!cols'] = [42, 24, 22, 12, 16, 14, 18, 12, 18, 32, 36].map((wch) => ({ wch }))
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, sheet, 'Products')
  XLSX.writeFile(book, 'yousuf-product-sample.xlsx')
}
