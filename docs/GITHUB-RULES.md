# How the app is protected on GitHub

This page is for the owner of the repository. It explains which protection comes with the files in this repository, and which settings you have to switch on yourself.

## What the files do

- `.github/workflows/check.yml` tests every pull request, also from strangers. It runs the type check, the tests and a build. It cannot publish, it gets no secret keys, and it can only read the code.
- `.github/workflows/deploy.yml` tests and publishes the app. It only publishes from `main`.
- `.github/CODEOWNERS` says that you are the reviewer of every file.

**These files alone do not force anyone to wait for your approval.** The rules below do that.

People without write access to the repository can never push to it. They can only open a pull request, and only someone with write access can merge that. The rules matter most when you give another person write access, and they stop accidents.

## Switch on the rules for main

Do this once, after the pull request that added this page is merged. GitHub sometimes renames things, so look for the closest match.

1. Open <https://github.com/Lionelapex/whatsnake/settings/rules>.
2. Click **New ruleset**, then **New branch ruleset**.
3. **Ruleset Name:** type `Protect main`.
4. **Enforcement status:** change it to **Active**.
5. **Bypass list:** click **Add bypass**, tick **Repository admin**, and click **Add Selected**. Leave it on **Always allow**. You need this because GitHub does not let you approve your own pull requests. You are the only admin.
6. **Target branches:** click **Add target**, then **Include default branch**.
7. Under **Branch rules**, tick these:
   - **Restrict deletions**
   - **Require a pull request before merging**. In the part that opens, set **Required approvals** to **1**. Tick **Dismiss stale pull request approvals when new commits are pushed** and **Require review from Code Owners**.
   - **Require status checks to pass**. Click **Add checks**, type `Check`, and choose **Check** with **GitHub Actions** as its source.
   - **Block force pushes**
8. Click **Create** at the bottom.

You can still push to `main` yourself, because you are on the bypass list. When you merge your own pull request, GitHub shows a box that says you are bypassing the rules. Tick it only when the check is green.

## Approve strangers' checks before they run

1. Open <https://github.com/Lionelapex/whatsnake/settings/actions>.
2. Under **Approval for running fork pull request workflows from contributors**, choose **Require approval for all external contributors**. Click **Save** in that part.
3. Under **Workflow permissions**, choose **Read repository contents and packages permissions**. Make sure that **Allow GitHub Actions to create and approve pull requests** is not ticked. Click **Save** in that part.

From then on, a pull request from someone else shows a button to approve the check. Look at the changed files before you click it, above all files in `.github/`, `package.json` and `package-lock.json`.

## Only publish from main

1. Open <https://github.com/Lionelapex/whatsnake/settings/environments> and click **github-pages**.
2. Under **Deployment branches and tags**, it should say **Selected branches and tags**, with only `main` in the list. GitHub often sets this up by itself.
3. If it does not, choose **Selected branches and tags**, click **Add deployment branch or tag rule**, type `main`, and add it. Remove any others.

## Reviewing a pull request

1. Wait until the check is green.
2. Open the **Files changed** tab and read every change. Be extra careful with `data/safety.json`, danger levels and anything in `.github/`. A change there could weaken the check itself.
3. Click **Review changes**, choose **Approve**, and submit.
4. Click the merge button. The app is published a few minutes later.

Do not give anyone the **Admin** role, because admins can skip the rules.
