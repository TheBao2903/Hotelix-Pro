import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { hotelService } from '@/services/hotelService';
import type { HotelBootstrapData } from '@/types/hotel';

interface HotelContextValue {
  data: HotelBootstrapData | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

const HotelContext = createContext<HotelContextValue | null>(null);

export const HotelProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<HotelBootstrapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await hotelService.getBootstrap('hotelix');
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể tải dữ liệu khách sạn.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return (
    <HotelContext.Provider value={{ data, loading, error, reload }}>
      {children}
    </HotelContext.Provider>
  );
};

export function useHotel(): HotelContextValue {
  const ctx = useContext(HotelContext);
  if (!ctx) {
    throw new Error('useHotel must be used within HotelProvider');
  }
  return ctx;
}
