import { useCart } from '../context/CartContext'
import { useLanguage } from '../context/LanguageContext'
import { formatTaka } from '../lib/format'
import { PromoCodeBox } from './PromoCodeBox'

export function CartSummary() {
  const { totalAmount, itemSavings, promoDiscount, grandTotal, promo } = useCart()
  const { lang, t } = useLanguage()
  const bn = lang === 'bn'
  const showBreakdown = itemSavings > 0 || promoDiscount > 0 || promo

  return (
    <div className="min-w-0 space-y-3">
      <PromoCodeBox />
      <div className="space-y-1.5">
        {showBreakdown && (
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="text-slate-500">{bn ? 'সাবটোটাল' : 'Subtotal'}</span>
            <span className="font-bold text-ink">{formatTaka(totalAmount, lang)}</span>
          </div>
        )}
        {itemSavings > 0 && (
          <div className="flex items-center justify-between gap-3 text-sm text-emerald-700">
            <span>{bn ? 'পণ্যে সাশ্রয়' : 'Item savings'}</span>
            <span className="font-bold">-{formatTaka(itemSavings, lang)}</span>
          </div>
        )}
        {promoDiscount > 0 && (
          <div className="flex items-center justify-between gap-3 text-sm text-emerald-700">
            <span className="min-w-0 truncate">{bn ? 'প্রোমো ছাড়' : 'Promo discount'}</span>
            <span className="shrink-0 font-bold">-{formatTaka(promoDiscount, lang)}</span>
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-ink">{promoDiscount > 0 ? (bn ? 'সর্বমোট' : 'Grand total') : t.total}</span>
          <span className="text-xl font-extrabold text-ink">{formatTaka(grandTotal, lang)}</span>
        </div>
      </div>
    </div>
  )
}
