import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { supabase } from '../lib/supabaseClient'
import { useLanguage } from '../context/LanguageContext'
import { imageFileFromList, uploadHeroImage } from '../lib/productImage'
import { HERO_SELECT, heroText } from '../lib/heroBanners'

const field = 'mt-1 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-ink'
const actionBtn = 'inline-flex min-h-11 items-center rounded-xl border border-stone-200 bg-white px-3 text-xs font-bold transition-all duration-200 hover:bg-sand'

const copy = {
  bn: {
    heading: 'হোমপেজ ব্যানার অফার',
    add: 'নতুন ব্যানার',
    edit: 'ব্যানার সম্পাদনা',
    titleBn: 'শিরোনাম (বাংলা)',
    titleEn: 'শিরোনাম (English)',
    badgeBn: 'ব্যাজ (বাংলা)',
    badgeEn: 'Badge (English)',
    subBn: 'সাবটাইটেল (বাংলা)',
    subEn: 'Subtitle (English)',
    promo: 'প্রোমোকোড (ঐচ্ছিক)',
    link: 'লিংক (ঐচ্ছিক)',
    order: 'ক্রম',
    active: 'সক্রিয়',
    inactive: 'নিষ্ক্রিয়',
    image: 'ব্যানার ছবি',
    hint: 'Recommended panoramic size: 1280 × 260 px',
    save: 'সংরক্ষণ',
    update: 'আপডেট',
    cancel: 'বাতিল',
    empty: 'এখনো কোনো হোমপেজ ব্যানার নেই। খালি থাকলে ফ্রি ডেলিভারি ব্যানার দেখাবে।',
    saved: 'ব্যানার সংরক্ষণ হয়েছে',
    deleted: 'ব্যানার মুছে ফেলা হয়েছে',
    failed: 'সংরক্ষণ হয়নি। hero_banners টেবিল আছে কিনা দেখুন।',
    confirm: 'এই ব্যানার মুছে ফেলবেন?',
    required: 'বাংলা ও ইংরেজি শিরোনাম দিন।',
    up: 'উপরে',
    down: 'নিচে',
  },
  en: {
    heading: 'Homepage Offer Banners',
    add: 'New banner',
    edit: 'Edit banner',
    titleBn: 'Title (Bangla)',
    titleEn: 'Title (English)',
    badgeBn: 'Badge (Bangla)',
    badgeEn: 'Badge (English)',
    subBn: 'Subtitle (Bangla)',
    subEn: 'Subtitle (English)',
    promo: 'Promo code (optional)',
    link: 'Link (optional)',
    order: 'Order',
    active: 'Active',
    inactive: 'Inactive',
    image: 'Banner image',
    hint: 'Recommended panoramic size: 1280 × 260 px',
    save: 'Save',
    update: 'Update',
    cancel: 'Cancel',
    empty: 'No homepage banners yet. An empty list shows the Free Delivery banner.',
    saved: 'Banner saved',
    deleted: 'Banner deleted',
    failed: 'Could not save. Check that the hero_banners table exists.',
    confirm: 'Delete this banner?',
    required: 'Enter both Bangla and English titles.',
    up: 'Up',
    down: 'Down',
  },
}

function blank() {
  return {
    id: null,
    title_en: '',
    title_bn: '',
    subtitle_en: '',
    subtitle_bn: '',
    badge_en: '',
    badge_bn: '',
    image_url: '',
    link_url: '',
    promo_code: '',
    display_order: '0',
    is_active: true,
  }
}

function clean(value) {
  const text = String(value || '').trim()
  return text || null
}

export function HeroBannerManager() {
  const { lang } = useLanguage()
  const t = copy[lang] || copy.bn
  const fileRef = useRef(null)
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(blank)
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [missing, setMissing] = useState(false)

  function setField(key, value) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function load() {
    const { data, error } = await supabase
      .from('hero_banners')
      .select(HERO_SELECT)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true })
    if (error) {
      setRows([])
      setMissing(error.code === 'PGRST205' || /hero_banners/.test(error.message || ''))
      return
    }
    setMissing(false)
    setRows(data || [])
  }

  useEffect(() => {
    load()
  }, [])

  function edit(row) {
    setFile(null)
    if (fileRef.current) fileRef.current.value = ''
    setForm({
      id: row.id,
      title_en: row.title_en || '',
      title_bn: row.title_bn || '',
      subtitle_en: row.subtitle_en || '',
      subtitle_bn: row.subtitle_bn || '',
      badge_en: row.badge_en || '',
      badge_bn: row.badge_bn || '',
      image_url: row.image_url || '',
      link_url: row.link_url || '',
      promo_code: row.promo_code || '',
      display_order: String(row.display_order ?? 0),
      is_active: row.is_active !== false,
    })
  }

  async function save(event) {
    event.preventDefault()
    if (!form.title_bn.trim() || !form.title_en.trim()) {
      toast.error(t.required)
      return
    }
    setBusy(true)
    try {
      let imageUrl = clean(form.image_url)
      if (file) {
        const uploaded = await uploadHeroImage(file)
        imageUrl = uploaded.url
      }
      const payload = {
        title_en: form.title_en.trim(),
        title_bn: form.title_bn.trim(),
        subtitle_en: clean(form.subtitle_en),
        subtitle_bn: clean(form.subtitle_bn),
        badge_en: clean(form.badge_en),
        badge_bn: clean(form.badge_bn),
        image_url: imageUrl,
        link_url: clean(form.link_url),
        promo_code: clean(form.promo_code)?.toUpperCase() || null,
        display_order: Number(form.display_order) || 0,
        is_active: form.is_active,
      }
      const query = form.id
        ? supabase.from('hero_banners').update(payload).eq('id', form.id)
        : supabase.from('hero_banners').insert(payload)
      const { error } = await query
      if (error) throw error
      toast.success(t.saved)
      setForm(blank())
      setFile(null)
      if (fileRef.current) fileRef.current.value = ''
      await load()
    } catch (error) {
      console.error(error)
      toast.error(t.failed)
    } finally {
      setBusy(false)
    }
  }

  async function toggle(row) {
    const next = !row.is_active
    setRows((current) => current.map((item) => (item.id === row.id ? { ...item, is_active: next } : item)))
    const { error } = await supabase.from('hero_banners').update({ is_active: next }).eq('id', row.id)
    if (error) {
      setRows((current) => current.map((item) => (item.id === row.id ? row : item)))
      toast.error(t.failed)
    }
  }

  async function remove(row) {
    if (!window.confirm(t.confirm)) return
    const { error } = await supabase.from('hero_banners').delete().eq('id', row.id)
    if (error) {
      toast.error(t.failed)
      return
    }
    setRows((current) => current.filter((item) => item.id !== row.id))
    if (form.id === row.id) setForm(blank())
    toast.success(t.deleted)
  }

  async function move(row, direction) {
    const index = rows.findIndex((item) => item.id === row.id)
    const other = rows[index + direction]
    if (!other) return
    const currentOrder = Number(row.display_order) || 0
    const otherOrder = Number(other.display_order) || 0
    const nextCurrent = otherOrder === currentOrder ? currentOrder + direction : otherOrder
    const nextOther = otherOrder === currentOrder ? currentOrder : currentOrder
    const [first, second] = await Promise.all([
      supabase.from('hero_banners').update({ display_order: nextCurrent }).eq('id', row.id),
      supabase.from('hero_banners').update({ display_order: nextOther }).eq('id', other.id),
    ])
    if (first.error || second.error) {
      toast.error(t.failed)
      return
    }
    await load()
  }

  return (
    <section className="mb-5 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="text-base font-extrabold text-ink">হোমপেজ ব্যানার অফার / Homepage Offer Banners</h2>
      {missing && (
        <p className="mt-2 text-xs font-semibold text-amber-700">
          {lang === 'bn'
            ? 'hero_banners টেবিল এখনো নেই। Supabase SQL এ supabase/migrations/20261202_hero_banners.sql চালান।'
            : 'The hero_banners table is not created yet. Run supabase/migrations/20261202_hero_banners.sql in the Supabase SQL editor.'}
        </p>
      )}
      <form onSubmit={save} className="mt-4">
        <p className="text-xs font-extrabold text-slate-500">{form.id ? t.edit : t.add}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-bold text-slate-600">{t.titleBn}<input className={field} value={form.title_bn} onChange={(event) => setField('title_bn', event.target.value)} /></label>
          <label className="block text-xs font-bold text-slate-600">{t.titleEn}<input className={field} value={form.title_en} onChange={(event) => setField('title_en', event.target.value)} /></label>
          <label className="block text-xs font-bold text-slate-600">{t.badgeBn}<input className={field} value={form.badge_bn} onChange={(event) => setField('badge_bn', event.target.value)} /></label>
          <label className="block text-xs font-bold text-slate-600">{t.badgeEn}<input className={field} value={form.badge_en} onChange={(event) => setField('badge_en', event.target.value)} /></label>
          <label className="block text-xs font-bold text-slate-600">{t.subBn}<input className={field} value={form.subtitle_bn} onChange={(event) => setField('subtitle_bn', event.target.value)} /></label>
          <label className="block text-xs font-bold text-slate-600">{t.subEn}<input className={field} value={form.subtitle_en} onChange={(event) => setField('subtitle_en', event.target.value)} /></label>
          <label className="block text-xs font-bold text-slate-600">{t.promo}<input className={`${field} uppercase`} value={form.promo_code} onChange={(event) => setField('promo_code', event.target.value.toUpperCase())} /></label>
          <label className="block text-xs font-bold text-slate-600">{t.link}<input className={field} value={form.link_url} onChange={(event) => setField('link_url', event.target.value)} placeholder="/category/caster-wheels" /></label>
          <label className="block text-xs font-bold text-slate-600">{t.order}<input className={field} type="number" value={form.display_order} onChange={(event) => setField('display_order', event.target.value)} /></label>
          <label className="block text-xs font-bold text-slate-600">
            {t.image}
            <input ref={fileRef} className={field} type="file" accept="image/*,.heic,.heif" onChange={(event) => setFile(imageFileFromList(event.target.files))} />
            <span className="mt-1 block text-[11px] font-semibold text-slate-500">{t.hint}</span>
          </label>
        </div>
        {form.image_url && !file && (
          <img src={form.image_url} alt="" className="mt-3 h-16 w-full rounded-xl object-cover object-center" />
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => setField('is_active', !form.is_active)} className={`inline-flex min-h-11 items-center rounded-xl px-4 text-xs font-bold ${form.is_active ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'}`}>
            {form.is_active ? t.active : t.inactive}
          </button>
          <button type="submit" disabled={busy} className="inline-flex h-11 items-center rounded-xl bg-ink px-4 text-xs font-bold text-white disabled:bg-slate-400">
            {form.id ? t.update : t.save}
          </button>
          {form.id && <button type="button" onClick={() => { setForm(blank()); setFile(null) }} className={actionBtn}>{t.cancel}</button>}
        </div>
      </form>

      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">{t.empty}</p>
      ) : (
        <div className="mt-4 space-y-3">
          {rows.map((row, index) => (
            <article key={row.id} className="flex flex-col gap-3 rounded-2xl border border-slate-200 p-3 sm:flex-row sm:items-center">
              {row.image_url ? (
                <img src={row.image_url} alt="" className="h-16 w-full rounded-xl object-cover object-center sm:w-40" />
              ) : (
                <div className="flex h-16 w-full items-center rounded-xl bg-[#0F172A] px-3 text-xs font-bold text-white sm:w-40">
                  <span className="line-clamp-2">{heroText(row, lang, 'title')}</span>
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-extrabold text-ink">{heroText(row, lang, 'title')}</p>
                <p className="mt-0.5 truncate text-xs text-slate-500">{row.promo_code || row.link_url || '—'}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => move(row, -1)} disabled={index === 0} className={actionBtn}>{t.up}</button>
                <button type="button" onClick={() => move(row, 1)} disabled={index === rows.length - 1} className={actionBtn}>{t.down}</button>
                <button type="button" onClick={() => toggle(row)} className={`inline-flex min-h-11 items-center rounded-xl px-3 text-xs font-bold ${row.is_active ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'}`}>
                  {row.is_active ? t.active : t.inactive}
                </button>
                <button type="button" onClick={() => edit(row)} className={actionBtn}>{t.update}</button>
                <button type="button" onClick={() => remove(row)} className="inline-flex min-h-11 items-center rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-bold text-red-700">×</button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
