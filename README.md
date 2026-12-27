This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Production update notifications

Production Vercel builds send a `Seleno Update` push notification to saved PWA subscriptions after the build succeeds only when the version in `src/app/lib/version.json` differs from the currently deployed version. Update the version, titles, and update descriptions for each release. Code changes that keep the same version do not trigger a broadcast.

Quiz completion notifications go only to subscriptions marked as admin. Run `database/supabase_push_subscriptions.sql` in Supabase after updating it so the `is_admin` column is available. The admin account's existing subscription is marked the next time that account opens Seleno with notifications allowed.

Daily quiz reminders run at 09:00 UTC through the Vercel Cron configured in `vercel.json`. Set `CRON_SECRET` in Vercel Production. Signed-in users' push subscriptions are associated with their account, and their quiz answer activity is recorded so users with quiz activity in the previous 24 hours are skipped. Run the updated Supabase SQL file to add the `user_id`, `last_quiz_reminder_at`, and `quiz_activity` schema used by this job.

Add `PUSH_NOTIFICATION_ADMIN_KEY` to the Vercel Production environment so it is available during the build and to the running API. The Vercel runtime also needs `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` configured for push delivery and subscription lookup. Local and preview builds skip the broadcast. Broadcast errors are logged without failing deployment.

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
