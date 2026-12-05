'use client';

import { useState, useCallback } from 'react';
import { resolveCartBasePrice } from '@/lib/product-pricing';
import type { Order, OrderType } from '@/types/orders';
import type { SaucePlacement } from '@/types/catalog';

export interface CartExtra {
  id: string;
  name: string;
  price: number;
}

export interface CartSauce {
  id: string;
  name: string;
  placement: SaucePlacement;
}

export interface CartItem {
  key: string;
  productId: string;
  productName: string;
  basePrice: number;
  quantity: number;
  extras: CartExtra[];
  sauces: CartSauce[];
  noSauce?: boolean;
  applyPromo?: boolean;
  notes?: string;
}

function itemKey(
  productId: string,
  extraIds: string[],
  sauces: CartSauce[],
  noSauce = false,
  applyPromo = true,
) {
  const promoPart = applyPromo ? 'promo' : 'list';
  if (noSauce) {
    return `${productId}:${extraIds.sort().join(',')}:__no_sauce__:${promoPart}`;
  }
  const saucePart = sauces
    .map((s) => `${s.id}:${s.placement}`)
    .sort()
    .join(',');
  return `${productId}:${extraIds.sort().join(',')}:${saucePart}:${promoPart}`;
}

function unitPrice(item: CartItem) {
  const extrasTotal = item.extras.reduce((s, e) => s + e.price, 0);
  return item.basePrice + extrasTotal;
}

export function useCart() {
  const [orderType, setOrderType] = useState<OrderType>('MESA');
  const [tableNumber, setTableNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryReference, setDeliveryReference] = useState('');
  const [deliveryLatitude, setDeliveryLatitude] = useState<number | null>(null);
  const [deliveryLongitude, setDeliveryLongitude] = useState<number | null>(null);
  const [orderNotes, setOrderNotes] = useState('');
  const [items, setItems] = useState<CartItem[]>([]);

  const addItem = useCallback(
    (
      product: {
        id: string;
        name: string;
        price: number;
        effectivePrice?: number;
        hasPromotion?: boolean;
      },
      extras: CartExtra[],
      sauces: CartSauce[] = [],
      notes?: string,
      noSauce = false,
      applyPromo = true,
    ) => {
      const key = itemKey(
        product.id,
        extras.map((e) => e.id),
        sauces,
        noSauce,
        applyPromo,
      );

      setItems((prev) => {
        const existing = prev.find((i) => i.key === key);
        if (existing) {
          return prev.map((i) =>
            i.key === key ? { ...i, quantity: i.quantity + 1 } : i,
          );
        }
        return [
          ...prev,
          {
            key,
            productId: product.id,
            productName: product.name,
            basePrice: resolveCartBasePrice(product, applyPromo),
            quantity: 1,
            extras,
            sauces,
            noSauce: noSauce || undefined,
            applyPromo: applyPromo ? undefined : false,
            notes,
          },
        ];
      });
    },
    [],
  );

  const updateQuantity = useCallback((key: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((i) => i.key !== key));
    } else {
      setItems((prev) =>
        prev.map((i) => (i.key === key ? { ...i, quantity } : i)),
      );
    }
  }, []);

  const removeItem = useCallback((key: string) => {
    setItems((prev) => prev.filter((i) => i.key !== key));
  }, []);

  /** Reemplaza las salsas de una línea (p. ej. si se agregó en Mesa y luego se cambió a recojo/delivery). */
  const setItemSauces = useCallback(
    (key: string, sauces: CartSauce[], noSauce: boolean) => {
      setItems((prev) => {
        const target = prev.find((i) => i.key === key);
        if (!target) return prev;
        const newKey = itemKey(
          target.productId,
          target.extras.map((e) => e.id),
          sauces,
          noSauce,
          target.applyPromo !== false,
        );
        const updated: CartItem = {
          ...target,
          key: newKey,
          sauces: noSauce ? [] : sauces,
          noSauce: noSauce || undefined,
        };
        const duplicate = prev.find((i) => i.key === newKey && i.key !== key);
        if (duplicate) {
          return prev
            .filter((i) => i.key !== key)
            .map((i) =>
              i.key === newKey
                ? { ...i, quantity: i.quantity + target.quantity }
                : i,
            );
        }
        return prev.map((i) => (i.key === key ? updated : i));
      });
    },
    [],
  );

  const clearCart = useCallback(() => {
    setItems([]);
    setOrderNotes('');
    setTableNumber('');
    setCustomerName('');
    setCustomerPhone('');
    setDeliveryAddress('');
    setDeliveryReference('');
    setDeliveryLatitude(null);
    setDeliveryLongitude(null);
    setOrderType('MESA');
  }, []);

  const loadFromOrder = useCallback((order: Order) => {
    setOrderType('MESA');
    setCustomerName(order.customerName?.trim() || order.tableNumber?.trim() || '');
    setTableNumber('');
    setOrderNotes(order.notes ?? '');
    setCustomerPhone('');
    setDeliveryAddress('');
    setDeliveryReference('');
    setDeliveryLatitude(null);
    setDeliveryLongitude(null);
    setItems(
      order.items.map((item) => {
        const extraIds = item.extras.map((extra) => extra.extraId);
        const sauces = (item.sauces ?? []).map((sauce) => ({
          id: sauce.sauceId,
          name: sauce.sauceName,
          placement: sauce.placement,
        }));
        const extrasTotal = item.extras.reduce((sum, extra) => sum + extra.price, 0);
        return {
          key: itemKey(item.productId, extraIds, sauces, item.noSauce),
          productId: item.productId,
          productName: item.productName,
          basePrice: item.unitPrice - extrasTotal,
          quantity: item.quantity,
          extras: item.extras.map((extra) => ({
            id: extra.extraId,
            name: extra.extraName,
            price: extra.price,
          })),
          sauces,
          noSauce: item.noSauce || undefined,
          notes: item.notes ?? undefined,
        };
      }),
    );
  }, []);

  const subtotal = items.reduce(
    (sum, item) => sum + unitPrice(item) * item.quantity,
    0,
  );

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  return {
    orderType,
    setOrderType,
    tableNumber,
    setTableNumber,
    customerName,
    setCustomerName,
    customerPhone,
    setCustomerPhone,
    deliveryAddress,
    setDeliveryAddress,
    deliveryReference,
    setDeliveryReference,
    deliveryLatitude,
    setDeliveryLatitude,
    deliveryLongitude,
    setDeliveryLongitude,
    orderNotes,
    setOrderNotes,
    items,
    addItem,
    updateQuantity,
    removeItem,
    setItemSauces,
    clearCart,
    loadFromOrder,
    subtotal,
    itemCount,
    unitPrice,
  };
}
