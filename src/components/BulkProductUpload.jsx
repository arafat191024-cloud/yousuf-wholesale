import { useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { commitProductImport } from '../lib/productImportCommit'
import { parseProductFile } from '../lib/productImport'
import { invalidateCatalog } from '../lib/useCatalog'
import { useOverlayHistory } from '../lib/useOverlayHistory'
import { useScrollLock } from '../lib/useScrollLock'

const copy = {
  bn: {
    title: 'বাল্ক এক্সেল আপলোড',
    hint: '.xlsx, .xls বা .csv ফাইল দিন। কলাম: নাম, ক্যাটাগরি, সিরিজ, সাইজ, কোড, দাম, স্টক, মিনিমাম লট, বিবরণ, ছবির লিংক।',
    drop: 'ফাইল এখানে ছাড়ুন, অথবা বেছে নিন',
    choose: 'ফাইল বেছে নিন',
    replace: 'সব পণ্য বদলান',
    replaceHelp: 'নতুন তালিকা বসবে। অর্ডারে থাকা পুরনো পণ্য আর্কাইভ হবে, বাকিগুলো মুছে যাবে।',
    upsert: 'যোগ / হালনাগাদ',
    upsertHelp: 'একই নাম বা এসকেইউ মিললে হালনাগাদ হবে। নতুন সারি যোগ হবে।',
    ack: 'আমি বুঝেছি, পুরনো ক্যাটালগ সরে যাবে',
    preview: 'প্রিভিউ',
    valid: 'যোগ্য',
    skipped: 'বাদ',
    photos: 'ছবি',
    noStock: 'এই ফাইলে স্টক কলাম নেই। নতুন পণ্যের স্টক ০ পিস হবে।',
    noHeader: 'নাম এবং দামের কলাম পাওয়া যায়নি। স্যাম্পল টেমপ্লেট ব্যবহার করুন।',
    badFile: 'শুধু .xlsx, .xls বা .csv ফাইল দিন।',
    name: 'পণ্য',
    category: 'ক্যাটাগরি',
    size: 'সাইজ',
    price: 'দাম',
    stock: 'স্টক',
    status: 'অবস্থা',
    ready: 'ঠিক আছে',
    needName: 'নাম নেই',
    needPrice: 'দাম নেই',
    needDiscount: 'ছাড়মূল্য নিয়মিত দামের চেয়ে কম হতে হবে',
    empty: 'ফাইলে যোগ্য পণ্য নেই।',
    cancel: 'বাতিল',
    confirmReplace: 'সব পণ্য বদলান',
    confirmUpsert: 'ক্যাটালগে বসান',
    working: 'আপলোড হচ্ছে...',
    images: 'ছবি আপলোড',
    save: 'পণ্য সেভ',
    clear: 'পুরনো পণ্য সরানো',
    categories: 'ক্যাটাগরি মিলানো',
    done: 'ক্যাটালগ হালনাগাদ হয়েছে',
    failed: 'কিছু সারি বসানো যায়নি',
    close: 'বন্ধ করুন',
  },
  en: {
    title: 'Bulk Excel upload',
    hint: 'Use .xlsx, .xls, or .csv. Columns: name, category, series, size, SKU, price, stock, min lot, description, image URL.',
    drop: 'Drop a file here, or choose one',
    choose: 'Choose file',
    replace: 'Replace all products',
    replaceHelp: 'The sheet becomes the catalog. Products used on past orders are archived. The rest are deleted.',
    upsert: 'Add / update products',
    upsertHelp: 'Matching name or SKU is updated. New rows are added.',
    ack: 'I understand the current catalog will be replaced',
    preview: 'Preview',
    valid: 'Ready',
    skipped: 'Skipped',
    photos: 'Photos',
    noStock: 'This file has no stock column. New products will start at 0 pcs.',
    noHeader: 'Name and price columns were not found. Use the sample template.',
    badFile: 'Use an .xlsx, .xls, or .csv file.',
    name: 'Product',
    category: 'Category',
    size: 'Size',
    price: 'Price',
    stock: 'Stock',
    status: 'Status',
    ready: 'Ready',
    needName: 'Missing name',
    needPrice: 'Missing price',
    needDiscount: 'Discount price must be below the regular price',
    empty: 'No valid products in this file.',
    cancel: 'Cancel',
    confirmReplace: 'Replace all products',
    confirmUpsert: 'Save to catalog',
    working: 'Uploading...',
    images: 'Uploading photos',
    save: 'Saving products',
    clear: 'Removing old products',
    categories: 'Matching categories',
    done: 'Catalog updated',
    failed: 'Some rows could not be saved',
    close: 'Close',
  },
}

function isSheet(file) {
  return /\.(xlsx|xls|csv)$/i.test(file?.name || '')
}

function issueLabel(row, t) {
  if (row.valid) return t.ready
  if (row.issues.includes('name')) return t.needName
  if (row.issues.includes('price')) return t.needPrice
  if (row.issues.includes('discount')) return t.needDiscount
  return t.needPrice
}

export function BulkProductUpload({ lang, open, onClose, onDone }) {
  const t = copy[lang] || copy.bn
  const fileRef = useRef(null)
  const urls = useRef([])
  const busyRef = useRef(false)
  const [mode, setMode] = useState('replace')
  const [ack, setAck] = useState(false)
  const [parsed, setParsed] = useState(null)
  const [fileName, setFileName] = useState('')
  const [reading, setReading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(null)
  const requestClose = useOverlayHistory(open, () => {
    if (!busyRef.current) onClose()
  }, 'bulk-import')
  useScrollLock(open)

  useEffect(() => {
    if (!open) return undefined
    function onKey(event) {
      if (event.key === 'Escape' && !busy) requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, busy, requestClose])

  useEffect(() => () => {
    urls.current.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  const stats = useMemo(() => {
    const rows = parsed?.rows || []
    return {
      valid: rows.filter((row) => row.valid).length,
      skipped: rows.filter((row) => !row.valid).length,
    }
  }, [parsed])

  if (!open) return null

  function releaseUrls() {
    urls.current.forEach((url) => URL.revokeObjectURL(url))
    urls.current = []
  }

  async function readFile(file) {
    if (!file) return
    if (!isSheet(file)) {
      toast.error(t.badFile)
      return
    }
    setReading(true)
    try {
      const buffer = await file.arrayBuffer()
      const next = await parseProductFile(buffer, file.name)
      if (next.missingHeader) {
        toast.error(t.noHeader)
        return
      }
      releaseUrls()
      next.rows.forEach((row) => {
        if (!row.imageFile) return
        const url = URL.createObjectURL(row.imageFile)
        urls.current.push(url)
        row.previewUrl = url
      })
      setParsed(next)
      setFileName(file.name)
      setAck(false)
    } catch (error) {
      console.error(error)
      toast.error(t.badFile)
    } finally {
      setReading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function confirm() {
    if (!parsed || !stats.valid || busy) return
    if (mode === 'replace' && !ack) return
    busyRef.current = true
    setBusy(true)
    setProgress({ phase: 'categories', done: 0, total: 1 })
    try {
      const result = await commitProductImport({
        mode,
        parsed,
        onProgress: setProgress,
      })
      invalidateCatalog()
      if (result.failed.length) {
        toast.error(result.failed[0]?.message || `${t.failed} (${result.failed.length})`)
      } else {
        const count = result.inserted + result.updated
        toast.success(`${t.done}: ${count}`)
      }
      onDone?.(result)
      busyRef.current = false
      setBusy(false)
      requestClose()
    } catch (error) {
      console.error(error)
      toast.error(error?.message || t.failed)
      busyRef.current = false
      setBusy(false)
      setProgress(null)
    }
  }

  const phaseLabel = {
    categories: t.categories,
    images: t.images,
    save: t.save,
    clear: t.clear,
  }[progress?.phase] || t.working

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-ink/50 sm:items-center sm:p-4" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !busy) requestClose()
    }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bulk-import-title"
        className="flex max-h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-2xl sm:max-h-[92dvh] sm:max-w-5xl sm:rounded-3xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <h2 id="bulk-import-title" className="text-lg font-extrabold text-ink">{t.title}</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 sm:text-sm">{t.hint}</p>
          </div>
          <button
            type="button"
            aria-label={t.close}
            disabled={busy}
            onClick={() => requestClose()}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-sm font-bold text-slate-600"
          >
            ✕
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {[
              ['replace', t.replace, t.replaceHelp],
              ['upsert', t.upsert, t.upsertHelp],
            ].map(([id, label, help]) => {
              const active = mode === id
              return (
                <button
                  key={id}
                  type="button"
                  disabled={busy}
                  onClick={() => setMode(id)}
                  className={`rounded-2xl border px-3 py-3 text-left transition-all duration-200 ${active ? 'border-ink bg-ink text-white' : 'border-slate-200 bg-white text-ink'}`}
                >
                  <span className="block text-sm font-extrabold">{label}</span>
                  <span className={`mt-1 block text-xs leading-relaxed ${active ? 'text-white/80' : 'text-slate-500'}`}>{help}</span>
                </button>
              )
            })}
          </div>

          <label
            className="mt-3 flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-sand px-4 py-5 text-center"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              if (!busy) readFile(event.dataTransfer.files?.[0])
            }}
          >
            <span className="text-sm font-bold text-ink">{reading ? t.working : t.drop}</span>
            <span className="mt-2 inline-flex h-11 items-center rounded-xl bg-white px-4 text-xs font-bold text-ink">{t.choose}</span>
            {fileName ? <span className="mt-2 max-w-full truncate text-xs font-semibold text-slate-500">{fileName}</span> : null}
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              disabled={busy}
              onChange={(event) => readFile(event.target.files?.[0])}
            />
          </label>

          {parsed ? (
            <>
              <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-800">{t.valid}: {stats.valid}</span>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-900">{t.skipped}: {stats.skipped}</span>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">{t.photos}: {parsed.imageCount}</span>
              </div>
              {parsed.columns.stock === undefined ? (
                <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold leading-relaxed text-amber-900">{t.noStock}</p>
              ) : null}
              {mode === 'replace' ? (
                <label className="mt-3 flex min-h-11 items-start gap-2 text-sm font-semibold text-ink">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4"
                    checked={ack}
                    disabled={busy}
                    onChange={(event) => setAck(event.target.checked)}
                  />
                  <span>{t.ack}</span>
                </label>
              ) : null}

              <h3 className="mt-4 text-sm font-extrabold text-ink">{t.preview}</h3>
              <div className="mt-2 space-y-2 md:hidden">
                {parsed.rows.map((row) => (
                  <article key={row.sheetRow} className="rounded-2xl border border-slate-200 p-3">
                    <div className="flex items-start gap-3">
                      <Thumb row={row} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-extrabold text-ink">{row.name || '—'}</p>
                        <p className="mt-1 text-xs text-slate-500">{[row.categoryName, row.series, row.size].filter(Boolean).join(' · ') || '—'}</p>
                        <p className="mt-1 text-sm font-extrabold text-ink">
                          {row.price == null ? '—' : `৳${row.price}`}
                          {row.discountPrice > 0 && <span className="ml-1 text-xs font-bold text-rose-600">৳{row.discountPrice}</span>}
                        </p>
                      </div>
                    </div>
                    <p className={`mt-2 inline-flex rounded-full px-2 py-1 text-[11px] font-extrabold ${row.valid ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
                      {issueLabel(row, t)}
                    </p>
                  </article>
                ))}
              </div>
              <div className="mt-2 hidden overflow-x-auto rounded-2xl border border-slate-200 md:block">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-sand text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-3 py-2">{t.name}</th>
                      <th className="px-3 py-2">{t.category}</th>
                      <th className="px-3 py-2">{t.size}</th>
                      <th className="px-3 py-2 text-right">{t.price}</th>
                      <th className="px-3 py-2 text-right">{t.stock}</th>
                      <th className="px-3 py-2">{t.status}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsed.rows.map((row) => (
                      <tr key={row.sheetRow} className="border-t border-slate-100">
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <Thumb row={row} />
                            <div className="min-w-0">
                              <p className="font-bold text-ink">{row.name || '—'}</p>
                              <p className="text-[11px] font-semibold text-slate-500">{row.series || '—'}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2 text-slate-600">{row.categoryName || '—'}</td>
                        <td className="px-3 py-2">{row.size || '—'}</td>
                        <td className="px-3 py-2 text-right font-extrabold">{row.price == null ? '—' : `৳${row.price}`}</td>
                        <td className="px-3 py-2 text-right">{row.stock == null ? '—' : row.stock}</td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex rounded-full px-2 py-1 text-[11px] font-extrabold ${row.valid ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>
                            {issueLabel(row, t)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </div>

        <div className="border-t border-slate-100 px-4 py-3 sm:px-5">
          {progress ? (
            <p className="mb-2 text-xs font-bold text-slate-500">
              {phaseLabel}{progress.total ? ` ${progress.done}/${progress.total}` : ''}
            </p>
          ) : null}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => requestClose()}
              className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 text-sm font-bold text-ink"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              disabled={!stats.valid || busy || reading || (mode === 'replace' && !ack)}
              onClick={confirm}
              className="inline-flex h-11 items-center justify-center rounded-xl bg-brass text-sm font-bold text-white disabled:opacity-50"
            >
              {busy ? t.working : mode === 'replace' ? t.confirmReplace : t.confirmUpsert}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Thumb({ row }) {
  const src = row.previewUrl || row.imageUrl
  if (!src) return <span className="h-12 w-12 shrink-0 rounded-xl bg-slate-100" />
  return <img src={src} alt="" className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-cover" />
}
