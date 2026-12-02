import { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { STOCK_EVENT } from '../lib/stockSync';
import { supabase } from '../lib/supabaseClient';
import { quotePromo, resolvePrice } from '../lib/pricing';
import { isCasterWheel } from '../lib/productMeta';

function readStoredPromo() {
  try {
    const parsed = JSON.parse(localStorage.getItem('wholesale_promo') || 'null');
    return parsed && parsed.code ? parsed : null;
  } catch {
    return null;
  }
}

const CartContext = createContext();

function readStoredCart() {
  try {
    const parsed = JSON.parse(localStorage.getItem('wholesale_cart') || '[]');
    return Array.isArray(parsed) ? parsed.filter((item) => item && item.key) : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }) {
  const [cartItems, setCartItems] = useState(readStoredCart);
  const [promo, setPromo] = useState(readStoredPromo);

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [addedOpen, setAddedOpen] = useState(false);
  const [addedItem, setAddedItem] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem('wholesale_cart', JSON.stringify(cartItems));
    } catch {
      /* A full or blocked store must not take down the shop. */
    }
  }, [cartItems]);

  useEffect(() => {
    try {
      if (promo) localStorage.setItem('wholesale_promo', JSON.stringify(promo));
      else localStorage.removeItem('wholesale_promo');
    } catch {
      /* A blocked store must not take down checkout. */
    }
  }, [promo]);

  useEffect(() => {
    const onStock = (event) => {
      const absolute = event.detail?.absolute;
      if (!absolute) return;
      setCartItems((items) =>
        items.flatMap((item) => {
          if (absolute[item.productId] === undefined) return [item];
          const stock = Number(absolute[item.productId]);
          const nextStock = Number.isFinite(stock) ? Math.max(0, stock) : 0;
          const quantity = Math.min(Number(item.quantity) || 0, nextStock);
          if (quantity <= 0) return [];
          return [{ ...item, stock: nextStock, quantity }];
        }),
      );
    };
    window.addEventListener(STOCK_EVENT, onStock);
    return () => window.removeEventListener(STOCK_EVENT, onStock);
  }, []);

  const addToCart = useCallback((product, variant, quantity) => {
    const rawStock = Number(variant ? variant.stock : product?.stock);
    const stock = Number.isFinite(rawStock) ? rawStock : 0;
    if (!product?.id || stock <= 0) return;
    let safeQty = Math.max(1, Number(quantity) || 1);
    safeQty = Math.min(safeQty, stock);
    const itemKey = variant ? `${product.id}-${variant.id}` : `${product.id}-default`;
    const quote = resolvePrice(product, variant);
    const unitPrice = quote.selling;
    const title = variant ? `${product.name} (${variant.size})` : product.name;
    const image = product.image_url || '';
    const wheel = isCasterWheel(product);
    const lotSize = wheel ? 1 : Math.max(1, Number(product.min_wholesale_qty) || 1);
    const size = variant?.size || '';
    const categoryName = product.categories?.name || product.categoryName || '';
    const categorySlug = product.categories?.slug || product.categorySlug || '';

    setCartItems((prev) => {
      const existing = prev.find((item) => item.key === itemKey);
      if (existing) {
        const nextQty = (Number(existing.quantity) || 0) + safeQty;
        return prev.map((item) =>
          item.key === itemKey
            ? {
                ...item,
                quantity: Math.min(nextQty, stock),
                image: item.image || image,
                unitPrice,
                regularPrice: quote.regular,
                lotSize,
                size: item.size || size,
                stock,
                categoryName,
                categorySlug,
                isWheel: wheel,
              }
            : item
        );
      }
      return [
        ...prev,
        {
          key: itemKey,
          productId: product.id,
          variantId: variant ? variant.id : null,
          title,
          unitPrice,
          regularPrice: quote.regular,
          quantity: safeQty,
          productCode: product.product_code || '',
          image,
          lotSize,
          size,
          stock,
          categoryName,
          categorySlug,
          isWheel: wheel,
        },
      ];
    });

    setAddedItem({
      key: itemKey,
      title,
      unitPrice,
      regularPrice: quote.regular,
      quantity: safeQty,
      image,
      lotSize,
      size,
      productCode: product.product_code || '',
      stock,
      categoryName,
      categorySlug,
      isWheel: wheel,
    });
    setAddedOpen(true);
  }, []);

  const removeFromCart = useCallback((itemKey) => {
    setCartItems((prev) => prev.filter((item) => item.key !== itemKey));
  }, []);

  const updateQuantity = useCallback((itemKey, quantity) => {
    const requested = Number(quantity);
    if (!Number.isFinite(requested) || requested <= 0) {
      removeFromCart(itemKey);
      return;
    }
    setCartItems((prev) =>
      prev.flatMap((item) => {
        if (item.key !== itemKey) return [item];
        const cap = Number(item.stock);
        const next = Number.isFinite(cap) ? Math.min(requested, Math.max(0, cap)) : requested;
        if (next <= 0) return [];
        return [{ ...item, quantity: next }];
      })
    );
  }, [removeFromCart]);

  const clearCart = useCallback(() => {
    setCartItems([]);
    setPromo(null);
  }, []);

  const itemsRef = useRef(cartItems);
  itemsRef.current = cartItems;

  const applyPromo = useCallback(async (rawCode) => {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) return { ok: false, reason: 'empty' };
    if (!/^[A-Z0-9]+$/.test(code)) return { ok: false, reason: 'invalid' };
    const { data, error } = await supabase
      .from('promo_codes')
      .select('id, code, discount_type, discount_value, min_order_amount, max_discount, expires_at, is_active')
      .ilike('code', code)
      .limit(1);
    if (error) return { ok: false, reason: 'network' };
    const row = Array.isArray(data) ? data[0] : null;
    if (!row || row.is_active === false) return { ok: false, reason: 'invalid' };
    if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) return { ok: false, reason: 'expired' };
    const subtotal = itemsRef.current.reduce((acc, item) => {
      const price = Number(item?.unitPrice);
      const qty = Number(item?.quantity);
      if (!Number.isFinite(price) || !Number.isFinite(qty)) return acc;
      return acc + price * qty;
    }, 0);
    const quote = quotePromo(subtotal, row);
    if (quote.blocked === 'min') return { ok: false, reason: 'min', min: quote.min };
    setPromo(row);
    return { ok: true, code: row.code, amount: quote.amount };
  }, []);

  const clearPromo = useCallback(() => setPromo(null), []);

  const totalAmount = useMemo(
    () => cartItems.reduce((acc, item) => {
      const price = Number(item?.unitPrice);
      const qty = Number(item?.quantity);
      if (!Number.isFinite(price) || !Number.isFinite(qty)) return acc;
      return acc + price * qty;
    }, 0),
    [cartItems],
  );
  const itemSavings = useMemo(
    () => cartItems.reduce((acc, item) => {
      const regular = Number(item?.regularPrice);
      const selling = Number(item?.unitPrice);
      const qty = Number(item?.quantity);
      if (!Number.isFinite(regular) || !Number.isFinite(selling) || !Number.isFinite(qty)) return acc;
      if (regular <= selling) return acc;
      return acc + (regular - selling) * qty;
    }, 0),
    [cartItems],
  );

  const promoQuote = useMemo(() => quotePromo(totalAmount, promo), [promo, totalAmount]);
  const promoDiscount = promoQuote.amount;
  const grandTotal = Math.max(0, totalAmount - promoDiscount);

  const totalCount = useMemo(
    () => cartItems.reduce((acc, item) => {
      const qty = Number(item?.quantity);
      return acc + (Number.isFinite(qty) ? qty : 0);
    }, 0),
    [cartItems],
  );

  const value = useMemo(
    () => ({
      cartItems,
      addToCart,
      removeFromCart,
      updateQuantity,
      clearCart,
      totalAmount,
      itemSavings,
      promo,
      promoQuote,
      promoDiscount,
      grandTotal,
      applyPromo,
      clearPromo,
      totalCount,
      isCartOpen,
      setIsCartOpen,
      addedOpen,
      setAddedOpen,
      addedItem,
    }),
    [addedItem, addedOpen, addToCart, applyPromo, cartItems, clearCart, clearPromo, grandTotal, isCartOpen, itemSavings, promo, promoDiscount, promoQuote, removeFromCart, totalAmount, totalCount, updateQuantity],
  );

  return (
    <CartContext.Provider value={value}>
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);
