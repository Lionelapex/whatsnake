# Snake removers, experts and other helpers

Anyone can sign up in the app, free of charge, under **My checks**, then **Join in**. This guide is for the owner of the app, who approves them.

## What people can sign up for

- **I remove snakes.** Their name, number, area and rough place show to everyone under Bite help, the closest first. If nobody within about 150 km has signed up, the app shows the numbers it already had.
- **I can name snakes from photos.** They see photos from the app one by one and say what each one shows.
- **I help in another way.** For people who write code, share photos or spread the word.
- **Thank me by name.** Their name, country, link and picture show on the Thank you page.

Nothing shows or opens until you approve it. If somebody changes their sign-up, it waits for you again, so an approved number cannot be swapped in secret.

## Make yourself the owner, once

1. Open the app on your own phone and sign up under **Join in**.
2. Open your project on [supabase.com](https://supabase.com/dashboard), then **Table Editor**, then the `helpers` table.
3. In your own row, set `is_owner` to `true` and `status` to `approved`, and save.
4. Open **Join in** in the app again. There is now a button **Approve sign-ups**.

Only do this for your own row. An owner sees every number.

## Approve somebody

Call or message the person first, with the buttons beside their name. Ask what they do, how long they have done it and who can confirm it. Then tap **Approve** or **Refuse**. You can take somebody off again later.

## How a photo gets its name

Two experts must give the same name, and they must outnumber those who disagree. The photo then counts as confirmed and can be used for training. When two experts agree that there is no animal, the photo is set aside. One expert is enough to take away a photo that shows a person, a home or a number plate.

## Which photos everyone can see

The page **Photos from the app** only shows a photo after an approved expert has looked at it and named an animal in it, and only if the sender agreed to the terms of 25 December 2026 or later. It never shows who sent it, where or when.

## No passwords

The app makes a random key on the phone when somebody signs up. The database only keeps a fingerprint of that key. Whoever has the key can change that sign-up, so people should not share the private link that moves it to another phone. If a phone is lost, take the old sign-up off and let the person sign up again.

## For developers

The tables and rules are in `supabase/migrations/20261225000000_helpers.sql`. The function `supabase/functions/photos-to-name` gives out the pictures. Deploy it with "verify JWT" off, because it checks the caller itself:

```bash
supabase functions deploy photos-to-name --no-verify-jwt
```
