'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { BellRing, Check, Settings2 } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { savePushSubscription } from '@/lib/pushNotifications';

const DISMISSED_KEY = 'selenophile-notification-prompt-dismissed-session';

export default function NotificationPermissionPrompt() {
  const [permission, setPermission] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [setupError, setSetupError] = useState('');

  useEffect(() => {
    const refreshPermission = () => {
      setPermission('Notification' in window ? Notification.permission : 'unsupported');
    };

    setDismissed(sessionStorage.getItem(DISMISSED_KEY) === 'true');
    refreshPermission();
    window.addEventListener('focus', refreshPermission);
    document.addEventListener('visibilitychange', refreshPermission);
    return () => {
      window.removeEventListener('focus', refreshPermission);
      document.removeEventListener('visibilitychange', refreshPermission);
    };
  }, []);

  const closeForNow = () => {
    sessionStorage.setItem(DISMISSED_KEY, 'true');
    setDismissed(true);
  };

  const finishPushSetup = async () => {
    setBusy(true);
    setSetupError('');
    try {
      await savePushSubscription();
      closeForNow();
    } catch (error) {
      setSetupError(`Permission is on, but app updates could not be enabled: ${error.message}`);
    } finally {
      setBusy(false);
    }
  };

  const requestPermission = async () => {
    if (!('Notification' in window)) {
      setPermission('unsupported');
      return;
    }

    setBusy(true);
    setSetupError('');
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') await finishPushSetup();
    } catch (error) {
      setSetupError(`Could not enable notifications: ${error.message}`);
    } finally {
      setBusy(false);
    }
  };

  const visible = permission !== null
    && permission !== 'unsupported'
    && !dismissed
    && (permission !== 'granted' || Boolean(setupError));
  const blocked = permission === 'denied';

  return (
    <AnimatePresence>
      {visible && (
        <motion.main
          role="dialog"
          aria-modal="true"
          aria-labelledby="notification-prompt-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[9999] flex min-h-screen items-center justify-center bg-background/95 px-5 py-8 backdrop-blur-md"
        >
          <motion.section
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.28, ease: 'easeOut' }}
            className="w-full max-w-md rounded-[2rem] border border-border bg-card p-7 shadow-2xl sm:p-9"
          >
            <div className="mb-7 flex flex-col items-center text-center">
              <Image src="/logo-192.png" alt="Seleno logo" width={76} height={76} priority className="mb-6 rounded-3xl" />
              <div className="mb-5 flex size-14 items-center justify-center rounded-2xl border border-blue-500/20 bg-blue-500/10 text-blue-500">
                {blocked ? <Settings2 size={26} /> : <BellRing size={26} />}
              </div>
              <h1 id="notification-prompt-title" className="text-2xl font-semibold tracking-tight sm:text-3xl">
                {blocked ? 'Allow notifications in settings' : 'Stay up to date with Seleno'}
              </h1>
              <p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground sm:text-base">
                {blocked
                  ? 'Notifications are blocked for this app. Open your browser or device notification settings, allow Seleno, then reopen the app.'
                  : 'Allow notifications to receive Seleno reminders and app updates on this device.'}
              </p>
            </div>

            {setupError && <p role="alert" className="mb-4 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{setupError}</p>}

            {!blocked && (
              <Button type="button" onClick={requestPermission} disabled={busy} className="h-12 w-full gap-2 rounded-xl text-base">
                {permission === 'granted' ? <Check size={18} /> : <BellRing size={18} />}
                {busy ? 'Enabling notifications…' : permission === 'granted' ? 'Retry notification setup' : 'Allow notifications'}
              </Button>
            )}

            <Button type="button" variant="ghost" onClick={closeForNow} className="mt-2 h-11 w-full rounded-xl">
              Continue to Seleno
            </Button>
          </motion.section>
        </motion.main>
      )}
    </AnimatePresence>
  );
}
