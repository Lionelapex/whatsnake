# Build contract (shared by everyone working on this repo)

**Product.** WhatSnake. Free, open source, mobile-first installable web app (PWA). Photograph or upload a snake (or other
creature) and get the likely species with percentages, plus what to do next. Main audience: people in South Africa and
southern Africa who find a snake in the yard, e.g. members of the "Snakes of Southern Africa" Facebook group.

**Safety rules (not negotiable).**
- Never tell anyone a snake is safe to touch. The advice is the same for every result: keep away, do not kill or catch it.
- If any dangerous species has a meaningful share of the probability, show that ahead of the top match.
- Low confidence is shown as "not sure", never dressed up. No invented accuracy numbers: only numbers measured by `ml/`.
- Emergency help is always reachable, signed in or not, scans used up or not.
- Every phone number and medical statement has a source URL and a date checked.

**Architecture.** Vite + React + TypeScript static PWA. The classifier runs on the phone (onnxruntime-web, WASM), so
recognition costs nothing and works offline. Photos never leave the phone unless the user chooses to contribute one.
Supabase free tier for Google sign-in, scan history metadata, admin stats. App must run fully with no Supabase env vars
(sign-in then shows as not set up). 3 scans without an account, then Google sign-in.

**Key.** Species are keyed everywhere by iNaturalist taxon id, as a string, e.g. "30851" = Bitis arietans.
Non-snake classes are keyed "group:<slug>", e.g. "group:lizard".

**Files and owners**
- `data/species.json` (species agent): array of
  `{ "id", "scientificName", "commonName", "otherNames":[], "afrikaansName"|null, "family",
     "danger":"deadly"|"dangerous"|"mild"|"harmless"|"unknown", "venomType":string|null, "medicalNote":string|null,
     "adultLengthCm":[min,max]|null, "lookFor":[2-4 short plain identification points], "habitat":string,
     "range":string, "behaviour":string, "confusedWith":[ids], "sources":[urls] }`
  danger: deadly = has potential to kill people; dangerous = medically significant bite, needs hospital;
  mild = mild venom, no serious effects expected; harmless = no venom of medical relevance.
- `data/groups.json` (species agent): `{id:"group:..", name, description, danger, note}`
- `data/safety.json` (species agent): `{ emergency:[{name,phone,country,note,source,checked}], bite:{do:[],dont:[]},
  spitInEyes:[], seenSnake:[], sources:[] }`
- `data/reference-photos.json` + `public/species/<id>.webp` (ml agent): id -> `{file, credit, license, sourceUrl}`; CC0 / CC-BY only, credit required
- `public/model/model.onnx`, `public/model/labels.json` (ml agent): labels =
  `{version, input:{size,mean,std,layout:"NCHW",resize:"..."} , temperature, classes:[{id,scientificName|name}], metrics:{...}}`.
  Model output: raw logits [1,N] in the order of `classes`. Input float32 RGB.
- `supabase/` (backend agent): migrations, policies, tests, setup guide. `src/lib/backend/` typed client wrapper.
- `src/` other than the above (frontend, lead). `docs/NAME.md` (naming agent).

Do not commit or push; the lead does. Stay inside your own paths. Never put anyone's email or keys in the repo.
