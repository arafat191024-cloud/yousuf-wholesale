import { supabase } from './supabaseClient'

export const HERO_SELECT = 'id, title_en, title_bn, subtitle_en, subtitle_bn, badge_en, badge_bn, image_url, link_url, promo_code, display_order, is_active, created_at'

export const DEFAULT_HERO = {
  id: 'default-free-delivery',
  title_en: 'Free Delivery On Orders Above ৳5,000',
  title_bn: '৳৫,০০০+ অর্ডারে ফ্রি ডেলিভারি',
  subtitle_en: 'Warehouse dispatch across Bangladesh',
  subtitle_bn: 'গুদাম থেকে সারা বাংলাদেশে ডেলিভারি',
  badge_en: 'Limited Time Offer',
  badge_bn: 'সীমিত সময়ের অফার',
  image_url: null,
  link_url: null,
  promo_code: null,
  display_order: 0,
  is_active: true,
}

export function heroText(banner, lang, field) {
  const primary = lang === 'bn' ? banner?.[`${field}_bn`] : banner?.[`${field}_en`]
  const fallback = lang === 'bn' ? banner?.[`${field}_en`] : banner?.[`${field}_bn`]
  return String(primary || fallback || '').trim()
}

function withArtwork(imageUrl, linkUrl) {
  return {
    ...DEFAULT_HERO,
    image_url: imageUrl || null,
    link_url: linkUrl || null,
  }
}

async function legacyFreeDelivery() {
  const { data } = await supabase
    .from('promotional_banners')
    .select('image_url, target_link')
    .eq('is_active', true)
    .not('image_url', 'is', null)
    .order('priority', { ascending: true })
    .order('created_at', { ascending: false })
    .limit(1)
  const row = data?.[0]
  return [withArtwork(row?.image_url, row?.target_link)]
}

export async function fetchActiveHeroes() {
  const { data, error } = await supabase
    .from('hero_banners')
    .select(HERO_SELECT)
    .eq('is_active', true)
    .order('display_order', { ascending: true })
    .order('created_at', { ascending: true })
  if (!error && data?.length) return { banners: data, error: null }
  if (!error) return { banners: [DEFAULT_HERO], error: null }
  return { banners: await legacyFreeDelivery(), error }
}
