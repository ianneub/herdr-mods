# herdr-mods

Mods for the [Herdr](https://herdr.dev) desktop app (built against Herdr 0.1.20 on macOS).

| Mod | What it does |
|---|---|
| [`sheet-side-folders`](mods/sheet-side-folders) | Herdr's sidebar (`sheet-side`, 0.1.20) with folders: each `/` in a space's name is a folder (`work/api` is `api` inside `work`), and folders fold. The Agents list puts its "Grouped by space" view in the same folders, and its Priority view shortens folder names (`personal/projects/Shed` reads `per/pro/Shed`). |
| [`artifacts`](mods/artifacts) | A side panel with your claude.ai artifacts as a thumbnail grid (dark screenshots in dark mode), with search. Clicking one opens it in a new browser window. |
| [`sheet-tabs-artifacts`](mods/sheet-tabs-artifacts) | Herdr's tab bar (`sheet-tabs`, 0.1.20) with an **Artifacts** button that opens the `artifacts` panel. |
| [`open-code`](mods/open-code), [`open-finder`](mods/open-finder), [`open-github`](mods/open-github) | Open the focused folder in VS Code, in Finder, or on GitHub, through [`bin/herdr-open`](bin/herdr-open). Folders on a remote Herdr machine open in VS Code over Remote-SSH. Also in the command palette. |
| [`open-links`](mods/open-links) | ⌘-click on a file path in a terminal opens it in VS Code at its `:line:column`, also on a remote Herdr machine (over Remote-SSH). Folders, pictures, PDFs and the like still go to the Mac's default app. Paths that Herdr's detection cuts short (at a `(`, or where a program like Claude Code broke the line itself) are completed from the terminal text when you click their start. Plain relative paths with spaces (`docs/My Notes/a.md`) aren't detected by Herdr at all; write them with `./`, `~/` or `/`. |
| [`picker-titles`](mods/picker-titles) | Herdr's Go to picker (⌘P) showing and searching unnamed tabs by their agent's title, as the tab bar does, instead of their number. A workaround for [herdr-app#1679](https://github.com/herdrdev/herdr-app/issues/1679); bind it with `"cmd-p": "mod.open:picker-titles"` in keys.json. |
| [`toast-titles`](mods/toast-titles) | Herdr's notification toast, but an agent's "finished" / "needs you" toast names an unnamed tab by its agent's title instead of its number (`~ / Fix login` rather than `~ / 2`). The `folders` layout uses it via `"toast": "toast-titles"`. |
| [`shell/herdr-shell-status.bash`](shell/herdr-shell-status.bash) | Not a mod: a bash hook that puts a running shell command in the sidebar's Agents list, like an agent. It shows as *working* while the command runs, then *done* (with Herdr's "finished" toast) if it took 10 s or more. Quicker commands drop out of the list again. See below. |
| [`reviewer`](mods/reviewer) | [vytasgavelis/herdr-reviewer](https://github.com/vytasgavelis/herdr-reviewer) (0.6.0, commit `01e6d10`) with a Ruby highlighting patch; see below. |

[`layouts/folders.json`](layouts/folders.json) is a copy of Herdr's `main` layout (0.1.20, the new look) that uses all of the above: the two clones above, the reviewer in place of Changes, an Artifacts panel, and `open-links` for ⌘-clicks.

## Install

```sh
git clone git@github.com:ianneub/herdr-mods.git
cp -R herdr-mods/mods/* ~/.config/herdr-app/mods/
cp herdr-mods/layouts/folders.json ~/.config/herdr-app/layouts/
```

Then pick the **folders** layout in Herdr (⌘⇧L cycles layouts). To use only some of the mods, copy just those and point the matching blocks of your own layout at them. In `sheet-side-folders` the agents list reads the folders that the spaces list publishes (shared `space.folders`), so use it for both the `spaces` and `agents` parts.

### open-code / open-finder / open-github

These and `open-links` run `~/bin/herdr-open`, so put the script there:

```sh
cp herdr-mods/bin/herdr-open ~/bin/ && chmod +x ~/bin/herdr-open
```

Bind them in `~/.config/herdr-app/keys.json`:

```json
"cmd-shift-e": "mod.open:open-code",
"cmd-shift-f": "mod.open:open-finder",
"cmd-shift-u": "mod.open:open-github"
```

`herdr-open` needs `jq`, `gh` (for GitHub) and VS Code. It can also run outside Herdr (from a hotkey in Ghostty, say). There it works out what is in front: a pane in the local `herdr`, a saved herdr SSH machine, or an ssh session to your server. For that last case, name the server in `~/.config/herdr-open.conf`:

```sh
HOST=myserver                                          # your Remote-SSH host, as in ~/.ssh/config
HOST_NAMES="myserver myserver.example.ts.net 10.0.0.5" # other names it's reached by
```

### artifacts

`sync.py` uses Claude Code's claude.ai login from the macOS Keychain (`Claude Code-credentials`) to list your artifacts. It reads the login each time and doesn't store it. It never refreshes an expired login, since that would sign Claude Code out. If the panel says the login has expired, start Claude Code once. It calls an **undocumented** endpoint (`api.anthropic.com/api/frame/artifacts`), so it may stop working without notice. Thumbnails are cached under `~/.config/herdr-app/data/artifacts/`. The script needs macOS (`security`, `sips`). Clicking a card opens it in Brave; change `open()` in `main.js` to use another browser.

### reviewer

This is the Changes panel with syntax coloring and PR-style line comments that go to the space's agent. It's by Vytas Gavelis (MIT, see [LICENSE](mods/reviewer/LICENSE) and [THIRD-PARTY-NOTICES](mods/reviewer/THIRD-PARTY-NOTICES)). The one patch here on top of upstream, in `highlight.js`: Ruby highlighting for extensionless Ruby files (Gemfile, Rakefile, …), `.erb`, symbols, `key:` labels, `@ivars`, `$globals` and regex literals.

### herdr-shell-status (bash)

Herdr lists a terminal as an agent when its program reports a status over OSC 7501. This hook makes bash report one for every command you type in a Herdr terminal (`HC_TERMINAL_ID` is set):

- the command starts: `state=working`, and the terminal title becomes the command, so the Agents list and the tab say what's running;
- it ends after `HERDR_SHELL_DONE_AFTER` seconds (default 10) or more: `state=done`, and the title stays until the next command;
- it ends sooner: `state=clear`, which takes the shell out of the Agents list again. Herdr ignores other values here (empty, `none`, `release`), and it doesn't clear a shell's own report when the prompt comes back.

Interactive programs are skipped by their first word, so they don't sit at "working" while you use them: agents (`claude`, `codex`, …), editors, pagers, `ssh`, `tmux`, `top`, REPLs. Add your own with `HERDR_SHELL_IGNORE="rails foreman"`, set before the hook is sourced. A program that opens an editor (`git commit`) still shows as working until you close it.

Source it at the end of `~/.bashrc`, after starship or anything else that sets `PS0` or `PROMPT_COMMAND`; it adds to both rather than replacing them:

```sh
cp herdr-mods/shell/herdr-shell-status.bash ~/.config/bash/
echo '[[ -r ~/.config/bash/herdr-shell-status.bash ]] && . ~/.config/bash/herdr-shell-status.bash' >> ~/.bashrc
```

It needs bash 5 (`EPOCHSECONDS`); macOS's own bash is 3.2, so use Homebrew's.

### open-links

`open-links` declares `link_handlers` in its `mod.json`, and Herdr adds it to your layout's `link_handlers` the first time it sees it (`layouts/folders.json` already lists it). It passes URLs on to Herdr.

## License

Apache License 2.0 ([LICENSE](LICENSE)), except `mods/reviewer` (MIT). `sheet-side-folders`, `sheet-tabs-artifacts`, `picker-titles`, `toast-titles` and `reviewer` are modified copies of mods that ship with Herdr, which are Apache 2.0.
