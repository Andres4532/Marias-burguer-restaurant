'use client';

import { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { SAUCE_NONE_LABEL } from '@/lib/sauce-labels';
import { getMaxSaucesForProduct } from '@/lib/sauce-rules';
import type { CatalogCategory } from '@/types/catalog';
import type { CartSauce } from '@/hooks/useCart';
import type { OrderType } from '@/types/orders';

export type CatalogProduct = CatalogCategory['products'][number];

interface SaucePickerModalProps {
  open: boolean;
  product: CatalogProduct | null;
  orderType: OrderType;
  onClose: () => void;
  onConfirm: (sauces: CartSauce[], noSauce: boolean) => void;
}

export function SaucePickerModal({
  open,
  product,
  onClose,
  onConfirm,
}: SaucePickerModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [noSauce, setNoSauce] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !product) return;
    setSelectedIds([]);
    setNoSauce(false);
    setError('');
  }, [open, product?.id]);

  if (!product) return null;

  const isSingle = product.sauceMode === 'SINGLE';
  const maxSauces = getMaxSaucesForProduct(product.sauceMode);

  const selectNoSauce = () => {
    setError('');
    setNoSauce(true);
    setSelectedIds([]);
  };

  const toggleSauce = (sauceId: string) => {
    setError('');
    setNoSauce(false);
    if (isSingle || maxSauces === 1) {
      setSelectedIds([sauceId]);
      return;
    }
    setSelectedIds((prev) => {
      if (prev.includes(sauceId)) {
        return prev.filter((id) => id !== sauceId);
      }
      if (prev.length >= maxSauces) {
        setError(`Máximo ${maxSauces} salsas para este producto`);
        return prev;
      }
      return [...prev, sauceId];
    });
  };

  const handleConfirm = () => {
    if (noSauce) {
      onConfirm([], true);
      onClose();
      return;
    }

    if (isSingle && selectedIds.length !== 1) {
      setError('Selecciona una salsa o marca sin salsa');
      return;
    }
    if (!isSingle && selectedIds.length === 0) {
      setError('Selecciona al menos una salsa o marca sin salsa');
      return;
    }
    if (selectedIds.length > maxSauces) {
      setError(`Máximo ${maxSauces} salsas para este producto`);
      return;
    }

    const sauces: CartSauce[] = selectedIds.map((id) => {
      const sauce = product.sauces.find((s) => s.id === id)!;
      return {
        id: sauce.id,
        name: sauce.name,
        placement: 'SEPARATE',
      };
    });

    onConfirm(sauces, false);
    onClose();
  };

  const selectionHint = isSingle || maxSauces === 1
    ? 'Elige una salsa (va aparte), o indica si no quieres ninguna.'
    : `Elige hasta ${maxSauces} salsas (van aparte), o marca sin salsa.`;

  return (
    <Modal open={open} onClose={onClose} title={`Salsas · ${product.name}`}>
      <div className="space-y-4">
        <p className="text-sm text-text-secondary">{selectionHint}</p>

        <div className="space-y-2 max-h-56 overflow-y-auto rounded-xl border border-border bg-background p-3">
          <label
            className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 transition ${
              noSauce ? 'bg-primary/10' : 'hover:bg-white/[0.04]'
            }`}
          >
            <input
              type="radio"
              name={`sauce-choice-${product.id}`}
              checked={noSauce}
              onChange={selectNoSauce}
              className="size-4 accent-primary"
            />
            <span className="text-sm font-semibold text-foreground">
              {SAUCE_NONE_LABEL}
            </span>
          </label>

          {product.sauces.map((sauce) => {
            const checked = !noSauce && selectedIds.includes(sauce.id);
            const atMax =
              !noSauce &&
              !isSingle &&
              maxSauces > 1 &&
              !checked &&
              selectedIds.length >= maxSauces;
            return (
              <label
                key={sauce.id}
                className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 transition ${
                  checked
                    ? 'bg-primary/10'
                    : atMax
                      ? 'opacity-50'
                      : 'hover:bg-white/[0.04]'
                }`}
              >
                <input
                  type={isSingle || maxSauces === 1 ? 'radio' : 'checkbox'}
                  name={`sauce-${product.id}`}
                  checked={checked}
                  disabled={atMax}
                  onChange={() => toggleSauce(sauce.id)}
                  className="size-4 accent-primary"
                />
                <span className="text-sm font-semibold text-foreground">
                  {sauce.name}
                </span>
              </label>
            );
          })}
        </div>

        {error && (
          <p className="text-sm text-red-300 bg-red-950/40 border border-red-800/50 px-3 py-2 rounded-xl font-medium">
            {error}
          </p>
        )}

        <div className="flex gap-2 pt-1">
          <Button onClick={handleConfirm} className="flex-1">
            Agregar al pedido
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function productNeedsSaucePicker(
  product: { sauceMode?: string },
  orderType: OrderType,
): boolean {
  if (orderType === 'MESA') return false;
  return product.sauceMode === 'SINGLE' || product.sauceMode === 'MULTIPLE';
}
