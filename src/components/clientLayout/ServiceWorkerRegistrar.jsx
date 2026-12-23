'use client';

import { useEffect } from 'react';

export default function ServiceWorkerRegistrar() {
  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
        .then(async (registration) => {
          console.log('Service worker registered successfully:', registration);
          try {
            await registration.update();
          } catch (error) {
            console.warn('Could not check for a service worker update:', error);
          }
        })
        .catch((error) => {
          console.error('Service worker registration failed:', error);
        });
    }
  }, []);

  return null; // This component renders nothing
}
