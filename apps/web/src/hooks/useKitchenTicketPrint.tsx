'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Order } from '@/types/orders';
import {
  KitchenTicketPrintSet,
  printKitchenTicket,
} from '@/components/kitchen-ticket/KitchenTicket';

const PRINT_DELAY_MS = 450;

export function useKitchenTicketPrint() {
  const [order, setOrder] = useState<Order | null>(null);
  const pendingPrintRef = useRef(false);

  useEffect(() => {
    if (!order || !pendingPrintRef.current) return;

    const timer = window.setTimeout(() => {
      printKitchenTicket();
      pendingPrintRef.current = false;
    }, PRINT_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [order]);

  const queuePrint = useCallback((next: Order) => {
    pendingPrintRef.current = true;
    setOrder(next);
  }, []);

  const printNow = useCallback((next: Order) => {
    pendingPrintRef.current = false;
    setOrder(next);
    window.setTimeout(() => printKitchenTicket(), PRINT_DELAY_MS);
  }, []);

  const PrintArea = order ? (
    <div className="kitchen-ticket-print-area" aria-hidden="true">
      <KitchenTicketPrintSet order={order} />
    </div>
  ) : null;

  return { queuePrint, printNow, PrintArea };
}
