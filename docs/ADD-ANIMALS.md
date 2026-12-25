# Teach the model a new animal

You can add an animal to WhatSnake yourself. You collect photos, train the model on them, and send in the result with a pull request. This guide is for people who can use Python and a terminal. You do not need to train a model to help: a good list of photos is already a big step.

## What we need most

1. **Dangerous snakes with few photos.** The page [These snakes need photos](https://lionelapex.github.io/whatsnake/about/take-part/) lists them.
2. **African snakes that the model cannot name yet.** They are in [`ml/not_covered.json`](../ml/not_covered.json), the dangerous ones first.
3. **Snakes from East, West, Central and North Africa.** Most of our photos come from the south.
4. **Other animals, such as scorpions and spiders.** The model now sees only "Scorpion" or "Spider", not which kind. The app still treats every named animal as a snake, so the app needs a change too. Please talk to us first, because this is a bigger job.

## 1. Tell us what you want to add

[Open an issue with the form "New animal"](https://github.com/Lionelapex/whatsnake/issues/new?template=5-new-animal.yml). Then two people do not do the same work, and we can tell you early if there is a problem.

## 2. Collect the photos

[iNaturalist](https://www.inaturalist.org) is the best place to start. Use sightings marked "Research Grade", because other people have confirmed the name.

- **Real photos only.** No drawings, no AI pictures, no screenshots.
- **Only photos you may use:** your own, or photos with the licence CC0, CC BY or CC BY-NC. Write down the photographer and the page of every photo.
- **Many different photographers and places.** Fifty photos by twenty people teach more than fifty photos by one person.
- **Never go closer to a snake for a photo.** Stay at least 5 metres away and zoom in. Never catch or hold one.
- **No people, faces or house numbers** in the picture.

A few dozen photos can be enough to start. More than 100 is much better.

## 3. Get everything ready

Fork the project and start a branch, as [CONTRIBUTING.md](../CONTRIBUTING.md) explains. You need Python, about 10 GB of free space, and preferably a graphics card. Then run these commands:

```bash
cd ml
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
mkdir -p ~/whatsnake-ml
curl -L -o ~/whatsnake-ml/whatsnake-round-3.pt https://lionelapex.github.io/whatsnake/about/files/whatsnake-round-3.pt
```

The last line downloads the weights of the live model, about 68 MB. You start from there, so the model keeps what it already knows. On Windows, use Git Bash and write `source .venv/Scripts/activate` in the third line.

## 4. Add your animal to the lists

**`ml/classes.json`** holds the animals that the model knows. Add new ones **at the end**, and do not change the order of the others. The `id` is the number in the address of the animal's iNaturalist page.

```json
{"id": "12345", "scientificName": "Genus species", "note": "added by YOUR-GITHUB-NAME"}
```

**`data/species.json`** holds the facts and the danger level. Copy the entry of a similar snake and change every part of it. If you are not sure how dangerous a snake is, do not guess: write that in your pull request. Training stops if a snake has no entry here.

**`ml/photos.csv.gz`** is the list of photos. Add one line for each photo and leave the old lines as they are:

| Column | What goes in it |
|---|---|
| `photo` | A number or name that no other photo has |
| `cls` | The same `id` as in `classes.json` |
| `split` | `train`, `val` or `test` |
| `region` | `southern`, `east`, `central`, `west`, `north` or `madagascar`. Empty if it was not taken in Africa |
| `observed_on` | The date, such as `2026-12-25` |
| `observer` | The photographer |
| `lic` | `CC0`, `CC-BY` or `CC-BY-NC` |
| `url` | A direct link to the picture file |
| `source` | The page of the photo |

Give about 70% of the photographers to `train`, 15% to `val` and 15% to `test`. **All photos by one photographer must be in the same part.** If a photographer is already in the list, use the part they already have. Otherwise the test is not honest.

This adds the lines from your own file `new.csv`, which needs the same columns:

```bash
python -c "import pandas as pd; r=lambda f: pd.read_csv(f,dtype=str,keep_default_na=False); pd.concat([r('photos.csv.gz'),r('new.csv')]).to_csv('photos.csv.gz',index=False)"
```

## 5. Train

Choose a short name for your model. This example uses `my-model`.

```bash
python run_all.py --workdir ~/whatsnake-ml --init whatsnake-round-3 --size 320 --epochs 3 --lr 8e-5 --freeze 4 --name my-model --out models/my-model
```

The first run downloads about 7 GB of photos. On a normal computer without a graphics card, training can take more than a day. If it stops, run the same command again, and it carries on. If the graphics card runs out of memory, add `--batch 16`.

At the end, `models/my-model` holds `model.onnx` and `labels.json`. The scores are in `labels.json`.

## 6. Send it in

Put these files in `ml/models/my-model`:

| File | What it is |
|---|---|
| `model.onnx` | Your model, about 35 MB. GitHub refuses files over 100 MB |
| `labels.json` | The names, the settings and the scores |
| `classes.json` | A copy of your changed list of animals |
| `new.csv` | The photos you added |
| `species.json` | Only the entries that you added or changed |
| `MODEL.md` | What you trained and how. [Copy the form](../ml/models/README.md) |

Send in only this folder. Do not send your changed `ml/classes.json`, `ml/photos.csv.gz`, `data/species.json`, `ml/REPORT.md` or anything in `public/model`, because those belong to the model that is live now. Do not add the photos themselves. Run this from the main folder of the project:

```bash
git add ml/models/my-model
git commit -m "Add a model that knows YOUR ANIMAL"
git push -u origin YOUR-BRANCH
```

Then open the pull request and fill in the form. Keep your `.pt` file in `~/whatsnake-ml`. If we use your model, we will ask you for it, so that the next round can start from it.

**No graphics card?** Send in the folder with only `new.csv`, `species.json` and `MODEL.md`. Then we can use your photos in the next training round.

## What happens next

1. **We check the photos:** the names, the licences and the danger levels.
2. **We test your model ourselves** on the same 9,219 photos as the live model. Your own scores help, but they do not decide.
3. **It goes into the app only if it is better,** and only if it does not miss more dangerous snakes. If it is not good enough yet, your photos can still help the next round.

Merging your pull request does not change the app. People trust the app with a dangerous question, so that last step is always done by hand.

The model is shared under the licence CC BY-NC 4.0, like the live one. We thank you by name for your help, unless you do not want that.
