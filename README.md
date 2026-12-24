# WhatSnake

WhatSnake is a free, open source web app for Africa. You take a photo of a snake, and it suggests which snake it most likely is, with percentages, look-alikes and what to do next. It is made for phones, and you can add it to your home screen like any other app.

**Open the app: <https://lionelapex.github.io/whatsnake/>**

> [!WARNING]
> **This is a test version and it is often wrong.** It only makes a guess from a photo. Never use it to decide that a snake is safe, or how to treat a bite. Keep at least 5 metres away from every snake.
>
> **If someone was bitten, get to a hospital with an emergency unit now**, even if they feel fine. Do not wait for the app or for an answer on this page. The [bite help](https://lionelapex.github.io/whatsnake/#/help) in the app has first aid steps and emergency numbers.

| Start | Result | Snake page |
|---|---|---|
| <img src="docs/images/home.webp" width="240" alt="The start screen, with buttons to take or upload a photo"> | <img src="docs/images/result.webp" width="240" alt="A result with a red warning that the snake could be a puff adder"> | <img src="docs/images/snake.webp" width="240" alt="The puff adder page, marked as deadly"> |

<sub>Puff adder photos, cropped: result screen by [iNaturalist observer 2408765](https://www.inaturalist.org/photos/58554889), snake page by [YvettevWijk](https://www.inaturalist.org/photos/94742917). Both [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).</sub>

**On this page:** [What it does](#what-it-does) · [How good it is](#how-good-it-is-right-now) · [Set it up](#set-it-up-on-your-computer) · [Test it](#test-your-copy) · [Change it](#change-something-and-send-it-in) · [Folders](#where-things-are) · [Report a mistake](#report-a-mistake) · [Licences](#credits-and-licences)

## What it does

The app has pages about 282 African snakes, and 231 of them have a picture. The part that recognises photos, called the model, can name 194 of those snakes. It can also say that a photo looks like something else, such as a lizard, a frog or an object. A snake that the model was never taught can get the wrong name.

The model runs on the phone itself. It is a download of about 35 MB, which happens once. After the first photo check, checking photos also works without signal.

If a dangerous snake is a real possibility, the app shows a red warning first, even when a harmless snake has a higher percentage. Bite help is always open, without an account.

The person who runs a copy of the app can connect it to online storage. People are then asked to agree before their first check, and the photos they check are saved to help train the next model. A copy that you run on your own computer has no storage connected, so your photos stay with you.

## How good it is right now

These are the scores of the first training round. They come from 9,219 test photos that the model had never seen. The full report, with all the weak spots, is in [ml/REPORT.md](ml/REPORT.md).

| What we measured | Score |
|---|---|
| The right snake comes first | 62% |
| The right snake is in the top three | 80% |
| A dangerous snake gets a first answer that is not dangerous | 16% |
| A dangerous snake gets no red warning at all | 1.1% |
| Another snake gets a red warning anyway | 39% |

In plain words: about 4 in 10 snakes get the wrong name first. About 1 in 90 photos of a dangerous snake got no red warning. **So a result without a warning never means that a snake is safe.** Blurry, dark or distant phone photos will probably do worse than the test photos.

A second training round with more photos is planned. [docs/TRAINING.md](docs/TRAINING.md) explains how the training works, with diagrams.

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

## Change something and send it in

Everyone is welcome to suggest a change, also if it is your first one ever. You work in your own copy, so you cannot break the real app. In short:

1. Make your own copy of the project on GitHub. This is called a **fork**.
2. Start a **branch**, which is a separate line of work with its own name.
3. Make your change and test it.
4. Save it with a **commit**, and send it to GitHub with a **push**.
5. Open a **pull request**, which asks the owner to add your change to the app.

**[CONTRIBUTING.md](CONTRIBUTING.md) takes you through every step, with all the commands.** GitHub tests each pull request automatically, and the owner reviews it before it can go into the app.

You can also help without writing code:

- **Snake experts:** please review [data/species.json](data/species.json). It was collected from published sources, and no expert has reviewed it yet.
- **Medical reviewers:** please review [data/safety.json](data/safety.json) and check the phone numbers.
- **Photos:** see [docs/COLLECT-PHOTOS.md](docs/COLLECT-PHOTOS.md). Do not add other people's photos without their permission.

## Where things are

| Folder or file | What is in it |
|---|---|
| `src/` | The app. The pages are in `src/screens/`. The rule for the red warning is in `src/lib/decide.ts` |
| `data/` | Snake names and facts, first aid steps, emergency numbers and picture credits |
| `public/` | The model, the snake pictures and the icons |
| `tests/` | Tests. There are more next to the code in `src/lib/` |
| `ml/` | The scripts that train and test the model. You do not need them to work on the app |
| `supabase/` | The optional online storage: its tables, access rules and tests |
| `docs/` | Longer guides |
| `.github/` | The automatic checks, and the forms for issues and pull requests |

More guides:

- [docs/TRAINING.md](docs/TRAINING.md): how the model learns, in plain words.
- [ml/README.md](ml/README.md): how to train it yourself.
- [docs/SOURCES.md](docs/SOURCES.md): where the snake and safety facts come from, and what nobody has checked yet.
- [docs/SETUP-SUPABASE.md](docs/SETUP-SUPABASE.md): how to connect photo storage, sign-in and the admin page. This is optional.
- [docs/GITHUB-RULES.md](docs/GITHUB-RULES.md): how the owner protects the app on GitHub.

## Report a mistake

You need a free GitHub account for this. [Open a new issue](https://github.com/Lionelapex/whatsnake/issues/new/choose) and pick the form that fits:

- **The app named the wrong snake**, if a photo got the wrong answer.
- **Wrong information**, if a fact, danger level, first aid step or phone number is wrong. Please add a source.
- **Something is broken**, if a button or page does not work.
- **Idea**, if you know how to make the app better.

Issues are public. Leave out your address, phone number and exact location. Never use an issue to ask for help with a bite or with a snake that is in front of you, because nobody may read it in time.

## Put your own copy online for free

1. Fork the project, as explained in [CONTRIBUTING.md](CONTRIBUTING.md#1-make-your-own-copy).
2. In your fork, open **Settings**, then **Pages**, and set **Source** to **GitHub Actions**.
3. Open the **Actions** tab and allow workflows if GitHub asks.
4. Choose **Test and publish**, then **Run workflow**. When it is done, the address of your copy is on the **Pages** screen.

Read the licence of the model below first. It does not allow commercial use.

## Credits and licences

- **Code:** [MIT](LICENSE).
- **Model (`public/model/model.onnx`):** [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), so not for commercial use. Most of the photos it learned from only allow non-commercial use.
- **Snake pictures:** CC BY 4.0 or CC0 1.0. Each photographer is credited in the app and in [data/reference-photos.json](data/reference-photos.json), with a link to the original.
- **Training photos and starting model:** iNaturalist, Open Images and the Birder project. The details are in [ml/README.md](ml/README.md#licences).
