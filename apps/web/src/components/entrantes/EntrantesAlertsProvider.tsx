'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { subscribeEntrantesStream } from '@/lib/entrantes-stream';
import { getOrders } from '@/lib/orders';
import type { Order } from '@/types/orders';
import {
  playNewOrderAlert,
  requestNotificationPermission,
  showNewOrderNotification,
  unlockAudio,
} from '@/lib/notifications';

const PENDING_SYNC_MS = 12000;

interface EntrantesAlertsContextValue {
  live: boolean;
  newOrderCount: number;
  deliveryNewCount: number;
  resetRecojoNewCount: () => void;
  resetDeliveryNewCount: () => void;
  resetNewOrderCount: () => void;
}

const EntrantesAlertsContext = createContext<EntrantesAlertsContextValue>({
  live: false,
  newOrderCount: 0,
  deliveryNewCount: 0,
  resetRecojoNewCount: () => {},
  resetDeliveryNewCount: () => {},
  resetNewOrderCount: () => {},
});

export function useEntrantesAlerts() {
  return useContext(EntrantesAlertsContext);
}

export function EntrantesAlertsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [live, setLive] = useState(false);
  const [newOrderCount, setNewOrderCount] = useState(0);
  const [deliveryNewCount, setDeliveryNewCount] = useState(0);
  const knownIds = useRef(new Set<string>());
  const seededRef = useRef(false);
  const syncingRef = useRef(false);

  const resetRecojoNewCount = useCallback(() => {
    setNewOrderCount(0);
  }, []);

  const resetDeliveryNewCount = useCallback(() => {
    setDeliveryNewCount(0);
  }, []);

  const resetNewOrderCount = useCallback(() => {
    setNewOrderCount(0);
    setDeliveryNewCount(0);
  }, []);

  useEffect(() => {
    let activated = false;

    const activateAlerts = () => {
      if (activated) return;
      activated = true;
      unlockAudio();
      void requestNotificationPermission();
    };

    document.addEventListener('click', activateAlerts, { once: true });
    document.addEventListener('keydown', activateAlerts, { once: true });

    if ('Notification' in window && Notification.permission === 'granted') {
      activateAlerts();
    }

    return () => {
      document.removeEventListener('click', activateAlerts);
      document.removeEventListener('keydown', activateAlerts);
    };
  }, []);

  const alertForOrder = useCallback(
    (order: {
      id: string;
      orderNumber: number;
      type?: string;
      source?: string;
      customerName?: string | null;
    }) => {
      if (order.source && order.source !== 'MENU_PUBLICO') return;
      if (knownIds.current.has(order.id)) return;

      knownIds.current.add(order.id);
      playNewOrderAlert();
      showNewOrderNotification(
        order.orderNumber,
        order.customerName ?? undefined,
        order.type === 'DELIVERY' ? 'DELIVERY' : 'PARA_LLEVAR',
      );

      if (order.type === 'DELIVERY') {
        setDeliveryNewCount((count) => count + 1);
      } else {
        setNewOrderCount((count) => count + 1);
      }
    },
    [],
  );

  const syncPendingOrders = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    try {
      const orders = await getOrders(
        'PENDIENTE_CONFIRMACION',
        true,
        'MENU_PUBLICO',
      );
      const notify = seededRef.current;
      seededRef.current = true;

      orders.forEach((order: Order) => {
        if (notify) {
          alertForOrder(order);
          return;
        }
        knownIds.current.add(order.id);
      });
    } catch {
      // El stream SSE sigue siendo la vía principal.
    } finally {
      syncingRef.current = false;
    }
  }, [alertForOrder]);

  useEffect(() => {
    void syncPendingOrders();
  }, [syncPendingOrders]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void syncPendingOrders();
    }, PENDING_SYNC_MS);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncPendingOrders();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [syncPendingOrders]);

  useEffect(() => {
    const controller = new AbortController();
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let active = true;

    const connect = async () => {
      try {
        setLive(true);
        void syncPendingOrders();
        await subscribeEntrantesStream((event) => {
          if (event.type === 'ping') return;

          if (event.type === 'new_order' && event.order) {
            alertForOrder(event.order);
          }
        }, controller.signal);
      } catch {
        // El stream también se reabre si Render lo cierra en silencio.
      }

      if (active) {
        setLive(false);
        void syncPendingOrders();
        reconnectTimer = setTimeout(connect, 5000);
      }
    };

    connect();

    return () => {
      active = false;
      controller.abort();
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };
  }, [alertForOrder, syncPendingOrders]);

  return (
    <EntrantesAlertsContext.Provider
      value={{
        live,
        newOrderCount,
        deliveryNewCount,
        resetRecojoNewCount,
        resetDeliveryNewCount,
        resetNewOrderCount,
      }}
    >
      {children}
    </EntrantesAlertsContext.Provider>
  );
}
