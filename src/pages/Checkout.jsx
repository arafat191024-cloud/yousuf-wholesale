import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useCart } from '../context/CartContext'
import { useLanguage } from '../context/LanguageContext'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabaseClient'
import { BackButton } from '../components/BackButton'
import { CartLines } from '../components/CartLines'
import { CartOfferBanner } from '../components/CartOfferBanner'
import { CartSummary } from '../components/CartSummary'
import { ReceiptUploader } from '../components/ReceiptUploader'
import { EmptyState } from '../components/EmptyState'
import { SearchableSelect } from '../components/SearchableSelect'
import { DeliveryChannelFields } from '../components/DeliveryChannelFields'
import { districtOptions, upazilaOptions } from '../data/bangladeshGeo'
import { formatShippingAddress } from '../lib/deliveryChannels'
import { insertOrder } from '../lib/orderInsert'
import { uploadReceiptImage } from '../lib/productImage'
import {
  PAYMENT_ACCOUNTS,
  accountDisplayName,
  needsTransactionId,
  paymentMethodLabel,
} from '../lib/paymentConfig'
import {
  assertInStock,
  broadcastStock,
  commitManagedStock,
  isInsufficientStock,
  stockWarning,
  trackItems,
} from '../lib/stockSync'

const METHODS = [
  { id: 'cod', icon: '💵' },
  { id: 'bkash', icon: '📱' },
  { id: 'bank', icon: '🏦' },
]

function readDraft(key, fallback = '') {
  return sessionStorage.getItem(key) || fallback
}

function handleInputFocus(e) {
  setTimeout(() => {
    e.target.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, 300)
}

export function Checkout() {
  const { cartItems, totalAmount, grandTotal, promo, promoDiscount, clearCart } = useCart()
  const { lang, t } = useLanguage()
  const { profile } = useAuth()
  const navigate = useNavigate()

  const [customerName, setCustomerName] = useState(() => readDraft('ck_name'))
  const [customerPhone, setCustomerPhone] = useState(() => readDraft('ck_phone', localStorage.getItem('last_order_phone') || ''))
  const [customerShop, setCustomerShop] = useState(() => readDraft('ck_shop'))
  const [customerAddress, setCustomerAddress] = useState(() => readDraft('ck_address'))
  const [district, setDistrict] = useState(() => readDraft('ck_district'))
  const [upazila, setUpazila] = useState(() => readDraft('ck_upazila'))
  const [deliveryChannel, setDeliveryChannel] = useState(() => readDraft('ck_channel'))
  const [transportNote, setTransportNote] = useState(() => readDraft('ck_note'))
  const [paymentMethod, setPaymentMethod] = useState(() => readDraft('ck_method', 'cod'))
  const [transactionId, setTransactionId] = useState('')
  const [senderNumber, setSenderNumber] = useState('')
  const [paymentReference, setPaymentReference] = useState('')
  const [receiptFile, setReceiptFile] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [orderSuccess, setOrderSuccess] = useState(null)

  useEffect(() => {
    sessionStorage.setItem('ck_name', customerName)
    sessionStorage.setItem('ck_phone', customerPhone)
    sessionStorage.setItem('ck_shop', customerShop)
    sessionStorage.setItem('ck_address', customerAddress)
    sessionStorage.setItem('ck_district', district)
    sessionStorage.setItem('ck_upazila', upazila)
    sessionStorage.setItem('ck_channel', deliveryChannel)
    sessionStorage.setItem('ck_note', transportNote)
    sessionStorage.setItem('ck_method', paymentMethod)
  }, [customerName, customerPhone, customerShop, customerAddress, district, upazila, deliveryChannel, transportNote, paymentMethod])

  useEffect(() => {
    if (profile?.name) setCustomerName((value) => value || profile.name)
    if (profile?.phone) setCustomerPhone((value) => value || profile.phone)
    if (profile?.address) setCustomerAddress((value) => value || profile.address)
  }, [profile])

  useEffect(() => {
    if (!orderSuccess) return
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [orderSuccess])

  const showPrepaid = needsTransactionId(paymentMethod)
  const isBank = paymentMethod === 'bank'
  const isBkash = paymentMethod === 'bkash' || paymentMethod === 'nagad'
  const fieldClass = 'h-11 w-full rounded-xl border border-slate-200/80 bg-white px-3 text-sm outline-none transition-all duration-200 ease-out focus:border-ink focus:shadow-sm'
  const districts = useMemo(() => districtOptions(lang), [lang])
  const areas = useMemo(() => upazilaOptions(district, lang), [district, lang])

  async function copyText(value) {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(t.copied)
    } catch {
      toast.error(t.copyFailed)
    }
  }

  async function handleCheckout(e) {
    e.preventDefault()
    if (cartItems.length === 0) return

    if (!customerPhone.trim()) {
      toast.error(t.phoneMissing)
      return
    }
    if (isBkash && !transactionId.trim()) {
      toast.error(t.trxMissing)
      return
    }
    if (isBkash && !senderNumber.trim()) {
      toast.error(t.senderMissing)
      return
    }
    if (!district || !upazila) {
      toast.error(lang === 'bn' ? 'জেলা ও এরিয়া/উপজেলা নির্বাচন করুন।' : 'Select district and upazila / area.')
      return
    }
    if (!deliveryChannel) {
      toast.error(lang === 'bn' ? 'ডেলিভারি চ্যানেল নির্বাচন করুন।' : 'Select a delivery transport channel.')
      return
    }

    const shippingAddress = formatShippingAddress({ district, upazila, detail: customerAddress })

    setSubmitting(true)
    try {
      const items = trackItems(cartItems)
      try {
        await assertInStock(items)
      } catch (stockError) {
        if (isInsufficientStock(stockError)) {
          toast.error(stockWarning(lang, stockError.productName, stockError.available))
          return
        }
        throw stockError
      }

      let receiptUrl = null
      if (isBank && receiptFile) {
        try {
          const uploaded = await uploadReceiptImage(receiptFile)
          receiptUrl = uploaded.url
        } catch (uploadError) {
          console.error(uploadError)
          toast.error(lang === 'bn' ? 'রিসিটের ছবি আপলোড হয়নি। আবার চেষ্টা করুন।' : 'The receipt photo could not be uploaded. Try again.')
          return
        }
      }

      const generatedOrderNumber = 'YE-' + Math.floor(100000 + Math.random() * 900000)
      const { data: sessionData } = await supabase.auth.getSession()
      const userId = sessionData?.session?.user?.id || null

      const payload = {
        order_number: generatedOrderNumber,
        customer_name: customerName.trim() || (lang === 'bn' ? 'পাইকারি ক্রেতা' : 'Wholesale client'),
        phone: customerPhone.trim(),
        shop_name: customerShop.trim() || customerAddress.trim() || (lang === 'bn' ? 'উল্লেখ নেই' : 'Not specified'),
        delivery_address: shippingAddress || null,
        shipping_address: shippingAddress || null,
        delivery_channel: deliveryChannel,
        transport_note: transportNote.trim() || null,
        subtotal: totalAmount,
        promo_code: promoDiscount > 0 ? promo?.code || null : null,
        promo_discount: promoDiscount,
        total_amount: grandTotal,
        status: 'pending',
        payment_method: paymentMethod,
        payment_status: 'pending',
        transaction_id: showPrepaid ? transactionId.trim() || null : null,
        sender_number: isBkash ? senderNumber.trim() : (isBank ? senderNumber.trim() || null : null),
        payment_reference: paymentReference.trim() || null,
        receipt_image_url: receiptUrl,
        items,
      }
      if (userId) payload.user_id = userId

      let { data, error } = await insertOrder(payload)
      if (error) {
        toast.error(isInsufficientStock(error) ? stockWarning(lang, lang === 'bn' ? 'নির্বাচিত পণ্য' : 'Selected product', 0) : t.orderError)
        console.error(error)
        return
      }

      try {
        await commitManagedStock(data.id, null, { status: 'pending', items })
        await broadcastStock(items.map((item) => item.productId))
      } catch (stockError) {
        console.error(stockError)
      }

      const orderNumber = data?.order_number || generatedOrderNumber
      try {
        localStorage.setItem('last_order_phone', customerPhone.trim())
        const stored = JSON.parse(localStorage.getItem('recent_orders') || '[]')
        const recent = Array.isArray(stored) ? stored : []
        recent.unshift({
          order_number: orderNumber,
          phone: customerPhone.trim(),
          total_amount: grandTotal,
          payment_method: paymentMethod,
          transaction_id: showPrepaid ? transactionId.trim() : null,
          sender_number: showPrepaid ? senderNumber.trim() : null,
          payment_status: 'pending',
          status: 'pending',
          created_at: new Date().toISOString(),
          items: cartItems,
        })
        localStorage.setItem('recent_orders', JSON.stringify(recent.slice(0, 8)))
      } catch {
        /* A bad local cache must not hide an order that already saved. */
      }
      setOrderSuccess(orderNumber)
      window.scrollTo({ top: 0, behavior: 'smooth' })
      toast.success(t.orderSuccess)
      clearCart()
      setTransactionId('')
      setSenderNumber('')
      setPaymentReference('')
      setReceiptFile(null)
    } catch (err) {
      console.error(err)
      toast.error(t.orderError)
    } finally {
      setSubmitting(false)
    }
  }

  if (orderSuccess) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center px-4 py-8">
        <div className="premium-card w-full rounded-3xl px-6 py-10 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-3xl text-emerald-700">✓</div>
          <h1 className="text-2xl font-extrabold text-ink">{t.orderSuccess}</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">{t.orderSuccessBody}</p>
          <div className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-700">
            {t.tracking}: <strong>#{orderSuccess}</strong>
          </div>
          <button
            type="button"
            onClick={() => {
              window.scrollTo(0, 0)
              navigate('/')
            }}
            className="mt-6 inline-flex h-12 w-full items-center justify-center rounded-2xl bg-ink text-sm font-bold text-white transition-all duration-200 ease-out hover:bg-navy"
          >
            {t.gotIt}
          </button>
        </div>
      </div>
    )
  }

  if (cartItems.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-8">
        <div className="hidden md:block">
          <BackButton fallback="/" />
        </div>
        <div className="mt-4">
          <CartOfferBanner subtotal={0} lang={lang} />
          <EmptyState
            icon="🛒"
            title={t.cartEmpty}
            body={t.cartEmptyBody}
            action={
              <Link to="/" className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-bold text-white">
                {t.browse}
              </Link>
            }
          />
        </div>
      </div>
    )
  }

  const bank = PAYMENT_ACCOUNTS.bank
  const bkash = PAYMENT_ACCOUNTS.bkash

  return (
    <div className="mx-auto max-w-3xl px-4 pt-4 pb-60 md:pt-5 md:pb-8">
      <div className="hidden md:block">
        <BackButton fallback="/" />
      </div>
      <h1 className="mt-4 hidden text-2xl font-extrabold tracking-tight text-ink md:block">{t.checkoutTitle}</h1>
      <div className="mt-4">
        <CartOfferBanner subtotal={totalAmount} lang={lang} />
      </div>

      <form onSubmit={handleCheckout} className="mt-4 grid gap-4">
        <section className="premium-card min-w-0 rounded-3xl p-4">
          <h2 className="text-sm font-extrabold text-ink">{t.reviewSection}</h2>
          <div className="mt-3">
            <CartLines />
          </div>
          <div className="mt-3 border-t border-slate-100 pt-3">
            <CartSummary />
          </div>
        </section>

        <section className="premium-card rounded-3xl p-4">
          <h2 className="text-sm font-extrabold text-ink">{t.contactSection}</h2>
          <div className="mt-3 grid gap-2">
            <input className={fieldClass} placeholder={t.shopNameField} value={customerShop} onChange={(e) => setCustomerShop(e.target.value)} onFocus={handleInputFocus} />
            <input className={fieldClass} placeholder={t.yourName} value={customerName} onChange={(e) => setCustomerName(e.target.value)} onFocus={handleInputFocus} />
            <input className={fieldClass} type="tel" required placeholder={t.phoneRequired} value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} onFocus={handleInputFocus} />
            <SearchableSelect
              required
              label={lang === 'bn' ? 'জেলা' : 'District / জেলা'}
              value={district}
              onChange={(value) => {
                setDistrict(value)
                setUpazila('')
              }}
              onFocus={handleInputFocus}
              options={districts}
              placeholder={lang === 'bn' ? 'জেলা খুঁজুন / বাছুন' : 'Search district'}
              searchPlaceholder={lang === 'bn' ? 'জেলার নাম লিখুন...' : 'Type a district...'}
            />
            <SearchableSelect
              required
              label={lang === 'bn' ? 'উপজেলা/থানা' : 'Upazila / Thana'}
              value={upazila}
              onChange={setUpazila}
              options={areas}
              disabled={!district}
              onFocus={handleInputFocus}
              placeholder={lang === 'bn' ? 'উপজেলা/থানা বাছুন' : 'Select upazila / thana'}
              searchPlaceholder={lang === 'bn' ? 'এরিয়া খুঁজুন...' : 'Search area...'}
            />
            <input className={fieldClass} placeholder={lang === 'bn' ? 'বিস্তারিত ঠিকানা (বাড়ি, রোড, মার্কেট)' : 'Detailed address (house, road, market)'} value={customerAddress} onChange={(e) => setCustomerAddress(e.target.value)} onFocus={handleInputFocus} />
          </div>
        </section>

        <section className="premium-card rounded-3xl p-4">
          <h2 className="text-sm font-extrabold text-ink">{lang === 'bn' ? 'ডেলিভারি চ্যানেল' : 'Delivery transport'}</h2>
          <div className="mt-3">
            <DeliveryChannelFields
              lang={lang}
              channel={deliveryChannel}
              note={transportNote}
              onChannel={setDeliveryChannel}
              onNote={setTransportNote}
              onFocus={handleInputFocus}
              fieldClass={fieldClass}
            />
          </div>
        </section>

        <section className="premium-card rounded-3xl p-4">
          <h2 className="text-sm font-extrabold text-ink">{t.paymentMethod}</h2>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {METHODS.map((method) => {
              const active = paymentMethod === method.id
              return (
                <button
                  key={method.id}
                  type="button"
                  onClick={() => setPaymentMethod(method.id)}
                  className={`min-h-11 rounded-xl border px-2 py-2 text-center text-xs font-bold transition-all duration-200 ease-out ${
                    active ? 'border-ink bg-ink text-white shadow-sm' : 'border-slate-200/80 bg-white text-ink hover:shadow-md'
                  }`}
                >
                  <span className="block text-base">{method.icon}</span>
                  {paymentMethodLabel(method.id, lang)}
                </button>
              )
            })}
          </div>

          {!showPrepaid && <p className="mt-3 text-sm text-slate-500">{t.codHint}</p>}

          {showPrepaid && (
            <div className="mt-3 rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50 to-white p-3 text-sm text-slate-700">
              {paymentMethod === 'bank' ? (
                <div className="space-y-1">
                  <p className="font-bold text-ink">{t.bank}</p>
                  <p>{t.accountName}: {accountDisplayName(bank, lang)}</p>
                  <p>{t.branch}: {lang === 'bn' ? bank.branchBn : bank.branch}</p>
                  {bank.accountNumber ? (
                    <p className="font-mono text-base font-extrabold text-ink">{bank.accountNumber}</p>
                  ) : (
                    <p>{t.bankHint} <strong>{bank.confirmPhone}</strong></p>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="font-bold text-ink">{t.bkashSendTo}</p>
                  <div className="flex items-center gap-2">
                    <p className="font-mono text-base font-extrabold text-ink">{bkash.number}</p>
                    <button type="button" onClick={() => copyText(bkash.number)} className="inline-flex h-11 items-center rounded-xl bg-ink px-3 text-xs font-bold text-white">
                      {t.copy}
                    </button>
                  </div>
                  <p>{accountDisplayName(bkash, lang)} · {t.personal}</p>
                  <p>{t.sendMoney}</p>
                </div>
              )}

              <label className="mt-3 block text-xs font-bold text-slate-600">
                {isBank ? (lang === 'bn' ? 'লেনদেন নম্বর (ঐচ্ছিক)' : 'Transaction ID (Optional)') : t.trxId}
              </label>
              <input className={`${fieldClass} mt-1 font-mono`} value={transactionId} onChange={(e) => setTransactionId(e.target.value)} onFocus={handleInputFocus} placeholder={t.trxPlaceholder} required={isBkash} />
              <label className="mt-2 block text-xs font-bold text-slate-600">
                {isBank ? (lang === 'bn' ? 'প্রেরকের নম্বর (ঐচ্ছিক)' : 'Sender number (Optional)') : t.senderNumber}
              </label>
              <input className={`${fieldClass} mt-1`} type="tel" value={senderNumber} onChange={(e) => setSenderNumber(e.target.value)} onFocus={handleInputFocus} placeholder={t.senderPlaceholder} required={isBkash} />
              <label className="mt-2 block text-xs font-bold text-slate-600">
                {isBank ? (lang === 'bn' ? 'রিসিট বা স্লিপ নম্বর (ঐচ্ছিক)' : 'Receipt / Slip Number (Optional)') : t.receiptRef}
              </label>
              <input className={`${fieldClass} mt-1`} value={paymentReference} onChange={(e) => setPaymentReference(e.target.value)} onFocus={handleInputFocus} placeholder={isBank ? (lang === 'bn' ? 'স্লিপ নম্বর' : 'Slip number') : t.receiptPlaceholder} />
              {isBank && <ReceiptUploader lang={lang} file={receiptFile} onFile={setReceiptFile} disabled={submitting} />}
            </div>
          )}
        </section>

        <button
          type="submit"
          disabled={submitting}
          className="h-12 rounded-2xl bg-brass text-sm font-bold text-white shadow-sm transition-all duration-200 ease-out hover:bg-brass-deep hover:shadow-md disabled:cursor-not-allowed disabled:bg-slate-400"
        >
          {submitting ? t.submitting : t.confirmOrder}
        </button>
      </form>
    </div>
  )
}
