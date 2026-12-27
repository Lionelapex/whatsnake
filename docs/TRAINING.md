# How WhatSnake is trained

WhatSnake looks at a photo and says which African snake it most likely is. This page shows how it learns, first in
plain words and then in technical detail.

**Where things stand on 27 December 2026:** four rounds of training are finished, and the fourth one is running in
the app as a test version. It is not good enough to rely on yet. All scores are in [ml/REPORT.md](../ml/REPORT.md).

## The whole picture

```mermaid
flowchart TD
    A[Collect labelled photos] --> B[Clean them]
    B --> C[Split into three piles]
    C --> D[Pick a starting model]
    D --> E[Train on African snakes]
    E --> F{Good enough on<br/>practice photos?}
    F -- No --> G[Fix weak snakes:<br/>more photos, more training]
    G --> E
    F -- Yes --> H[Final exam on photos<br/>it has never seen]
    H --> I[Shrink it to fit a phone]
    I --> J[Add it to the app]
    J --> K[People check photos]
    K --> L[Experts confirm the names]
    L --> A
```

It is like teaching someone who already knows animals to recognise African snakes. You show them thousands of named
photos, correct every mistake, and then test them on photos they have never seen.

## Step 1: Collect photos

```mermaid
flowchart LR
    A[iNaturalist<br/>wildlife photos] --> E[(Training photos)]
    B[Open Images<br/>people, pets, objects] --> E
    C[Photos from the app<br/>coming soon] --> D{Name confirmed<br/>by an expert?}
    F[Photos collected<br/>by hand or by AI search] --> D
    D -- Yes --> E
    D -- No --> G[Left out]
```

Every photo needs a correct name. The app's own guess never counts as a name, or it would learn its own mistakes.

The model also learns what is *not* a snake, such as lizards, worms, spiders, frogs, pets and garden hoses.

## Step 2: Clean and split

```mermaid
flowchart TD
    A[Photos downloaded] --> B[Remove broken files<br/>and near copies]
    B --> C[71,351 photos kept]
    C --> D[55,996 for learning]
    C --> E[5,958 for practice tests]
    C --> F[9,219 for the final exam]
    C --> G[178 of rare snakes<br/>it was never taught]
```

- **Learning:** the model sees these again and again.
- **Practice tests:** used to compare versions and choose settings.
- **Final exam:** used only at the end, so the score is honest.
- **Rare snakes:** used to see whether it says "not sure" when it should.

All photos by one photographer go into the same pile. Otherwise the model could score well just by remembering a
background.

## Step 3: Pick a starting model

We do not start from nothing. We start from a model that already learned about 10,000 kinds of animals and plants, and
test which one learns snakes best.

| Starting model | Right first time | Right in top three | Result |
|---|---|---|---|
| ResNet-50 | 50% | 72% | Not chosen (southern Africa photos only) |
| Hiera small | 58% | 77% | Chosen (all of Africa) |

These are for snake photos, before the main training.

## Step 4: The main training

```mermaid
flowchart TD
    A[Take 48 photos] --> B[Change them a little:<br/>crop, flip, light, colour]
    B --> C[The model guesses each snake]
    C --> D[Compare with the real names]
    D --> E[Adjust the model slightly]
    E --> F{All photos seen<br/>enough times?}
    F -- No --> A
    F -- Yes --> G[Trained model]
    E -. now and then .-> H[Practice test<br/>and save a copy]
```

Rare snakes are shown more often than their share of photos, so that puff adders do not drown out a rare viper.

## Step 5: The final exam

We measure four things, and the last two matter most:

1. How often the first answer is right.
2. How often the right snake is in the top three.
3. How often a dangerous snake is shown as something harmless.
4. How often the app gives **no** warning for a dangerous snake.

```mermaid
flowchart TD
    A[Photo] --> B[Percentage for every snake]
    B --> C{Real chance that it<br/>is a dangerous one?}
    C -- Yes --> D[Red warning, even when<br/>another snake is first]
    C -- No --> E{Is it sure?}
    E -- Yes --> F[Show the snake and<br/>the other options]
    E -- No --> G[Say it is not sure:<br/>treat it as dangerous]
```

**The scores** on the 9,219 final exam photos. All four rounds took the same exam:

| Test | Round 1 | Round 2 | Round 3 | Round 4, in the app now |
|---|---|---|---|---|
| Right snake comes first | 62% | 66% | 68% | 69% |
| Right snake is in the top three | 80% | 82% | 83% | 84% |
| Dangerous snake gets a non-dangerous first answer | 16% | 14% | 13% | 12% |
| Dangerous snake gets no red warning at all | 1.1% | 0.7% | 0.7% | 0.5% |
| Other snakes that get a red warning anyway | 39% | 38% | 36% | 41% |
| Photos without a snake that get a red warning anyway | 15% | 18% | 18% | 23% |
| When the app says "very likely", it is right | 95% | 96% | 95% | 95% |

Round 2 did not start again from the beginning. It carried on from the round 1 model with about 20,000 more photos. After that
we mixed the two: 60% of round 2 and 40% of round 1. That mix did slightly better on the practice photos than round 2 alone.

Round 3 used the same photos as round 2, but it looked at them in more detail: 320 by 320 dots instead of 256 by 256. It carried
on from round 2, and the result is again a mix: 60% of round 3 and 40% of round 2. The larger picture makes each check on the
phone take about one and a half times as long.

Round 4 carried on from round 3 with 1,271 more photos, most of them of snakes that had few. The result is again a mix: 60% of
round 4 and 40% of round 3. With the old warning level of 5%, it missed 25 dangerous snakes, more than the 16 of round 3. So the
app now warns from 3.5%. That level was chosen on the practice photos. In the final exam it then missed 11. The price is more
false alarms, as the table shows.

It is weakest in East, Central and West Africa, and on snakes with few photos. We also tried it on 22 extra photos of five rare,
dangerous snakes. The app warned about all 22. It named 10 of them correctly, and round 3 named 5.

## Step 6: Into the app

The finished model is shrunk to about 35 MB and runs on the phone itself. It downloads once, and then works without
signal.

## Growing across Africa

```mermaid
flowchart TD
    A[Southern Africa<br/>90 snakes] --> B[All of Africa<br/>about 200 snakes]
    B --> C[Better each round with<br/>photos from the app]
    C --> D[Map of which snakes<br/>are seen where]
```

A search of the iNaturalist records on 24 December 2026 found 47,256 confirmed snake sightings in and around Africa.
About 200 species have enough photos to learn from, and 111 of them were not in the first list. The model
knows 199 snakes now.

The amount of data is very uneven. These dangerous snakes are important and still need many more photos:

| Region | Snakes that need photos (sightings found in Africa) |
|---|---|
| West Africa | West African carpet viper (29), rhinoceros viper (29), western green mamba (49), Katian spitting cobra (6) |
| Central Africa | Banded water cobra (13), Gold's tree cobra (7), Jameson's mamba (88), rhinoceros-horned viper (87) |
| East Africa | Red spitting cobra (35), Ashe's spitting cobra (43), Kenya mountain viper (13), Ethiopian mountain adder (6) |
| North Africa | Nubian spitting cobra (6), Egyptian cobra (100), Sahara sand viper (68) |
| Southern Africa | Angolan garter snake (15), Duerden's stiletto snake (10), Congo stiletto snake (2) |

To help find them, see [COLLECT-PHOTOS.md](COLLECT-PHOTOS.md).

## Technical details

| Part | What we use |
|---|---|
| Task | Image classification, one label per photo |
| Training code | PyTorch, scripts in [`ml/`](../ml) |
| Method | Fine-tuning a network pretrained on iNaturalist 2021 |
| Optimiser | AdamW, warm-up then cosine decay, lower learning rate for earlier layers |
| Loss | Cross-entropy with label smoothing 0.05 |
| Class balance | Weighted sampling, weight = photos in class to the power of -0.4 |
| Stability | Moving average of the weights, gradient clipping, checkpoint every 600 steps, blend with the earlier model |
| Percentages | Temperature scaling on the practice photos, so that 80% means about 80% |
| Copies | Perceptual hash, near copies removed across the piles |
| Phone format | ONNX with weights stored in 8 bits, run with ONNX Runtime Web |

```mermaid
flowchart TD
    A[01 Read the<br/>photo lists] --> B[02 Choose photos]
    B --> C[03 Download]
    C --> D[04 Clean]
    D --> E[05 and 06<br/>Compare models]
    E --> F[07 Main training]
    F --> G[08 Export<br/>for phones]
    G --> H[09 Final exam]
```

## What it cannot do

- It gives a best guess from a photo. It never proves that a snake is safe.
- Some snakes cannot be told apart from a photo, even by experts.
- It only knows the snakes it was taught. A snake from outside the list can get a wrong name.
