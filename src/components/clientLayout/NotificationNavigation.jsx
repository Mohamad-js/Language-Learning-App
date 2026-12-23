'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function NotificationNavigation() {
   const router = useRouter();

   useEffect(() => {
      if (!('serviceWorker' in navigator)) return;

      function handleMessage(event) {
         const standalone = window.matchMedia('(display-mode: standalone)').matches
            || navigator.standalone === true;

         if (event.data?.type === 'CHECK_NOTIFICATION_WINDOW') {
            event.ports[0]?.postMessage({ standalone });
         } else if (standalone && event.data?.type === 'OPEN_NOTIFICATION_DESTINATION') {
            const url = new URL(event.data.url, window.location.origin);
            if (url.origin === window.location.origin) {
               router.push(`${url.pathname}${url.search}${url.hash}`);
            }
         }
      }

      navigator.serviceWorker.addEventListener('message', handleMessage);
      navigator.serviceWorker.startMessages?.();
      return () => navigator.serviceWorker.removeEventListener('message', handleMessage);
   }, [router]);

   return null;
}
