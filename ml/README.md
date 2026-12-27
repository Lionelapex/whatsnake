# The recogniser

An image classifier that runs in the browser. It sorts a square photo into 217 classes: 199 snake species from mainland
Africa and Madagascar, "a snake not on our list", and 17 other groups (lizard, gecko, frog, spider, object or plant, ...).
Test results, thresholds and weak spots are in [REPORT.md](REPORT.md).

## Train it again

`photos.csv.gz` is the list for round 4, the model in the app. The list has 55,733 training photos. Rounds 2 and 3 used 54,595
photos from the earlier list, and round 1 used 34,544. The validation and test photos are the same in all rounds, so the scores can be compared.

    python -m venv .venv && . .venv/bin/activate          # Windows: .venv\Scripts\activate
    pip install -r requirements.txt
    python run_all.py --workdir ~/whatsnake-ml --device auto --batch 48 --epochs 5

This downloads the photos in `photos.csv.gz` (about 7 GB) and the starting weights (170 MB), trains, exports to
`public/model/` and evaluates. Run the same command again after an interruption: finished steps are skipped and training
resumes from its last checkpoint (every 600 steps). To train again from the start, use another `--name`.

- `--device auto` uses a GPU when PyTorch sees one, otherwise the CPU. Mixed precision is on for both.
- Out of GPU memory: lower `--batch`.
- `--init NAME` starts from an earlier result, `NAME.pt` in the work folder. `--extra LIST.csv PHOTOS.zip` adds your own photos.
- To add a new animal, follow [Teach the model a new animal](../docs/ADD-ANIMALS.md).
- `--refresh-data` picks new photos from the current iNaturalist tables. It streams 35 GB, needs bash, curl, zcat, awk and
  mawk, and can change `classes.json`. Photographers in `observer_splits.csv.gz` stay in the same split.

The published model has extra steps that `run_all.py` does not do. In round 1, `06_probe.py` made the starting last layer, and
`15_interpolate.py` blended 80% of the fine-tuned weights with 20% of that starting model. Round 2 trained 3 more epochs from that
result (`07_finetune.py` with `--init`, `--lr 8e-5` and `--freeze 4`), and `15_interpolate.py` then blended 60% of round 2 with 40% of
round 1. Round 3 did the same again from the round 2 model with a photo size of 320, and blended 60% of round 3 with 40% of round 2.
Round 4 did the same from the round 3 model with more photos, and blended 60% of round 4 with 40% of round 3. Its evaluation was run
with a highest warning threshold of 0.035 (`09_evaluate.py`, last argument). Round 3 used 0.05. `run_all.py` also does not rewrite REPORT.md; `16_report.py` does.

### On a graphics card

A GPU makes a longer and larger run practical. Things to try, in this order: `--epochs 15` with `--freeze 0`; a larger
picture with `--backbone hieradet_d_small_dino-v2-inat21 --size 384` (more detail, and about twice the work on the phone);
distilling from a larger teacher such as `rope_vit_reg4_b14_capi-inat21` (`07_finetune.py --teacher`, soft targets as an npz
file with `p` and `photo`; there is no script that makes that file yet).

**AMD cards (for example RX 6800 XT).** Use Linux and the ROCm build of PyTorch: install ROCm as AMD describes, then install
`torch` and `torchvision` from the ROCm index that pytorch.org shows, instead of the versions in `requirements.txt`. ROCm
appears to PyTorch as `cuda`, so `--device auto` finds it. Check with
`python -c "import torch; print(torch.cuda.is_available(), torch.cuda.get_device_name(0))"`.
On Windows, ROCm support in PyTorch for RX 6000 cards is not official. **None of this has been tested on any GPU**: the
published model was trained on 3 CPU cores.

After you publish a new model, make a small copy of the PyTorch weights for the website with `19_share_weights.py`, put it in
`public/about/files/`, and remove the old one. Also update the scores, the date and the file names on the project page (`public/about/index.html` and
the rounds in `public/about/about.js`), and run `python3 scripts/build-about-pages.py` for the counts on the other pages.

## How it works

| Step | Script |
|---|---|
| Filter the iNaturalist open data tables | `01_fetch_metadata.sh` |
| Choose classes and photos, split by photographer | `02_select.py`, `region.py`, `danger.py` |
| Everyday objects and people from Open Images | `02b_openimages.py` |
| Download, drop near-duplicates and unsuitable licences | `03_download.py`, `04_clean.py`, `14_photo_list.py` |
| Add more training photos later, leaving the test photos alone | `17_more_photos.py` |
| Add training photos from a ZIP and a list | `18_add_folder.py` |
| Compare backbones with a linear head | `05_embed.py`, `06_probe.py` |
| Fine-tune | `07_finetune.py` |
| Blend with the starting model | `15_interpolate.py` |
| Export to ONNX, evaluate, write REPORT.md | `08_export.py`, `09_evaluate.py`, `metrics.py`, `16_report.py` |
| Reference photos | `10_reference_candidates.py`, `11_reference_pick.py`, `reference_picks.json` |
| BioCLIP 2 comparison | `12_bioclip_compare.py` |
| Make the PyTorch weights small enough to share | `19_share_weights.py` |
| Parity test in WASM | `13_fixtures.py`, `check_wasm.mjs`, `fixtures/` |

- Splits are by photographer: nobody's photos are in more than one of train, validation and test. Validation and test photos
  of snakes were taken in Africa, except the escaped-pet photos used for "a snake not on our list".
- Rare classes are sampled more often in training (class size to the power -0.4).
- Temperature and thresholds are chosen on validation photos only.
- Danger levels come from `data/species.json`. Evaluation stops if a class has no entry there.
- Weights are stored as 8-bit numbers and expanded to 32-bit when the model runs. That keeps the download small without
  needing 8-bit maths in the browser.
- `not_covered.json` lists African species with too few photos to train on, dangerous ones first.

## Licences

- **Code in this folder:** GNU AGPL, version 3, with the terms in [NOTICE](../NOTICE), like the rest of the repository.
- **Trained weights (`public/model/model.onnx`): CC BY-NC 4.0.** Most training photos are licensed for non-commercial use, so
  the weights are too. A commercial version needs a model trained without the CC BY-NC photos.
- **Starting weights:** [birder-project/hieradet_d_small_dino-v2-inat21](https://huggingface.co/birder-project/hieradet_d_small_dino-v2-inat21),
  Apache-2.0, trained by its authors on iNaturalist 2021.
- **Photos:** iNaturalist open data and Open Images V7. Every photo with its licence, photographer id and page is listed in
  `photos.csv.gz`; counts are in `photo_licences.csv`. Round 4 trained on 48,120 CC BY-NC, 6,402 CC BY, 1,210 CC0 and 1 CC BY-NC-ND photos
  from it.
  Apart from that one, the no-derivatives and share-alike photos in this list are used for testing only. Round 4 also trained on 263 photos from
  other sources, some with other or unstated licences. They are not in this repository and are not shown in the app.
