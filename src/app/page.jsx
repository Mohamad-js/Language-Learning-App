
'use client'

import { useEffect, useState } from "react";
import SignUpPage from "@/app/(auth)/sign-up/page";
import { useAuth } from "@/app/context/AuthProvider";
import { useRouter } from "next/navigation";
import WelcomeOnboarding from '@/components/onboarding/WelcomeOnboarding';

const WELCOME_KEY = 'selenophile-welcome-completed-v1';

export default function Home() {
   const { user } = useAuth();
   const router = useRouter();
   const [welcomeComplete, setWelcomeComplete] = useState(null);

   useEffect(() => {
      setWelcomeComplete(localStorage.getItem(WELCOME_KEY) === 'true');
   }, []);

   useEffect(() => {
      if (user) {
         router.replace('/home');
      }
   }, [user, router]);

   if (user || welcomeComplete === null) {
      return null;
   }

   if (!welcomeComplete) {
      return (
         <WelcomeOnboarding onComplete={() => {
            localStorage.setItem(WELCOME_KEY, 'true');
            setWelcomeComplete(true);
            router.replace('/sign-up');
         }} />
      );
   }

   return (
      <div>
         <SignUpPage />
      </div>
   );
}
