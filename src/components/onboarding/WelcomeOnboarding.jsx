'use client';

import Image from 'next/image';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, BellRing, Check, Download, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { savePushSubscription } from '@/lib/pushNotifications';

const STEP_KEY = 'selenophile-welcome-step-v1';

function installationInstructions() {
   const ua = navigator.userAgent;
   const isAppleMobile = /iPhone|iPad|iPod/.test(ua)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
   if (isAppleMobile) return 'In Safari, tap Share, then choose Add to Home Screen.';
   if (/Android/i.test(ua)) return 'In Chrome, tap ⋮, then choose Install app or Add to Home screen.';
   if (/Macintosh|Mac OS/i.test(ua)) return 'In Safari, choose File, then Add to Dock. In Chrome or Edge, choose the install icon in the address bar or select Install Seleno from the browser menu.';
   if (/Windows/i.test(ua)) return 'In Chrome or Edge, choose the install icon in the address bar, or open the browser menu and select Install Seleno.';
   return 'Open your browser menu and choose Install app or Add to Home screen.';
}

export default function WelcomeOnboarding({ onComplete }) {
   const [step, setStep] = useState(0);
   const [direction, setDirection] = useState(1);
   const [installPrompt, setInstallPrompt] = useState(null);
   const [isInstalled, setIsInstalled] = useState(false);
   const [showInstallHelp, setShowInstallHelp] = useState(false);
   const [installHelp, setInstallHelp] = useState('');
   const [permission, setPermission] = useState('default');
   const [permissionMessage, setPermissionMessage] = useState('');
   const [isIOS, setIsIOS] = useState(false);

   useEffect(() => {
      const appleMobile = /iPhone|iPad|iPod/.test(navigator.userAgent)
         || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const checkInstalled = () => {
         setIsInstalled(window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);
      };
      setIsIOS(appleMobile);
      checkInstalled();
      const currentPermission = 'Notification' in window ? Notification.permission : 'unsupported';
      setPermission(currentPermission);
      setInstallHelp(installationInstructions());
      const savedStep = Number(localStorage.getItem(STEP_KEY));
      if (savedStep >= 0 && savedStep <= 2) setStep(savedStep);
      if (currentPermission === 'granted') {
         savePushSubscription()
            .then(() => setPermissionMessage('Notifications and app update reminders are enabled.'))
            .catch(() => setPermissionMessage('Notifications are allowed. You can finish setting up app update reminders later in Settings.'));
      }

      function onBeforeInstallPrompt(event) {
         event.preventDefault();
         setInstallPrompt(event);
      }
      function onInstalled() {
         setIsInstalled(true);
         setInstallPrompt(null);
         setShowInstallHelp(false);
      }
      function onReturnToApp() {
         if (document.visibilityState === 'visible') checkInstalled();
      }

      window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.addEventListener('appinstalled', onInstalled);
      window.addEventListener('focus', onReturnToApp);
      document.addEventListener('visibilitychange', onReturnToApp);
      return () => {
         window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
         window.removeEventListener('appinstalled', onInstalled);
         window.removeEventListener('focus', onReturnToApp);
         document.removeEventListener('visibilitychange', onReturnToApp);
      };
   }, []);

   async function requestNotifications() {
      if (!('Notification' in window)) {
         setPermission('unsupported');
         setPermissionMessage('This browser does not support notifications. You can continue without them.');
         return;
      }
      try {
         const result = await Notification.requestPermission();
         setPermission(result);
         if (result === 'granted') {
            setPermissionMessage('Notifications are enabled. Setting up reminders…');
            try {
               await savePushSubscription();
               setPermissionMessage('Notifications and app update reminders are enabled.');
            } catch {
               setPermissionMessage('Notifications are allowed. You can finish setting up app update reminders later in Settings.');
            }
         } else {
            setPermissionMessage(result === 'denied'
               ? 'Notifications are blocked in browser settings. You can continue and change that later.'
               : 'You can enable notifications later in Settings.');
         }
      } catch {
         setPermissionMessage('You can enable notifications later in Settings.');
      }
   }

   async function installApp() {
      if (installPrompt) {
         await installPrompt.prompt();
         const choice = await installPrompt.userChoice;
         setInstallPrompt(null);
         if (choice.outcome === 'accepted') setIsInstalled(true);
         return;
      }
      setShowInstallHelp(true);
   }

   function moveTo(nextStep) {
      setDirection(nextStep > step ? 1 : -1);
      setStep(nextStep);
      localStorage.setItem(STEP_KEY, String(nextStep));
   }

   const isLastStep = step === 2;
   const needsInstallBeforePermission = isIOS && !isInstalled && permission !== 'granted';
   const canLeavePermissionStep = permission === 'granted' || needsInstallBeforePermission;
   const needsPermissionAfterInstall = isIOS && isInstalled && permission !== 'granted';

   return (
      <main className="fixed inset-0 z-[100] flex min-h-dvh flex-col overflow-y-auto bg-background text-foreground">
         <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute -left-32 top-[-7rem] size-80 rounded-full bg-blue-500/10 blur-3xl" />
            <div className="absolute -right-36 bottom-10 size-96 rounded-full bg-violet-500/10 blur-3xl" />
         </div>

         <div className="relative mx-auto flex min-h-dvh w-full max-w-xl flex-1 flex-col px-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)] pt-[calc(env(safe-area-inset-top)+2rem)] sm:px-10">
            <div className="flex items-center justify-between">
               {step > 0 ? (
                  <button type="button" onClick={() => moveTo(step - 1)} className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-background/70" aria-label="Go to previous step">
                     <ArrowLeft size={18} />
                  </button>
               ) : <span className="size-10" />}
               <span className="text-xs font-medium tracking-[0.18em] text-muted-foreground">SELENO · GETTING STARTED</span>
               <span className="size-10" />
            </div>

            <div className="flex flex-1 items-center py-8">
               <AnimatePresence mode="wait" initial={false}>
                  <motion.section
                     key={step}
                     initial={{ opacity: 0, x: direction * 24 }}
                     animate={{ opacity: 1, x: 0 }}
                     exit={{ opacity: 0, x: direction * -18 }}
                     transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                     className="w-full"
                     aria-labelledby="welcome-step-title"
                  >
                     {step === 0 && (
                        <div className="flex flex-col items-center text-center">
                           <motion.div initial={{ scale: 0.86, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.08, duration: 0.35 }} className="mb-8 overflow-hidden rounded-[2rem] shadow-2xl shadow-primary/10">
                              <Image src="/logo-192.png" alt="Seleno logo" width={132} height={132} priority className="rounded-[2rem]" />
                           </motion.div>
                           <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-border bg-card/70 px-3 py-1.5 text-xs text-muted-foreground"><Sparkles size={14} /> A little setup before you begin</div>
                           <h1 id="welcome-step-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">Welcome to Seleno</h1>
                           <p className="mt-4 max-w-sm text-base leading-7 text-muted-foreground">You need to do a couple of things before you start using the app</p>
                        </div>
                     )}

                     {step === 1 && (
                        <div className="flex flex-col items-center text-center">
                           <div className="mb-8 flex size-24 items-center justify-center rounded-[2rem] border border-blue-500/20 bg-blue-500/10 text-blue-500">
                              <BellRing size={42} strokeWidth={1.6} />
                           </div>
                           <h1 id="welcome-step-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">Grant Notification Permission</h1>
                           <p className="mt-4 max-w-sm text-base leading-7 text-muted-foreground">Allow Seleno to send you reminders and notifications</p>
                           {permission !== 'unsupported' && !needsInstallBeforePermission && (
                              <Button type="button" variant={permission === 'granted' ? 'secondary' : 'outline'} onClick={requestNotifications} disabled={permission === 'granted'} className="mt-7 h-11 gap-2 px-5">
                                 {permission === 'granted' ? <Check size={17} /> : <BellRing size={17} />}
                                 {permission === 'granted' ? 'Notifications enabled' : 'Allow notifications'}
                              </Button>
                           )}
                           {permissionMessage && <p role="status" className="mt-3 max-w-sm text-sm text-muted-foreground">{permissionMessage}</p>}
                           {needsInstallBeforePermission && (
                              <p className="mt-4 max-w-sm text-sm leading-6 text-muted-foreground">
                                 On iPhone, add Seleno to your Home Screen first, then open it from its icon to allow notifications.
                              </p>
                           )}
                           {permission === 'unsupported' && !needsInstallBeforePermission && (
                              <p className="mt-4 max-w-sm text-sm leading-6 text-muted-foreground">
                                 {isIOS
                                    ? 'Notifications need iOS 16.4 or later and Seleno opened from the Home Screen.'
                                    : 'This browser does not support notifications.'}
                              </p>
                           )}
                        </div>
                     )}

                     {step === 2 && (
                        <div className="flex flex-col items-center text-center">
                           <div className="mb-8 flex size-24 items-center justify-center rounded-[2rem] border border-violet-500/20 bg-violet-500/10 text-violet-500">
                              {isInstalled ? <Check size={42} strokeWidth={1.7} /> : <Download size={42} strokeWidth={1.6} />}
                           </div>
                           <h1 id="welcome-step-title" className="text-3xl font-semibold tracking-tight sm:text-4xl">Install Seleno</h1>
                           <p className="mt-4 max-w-sm text-base leading-7 text-muted-foreground">Add Seleno to your homescreen for consistent storage and better access</p>
                           <Button type="button" variant={isInstalled ? 'secondary' : 'outline'} onClick={installApp} disabled={isInstalled} className="mt-7 h-11 gap-2 px-5">
                              {isInstalled ? <Check size={17} /> : <Download size={17} />}
                              {isInstalled ? 'Seleno is installed' : 'Install Seleno'}
                           </Button>
                           {showInstallHelp && !isInstalled && <p role="status" className="mt-4 max-w-sm rounded-2xl border border-border bg-card/70 p-4 text-sm leading-6 text-muted-foreground">{installHelp}</p>}
                        </div>
                     )}
                  </motion.section>
               </AnimatePresence>
            </div>

            <footer className="flex flex-col items-center gap-6">
               <div className="flex items-center gap-2" role="group" aria-label={`Step ${step + 1} of 3`}>
                  {[0, 1, 2].map((item) => (
                     <span key={item} aria-current={item === step ? 'step' : undefined} className={`h-2.5 rounded-full transition-all duration-300 ${item === step ? 'w-8 bg-foreground' : 'w-2.5 bg-foreground/20'}`} />
                  ))}
               </div>
               {isLastStep ? (
                  <div className="flex w-full items-center gap-3">
                     <Button type="button" variant="ghost" onClick={() => moveTo(1)} className="h-12 px-4">Back</Button>
                     <Button type="button" onClick={needsPermissionAfterInstall ? () => moveTo(1) : onComplete} disabled={!isInstalled} className="h-12 flex-1 gap-2 rounded-xl text-base">
                        {needsPermissionAfterInstall ? 'Grant notifications' : 'Continue to sign in'} <ArrowRight size={18} />
                     </Button>
                  </div>
               ) : (
                  <Button type="button" onClick={() => moveTo(step + 1)} disabled={step === 1 && !canLeavePermissionStep} className="h-12 w-full gap-2 rounded-xl text-base">
                     {step === 1 && needsInstallBeforePermission ? 'Go to install step' : 'Next step'} <ArrowRight size={18} />
                  </Button>
               )}
               {step === 1 && permission !== 'granted' && (
                  <p className="-mt-4 text-center text-xs text-muted-foreground">
                     {needsInstallBeforePermission
                        ? 'Install Seleno, then open the Home Screen app to grant permission.'
                        : 'Grant notification permission to continue.'}
                  </p>
               )}
               {isLastStep && !isInstalled && <p className="-mt-4 text-center text-xs text-muted-foreground">Install Seleno to continue.</p>}
            </footer>
         </div>
      </main>
   );
}
