# How WhatSnake works, step by step

This page follows one photo through the app, from the first tap to the answer. You do not need to know any programming. Each step ends with the file where that part lives, for people who want to read the code.

> [!WARNING]
> WhatSnake only makes a guess from a photo. Never use it to decide that a snake is safe, or how to treat a bite. If someone was bitten, get to a hospital with an emergency unit now. The app has [bite help](https://lionelapex.github.io/whatsnake/#/help).

## Table of contents

- [The whole journey in one picture](#the-whole-journey-in-one-picture)
- [Step 1: You open the app](#step-1-you-open-the-app)
- [Step 2: You choose a photo](#step-2-you-choose-a-photo)
- [Step 3: You frame the snake](#step-3-you-frame-the-snake)
- [Step 4: The phone prepares the photo](#step-4-the-phone-prepares-the-photo)
- [Step 5: The model compares it](#step-5-the-model-compares-it)
- [Step 6: The app decides if it must warn you](#step-6-the-app-decides-if-it-must-warn-you)
- [Step 7: You see the result](#step-7-you-see-the-result)
- [Step 8: The app remembers the check](#step-8-the-app-remembers-the-check)
- [The map](#the-map)
- [What happens without signal](#what-happens-without-signal)
- [What happens to your photo](#what-happens-to-your-photo)
- [What it cannot do](#what-it-cannot-do)
- [Read more](#read-more)

## The whole journey in one picture

```mermaid
flowchart TD
    A[You take or upload a photo] --> B[You frame the snake<br/>in a square]
    B --> C[The phone makes<br/>the square small]
    C --> D[The model gives a percentage<br/>to 217 kinds of animals]
    D --> E{Do the dangerous snakes<br/>add up to 3.5% or more?}
    E -- Yes --> F[Red warning first]
    E -- No --> G{Is the best match<br/>at least 48%?}
    G -- Yes --> H[Shows the best match<br/>and the other options]
    G -- No --> I[Says it is not sure:<br/>treat it as dangerous]
```

All of this happens on your phone. No other computer looks at the photo to give you the answer.

## Step 1: You open the app

<img src="images/home.webp" width="260" alt="The start screen of WhatSnake">

WhatSnake is a website that behaves like an app. You open the address in a browser, and you can add it to your home screen.

On a good connection, the app starts to fetch the model in the background after a few seconds. The model is the part that recognises snakes. It is one file of about 35 MB, and your phone keeps it. On a slow connection, or when your phone is set to save data, the app waits until you check your first photo.

*In the code: `src/screens/Home.tsx` and `src/App.tsx`.*

## Step 2: You choose a photo

Tap **Take a photo** to use the camera, or **Upload a photo** to pick one that you already have. Stay at least 5 metres away from the snake. Zoom in instead of moving closer.

The camera takes a few pictures quickly and keeps the sharpest. If the photo looks blurry or too dark, the app tells you, and you choose **Take again** or **Use anyway**. On phones that allow it, you can tap the snake on the screen to focus, and change the focus and the brightness. **Use phone camera** opens your phone's own camera app instead.

*In the code: `src/screens/Camera.tsx`, `src/lib/cameraControls.ts`, `src/lib/capture.ts` and `src/lib/photoQuality.ts`.*

## Step 3: You frame the snake

<img src="images/frame.webp" width="260" alt="The screen where you move and zoom the photo so that the snake fills the square">

Drag and zoom until the snake fills most of the square. This matters a lot. The model only sees what is inside the square, so a small snake in a big garden gives it very little to work with. When you are ready, tap **Check this photo**.

*In the code: `src/screens/Review.tsx`.*

## Step 4: The phone prepares the photo

The model always looks at a small square of 320 by 320 dots. The app shrinks your square to that size in several small steps, so that the pattern of the scales stays as clear as possible. Then it turns the colour of every dot into numbers, because a model can only work with numbers.

*In the code: `src/lib/classifier.ts`.*

## Step 5: The model compares it

The model learned from thousands of photos with a known name. It gives a percentage to each of 217 kinds:

- 199 kinds of snake,
- "a snake not on our list",
- 17 other groups, such as lizards, frogs, spiders, birds and "something else".

All the percentages together make 100%. The model runs in a separate part of the browser, called a worker, so that the screen does not freeze while it is busy.

*In the code: `src/lib/classifier.worker.ts`.*

## Step 6: The app decides if it must warn you

The app does not simply show the highest percentage. First it adds up the percentages of **all** the snakes that are marked deadly or dangerous. If they come to **3.5% or more**, the red warning comes first, even when a harmless snake has a higher percentage.

Here is an example with made-up numbers:

| Snake | Danger | Percentage |
|---|---|---|
| A harmless snake | Harmless | 85% |
| A cobra | Deadly | 5% |
| A mamba | Deadly | 3% |
| All the others together | Harmless | 7% |

The harmless snake is far ahead. But the cobra and the mamba add up to 8%, so the app shows the red warning, and it names the cobra.

This gives many false alarms. In our test, 41% of the other snakes got a red warning too, and so did 23% of the photos without a snake. We accept that, because missing a dangerous snake is worse. Even so, 0.5% of the dangerous snakes in the test got no red warning.

When there is no red warning, the highest percentage decides the words:

| Highest percentage | What the app says |
|---|---|
| 84% or more | Very likely |
| 48% up to 84% | Probably |
| Below 48% | Not sure about this one. Treat it as dangerous |

If the best match is "a snake not on our list", the app says that it cannot name the snake, however high the percentage is.

*In the code: `src/lib/decide.ts`. The tests are in `tests/decide.test.ts`. The limits are stored with the model, in `public/model/labels.json`, and can change when a new model comes.*

## Step 7: You see the result

| The warning | The options |
|---|---|
| <img src="images/result.webp" width="260" alt="A red warning that this is very likely a puff adder"> | <img src="images/options.webp" width="260" alt="Puff adder 86%, Moorish viper 3% and red adder 2%, with pictures to compare"> |

The result shows the best three matches. If a dangerous snake is lower down but still has 3% or more, it is added to the list. Below that you can:

- compare your photo with a picture of each option,
- read about the snake,
- find a snake remover,
- open the bite help,
- share the result to ask an expert for a second opinion,
- say if the answer was right. If it was wrong, you can pick the right snake from pictures or search for it by name. Your answer is saved with the photo, so an expert can check it before the next training.

*In the code: `src/screens/Result.tsx`.*

## Step 8: The app remembers the check

<img src="images/my-checks.webp" width="260" alt="The My checks page with one saved check">

Your last 20 checks are kept on your phone, under **My checks**. Tap the person at the top of the start screen to see them. You can remove them there.

*In the code: `src/lib/history.ts` and `src/screens/Me.tsx`.*

## The map

The **Map** page shows which snakes people have reported in a region. Tap **Use my location**, tap the map, or choose a region from the list. Your phone works out the region by itself, so this page does not send your location to anyone. Dangerous snakes come first.

The list is made from about 110,000 reports, mostly from nature lovers and museums. Some regions have very few reports. **A snake that is not listed can still be there.** The map does not change the result of a photo check.

*In the code: `src/screens/Map.tsx`, `src/lib/regions.ts` and `scripts/build-map-data.py`.*

## What happens without signal

After the model has been downloaded once, photo checks work without signal. The first aid steps and emergency numbers are part of the app, so they stay available too. A snake picture that you have not opened before may be missing until you have signal again.

## What happens to your photo

The model runs on your phone, so the check itself does not send your photo anywhere. What happens after that depends on the copy of the app:

- **No online storage connected.** This is the case when you run the code yourself. The photo stays with you.
- **Online storage connected.** The app first shows a page that asks you to agree. After that it saves the square you framed, the result and the rough place, to about 1 km, to help train the next model. You can remove your photos under **My checks**. The full terms are [in the app](https://lionelapex.github.io/whatsnake/#/terms).

*In the code: `src/screens/Sharing.tsx` and `src/lib/backend/`.*

## What it cannot do

- It cannot prove that a snake is safe. Nothing can do that from a photo.
- It cannot name every snake. The app has pages about 282 snakes, and the model knows 199 of them. Five of those were added from very few photos, and it hardly ever names them correctly yet.
- It can give a wrong name to a snake that it was never taught.
- It is weaker in East, Central and West Africa than in southern and North Africa.

## Read more

- [How the model is trained](TRAINING.md)
- [All the test scores](../ml/REPORT.md)
- [Where the facts come from](SOURCES.md)
- [Back to the README](../README.md)

The photographers of the pictures on this page are listed in the [README](../README.md#credits-and-licences).
