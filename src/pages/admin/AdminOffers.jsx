import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { supabase } from '../../lib/supabaseClient'
import { useLanguage } from '../../context/LanguageContext'
import { BackButton } from '../../components/BackButton'
import { LanguageToggle } from '../../components/LanguageToggle'
import { scrollFieldIntoView } from '../../lib/keyboardSafe'
import { CART_OFFER_ID, normalizeCartOffer } from '../../lib/pricing'
import { HeroBannerManager } from '../../components/HeroBannerManager'

const actionBtn = 'inline-flex min-h-11 items-center rounded-xl border border-stone-200 bg-white px-3 text-xs font-bold transition-all duration-200 hover:bg-sand'
const field = 'mt-1 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-ink'

const copy = {
  bn: {
    title: 'প্রোমোকোড',
    orders: 'অর্ডার',
    products: 'পণ্য',
    banners: 'ব্যানার',
    memo: 'নতুন মেমো',
    offer: 'কার্ট অফার',
    offerOn: 'অফার চালু',
    offerOff: 'অফার বন্ধ',
    threshold: 'ন্যূনতম অর্ডার (৳)',
    titleBn: 'অফারের নাম (বাংলা)',
    titleEn: 'অফারের নাম (English)',
    saveOffer: 'অফার সংরক্ষণ',
    offerSaved: 'কার্ট অফার সংরক্ষণ হয়েছে',
    offerFailed: 'অফার সংরক্ষণ হয়নি',
    code: 'কোড',
    type: 'ধরন',
    fixed: 'নির্দিষ্ট টাকা',
    percentage: 'শতাংশ',
    value: 'ছাড়ের পরিমাণ',
    min: 'সর্বনিম্ন অর্ডার',
    max: 'সর্বোচ্চ ছাড় (ঐচ্ছিক)',
    expires: 'মেয়াদ (ঐচ্ছিক)',
    active: 'সক্রিয়',
    inactive: 'নিষ্ক্রিয়',
    save: 'সংরক্ষণ',
    create: 'নতুন কোড',
    update: 'আপডেট',
    cancel: 'বাতিল',
    empty: 'এখনো কোনো প্রোমোকোড নেই',
    saved: 'প্রোমোকোড সংরক্ষণ হয়েছে',
    deleted: 'প্রোমোকোড মুছে ফেলা হয়েছে',
    failed: 'সংরক্ষণ হয়নি। promo_codes টেবিল আছে কিনা দেখুন।',
    confirmDelete: 'এই প্রোমোকোড মুছে ফেলবেন?',
    invalid: 'কোড ও ছাড়ের পরিমাণ দিন। শতাংশ ১০০-এর বেশি হতে পারবে না।',
  },
  en: {
    title: 'Promo Codes',
    orders: 'Orders',
    products: 'Products',
    banners: 'Banners',
    memo: 'New memo',
    offer: 'Cart offer',
    offerOn: 'Offer on',
    offerOff: 'Offer off',
    threshold: 'Threshold amount (৳)',
    titleBn: 'Offer name (Bangla)',
    titleEn: 'Offer name (English)',
    saveOffer: 'Save offer',
    offerSaved: 'Cart offer saved',
    offerFailed: 'The offer could not be saved',
    code: 'Code',
    type: 'Type',
    fixed: 'Fixed amount',
    percentage: 'Percentage',
    value: 'Discount value',
    min: 'Minimum order',
    max: 'Max discount (optional)',
    expires: 'Expires (optional)',
    active: 'Active',
    inactive: 'Inactive',
    save: 'Save',
    create: 'New code',
    update: 'Update',
    cancel: 'Cancel',
    empty: 'No promo codes yet',
    saved: 'Promo code saved',
    deleted: 'Promo code deleted',
    failed: 'Could not save. Check that the promo_codes table exists.',
    confirmDelete: 'Delete this promo code?',
    invalid: 'Enter a code and a discount. Percentage cannot be over 100.',
  },
}

function blankPromo() {
  return {
    id: null,
    code: '',
    discount_type: 'fixed',
    discount_value: '',
    min_order_amount: '0',
    max_discount: '',
    expires_at: '',
    is_active: true,
  }
}

function toLocalInput(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export default function AdminOffers() {
  const { lang } = useLanguage()
  const t = copy[lang] || copy.bn
  const [offerOn, setOfferOn] = useState(false)
  const [threshold, setThreshold] = useState('2000')
  const [titleBn, setTitleBn] = useState('ফ্রি ডেলিভারি')
  const [titleEn, setTitleEn] = useState('Free Delivery')
  const [offerBusy, setOfferBusy] = useState(false)
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(blankPromo)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    async function load() {
      const [settings, promos] = await Promise.all([
        supabase.from('site_settings').select('value').eq('key', CART_OFFER_ID).limit(1),
        supabase.from('promo_codes').select('*').order('created_at', { ascending: false }),
      ])
      if (!live) return
      const offer = normalizeCartOffer(settings.data?.[0]?.value)
      if (offer) {
        setOfferOn(offer.is_active)
        setThreshold(String(offer.threshold_amount || 2000))
        setTitleBn(offer.offer_title_bn)
        setTitleEn(offer.offer_title_en)
      }
      if (!promos.error) setRows(promos.data || [])
    }
    load()
    return () => {
      live = false
    }
  }, [])

  function setField(key, value) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function saveOffer(event) {
    event.preventDefault()
    const amount = Number(threshold)
    if (!Number.isFinite(amount) || amount <= 0 || !titleBn.trim() || !titleEn.trim()) {
      toast.error(t.invalid)
      return
    }
    setOfferBusy(true)
    const { error } = await supabase.from('site_settings').upsert({
      key: CART_OFFER_ID,
      value: {
        is_active: offerOn,
        threshold_amount: amount,
        offer_title_bn: titleBn.trim(),
        offer_title_en: titleEn.trim(),
      },
      updated_at: new Date().toISOString(),
    }, { onConflict: 'key' })
    setOfferBusy(false)
    if (error) {
      console.error(error)
      toast.error(t.offerFailed)
      return
    }
    toast.success(t.offerSaved)
  }

  async function savePromo(event) {
    event.preventDefault()
    const code = form.code.trim().toUpperCase()
    const value = Number(form.discount_value)
    const min = Number(form.min_order_amount || 0)
    const maxRaw = String(form.max_discount || '').trim()
    const max = maxRaw === '' ? null : Number(maxRaw)
    const percentTooHigh = form.discount_type === 'percentage' && value > 100
    if (!code || !Number.isFinite(value) || value <= 0 || percentTooHigh || !Number.isFinite(min) || min < 0 || (max != null && (!Number.isFinite(max) || max <= 0))) {
      toast.error(t.invalid)
      return
    }
    const payload = {
      code,
      discount_type: form.discount_type,
      discount_value: value,
      min_order_amount: min,
      max_discount: max,
      expires_at: form.expires_at ? new Date(form.expires_at).toISOString() : null,
      is_active: form.is_active,
    }
    setBusy(true)
    const query = form.id
      ? supabase.from('promo_codes').update(payload).eq('id', form.id).select('*').single()
      : supabase.from('promo_codes').insert(payload).select('*').single()
    const { data, error } = await query
    setBusy(false)
    if (error || !data) {
      console.error(error)
      toast.error(t.failed)
      return
    }
    setRows((current) => form.id ? current.map((row) => (row.id === data.id ? data : row)) : [data, ...current])
    setForm(blankPromo())
    toast.success(t.saved)
  }

  async function toggle(row) {
    const next = !row.is_active
    setRows((current) => current.map((item) => (item.id === row.id ? { ...item, is_active: next } : item)))
    const { error } = await supabase.from('promo_codes').update({ is_active: next }).eq('id', row.id)
    if (error) {
      setRows((current) => current.map((item) => (item.id === row.id ? row : item)))
      toast.error(t.failed)
    }
  }

  async function remove(row) {
    if (!window.confirm(t.confirmDelete)) return
    const { error } = await supabase.from('promo_codes').delete().eq('id', row.id)
    if (error) {
      toast.error(t.failed)
      return
    }
    setRows((current) => current.filter((item) => item.id !== row.id))
    if (form.id === row.id) setForm(blankPromo())
    toast.success(t.deleted)
  }

  function edit(row) {
    setForm({
      id: row.id,
      code: row.code || '',
      discount_type: row.discount_type || 'fixed',
      discount_value: String(row.discount_value ?? ''),
      min_order_amount: String(row.min_order_amount ?? 0),
      max_discount: row.max_discount == null ? '' : String(row.max_discount),
      expires_at: toLocalInput(row.expires_at),
      is_active: row.is_active !== false,
    })
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-paper px-4 pb-36 pt-6 md:pb-10" onFocusCapture={scrollFieldIntoView}>
      <div className="mx-auto max-w-6xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200/80 bg-white px-5 py-4 shadow-sm">
          <div className="min-w-0">
            <BackButton fallback="/admin/orders" className="mb-3" />
            <h1 className="text-xl font-extrabold text-ink sm:text-2xl">{t.title}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/admin/orders" className={actionBtn}>{t.orders}</Link>
            <Link to="/admin/products" className={actionBtn}>{t.products}</Link>
            <Link to="/admin/banners" className={actionBtn}>{t.banners}</Link>
            <Link to="/admin/pos" className={actionBtn}>{t.memo}</Link>
            <LanguageToggle />
          </div>
        </div>

        <HeroBannerManager />

        <form onSubmit={saveOffer} className="mb-5 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-extrabold text-ink">{t.offer}</h2>
            <button
              type="button"
              onClick={() => setOfferOn((value) => !value)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs font-bold ${offerOn ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'}`}
            >
              <span className={`h-2.5 w-2.5 rounded-full ${offerOn ? 'bg-white' : 'bg-slate-500'}`} />
              {offerOn ? t.offerOn : t.offerOff}
            </button>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="block text-xs font-bold text-slate-600">
              {t.threshold}
              <input className={field} type="number" min="1" step="1" value={threshold} onChange={(event) => setThreshold(event.target.value)} />
            </label>
            <label className="block text-xs font-bold text-slate-600">
              {t.titleBn}
              <input className={field} value={titleBn} onChange={(event) => setTitleBn(event.target.value)} />
            </label>
            <label className="block text-xs font-bold text-slate-600">
              {t.titleEn}
              <input className={field} value={titleEn} onChange={(event) => setTitleEn(event.target.value)} />
            </label>
          </div>
          <button type="submit" disabled={offerBusy} className="mt-4 inline-flex h-11 items-center rounded-xl bg-ink px-4 text-xs font-bold text-white disabled:bg-slate-400">
            {t.saveOffer}
          </button>
        </form>

        <form onSubmit={savePromo} className="mb-5 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
          <h2 className="text-base font-extrabold text-ink">{form.id ? t.update : t.create}</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block text-xs font-bold text-slate-600">
              {t.code}
              <input className={`${field} uppercase`} value={form.code} onChange={(event) => setField('code', event.target.value.toUpperCase())} required />
            </label>
            <label className="block text-xs font-bold text-slate-600">
              {t.type}
              <select className={field} value={form.discount_type} onChange={(event) => setField('discount_type', event.target.value)}>
                <option value="fixed">{t.fixed}</option>
                <option value="percentage">{t.percentage}</option>
              </select>
            </label>
            <label className="block text-xs font-bold text-slate-600">
              {t.value}
              <input className={field} type="number" min="1" step="1" value={form.discount_value} onChange={(event) => setField('discount_value', event.target.value)} required />
            </label>
            <label className="block text-xs font-bold text-slate-600">
              {t.min}
              <input className={field} type="number" min="0" step="1" value={form.min_order_amount} onChange={(event) => setField('min_order_amount', event.target.value)} />
            </label>
            <label className="block text-xs font-bold text-slate-600">
              {t.max}
              <input className={field} type="number" min="0" step="1" value={form.max_discount} onChange={(event) => setField('max_discount', event.target.value)} />
            </label>
            <label className="block text-xs font-bold text-slate-600">
              {t.expires}
              <input className={field} type="datetime-local" value={form.expires_at} onChange={(event) => setField('expires_at', event.target.value)} />
            </label>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setField('is_active', !form.is_active)}
              className={`inline-flex min-h-11 items-center rounded-xl px-4 text-xs font-bold ${form.is_active ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'}`}
            >
              {form.is_active ? t.active : t.inactive}
            </button>
            <button type="submit" disabled={busy} className="inline-flex h-11 items-center rounded-xl bg-ink px-4 text-xs font-bold text-white disabled:bg-slate-400">
              {form.id ? t.update : t.save}
            </button>
            {form.id && (
              <button type="button" onClick={() => setForm(blankPromo())} className={actionBtn}>{t.cancel}</button>
            )}
          </div>
        </form>

        {rows.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white px-5 py-10 text-center text-sm text-slate-500">{t.empty}</div>
        ) : (
          <>
            <div className="space-y-3 md:hidden">
              {rows.map((row) => (
                <article key={row.id} className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-base font-extrabold text-ink">{row.code}</p>
                      <p className="mt-1 text-xs font-semibold text-slate-500">
                        {row.discount_type === 'percentage' ? `${row.discount_value}%` : `৳${row.discount_value}`}
                        {' · '}{t.min} ৳{row.min_order_amount || 0}
                      </p>
                    </div>
                    <button type="button" onClick={() => toggle(row)} className={`inline-flex min-h-11 shrink-0 items-center rounded-xl px-3 text-xs font-bold ${row.is_active ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'}`}>
                      {row.is_active ? t.active : t.inactive}
                    </button>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button type="button" onClick={() => edit(row)} className={actionBtn}>{t.update}</button>
                    <button type="button" onClick={() => remove(row)} className="inline-flex min-h-11 items-center rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-bold text-red-700">{t.cancel === 'বাতিল' ? 'মুছুন' : 'Delete'}</button>
                  </div>
                </article>
              ))}
            </div>
            <div className="hidden overflow-x-auto rounded-3xl border border-slate-200 bg-white md:block">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-sand text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">{t.code}</th>
                    <th className="px-3 py-3">{t.type}</th>
                    <th className="px-3 py-3 text-right">{t.value}</th>
                    <th className="px-3 py-3 text-right">{t.min}</th>
                    <th className="px-3 py-3">{t.active}</th>
                    <th className="px-4 py-3">{t.save}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-t border-slate-100">
                      <td className="px-4 py-3 font-extrabold text-ink">{row.code}</td>
                      <td className="px-3 py-3">{row.discount_type === 'percentage' ? t.percentage : t.fixed}</td>
                      <td className="px-3 py-3 text-right font-bold">{row.discount_type === 'percentage' ? `${row.discount_value}%` : `৳${row.discount_value}`}</td>
                      <td className="px-3 py-3 text-right">৳{row.min_order_amount || 0}</td>
                      <td className="px-3 py-3">
                        <button type="button" onClick={() => toggle(row)} className={`inline-flex min-h-11 items-center rounded-xl px-3 text-xs font-bold ${row.is_active ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'}`}>
                          {row.is_active ? t.active : t.inactive}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2">
                          <button type="button" onClick={() => edit(row)} className={actionBtn}>{t.update}</button>
                          <button type="button" onClick={() => remove(row)} className="inline-flex min-h-11 items-center rounded-xl border border-red-200 px-3 text-xs font-bold text-red-700">×</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
