# WhatSnake

WhatSnake is a free, open source web app for Africa. You take a photo of a snake, and it suggests which snake it most likely is, with percentages, look-alikes and what to do next. It helps people stay calm, step back and call somebody who can remove the snake.

**Visit the website: <https://lionelapex.github.io/whatsnake/about/>**

Start there. You can read why it was built and how it learns, download the model, and open the app from every page.

It is a progressive web app (PWA), so it works in the browser of any modern phone. You can also install it: open the app, then choose **Add to Home Screen** on an iPhone, or **Install app** in the browser menu on Android. After the first photo check, it also works without signal.

> [!WARNING]
> **This is a test version and it is often wrong.** It only makes a guess from a photo. Never use it to decide that a snake is safe, or how to treat a bite. Keep at least 5 metres away from every snake.
>
> **If someone was bitten, get to a hospital with an emergency unit now**, even if they feel fine. Do not wait for the app or for an answer on this page. The [bite help](https://lionelapex.github.io/whatsnake/#/help) in the app has first aid steps and emergency numbers.

<p align="center">
  <img src="docs/images/home.webp" width="230" alt="The start screen, with buttons to take or upload a photo">
  <img src="docs/images/result.webp" width="230" alt="A result with a red warning that this is very likely a puff adder">
  <img src="docs/images/snake.webp" width="230" alt="The puff adder page, marked as deadly">
</p>

## Table of contents

**About the app**

- [What it does](#what-it-does)
- [A tour in pictures](#a-tour-in-pictures)
- [How it works, in short](#how-it-works-in-short)
- [How good it is right now](#how-good-it-is-right-now)

**Run it yourself**

- [Set it up on your computer](#set-it-up-on-your-computer)
  - [Step 1: Install Git and Node.js](#step-1-install-git-and-nodejs)
  - [Step 2: Get the code](#step-2-get-the-code)
  - [Step 3: Install the parts it needs](#step-3-install-the-parts-it-needs)
  - [Step 4: Start the app](#step-4-start-the-app)
  - [Step 5: See it at phone size](#step-5-see-it-at-phone-size)
  - [If something goes wrong](#if-something-goes-wrong)
- [Test your copy](#test-your-copy)
- [All the commands](#all-the-commands)
- [Put your own copy online for free](#put-your-own-copy-online-for-free)

**Take part**

- [What comes next](#what-comes-next)
- [Change something and send it in](#change-something-and-send-it-in)
- [Report a mistake](#report-a-mistake)

**Look inside**

- [Where things are](#where-things-are)
- [What it is built with](#what-it-is-built-with)
- [All the guides](#all-the-guides)
- [Common questions](#common-questions)
- [Credits and licences](#credits-and-licences)

## What it does

The app has pages about 282 African snakes, and 231 of them have a picture. The part that recognises photos, called the model, knows 199 of those snakes. Five of them were added recently from very few photos, and it hardly ever names those five correctly yet. It can also say that a photo looks like something else, such as a lizard, a frog or an object. A snake that the model was never taught can get the wrong name.

The model runs on the phone itself. It is a download of about 35 MB, which happens once. After the first photo check, checking photos also works without signal.

If a dangerous snake is a real possibility, the app shows a red warning first, even when a harmless snake has a higher percentage. Bite help is always open, without an account.

The person who runs a copy of the app can connect it to online storage. People are then asked to agree before their first check, and the photos they check are saved to help train the next model. A copy that you run on your own computer has no storage connected, so your photos stay with you.

## A tour in pictures

**1. Frame the snake.** Take a photo or upload one. Then drag and zoom until the snake fills most of the square.

**2. Read the answer.** A red warning comes first when a dangerous snake is a real possibility. Below it you see the best matches with their percentages, and buttons for a snake remover and for bite help.

<p>
  <img src="docs/images/frame.webp" width="230" alt="The screen where you move and zoom the photo">
  <img src="docs/images/options.webp" width="230" alt="Puff adder 86%, Moorish viper 3% and red adder 2%, with pictures to compare">
</p>

**3. Look up any snake.** Search by name, or show only the dangerous ones. Each page says what to look for, where the snake lives and what a bite can do.

**4. Get help after a bite.** Choose your country to see who to call. The first aid steps are on the same page. It works without an account and without signal once the app is on your phone.

**5. Find your earlier checks.** The last 20 are kept on your phone.

<p>
  <img src="docs/images/snakes.webp" width="230" alt="The list of snakes with pictures and danger labels">
  <img src="docs/images/bite-help.webp" width="230" alt="The bite help page, which starts with: get to a hospital now">
  <img src="docs/images/my-checks.webp" width="230" alt="The My checks page with one saved check">
</p>

The photographers are listed under [Credits and licences](#credits-and-licences).

## How it works, in short

```mermaid
flowchart LR
    A[Photo] --> B[You frame<br/>the snake]
    B --> C[The model on your phone<br/>gives percentages]
    C --> D{Could it be<br/>dangerous?}
    D -- Yes --> E[Red warning first]
    D -- No --> F[Best match,<br/>or not sure]
```

1. You take or upload a photo, and frame the snake in a square.
2. The model on your phone compares it with 217 kinds: 199 snakes, "a snake not on our list" and 17 other groups.
3. The app adds up the percentages of all the dangerous snakes. If they come to 3.5% or more, it shows the red warning first.
4. You see the best matches, and you can compare them with your photo.

**[docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md) explains every step in plain words, with pictures and an example.**

## How good it is right now

These are the scores of the fourth training round, which is the model in the app now. They come from 9,219 test photos that were not used in training. The earlier rounds were tested on the same photos, so you can compare them. The full report, with all the weak spots, is in [ml/REPORT.md](ml/REPORT.md).

| What we measured | First round | Second round | Third round | Now |
|---|---|---|---|---|
| The right snake comes first | 62% | 66% | 68% | 69% |
| The right snake is in the top three | 80% | 82% | 83% | 84% |
| A dangerous snake gets a first answer that is not dangerous | 16% | 14% | 13% | 12% |
| A dangerous snake gets no red warning at all | 1.1% | 0.7% | 0.7% | 0.5% |
| Another snake gets a red warning anyway | 39% | 38% | 36% | 41% |
| A photo without a snake gets a red warning anyway | 15% | 18% | 18% | 23% |

In plain words: about 1 in 3 snakes get the wrong name first. About 1 in 200 photos of a dangerous snake got no red warning. The fourth round warns a little earlier than the third, so it misses fewer dangerous snakes, but more harmless ones turn red. **So a result without a warning never means that a snake is safe.** Blurry, dark or distant phone photos will probably do worse than the test photos.

More training rounds will follow as more photos come in. [docs/TRAINING.md](docs/TRAINING.md) explains how the training works, with diagrams.

## Set it up on your computer

You do not need any experience for this. You will type commands into a **terminal**, which is a window where you give your computer instructions as text. Type or paste one command at a time, press Enter, and wait until it is done before you go on.

You do not need an account, a password or a key to run the app.

### Step 1: Install Git and Node.js

**Git** downloads the project and keeps track of your changes. **Node.js** runs the tools that build the app. You need Node.js **22.12 or newer in the 22 series, or any version 24**. The download page lets you choose the version. Pick 24 if you are not sure.

**Windows:** Install [Git for Windows](https://git-scm.com/download/win) and then [Node.js](https://nodejs.org/en/download) with the Windows installer. The standard choices are fine in both. Then open **Git Bash** from the Start menu, and use it for every command on this page. Other Windows terminals can block some of them.

**Mac:** Open the app called **Terminal**. Run the command below to install Git, and click **Install** in the window that opens. Then install [Node.js](https://nodejs.org/en/download) with the macOS installer.

```bash
xcode-select --install
```

**Linux:** Open your terminal. On Ubuntu or Debian, the commands below install Git. For Node.js, follow the steps for Linux on the [Node.js download page](https://nodejs.org/en/download), because the version that comes with Linux is often too old.

```bash
sudo apt update
sudo apt install git
```

Now close the terminal, open it again, and check that both work. Each command should answer with a version number.

```bash
git --version
```

```bash
node --version
```

### Step 2: Get the code

This makes a folder called `whatsnake` with a copy of the project, and then goes into it. The download is about 50 MB.

```bash
git clone https://github.com/Lionelapex/whatsnake.git
cd whatsnake
```

All the commands below must run inside this folder. If you open a new terminal later, go back into the folder first with `cd` and the path to it.

### Step 3: Install the parts it needs

The app uses code that other people wrote. This command downloads it into a folder called `node_modules`. It can take a few minutes. Lines that start with `npm warn` or `npm notice` are normal.

```bash
npm ci
```

### Step 4: Start the app

```bash
npm run dev
```

After a few seconds you see a line with an address, normally <http://localhost:5173/>. Open the address that you see in your browser. The app is now running on your computer. When you save a change to a file, the page updates by itself.

To stop the app, go back to the terminal and press Ctrl and C together. That is also the Control key on a Mac.

### Step 5: See it at phone size

**On your computer:** Open the app in Chrome or Edge and press F12. On a Mac, press Option, Command and I. A panel opens. Click the small icon of a phone and a tablet at the top of that panel. This is the best way to test your changes, because photo checks work here too. You can use **Upload a photo** with one of the pictures in `ml/fixtures/`.

**On a real phone:** Connect the phone and the computer to the same Wi-Fi. Stop the app and start it again with this command:

```bash
npx vite --host
```

Open the address behind **Network** on your phone. It looks like `http://192.168.1.20:5173/`. If the page does not load, the firewall on your computer may be blocking it. Only do this on a Wi-Fi network that you trust, because others on it can open the page too.

This is good for looking at pages, but **the camera and photo checks do not work this way**. Phone browsers only allow them on secure addresses that start with `https`. To try those on your phone, use the [published app](https://lionelapex.github.io/whatsnake/).

### If something goes wrong

- **"command not found":** The program is not installed, or the terminal was already open when you installed it. Close the terminal and open it again.
- **"Unsupported engine", or strange errors right after the start:** Run `node --version`, and compare it with the version in step 1.
- **"no such file" or "Missing script":** You are probably not in the `whatsnake` folder.
- **Still stuck?** [Open an issue](https://github.com/Lionelapex/whatsnake/issues/new/choose), choose **Something is broken**, and paste the message you see. Issues are public, so take out private details first.

## Test your copy

The tests check the rules that matter most, such as when the red warning shows. The first command looks for mistakes in the code without running it. The second runs the tests. The third builds the finished app in a folder called `dist`.

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run build
```

Each one ends without the word "error" when all is well. The build shows a note that some chunks are larger than 500 kB. That is normal here.

To look at the finished app, run the next command after a build. Then open the address it shows, normally <http://localhost:4173/>.

```bash
npm run preview
```

## All the commands

Run these inside the `whatsnake` folder.

| Command | What it does |
|---|---|
| `npm ci` | Installs the parts that the app needs |
| `npm run dev` | Starts the app on your computer |
| `npx vite --host` | Starts it so that a phone on the same Wi-Fi can open it |
| `npm run typecheck` | Looks for mistakes in the code without running it |
| `npm test` | Runs the tests |
| `npm run build` | Builds the finished app in the folder `dist` |
| `npm run preview` | Shows the finished app after a build |

## Put your own copy online for free

1. Fork the project, as explained in [CONTRIBUTING.md](CONTRIBUTING.md#1-make-your-own-copy).
2. In your fork, open **Settings**, then **Pages**, and set **Source** to **GitHub Actions**.
3. Open the **Actions** tab and allow workflows if GitHub asks.
4. Choose **Test and publish**, then **Run workflow**. When it is done, the address of your copy is on the **Pages** screen.

Read [Credits and licences](#credits-and-licences) first. A public copy must share its code, credit WhatSnake with a link, and use its own name and logo. The model may not be used commercially.

## What comes next

These are plans, not promises. [The project page](https://lionelapex.github.io/whatsnake/about/plans/) says more about each one.

1. **Better on snakes.** The right snake first 75% of the time, and in the top three 90% of the time, with more photos from East and West Africa.
2. **More animals by name.** Scorpions and spiders first, then lizards, frogs and others.
3. **One open database** with the names, facts, look-alikes and wide areas of many African animals.
4. **An API,** so other apps can send a photo and get an answer. It will be free if that is possible. If not, a small fee will cover the cost of keeping it online. The model itself stays free to download.

## Change something and send it in

Everyone is welcome to suggest a change, also if it is your first one ever. You work in your own copy, so you cannot break the real app. Code written with the help of AI tools is welcome too, as long as you have read and tested it yourself. In short:

1. Make your own copy of the project on GitHub. This is called a **fork**.
2. Start a **branch**, which is a separate line of work with its own name.
3. Make your change and test it.
4. Save it with a **commit**, and send it to GitHub with a **push**.
5. Open a **pull request**, which asks the owner to add your change to the app.

**[CONTRIBUTING.md](CONTRIBUTING.md) takes you through every step, with all the commands.** GitHub tests each pull request automatically, and the owner reviews it before it can go into the app.

Do you want the model to know another animal? [Teach the model a new animal](docs/ADD-ANIMALS.md) explains how to collect photos, train the model on them and send in the result.

You can also help without writing code:

- **Snake experts:** please review [data/species.json](data/species.json). It was collected from published sources, and no expert has reviewed it yet.
- **Medical reviewers:** please review [data/safety.json](data/safety.json) and check the phone numbers.
- **Photos:** see [docs/COLLECT-PHOTOS.md](docs/COLLECT-PHOTOS.md). Do not add other people's photos without their permission.

## Report a mistake

You need a free GitHub account for this. [Open a new issue](https://github.com/Lionelapex/whatsnake/issues/new/choose) and pick the form that fits:

- **The app named the wrong snake**, if a photo got the wrong answer.
- **Wrong information**, if a fact, danger level, first aid step or phone number is wrong. Please add a source.
- **Something is broken**, if a button or page does not work.
- **Idea**, if you know how to make the app better.

Issues are public. Leave out your address, phone number and exact location. Never use an issue to ask for help with a bite or with a snake that is in front of you, because nobody may read it in time.

## Where things are

| Folder or file | What is in it |
|---|---|
| `src/` | The app. The pages are in `src/screens/`. The rule for the red warning is in `src/lib/decide.ts` |
| `data/` | Snake names and facts, first aid steps, emergency numbers, picture credits and the map |
| `public/` | The model, the snake pictures and the icons |
| `tests/` | Tests. There are more next to the code in `src/lib/` |
| `scripts/` | The scripts that make the map data, `data/regions.json`, and the numbers on the project page |
| `ml/` | The scripts that train and test the model. You do not need them to work on the app |
| `supabase/` | The optional online storage: its tables, access rules and tests |
| `docs/` | Longer guides |
| `.github/` | The automatic checks, and the forms for issues and pull requests |

## What it is built with

You do not need to know these to use or run the app.

| Tool | What it does here |
|---|---|
| [React](https://react.dev/) | Draws the pages |
| [TypeScript](https://www.typescriptlang.org/) | The language of the app. It catches many mistakes early |
| [Vite](https://vite.dev/) | Runs the app while you work on it, and builds the finished version |
| [ONNX Runtime Web](https://onnxruntime.ai/) | Runs the model inside the browser |
| [Vitest](https://vitest.dev/) | Runs the tests |
| [PyTorch](https://pytorch.org/) | Trains the model. Only used in `ml/` |
| [Supabase](https://supabase.com/) | Optional online storage and sign-in |
| GitHub Actions and Pages | Test the app and put it online |

## All the guides

- [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md): what happens to a photo, step by step.
- [CONTRIBUTING.md](CONTRIBUTING.md): how to send in a change, step by step.
- [docs/TRAINING.md](docs/TRAINING.md): how the model learns, in plain words.
- [docs/ADD-ANIMALS.md](docs/ADD-ANIMALS.md): how to train the model on a new animal and send it in.
- [ml/README.md](ml/README.md): how to train it yourself.
- [docs/SOURCES.md](docs/SOURCES.md): where the snake and safety facts come from, and what nobody has checked yet.
- [docs/CONTRACT.md](docs/CONTRACT.md): the safety rules and the format of the data files.
- [docs/SNAKE-PEOPLE.md](docs/SNAKE-PEOPLE.md): how snake removers, experts and helpers sign up, and how the owner approves them.
- [docs/SETUP-SUPABASE.md](docs/SETUP-SUPABASE.md): how to connect photo storage, sign-in and the admin page. This is optional.
- [docs/GITHUB-RULES.md](docs/GITHUB-RULES.md): how the owner protects the app on GitHub.

## Common questions

**Is it free?** Yes. The app is free and the code is open.

**Do I need an app store?** No. Open the address in your browser. To add it to your home screen, open the browser menu and choose **Install app** or **Add to Home screen**.

**Does it work without signal?** Yes, after the model has been downloaded once. The bite help also stays on your phone.

**There was no red warning. Is the snake safe?** No. The app misses some dangerous snakes. Keep away from every snake, and call a snake remover.

**Why does it warn about harmless snakes?** On purpose. The app warns early, because missing a dangerous snake is worse than a false alarm.

**Can it name every snake in Africa?** No. It knows 199, and some dangerous ones are missing.

**Can I break the real app if I change the code?** No. You work in your own copy. The owner decides what goes into the app.

## Credits and licences

- **Code:** [GNU AGPL, version 3](LICENSE), with the additional terms in [NOTICE](NOTICE). You may use, change and share it. If you put your own version online or give it to others, you must share its code under the same licence, credit WhatSnake with a link, and use your own name and logo. Versions from before 25 December 2026 stay under the MIT licence.
- **Model (`public/model/model.onnx`):** [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), so not for commercial use. Most of the photos it learned from only allow non-commercial use.
- **Snake pictures:** CC BY 4.0 or CC0 1.0. Each photographer is credited in the app and in [data/reference-photos.json](data/reference-photos.json), with a link to the original.
- **Map (`data/regions.json`):** counts of snake reports from [GBIF.org](https://www.gbif.org/), 25 December 2026. Most of the reports only allow non-commercial use. The outlines come from [Natural Earth](https://www.naturalearthdata.com/) and are in the public domain.
- **Training photos and starting model:** iNaturalist, Open Images and the Birder project. The details are in [ml/README.md](ml/README.md#licences).

**Photos in the pictures on this page.** All are cropped, and come from iNaturalist.

- Puff adder in the check: [observer 2408765](https://www.inaturalist.org/photos/58554889), CC BY 4.0.
- Puff adder page and comparison: [YvettevWijk](https://www.inaturalist.org/photos/94742917), CC BY 4.0.
- Berg adder: [Robert Taylor](https://www.inaturalist.org/photos/30313186), CC BY 4.0.
- Red adder: [Marius Burger](https://www.inaturalist.org/photos/87575085), CC0 1.0.
- African brown water snake: [Marius Burger](https://www.inaturalist.org/photos/578770754), CC0 1.0.
- African house snake: [Sara Navarro](https://www.inaturalist.org/photos/643119410), CC BY 4.0.
- Algerian false smooth snake: [Bastien Le Mort](https://www.inaturalist.org/photos/487122888), CC BY 4.0.
- Algerian whip snake: [Mourad Harzallah](https://www.inaturalist.org/photos/224194980), CC BY 4.0.
- Anchieta's cobra: [Pål A. Olsvik](https://www.inaturalist.org/photos/237445766), CC BY 4.0.

The licence texts are at [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).
