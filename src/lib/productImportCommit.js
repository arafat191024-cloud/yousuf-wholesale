import { supabase } from './supabaseClient'
import { cleanDiscountPrice } from './pricing'
import { uploadProductImage } from './productImage'
import { slugify, categoryAssignments } from './productImport'

const PAGE = 1000
const INSERT_CHUNK = 80

function isMissingColumn(error, column) {
  const message = `${error?.message || ''} ${error?.details || ''}`
  return new RegExp(column, 'i').test(message)
}

function isForeignKey(error) {
  return error?.code === '23503' || /foreign key|violates/i.test(`${error?.message || ''} ${error?.details || ''}`)
}

async function fetchAll(table, select) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select(select).range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...(data || []))
    if (!data || data.length < PAGE) break
  }
  return rows
}

async function ensureCategories(names) {
  const wanted = [...new Set(names.map((name) => String(name || '').trim()).filter(Boolean))]
  const existing = await fetchAll('categories', 'id, name, slug')
  const byKey = new Map()
  existing.forEach((category) => {
    byKey.set(String(category.name || '').trim().toLowerCase(), category)
    if (category.slug) byKey.set(String(category.slug).trim().toLowerCase(), category)
  })
  const slugs = new Set(existing.map((category) => String(category.slug || '').toLowerCase()).filter(Boolean))
  const ids = new Map()
  for (const name of wanted) {
    const key = name.toLowerCase()
    const found = byKey.get(key) || byKey.get(slugify(name))
    if (found) {
      ids.set(key, found.id)
      continue
    }
    let slug = slugify(name)
    let n = 2
    while (slugs.has(slug)) {
      slug = `${slugify(name)}-${n}`.slice(0, 60)
      n += 1
    }
    const { data, error } = await supabase.from('categories').insert({ name, slug }).select('id, name, slug').single()
    if (error) throw error
    slugs.add(slug)
    byKey.set(key, data)
    ids.set(key, data.id)
  }
  return ids
}

function productBody(row, categoryId, imageUrl) {
  const body = {
    name: row.name,
    category_id: categoryId || null,
    product_code: row.productCode || null,
    description: row.description || null,
    price: row.price,
    stock: row.stock == null ? 0 : row.stock,
    min_wholesale_qty: row.minLot == null ? 1 : row.minLot,
    image_url: imageUrl || null,
    series: row.series || null,
    size: row.size || null,
    is_active: true,
  }
  if (row.discountPrice !== undefined) body.discount_price = cleanDiscountPrice(row.discountPrice)
  return body
}

async function writeRows(rows, mode) {
  let payload = rows.map((row) => row.body)
  const optional = ['series', 'size', 'discount_price']
  const run = async (body, single) => {
    const query = supabase.from('products')
    if (mode === 'update') return query.update(body).eq('id', single.id).select('id')
    return query.insert(body).select('id')
  }
  let last = await run(mode === 'update' ? payload[0] : payload, rows[0])
  for (const column of optional) {
    if (!last.error || !isMissingColumn(last.error, column)) continue
    payload = payload.map((body) => {
      const next = { ...body }
      delete next[column]
      return next
    })
    rows.forEach((row, index) => {
      row.body = payload[index]
    })
    last = await run(mode === 'update' ? payload[0] : payload, rows[0])
  }
  return last
}

async function insertChunk(chunk) {
  const wrapped = chunk.map((row) => ({ ...row, body: productBody(row, row.categoryId, row.imageUrlFinal) }))
  let result = await writeRows(wrapped, 'insert')
  if (!result.error) return { ok: wrapped.length, failed: [] }
  const failed = []
  let ok = 0
  for (const row of wrapped) {
    const single = await writeRows([row], 'insert')
    if (single.error) failed.push({ row: row.sheetRow, message: single.error.message })
    else ok += 1
  }
  return { ok, failed }
}

async function updateChunk(chunk) {
  let ok = 0
  const failed = []
  for (const row of chunk) {
    const body = productBody(row, row.categoryId, row.imageUrlFinal)
    if (row.stock == null) delete body.stock
    if (row.minLot == null) delete body.min_wholesale_qty
    if (!row.codeFromFile) delete body.product_code
    if (!row.imageUrlFinal) delete body.image_url
    if (!row.description) delete body.description
    delete body.is_active
    const single = await writeRows([{ ...row, body }], 'update')
    if (single.error) failed.push({ row: row.sheetRow, message: single.error.message })
    else ok += 1
  }
  return { ok, failed }
}

async function uploadImages(rows, onProgress) {
  const targets = rows.filter((row) => row.imageFile)
  let done = 0
  const failures = []
  let cursor = 0
  async function worker() {
    while (cursor < targets.length) {
      const row = targets[cursor]
      cursor += 1
      try {
        const uploaded = await uploadProductImage(row.imageFile)
        row.imageUrlFinal = uploaded.url
      } catch (error) {
        failures.push({ row: row.sheetRow, message: error?.message || 'image' })
        row.imageUrlFinal = row.imageUrl || null
      }
      done += 1
      onProgress?.({ phase: 'images', done, total: targets.length })
    }
  }
  const workers = Math.min(3, targets.length)
  await Promise.all(Array.from({ length: workers }, () => worker()))
  rows.forEach((row) => {
    if (!row.imageFile) row.imageUrlFinal = row.imageUrl || null
  })
  return failures
}

async function forChunks(ids, size, fn) {
  for (let offset = 0; offset < ids.length; offset += size) {
    await fn(ids.slice(offset, offset + size))
  }
}

async function clearOldProducts(ids, onProgress) {
  if (!ids.length) return { archived: 0, deleted: 0 }
  let items = []
  let variants = []
  try {
    items = await fetchAll('order_items', 'id, product_id, variant_id')
  } catch {
    items = []
  }
  try {
    variants = await fetchAll('product_variants', 'id, product_id')
  } catch {
    variants = []
  }
  const variantOwner = new Map(variants.map((variant) => [variant.id, variant.product_id]))
  const protectedIds = new Set()
  items.forEach((item) => {
    if (item.product_id) protectedIds.add(item.product_id)
    const owner = item.variant_id ? variantOwner.get(item.variant_id) : null
    if (owner) protectedIds.add(owner)
  })

  const itemIds = items.map((item) => item.id).filter(Boolean)
  let detached = itemIds.length === 0
  if (itemIds.length) {
    detached = true
    await forChunks(itemIds, 100, async (chunk) => {
      const { error } = await supabase.from('order_items').update({ product_id: null, variant_id: null }).in('id', chunk)
      if (error) detached = false
    })
  }
  await forChunks(ids, 100, async (chunk) => {
    await supabase.from('order_stock_holds').delete().in('product_id', chunk)
  })

  let archived = 0
  let deleted = 0
  const blocked = detached ? new Set() : protectedIds
  const pending = ids.filter((id) => !blocked.has(id))
  for (const id of blocked) {
    const { data, error } = await supabase.from('products').update({ is_active: false }).eq('id', id).select('id')
    if (!error && data?.length) archived += 1
  }
  for (let offset = 0; offset < pending.length; offset += 40) {
    const chunk = pending.slice(offset, offset + 40)
    const { data, error } = await supabase.from('products').delete().in('id', chunk).select('id')
    const gone = new Set((data || []).map((row) => row.id))
    if (!error && gone.size === chunk.length) {
      deleted += chunk.length
    } else if (error && !isForeignKey(error)) {
      throw error
    } else {
      for (const id of chunk) {
        if (gone.has(id)) {
          deleted += 1
          continue
        }
        const single = await supabase.from('products').delete().eq('id', id).select('id')
        if (!single.error && single.data?.length) {
          deleted += 1
          continue
        }
        const hidden = await supabase.from('products').update({ is_active: false }).eq('id', id).select('id')
        if (!hidden.error && hidden.data?.length) archived += 1
        else throw single.error || hidden.error || new Error('Could not remove a product')
      }
    }
    onProgress?.({ phase: 'clear', done: Math.min(offset + chunk.length, pending.length), total: pending.length })
  }
  return { archived, deleted }
}

function nameKey(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ')
}

export async function commitProductImport({ mode, parsed, onProgress }) {
  const valid = (parsed?.rows || []).filter((row) => row.valid)
  if (!valid.length) {
    return { inserted: 0, updated: 0, archived: 0, deleted: 0, failed: [], imageFailed: [] }
  }
  const previousIds = mode === 'replace' ? (await fetchAll('products', 'id')).map((row) => row.id) : []
  onProgress?.({ phase: 'categories', done: 0, total: 1 })
  const existingCategories = await fetchAll('categories', 'id, name, slug')
  const plan = categoryAssignments(valid, existingCategories)
  const categoryIds = await ensureCategories(plan.create)
  valid.forEach((row) => {
    const key = String(row.categoryName || '').trim().toLowerCase()
    row.categoryId = (key && (plan.ids.get(key) || categoryIds.get(key))) || null
  })
  const imageFailed = await uploadImages(valid, onProgress)
  let archived = 0
  let deleted = 0
  let inserted = 0
  let updated = 0
  const failed = []
  if (mode === 'replace') {
    for (let offset = 0; offset < valid.length; offset += INSERT_CHUNK) {
      const chunk = valid.slice(offset, offset + INSERT_CHUNK)
      const result = await insertChunk(chunk)
      inserted += result.ok
      failed.push(...result.failed)
      onProgress?.({ phase: 'save', done: Math.min(offset + chunk.length, valid.length), total: valid.length })
    }
    if (!failed.length) {
      const cleared = await clearOldProducts(previousIds, onProgress)
      archived = cleared.archived
      deleted = cleared.deleted
    }
  } else {
    const existing = await fetchAll('products', 'id, name, product_code')
    const byCode = new Map()
    const byName = new Map()
    existing.forEach((row) => {
      if (row.product_code) byCode.set(String(row.product_code).trim().toLowerCase(), row)
      byName.set(nameKey(row.name), row)
    })
    const toInsert = []
    const toUpdate = []
    const claimed = new Set()
    valid.forEach((row) => {
      const match = (row.codeFromFile && byCode.get(row.productCode.toLowerCase())) || byName.get(nameKey(row.name))
      if (match && !claimed.has(match.id)) {
        claimed.add(match.id)
        toUpdate.push({ ...row, id: match.id })
      } else toInsert.push(row)
    })
    const updates = await updateChunk(toUpdate)
    updated = updates.ok
    failed.push(...updates.failed)
    for (let offset = 0; offset < toInsert.length; offset += INSERT_CHUNK) {
      const result = await insertChunk(toInsert.slice(offset, offset + INSERT_CHUNK))
      inserted += result.ok
      failed.push(...result.failed)
    }
    onProgress?.({ phase: 'save', done: valid.length, total: valid.length })
  }
  return { inserted, updated, archived, deleted, failed, imageFailed }
}
