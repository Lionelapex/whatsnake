# How to send in a change

Thank you for helping. This guide is for people who have never done this before. You cannot break the real app: you work in your own copy, and nothing goes into the app until the owner has approved it.

For a small mistake in a fact you do not need any of this. [Open an issue](https://github.com/Lionelapex/whatsnake/issues/new/choose) and tell us what is wrong. For a big change, please open an issue first too, so we can agree on the idea before you spend time on it.

## Before you start

Install Git and Node.js as explained in [step 1 of the README](README.md#step-1-install-git-and-nodejs). On Windows, use **Git Bash** for all commands. You also need a free account on [GitHub](https://github.com/signup).

Git puts a name and an email address on everything you save, and **both become public**. GitHub can give you a private address to use instead. On GitHub, open **Settings**, then **Emails**, and turn on **Keep my email addresses private**. The page then shows an address that ends in `@users.noreply.github.com`. Put that one in the second command.

```bash
git config --global user.name "Your Name"
git config --global user.email "YOUR-PRIVATE-ADDRESS@users.noreply.github.com"
```

You only do this once on each computer.

## 1. Make your own copy

Go to <https://github.com/Lionelapex/whatsnake>, click **Fork** at the top right, and then **Create fork**. You now have a copy of the project under your own name.

Download your copy. Replace `YOUR-USERNAME` with your GitHub name.

```bash
git clone https://github.com/YOUR-USERNAME/whatsnake.git
cd whatsnake
npm ci
```

If you already had a `whatsnake` folder from the README, go to a different folder first.

## 2. Start a branch

A branch is a separate line of work with its own name. Use one branch for each change. Pick a short name that says what you are doing, such as `fix-puff-adder-length`.

```bash
git switch -c fix-puff-adder-length
```

## 3. Make your change

Open the folder in a text editor. [Visual Studio Code](https://code.visualstudio.com/) is free and works well. Change what you want to change, and save the file. Run `npm run dev` to see the result in your browser.

Please keep to these rules:

- **Safety first.** Never write that a snake is safe to touch. A first aid step, danger level or phone number needs a link to a trustworthy source, and it needs extra care in the wording. The full safety rules are in [docs/CONTRACT.md](docs/CONTRACT.md).
- **Plain words.** Write short sentences that a child of 12 can follow. Do not use long dashes. Use full stops, commas or colons.
- **Only your own photos,** or photos you may share. Write down who took them and under which licence.
- **No secrets.** Never add passwords, secret keys, email addresses or other private details. Everything here is public, and it stays in the history even if you remove it later.
- **AI-assisted code is welcome.** You may use a coding agent. You are still responsible for what you send in: read every line, run the tests, and be ready to explain it. Check every fact and link yourself, because these tools can make them up. It gets the same checks as any other change.
- **One thing at a time.** Two small pull requests are easier to review than one big one.

## 4. Test it

GitHub runs the same three commands on your pull request, so it saves time to run them first. Press Ctrl and C to stop the app if it is still running.

```bash
npm run typecheck
npm test
npm run build
```

If one of them shows an error, read the first error message. It often names the file and the line. If you cannot solve it, you can still open the pull request and ask for help there.

## 5. Save your change with a commit

First look at which files you changed:

```bash
git status
```

Then add the files you want to save. Use the names that `git status` showed you. This example adds one file:

```bash
git add data/species.json
```

Now save them with a short message that says what the change does:

```bash
git commit -m "Correct the length of the puff adder"
```

The change is saved on your computer, but nobody else can see it yet.

## 6. Push it to GitHub

This sends your branch to your own copy on GitHub. Use the branch name from step 2.

```bash
git push -u origin fix-puff-adder-length
```

The first time, Git asks you to sign in to GitHub. Usually a browser window opens. If the terminal asks for a password instead, your normal GitHub password will not work. GitHub explains [what to use instead](https://docs.github.com/en/get-started/git-basics/about-remote-repositories#cloning-with-https-urls).

## 7. Open a pull request

Go to your copy on GitHub. You should see a yellow bar with the button **Compare & pull request**. Click it. If the bar is not there, open the **Pull requests** tab, click **New pull request**, and choose your branch.

Check that the left side says `Lionelapex/whatsnake` and `main`. Fill in the form, and click **Create pull request**.

## What happens next

1. **GitHub tests your change.** The check is called **Check**, and it runs the three commands from step 4. The owner may have to allow it to run first, so do not worry if it says that it is waiting for approval.
2. **The owner reads your change.** They may ask a question or ask you to change something. This is a project of one person, so it can take a while.
3. **The owner approves and merges it.** Merging means that your change becomes part of the project. The app is then tested again and published. If the owner decides not to use your change, they will close the pull request.

To change something after a review, edit the files on the same branch, then add, commit and push again. The pull request updates by itself, and the check runs again.

```bash
git add data/species.json
git commit -m "Add the source for the length"
git push
```

## Your next change

Get the newest version before you start something new. On GitHub, open your copy and click **Sync fork**, then **Update branch**. Then run these commands, and carry on from step 2:

```bash
git switch main
git pull
npm ci
```

## Working on other parts

- **A new animal:** you can collect photos, train the model on them and send in the result. [Teach the model a new animal](docs/ADD-ANIMALS.md) explains every step.
- **The training scripts:** they are in `ml/`, and [ml/README.md](ml/README.md) explains them. They need Python and a lot of time and disk space. Please open an issue before you start.
- **Photo storage and sign-in:** see [docs/SETUP-SUPABASE.md](docs/SETUP-SUPABASE.md). The section "For developers" explains the tests.

By sending in a change to the code, you agree that it is shared under the licence of this project, the [GNU AGPL, version 3](LICENSE), with the terms in [NOTICE](NOTICE).
