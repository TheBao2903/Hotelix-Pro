import React from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { HotelProvider } from './context/HotelContext';
import { CartProvider } from './context/CartContext';
import { GuestSessionProvider } from './context/GuestSessionContext';
import { ToastContainer } from './components/common/ToastContainer';
import { ScrollToTop } from './components/common/ScrollToTop';
import { RootLayout } from './components/layout/RootLayout';
import { HomePage } from './pages/HomePage';
import { BookingPage } from './pages/BookingPage';
import { BookingPaymentPage } from './pages/BookingPaymentPage';
import { RoomDetailPage } from './pages/RoomDetailPage';
import { DiningPage } from './pages/DiningPage';
import { ServicesPage } from './pages/ServicesPage';
import { ContactPage } from './pages/ContactPage';
import { QrAccessPage } from './pages/QrAccessPage';
import { GuestQrAppPage } from './pages/GuestQrAppPage';
import { WalkInBookingPage } from './pages/WalkInBookingPage';
import { SelfCheckInPage } from './pages/SelfCheckInPage';
import { ServicePassPage } from './pages/ServicePassPage';

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <ToastProvider>
        <HotelProvider>
          <CartProvider>
            <GuestSessionProvider>
              <HashRouter>
                <ScrollToTop />
                <ToastContainer />
                <Routes>
                  <Route path="/h/:hotelSlug/q/:qrToken" element={<GuestQrAppPage />} />
                  <Route path="/hub" element={<Navigate to="/h/hotelix/q/htx_dl_lobby_qr01" replace />} />
                  <Route path="/" element={<RootLayout />}>
                    <Route index element={<HomePage />} />
                    <Route path="booking" element={<BookingPage />} />
                    <Route path="booking/payment/:code" element={<BookingPaymentPage />} />
                    <Route path="walk-in" element={<WalkInBookingPage />} />
                    <Route path="checkin" element={<SelfCheckInPage />} />
                    <Route path="checkin/:token" element={<SelfCheckInPage />} />
                    <Route path="pass/:token" element={<ServicePassPage />} />
                    <Route path="rooms/:slug" element={<RoomDetailPage />} />
                    <Route path="dining" element={<DiningPage />} />
                    <Route path="services" element={<ServicesPage />} />
                    <Route path="contact" element={<ContactPage />} />
                    <Route path="qr" element={<QrAccessPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Route>
                </Routes>
              </HashRouter>
            </GuestSessionProvider>
          </CartProvider>
        </HotelProvider>
      </ToastProvider>
    </ThemeProvider>
  );
};

export default App;
