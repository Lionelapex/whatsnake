# Set up photo sharing, sign-in and the admin page

The app identifies snakes without any of this. There are two parts, and the second is optional:

- **Photo sharing and scan numbers:** steps 1, 2, 3 and 7. No Google account setup needed.
- **Google sign-in, scan history and the admin page:** all steps. You need this to review shared photos as an admin.

It uses Supabase's free plan and, for the second part, a free Google sign-in client. No code is involved. Steps 1 to 3 were run on a
live project in December 2026: sending a photo, keeping strangers out, and removing the photo and its file all worked.
The Google steps come from published guides and were not clicked through. Both companies move things around. If a
name differs, look for the closest match.

Keep a note open while you work. You will collect these (the Google ones only for sign-in):

| What | Looks like | Secret? |
|---|---|---|
| Project URL | `https://abcdefgh.supabase.co` | No |
| Publishable key | `sb_publishable_...` | No, it ends up in the website |
| Google client ID | `1234-abc.apps.googleusercontent.com` | No |
| Google client secret | `GOCSPX-...` | **Yes.** It goes in Supabase only, never in this repository |

You also need the address where the app is hosted, for example `https://your-name.github.io/your-repo/`.
Below it is called **your app address**.

## 1. Create the Supabase project

1. Go to <https://supabase.com/dashboard> and sign up or sign in.
2. Click **New project**. Pick any name, let it generate a database password, and save that password in your password manager.
3. For **Region**, pick the one closest to your users. If no African region is listed, one in Europe is fine.
4. Click **Create new project** and wait until it is ready.

## 2. Create the tables

1. In the left menu open **SQL Editor** and start a new query.
2. Open [`supabase/migrations/20261224000000_init.sql`](../supabase/migrations/20261224000000_init.sql), copy the **whole** file and paste it in.
3. Click **Run**. If Supabase warns that the query is destructive, that is because it removes default permissions. Confirm.
4. You should see **Success. No rows returned**.
5. Open **Storage** in the left menu. There should be a bucket called `photo-contributions`, and it must not say **Public**.

Then do the same with [`supabase/migrations/20261225000000_helpers.sql`](../supabase/migrations/20261225000000_helpers.sql), which adds sign-ups for snake removers and experts.

Run each file once only. "Already exists" the second time means it was already done; nothing is damaged.

## 3. Copy the URL and key

1. Open **Project Settings**, then **API Keys**.
2. On the **Publishable and secret API keys** tab, copy the **publishable** key. Older projects may only have an `anon`
   key, on the **Legacy API Keys** tab. That works too, but Supabase is phasing it out.
3. Copy the **Project URL**. It is under **Data API** in the same settings, or behind the **Connect** button at the top.

Never use a key called **secret** or **service_role** in the app. Those skip every protection.

## 4. Create the Google sign-in client

Only for sign-in. For photo sharing alone, go to step 7.

1. In Supabase, open **Authentication**, then **Sign In / Providers**, then **Google**. Copy the **Callback URL** shown
   there. It looks like `https://abcdefgh.supabase.co/auth/v1/callback`. Leave this tab open.
2. In a new tab, go to <https://console.cloud.google.com/auth/overview>. Create a project if it asks for one.
3. Click **Get started** and fill in the app name and a support email address. For **Audience** choose **External**.
   Users can see the support address, so you may want one that is not your personal address.
4. Open **Clients**, click **Create client**, and choose **Web application**.
5. Under **Authorized JavaScript origins** add your app address without anything after the domain,
   for example `https://your-name.github.io`.
6. Under **Authorized redirect URIs** paste the **Callback URL** from Supabase. It must match exactly.
7. Click **Create**. Copy the client ID and the client secret.
8. Open **Audience** and click **Publish app**, so the status is **In production**. If you leave it on **Testing**,
   only people you list by hand may be able to sign in.

The app only asks for name and email, which are Google's basic permissions. Do not add other permissions (scopes): those
can trigger a review by Google. Uploading a logo can trigger one too. Until Google has verified your branding, its
sign-in page may show the `supabase.co` address instead of your app's name.

## 5. Connect Google to Supabase

1. Back on the Supabase **Google** page, turn on **Enable Sign in with Google**.
2. Paste the client ID and client secret, and click **Save**.
3. Open **Authentication**, then **URL Configuration**.
4. Set **Site URL** to your app address.
5. Under **Redirect URLs** add your app address followed by `**`, for example `https://your-name.github.io/your-repo/**`.
   To test on your own computer, also add `http://localhost:5173/**`.

People can only be sent back to addresses in this list, so do not add any you do not own.

## 6. Two privacy settings

1. In **Authentication**, **Sign In / Providers**, turn off every other way to sign in, including email.
2. In **Authentication**, **Audit Logs**, turn off writing the log to the database. Otherwise a log line with a person's
   email address can stay behind after they delete their account.

## 7. Give the app its settings

The app needs these values when it is built:

```
VITE_SUPABASE_URL=https://abcdefgh.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
VITE_GOOGLE_SIGN_IN=on
```

Leave out the last line until steps 4 to 6 are done. Without it the app hides sign-in and has no limit on checks.


- **On your own computer:** put them in a file called `.env.local` in the main folder.
- **On a host such as Netlify, Vercel or Cloudflare Pages:** add them under environment variables, then deploy again.
- **On GitHub Pages:** in the repository open **Settings**, **Secrets and variables**, **Actions**, **Variables**, and add
  them. The deploy workflow has to pass them to its build step.

They are built into the site, so a change only shows after a new build.

## 8. Make yourself admin

1. Open the app and sign in with Google once. This creates your account.
2. In the Supabase **SQL Editor**, run this with your own email address between the quotes:

```sql
update public.profiles set is_admin = true
where id = (select id from auth.users where lower(email) = lower('YOUR-EMAIL-HERE'))
returning display_name, is_admin;
```

3. You should get one row with `is_admin` = `true`. No rows means nobody has signed in with that address yet.
4. Reload the app. The admin page is now there.

Do not save your address in the repository. To remove an admin, run the same with `false`. This is the only way to make an
admin; the app itself cannot do it.

## 9. Check that it works

- In a private window, scan while signed out. The admin total goes up by one, under anonymous.
- In Supabase, open **Storage**, `photo-contributions`: the shared photo is there. Remove your shared photos in the app
  and look again: it should be gone. **Do this test before you invite anybody.** If the file is still there, removing
  photos only works through the clean-up in step 10, so run that often and tell us.
- Sign in, scan again, and check that the scan is in your history.
- Sign in with a second Google account. It must not see your history or the admin page.

## 10. Shared photos: review, clean up, export

**Review.** Every photo waits until an admin confirms which animal it is. Only confirmed photos are used for training or counted
on the map.

**The secret key.** The two scripts below need it. In Supabase open **Project Settings**, **API Keys**, and copy a
**secret** key (`sb_secret_...`). It can read and delete everything, so keep it in your password manager. Never put it in
a file in this folder, in a setting that starts with `VITE_`, or in a chat.

In a terminal in the main folder, after `npm install` (Mac or Linux):

```
export SUPABASE_URL=https://abcdefgh.supabase.co
read -rs SUPABASE_SECRET_KEY && export SUPABASE_SECRET_KEY
```

After the second line paste the key and press Enter. Nothing appears on the screen, and that is right.

**Clean up, once a week.** When people remove their photos, the app deletes the files straight away. If that fails, for
example because the connection dropped, this deletes the files that were left behind:

```
node supabase/scripts/purge-photos.mjs --dry-run
node supabase/scripts/purge-photos.mjs
```

The first line only shows what would go. Add `--rejected` to also delete photos you rejected.

**Export for training.** This saves the confirmed photos and a list, `photos.csv`, in `ml/contributed`:

```
node supabase/scripts/export-photos.mjs
```

Run it again before every training run. It also deletes photos from that folder that were removed by their owners since
the last time. If you copied the folder elsewhere, delete the old copy. The list contains places, so do not publish it.

**Space.** The free plan has 1 GB for files. The app stops accepting photos at 700 MB. To change that, run this in the
SQL Editor (the number is in bytes):

```sql
update private.photo_settings set max_total_bytes = 500000000;
```

To make room, export the photos first and keep the export safe. There is no script yet that deletes photos after exporting.

## What is stored

| | |
|---|---|
| In our tables | Display name, date joined, last seen; per scan the possible species with percentages, date, camera or upload, and feedback |
| By Supabase's sign-in | What Google sends: email address, name and profile picture link. Supabase needs it to recognise people |
| Sign-ups of snake people | What they filled in: name, number, area, place rounded to about 11 km, and, if they want to be thanked, a link and a small picture. See [SNAKE-PEOPLE.md](SNAKE-PEOPLE.md) |
| Shared photos | The photo, the app's guess, the date, which terms were agreed to and when, and the place rounded to about 1 km if there is one. Linked to the account, or to the phone's random number when signed out |
| Never | Photos that were not shared, exact locations |
| Signed-out scans | Linked to a random number made on the phone, never to a name, also not after signing in |

**Places** are only visible to admins. Approved experts see a rough area of about 55 km. Everybody else can ask which species were confirmed in an area, and gets counts
without a position. Sightings are first moved to the middle of a square of up to 28 km, and a species only shows once 3 different
devices or accounts reported it there.

**Removing shared photos** takes effect in two steps. At once: the photo is no longer reviewed, exported or counted, and its
place and its link to the person are blanked. Normally within seconds, at the latest at the next clean-up (step 10): the image file is
deleted. Copies you exported earlier go when you run the export again. A model that was already trained keeps what it learned.

**Delete my account** in the app removes the sign-in record, the profile and all that person's scans at once, and removes the
photos shared with that account in the same two steps. Photos shared while signed out are not part of the account: remove those first with
the remove button.
Supabase and Google keep technical logs of their own for a limited time, as described in their privacy policies.

## When the free project pauses

Supabase pauses free projects after about 7 days with little activity. A paused project loses no data, but sign-in, history and the
admin page stop working. Identifying snakes and the emergency numbers keep working, and phones hold up to 50 scans to send later.

To wake it, open the project in the Supabase dashboard and click **Restore project**. Do not leave it for long: after a
certain time (sources say from 90 days to a year) it can no longer be restored that way. Supabase emails the project's
owner about pausing, so use an address you read.

### Optional: keep it awake

A busy app stays awake by itself. For a quiet one, GitHub can send a tiny request twice a week. We have not added this;
to use it, create the file `.github/workflows/keep-alive.yml` with the text below, and add the two values from step 7
under **Settings**, **Secrets and variables**, **Actions**, **Variables**.

```yaml
name: Keep Supabase awake
on:
  schedule:
    - cron: '23 4 * * 1,4' # Mondays and Thursdays
  workflow_dispatch:
permissions: {}
jobs:
  ping:
    runs-on: ubuntu-latest
    steps:
      - run: |
          curl --fail --silent --show-error --retry 3 \
            -X POST "$URL/rest/v1/rpc/ping" \
            -H "apikey: $KEY" -H "Content-Type: application/json" -d '{}'
        env:
          URL: ${{ vars.VITE_SUPABASE_URL }}
          KEY: ${{ vars.VITE_SUPABASE_ANON_KEY }}
```

Supabase does not promise that this prevents a pause. GitHub also switches off scheduled jobs in a public repository after
60 days without activity; you can switch it on again on the **Actions** tab.

## Limits on fake data

The publishable key is public, so anyone can send made-up signed-out scans. The database refuses more than:

| | Per hour | Per day |
|---|---|---|
| One device, signed out | 20 | 60 |
| Everybody signed out, together | 1,000 | 5,000 |
| One signed-in person | 120 | 500 |

Feedback on signed-out scans has its own limits: 30 per hour for one device, and 1,000 per hour or 5,000 per day for
everybody together. It can only be given from the same device, within 7 days of the scan.

Shared photos: 10 per hour and 30 per day for one signed-out device, 20 and 60 for one signed-in person, and 200 and
1,000 for everybody together.

Past a limit the app keeps working and sends the scan later. A determined person could still skew the anonymous numbers
up to the daily limit, so read them as an indication. The limits are in `record_scan` and
`set_anon_feedback` in the migration file.

If the database fills up, this removes signed-out scans older than a year:

```sql
delete from public.scans where user_id is null and created_at < now() - interval '1 year';
```

## For developers

`bash supabase/tests/run.sh` tests the tables, permissions and numbers on a temporary local PostgreSQL
(`sudo apt install postgresql`). `node --test supabase/tests/scripts.test.mjs` tests the two photo scripts against a
stand-in server. Neither touches your Supabase project.
