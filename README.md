<p align="center">
  <img src="assets/banner.svg" alt="ClaudeWindows: type /window, pick a layout, every Claude Code session lands in its place" width="100%">
</p>

<p align="center">
  <img alt="macOS" src="https://img.shields.io/badge/macOS-Terminal.app-black?logo=apple&logoColor=white">
  <img alt="Claude Code plugin" src="https://img.shields.io/badge/Claude%20Code-plugin-d97757">
  <img alt="No dependencies" src="https://img.shields.io/badge/dependencies-0-d97757">
  <img alt="License MIT" src="https://img.shields.io/badge/license-MIT-blue">
</p>

<p align="center">
  <b>Tidy up your Claude Code sessions with one command.</b><br>
  Type <code>/window</code>, use the arrow keys to pick a layout from live ASCII previews, then press <kbd>Enter</kbd>. Done.
</p>

---

## Why

Running three, four or six Claude Code sessions at once is great until your screen becomes a pile of overlapping Terminal windows, all titled `zsh — claude --resume 9c5a83…`.

**ClaudeWindows fixes both problems from inside Claude Code:**

- **Arrange:** `/window` opens a picker right in your terminal. Every layout comes with a preview drawn for the number of windows you have open right now.
- **Name:** each window gets a clean title made of its position, what that session is working on, and its project folder:
  `① Refactor auth flow · api`, `② Fix CI · web`, `③ Write docs`.
- **Your own layouts:** describe one in plain words ("one big on the left, two stacked on the right") and it is saved to the list for good.

Picking a layout runs a small local script. **No agent starts and no model is called**, so your working context stays exactly as it was.

## How it works

```mermaid
flowchart LR
    A["/window"] --> B["Picker with ASCII previews<br/>(← ↑ → ↓ to choose)"]
    B -- Enter --> C["Local script arranges<br/>Terminal windows"]
    C --> D["Windows renamed<br/>① topic · folder"]
    B -- "describe a new layout" --> E["Haiku turns it into<br/>a layout, saved ★"]
    E --> B
```

```
  3 windows  ·  ←↑→↓ choose · Enter arrange · ↓ at the end: new layout · Esc close

  ╭────────────────────────────╮ ╭────────────────────────────╮
  │▶ Grid                      │ │  Focus                     │
  │evenly tiled                │ │active window large         │
  │┌───────┐┌──────┐┌───────┐  │ │┌──────────────┐┌────────┐  │
  ││       ││      ││       │  │ ││              ││   2    │  │
  ││   1   ││  2   ││   3   │  │ ││      1       │└────────┘  │
  ││       ││      ││       │  │ ││              │┌────────┐  │
  ││       ││      ││       │  │ ││              ││   3    │  │
  │└───────┘└──────┘└───────┘  │ │└──────────────┘└────────┘  │
  ╰────────────────────────────╯ ╰────────────────────────────╯

  New layout: e.g. one big on the left, two stacked on the right
```

- It is a [Claude Code plugin](https://docs.claude.com/en/docs/claude-code/plugins) made of one TypeScript hooks module and one shell script.
- The window work is done with macOS's built-in `osascript` (JavaScript for Automation). There is no network access, no telemetry and nothing to compile.
- The only part that uses a model is **New layout**: one small Haiku call turns your description into window positions. It runs on the side, so it doesn't touch your conversation.

## Install

In any Claude Code session in your terminal:

```
/plugin install window-layouts --marketplace ninodinoo/ClaudeWindows
```

Answer `y` to add the marketplace, then press <kbd>Enter</kbd> to install for your user. The command is available right away, with no restart needed.

<details>
<summary><b>Other ways to install</b></summary>

From a shell:

```bash
claude plugin install window-layouts --marketplace ninodinoo/ClaudeWindows
```

From a local clone, for hacking on it:

```bash
git clone https://github.com/ninodinoo/ClaudeWindows.git
claude --plugin-dir ./ClaudeWindows
```
</details>

### 🤖 Let your AI agent install it

Paste this into Claude Code, or any coding agent with shell access:

```text
Install the ClaudeWindows plugin for Claude Code from https://github.com/ninodinoo/ClaudeWindows.
1. Check that this is a Mac and that Terminal.app is the terminal in use (TERM_PROGRAM=Apple_Terminal).
   If not, stop and tell me: ClaudeWindows only supports Terminal.app for now.
2. Run: claude plugin install window-layouts --marketplace ninodinoo/ClaudeWindows
3. Confirm it worked with: claude plugin list
4. Tell me to type /window, and that macOS will ask once whether Claude may control Terminal. I should click OK.
```

### One permission

The first time you pick a layout, macOS asks whether **Claude** (or your terminal) may **control Terminal**. Click **OK**. You can review it later in **System Settings → Privacy & Security → Automation**.

## Usage

| Key or command | What happens |
|---|---|
| `/window` | Opens the picker |
| <kbd>←</kbd> <kbd>→</kbd> | Previous or next layout |
| <kbd>↑</kbd> <kbd>↓</kbd> | Up or down one row. <kbd>↓</kbd> on the last row jumps to **New layout** |
| <kbd>Enter</kbd> | Arrange the windows with the highlighted layout |
| <kbd>Esc</kbd> | Close without changing anything |

### Built-in layouts

| Layout | Arrangement |
|---|---|
| **Grid** | Up to 3 windows side by side, then 2×2, 3×2, 3×3 and so on |
| **Focus** | The active window on the left (60%), the rest stacked on the right |
| **Columns** | All windows side by side |
| **Rows** | All windows one above the other |
| **Stack** | Cascaded and slightly offset |

A layout that would look exactly like another one for your current window count is hidden. With 3 windows, for example, Columns and Grid are the same.

### Your own layouts

Move down to **New layout**, describe what you want and press <kbd>Enter</kbd>:

> *"two big ones on top, three small ones along the bottom"*
> *"main window in the middle, one narrow column on each side"*

It shows up in the list with a ★ and is kept across sessions. Saved layouts are listed under **Delete your own**, where you can remove them.

### From a plain shell

The script works without Claude Code too. Clone the repo and run it directly:

```bash
./scripts/window focus     # grid · columns · rows · focus · stack
./scripts/window names     # rename only, move nothing
./scripts/window grid 0    # second argument = gap in points (default 8)
```

## Troubleshooting

<details>
<summary><b>Nothing moves when I pick a layout</b></summary>

macOS blocked the automation. Open **System Settings → Privacy & Security → Automation** and allow your terminal or Claude to control **Terminal**. If no entry is listed, run this once in a shell to trigger the prompt again:

```bash
osascript -e 'tell application "Terminal" to get name of windows'
```
</details>

<details>
<summary><b>The ① numbers disappear after a while</b></summary>

Claude Code updates the window title while a session is working, so it replaces the custom title. Run `/window` again to get the numbers back. If you'd rather keep the titles fixed, start Claude Code with `CLAUDE_CODE_DISABLE_TERMINAL_TITLE=1`.
</details>

<details>
<summary><b>The title still shows "zsh —" and the whole command line</b></summary>

That comes from your Terminal profile, not from ClaudeWindows. In **Terminal → Settings → Profiles → Window**, turn off *Active process name*, *Arguments* and *Working directory or document*.
</details>

<details>
<summary><b><code>/window</code> is not found</b></summary>

Run `/reload-plugins`, or start a new session. Check `claude plugin list` for `window-layouts`.
</details>

## Limitations

- **macOS + Terminal.app only.** iTerm2, Ghostty, WezTerm and others are not supported yet.
- It arranges windows on the **main display**.
- Minimised and hidden windows are left alone.

## Uninstall

```
/plugin uninstall window-layouts
```

## Contributing

Issues and PRs are welcome. Ideas: iTerm2 and Ghostty support, multiple displays, a global hotkey, and arranging automatically when a new session starts.

The code is small: [`hooks/register.tsx`](hooks/register.tsx) holds the picker and [`scripts/window`](scripts/window) does the window work.

## License

[MIT](LICENSE)

---

<sub>ClaudeWindows is an independent community project and is not affiliated with or endorsed by Anthropic. “Claude” is a trademark of Anthropic.</sub>
