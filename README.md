# Bible 365

A web app that helps people finish the Bible in 2027. It gives each person a mix of Old Testament, New Testament and a Psalm or Proverb from Monday to Saturday, sends as many reminders a day as they ask for, and keeps a streak with one free day a month.

## Run it

Needs Node 22.18 or later, Docker and the [Supabase CLI](https://supabase.com/docs/guides/local-development).

```sh
npm install
supabase start          # prints the local URL and key
# put them in .env.local as VITE_SUPABASE_URL and VITE_SUPABASE_KEY
npm run dev
npm test
```

## Put it live

1. **Database.** Apply `supabase/migrations`. In Supabase, under Authentication, turn "Confirm email" off. The built-in email service only sends to the project's own team, so new readers would never get the confirmation.
2. **Reminders.** Deploy `supabase/functions/send-reminders` with JWT verification off (it checks its own secret). Then tell the database where it is:

   ```sql
   insert into private.config values
     ('function_url', 'https://YOUR-PROJECT.supabase.co/functions/v1/send-reminders'),
     ('subject', 'https://YOUR-APP-ADDRESS');
   ```

   Call the function's address once. It answers `no`, and creates the keys that browsers need for notifications.
3. **App.** `src/config.ts` already holds the live project address and its publishable key, which is safe to show. Import the repository in Vercel, which needs no extra settings, or host the `dist` folder that `npm run build` makes.

4. **Google sign-in.** In Google Auth Platform, publish the app and create a Web client whose redirect address is `https://YOUR-PROJECT.supabase.co/auth/v1/callback`. Put its ID and secret in Supabase under Authentication, and set the Site URL there to the app's address. The app shows whichever ways of signing in are switched on in Supabase.

5. **First admin.** Once you've signed in to the app, run this in Supabase's SQL editor. Admins get an extra page where they can see everyone's progress, delete accounts and make other people admins.

   ```sql
   insert into private.admins (user_id) select id from auth.users where email = 'YOU@EXAMPLE.COM';
   ```

## Things to know

- **Do not change how `src/lib/plan.ts` divides the readings once people have started.** Ticks are saved by date and position, so a different division would move them to other chapters.
- The database sends reminders every minute from each person's own time zone, and stays quiet once they finish the day.
- iPhones only allow notifications after the app is added to the Home Screen. The app explains this.
- A free Supabase project can pause after about a week with very little use.
- `scripts/build_bible.py` makes the files in `public/bible` and `src/data/structure.json`.

## Bible text

- King James Version, from [aruljohn/Bible-kjv](https://github.com/aruljohn/Bible-kjv).
- World English Bible, from [TehShrike/world-english-bible](https://github.com/TehShrike/world-english-bible). The World English Bible is in the public domain.
