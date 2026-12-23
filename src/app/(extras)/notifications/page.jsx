'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeft, Bell, Eye, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

async function waitForNotificationWorker(registration) {
   if (registration.active) return registration;

   const worker = registration.installing || registration.waiting;
   if (!worker) throw new Error('The notification worker could not start.');

   await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => finish(new Error('The notification worker did not activate.')), 15000);
      function finish(error) {
         clearTimeout(timeout);
         worker.removeEventListener('statechange', checkState);
         if (error) reject(error);
         else resolve();
      }
      function checkState() {
         if (worker.state === 'activated') finish();
         else if (worker.state === 'redundant') finish(new Error('The notification worker failed to activate.'));
      }
      worker.addEventListener('statechange', checkState);
      checkState();
   });
   return registration;
}

async function getActiveNotificationWorker() {
   if (!window.isSecureContext) {
      throw new Error('Open the app over HTTPS to display notifications.');
   }
   if (!('serviceWorker' in navigator)) {
      throw new Error('This browser does not support service workers.');
   }

   const appWorker = await navigator.serviceWorker.getRegistration('/');
   if (appWorker?.active) return appWorker;

   // Prefer the worker covering the installed app's scope.
   try {
      const registration = appWorker || await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      return await waitForNotificationWorker(registration);
   } catch (error) {
      console.warn('App worker unavailable, using notification worker:', error);
   }

   const fallback = await navigator.serviceWorker.register('/notification-worker.js', {
      scope: '/notification-worker/',
   });
   return waitForNotificationWorker(fallback);
}

async function showAppNotification(registration, details) {
   const channel = new MessageChannel();
   return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
         channel.port1.close();
         reject(new Error('The app worker is out of date. Reopen the app and try again.'));
      }, 10000);
      channel.port1.onmessage = (event) => {
         clearTimeout(timeout);
         channel.port1.close();
         if (event.data?.success) resolve();
         else reject(new Error(event.data?.error || 'The notification could not be displayed.'));
      };
      try {
         registration.active.postMessage({ type: 'SHOW_APP_NOTIFICATION', ...details }, [channel.port2]);
      } catch (error) {
         clearTimeout(timeout);
         channel.port1.close();
         reject(error);
      }
   });
}

export default function NotificationsPage() {
   const [title, setTitle] = useState('');
   const [body, setBody] = useState('');
   const [destination, setDestination] = useState('/home');
   const [permission, setPermission] = useState(null);
   const [sending, setSending] = useState(false);
   const [message, setMessage] = useState('');
   const [displayMode, setDisplayMode] = useState('');

   useEffect(() => {
      setPermission('Notification' in window ? Notification.permission : 'unsupported');
      setDisplayMode(window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
         ? 'Installed PWA' : 'Browser tab');
   }, []);

   async function displayNotification(event) {
      event.preventDefault();
      const cleanTitle = title.trim();
      const cleanBody = body.trim();
      if (!cleanTitle || !cleanBody || sending) return;

      setMessage('');
      setSending(true);
      try {
         if (!('Notification' in window)) {
            setMessage('Notifications are unavailable in this browser.');
            return;
         }
         const currentPermission = Notification.permission === 'default'
            ? await Notification.requestPermission()
            : Notification.permission;
         setPermission(currentPermission);
         if (currentPermission !== 'granted') {
            setMessage('Allow notifications in your browser to display this message.');
            return;
         }

         const registration = await getActiveNotificationWorker();
         await showAppNotification(registration, {
            title: cleanTitle,
            body: cleanBody,
            url: destination,
            standalone: window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
         });
         const workerType = new URL(registration.scope).pathname === '/'
            ? 'app worker' : 'fallback worker';
         setMessage(`Notification displayed using the ${workerType}.`);
      } catch (error) {
         setMessage(`Could not display notification. ${error.message}`);
      } finally {
         setSending(false);
      }
   }

   return (
      <main className="absolute w-full min-h-dvh bg-background px-5 py-8 text-foreground sm:px-8">
         <div className="mx-auto flex max-w-2xl flex-col gap-6">
            <Link href="/settings" className="inline-flex w-fit items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
               <ArrowLeft size={16} aria-hidden="true" /> Settings
            </Link>
            <header className="flex items-start gap-4">
               <div className="rounded-2xl bg-primary/10 p-3 text-primary"><Bell size={24} aria-hidden="true" /></div>
               <div>
                  <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Compose notification</h1>
                  <p className="mt-1 text-sm text-muted-foreground">Write a message and display it on this device.</p>
                  {displayMode && <p className="mt-2 text-xs text-muted-foreground">Opened in {displayMode}</p>}
               </div>
            </header>

            <form onSubmit={displayNotification} className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 text-card-foreground sm:p-6">
               <div className="flex flex-col gap-2">
                  <label htmlFor="notification-title" className="text-sm font-medium">Title</label>
                  <Input id="notification-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Your lesson is ready" maxLength={100} required className="h-10" />
                  <span className="text-right text-xs text-muted-foreground">{title.length}/100</span>
               </div>
               <div className="flex flex-col gap-2">
                  <label htmlFor="notification-body" className="text-sm font-medium">Body</label>
                  <Textarea id="notification-body" value={body} onChange={(event) => setBody(event.target.value)} placeholder="Write your notification message…" maxLength={500} required rows={4} />
                  <span className="text-right text-xs text-muted-foreground">{body.length}/500</span>
               </div>
               <div className="flex flex-col gap-2">
                  <label htmlFor="notification-destination" className="text-sm font-medium">Open when clicked</label>
                  <select id="notification-destination" value={destination} onChange={(event) => setDestination(event.target.value)} className="h-10 rounded-lg border border-input bg-background px-3 text-sm">
                     <option value="/home">Home</option>
                     <option value="/reading">Reading</option>
                     <option value="/listening">Listening</option>
                     <option value="/speaking">Speaking</option>
                     <option value="/writing">Writing</option>
                     <option value="/settings">Settings</option>
                  </select>
               </div>
               <Button type="submit" size="lg" disabled={!title.trim() || !body.trim() || sending || permission === 'unsupported'} className="self-start">
                  <Send aria-hidden="true" /> {sending ? 'Displaying…' : 'Display notification'}
               </Button>
               {permission === 'unsupported' && <p className="text-sm text-muted-foreground">Notifications are unavailable in this browser.</p>}
               {permission === 'denied' && <p className="text-sm text-muted-foreground">Notifications are blocked in your browser settings.</p>}
               <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{message}</p>
            </form>

            <section aria-label="Notification preview" className="flex flex-col gap-3">
               <h2 className="flex items-center gap-2 text-sm font-medium"><Eye size={16} aria-hidden="true" /> Preview</h2>
               <div className="flex items-start gap-3 rounded-2xl border border-border bg-muted/50 p-4">
                  <div className="rounded-xl bg-background p-2"><Bell size={18} aria-hidden="true" /></div>
                  <div className="min-w-0 flex-1">
                     <p className="break-words text-sm font-semibold">{title.trim() || 'Notification title'}</p>
                     <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{body.trim() || 'Your notification body will appear here.'}</p>
                  </div>
               </div>
            </section>
         </div>
      </main>
   );
}
