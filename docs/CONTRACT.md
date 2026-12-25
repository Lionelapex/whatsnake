# Safety rules and data format

This page has the rules that every change must follow, and explains how the data files are built.

## Safety rules

These are not negotiable.

- Never tell anyone that a snake is safe to touch. The advice is the same for every result: keep away, and do not kill or catch it.
- If dangerous snakes hold a meaningful share of the percentages, show that ahead of the top match.
- Low confidence is shown as "not sure" and never dressed up. Never invent accuracy numbers. Only use numbers that were measured by the scripts in `ml/`.
- Emergency help is always reachable, signed in or not, with checks left or not.
- Every phone number and medical statement has a source link and a date on which it was checked.

## How the app is built

- The app is a website made with Vite, React and TypeScript, and it can be installed on a phone (a PWA).
- The model runs on the phone with ONNX Runtime Web. A check costs nothing to run and works without signal after the first download.
- Supabase is optional. It stores photos that people agreed to share, and handles sign-in, scan numbers and the admin page. The app must always work without any Supabase settings.
- When Google sign-in is switched on, people get 3 checks without an account.

## Names for snakes and groups

Every snake has the same key everywhere: its iNaturalist taxon id, written as text. For example, `"30851"` is *Bitis arietans*, the puff adder. Groups that are not one snake use `group:` and a short name, such as `"group:lizard"`.

## Danger levels

| Level | Meaning |
|---|---|
| `deadly` | Has the potential to kill people |
| `dangerous` | A medically significant bite that needs a hospital |
| `mild` | Mild venom, no serious effects expected |
| `harmless` | No venom of medical relevance |
| `unknown` | Not enough is known |

The level describes a bite. It never means that a snake may be touched.

## Data files

### `data/species.json`

A list with one entry for each snake.

| Field | What is in it |
|---|---|
| `id` | The iNaturalist taxon id, as text |
| `scientificName`, `commonName`, `family` | Names |
| `otherNames` | A list of other common names |
| `afrikaansName` | Text, or `null` |
| `danger` | One of the levels above |
| `venomType`, `medicalNote` | Text, or `null` |
| `adultLengthCm` | Smallest and largest usual adult length, such as `[130, 250]`, or `null` |
| `lookFor` | Two to four short, plain points to recognise the snake by |
| `habitat`, `range`, `behaviour` | Text |
| `confusedWith` | A list of ids of look-alikes |
| `sources` | A list of links |

### `data/groups.json`

A list with `id`, `name`, `description`, `danger` and `note` for each group that is not one snake.

### `data/safety.json`

- `emergency`: phone numbers, each with `kind`, `country`, `name`, `phone`, `note`, `source` and `checked` (the date).
- `bite`: first aid, with a `do` list and a `dont` list.
- `spitInEyes` and `seenSnake`: steps for those situations.
- `sources`: where the advice comes from.

### `data/reference-photos.json` and `public/species/`

One entry for each picture, under the id of the snake, with `file`, `credit`, `license`, `sourceUrl` and `changes` (what was done to the picture). Only CC0 and CC BY pictures are allowed, and the credit is required.

### `data/regions.json`

Made by `scripts/build-map-data.py`. Do not edit it by hand.

- `checked`: the date on which the reports were downloaded.
- `regions`: one entry for each province or country, with `id`, `name`, `country`, `rings` (the outline) and `snakes` (the number of reports for each snake id, where 0 means known from books only).

Only totals for wide regions are allowed here. Never add the place of a single snake: it can lead collectors to rare snakes. The page must always say that a snake that is not listed can still be there.

### `public/model/`

- `model.onnx` is the model. It takes a colour photo as numbers and gives one raw score for each class, in the order of `classes` in `labels.json`.
- `labels.json` holds the version, the photo size and colour settings, the `temperature` that turns scores into percentages, the `thresholds` for the red warning and the wording, the list of `classes`, and the test scores in `metrics`.

The scripts in `ml/` make both files. Do not edit them by hand.
