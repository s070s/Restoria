# EDITOR-GUIDE — Start the editor

Make the Desktop icon:

> No icon yet? Double-click `Restoria.cmd` in the `Restoria` folder: it offers to put the icon on the Desktop the first time. (Or run `npm run shortcut`.)

Why a site build must not run beside the editor:

> **The first start takes longer.** The first time, and the first time after the program's files really changed (a
> `git pull`, a merged branch, a new zip), the editor builds itself first. This takes about a minute on a fast PC and a
> few minutes on a slow laptop. Later starts reuse that build and take a few seconds: the editor compares the files'
> contents, so switching a branch and back, or a `npm run build` of a site, does not make it build again. Do not run
> `npm run build` in the same `Restoria` folder while the editor runs.
