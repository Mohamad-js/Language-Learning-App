
'use client'

import { useEffect } from "react";
import SignUpPage from "@/app/(auth)/sign-up/page";
import { useAuth } from "@/app/context/AuthProvider";
import { useRouter } from "next/navigation";

export default function Home() {
   const { user } = useAuth();
   const router = useRouter();

   useEffect(() => {
      if (user) {
         router.push('/home');
      }
   }, [user, router]);

   if (user) {
      return null;
   }

   return (
      <div>
         <SignUpPage />
      </div>
   );
}
