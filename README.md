# WhatSnake

A free, open source phone app for southern Africa. Photograph a snake, or another creature, and see what it most likely
is, with percentages, look-alikes and what to do next. It installs from the browser and works with no signal after the
first check.

**It is a guess from a photo.** Never use it to decide that a snake is safe to touch, or how to treat a bite. It does
not know every dangerous snake. Measured accuracy, including how often it misses a dangerous one, is in
[ml/REPORT.md](ml/REPORT.md).

## How it works

- The recognition model runs on the phone. A check costs nothing to run, and it works without signal. When photo storage is connected, people agree to the terms first, and the photos they check are saved to train the next model.
- If dangerous snakes hold a meaningful share of the result, that warning comes first, even when a harmless snake ranks
  higher. The rule is in `src/lib/decide.ts` and has tests.
- Three checks without an account, then Google sign-in. Bite help is never behind sign-in.
- The admin page shows registered users, sign-ups per day, checks, most seen species and answers marked wrong.

## Run it

```bash
npm install
```

```bash
npm run dev
```

The app works without any settings. For sign-in and the admin page, follow
[docs/SETUP-SUPABASE.md](docs/SETUP-SUPABASE.md).

## How it learns

[docs/TRAINING.md](docs/TRAINING.md) explains the training with diagrams. To help add photos, see
[docs/COLLECT-PHOTOS.md](docs/COLLECT-PHOTOS.md).

## Put it online for free

1. Push this repository to GitHub.
2. In the repository, open Settings, then Pages, and set Source to GitHub Actions.
3. Push to `main`, or run the "Test and publish" workflow. The app's address appears on the Pages screen.

## Where things are

| Path | What |
|---|---|
| `src/` | The app |
| `data/species.json` | Names, danger level and identification points for each snake |
| `data/safety.json` | First aid and emergency numbers, each with its source |
| `ml/` | How the model was trained and tested |
| `supabase/` | Database, access rules and their tests |

## Help wanted

- **Snake experts:** review `data/species.json`. It was collected from published sources and no expert has reviewed it yet.
- **Medical reviewers:** review `data/safety.json`, and test-call the numbers.
- **Everyone:** report wrong answers. Do not add other people's photos without their permission.

## Licence

Code: MIT. The model weights and photos have their own terms: see [ml/README.md](ml/README.md) and
`data/reference-photos.json`.
