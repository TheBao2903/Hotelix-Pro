import React, { createContext, useContext, useState, useCallback, useMemo, useEffect } from 'react';
import type { CartEntry, ServiceItem, ServiceOption } from '@/types/hotel';

interface CartContextValue {
  scopeKey: string;
  setScopeKey: (key: string) => void;
  items: CartEntry[];
  totalCount: number;
  subtotal: number;
  requiresSchedule: boolean;
  isAllFree: boolean;
  departmentCount: number;
  getServiceQty: (serviceId: number, optionId?: number | null) => number;
  addItem: (service: ServiceItem, option?: ServiceOption | null, quantity?: number) => void;
  updateQty: (key: string, quantity: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
}

const STORAGE_PREFIX = 'hotelix_cart_v2_';

function loadCart(scope: string): CartEntry[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${scope}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartEntry[]) : [];
  } catch {
    return [];
  }
}

function saveCart(scope: string, items: CartEntry[]): void {
  try {
    if (items.length === 0) {
      localStorage.removeItem(`${STORAGE_PREFIX}${scope}`);
    } else {
      localStorage.setItem(`${STORAGE_PREFIX}${scope}`, JSON.stringify(items));
    }
  } catch {
    return;
  }
}

const CartContext = createContext<CartContextValue | null>(null);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [scopeKey, setScopeKeyState] = useState<string>('default');
  const [items, setItems] = useState<CartEntry[]>(() => loadCart('default'));

  const setScopeKey = useCallback((nextKey: string) => {
    const safeKey = nextKey || 'default';
    setScopeKeyState((prev) => {
      if (prev === safeKey) return prev;
      setItems(loadCart(safeKey));
      return safeKey;
    });
  }, []);

  useEffect(() => {
    saveCart(scopeKey, items);
  }, [scopeKey, items]);

  const addItem = useCallback((service: ServiceItem, option?: ServiceOption | null, quantity = 1) => {
    const key = `${service.id}_${option?.id || 0}`;
    setItems((prev) => {
      const existing = prev.find((it) => it.key === key);
      if (existing) {
        return prev.map((it) => (it.key === key ? { ...it, quantity: it.quantity + quantity } : it));
      }
      return [...prev, { key, service, option: option || null, quantity }];
    });
  }, []);

  const updateQty = useCallback((key: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((it) => it.key !== key));
      return;
    }
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, quantity } : it)));
  }, []);

  const removeItem = useCallback((key: string) => {
    setItems((prev) => prev.filter((it) => it.key !== key));
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  const getServiceQty = useCallback(
    (serviceId: number, optionId?: number | null) => {
      if (optionId !== undefined) {
        const key = `${serviceId}_${optionId || 0}`;
        return items.find((it) => it.key === key)?.quantity || 0;
      }
      return items
        .filter((it) => it.service.id === serviceId)
        .reduce((sum, it) => sum + it.quantity, 0);
    },
    [items]
  );

  const metrics = useMemo(() => {
    let totalCount = 0;
    let subtotal = 0;
    let requiresSchedule = false;
    const departments = new Set<string>();
    for (const it of items) {
      totalCount += it.quantity;
      const unit = it.service.isFree ? 0 : Math.max(0, it.service.price + (it.option?.priceDelta || 0));
      subtotal += unit * it.quantity;
      if (it.service.requiresSchedule) {
        requiresSchedule = true;
      }
      if (it.service.departmentCode) {
        departments.add(it.service.departmentCode);
      }
    }
    return {
      totalCount,
      subtotal,
      requiresSchedule,
      isAllFree: items.length > 0 && subtotal === 0,
      departmentCount: departments.size,
    };
  }, [items]);

  return (
    <CartContext.Provider
      value={{
        scopeKey,
        setScopeKey,
        items,
        ...metrics,
        getServiceQty,
        addItem,
        updateQty,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within CartProvider');
  }
  return ctx;
}
