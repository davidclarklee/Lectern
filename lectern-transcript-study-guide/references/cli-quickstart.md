# Lectern from the command line: step by step

Use this when you want Lectern to grab a YouTube transcript for you instead of copying it
by hand. Claude chat and Cowork normally can't reach YouTube, but Claude Code running on
your own computer can, because it uses your normal internet connection.

**Prefer not to use a terminal?** A **local** session in the **Code** tab of the Claude
desktop app works too. You still need Python, Node.js and the transcript library from
Part 2 (skip `claude --version`), and the skill from Part 3. Then:

1. Open the Claude desktop app and click **Code**.
2. Start a new **local** session (not cloud) and choose the folder where you want the
   study guide saved.
3. For Part 3, send the "Easiest" message there, then start another new session.
4. Type `/lectern-transcript-study-guide`, a space and the video link, and press Enter.

Parts 1–3 happen once. After that, each study guide is just Part 4.

---

## Part 1: which window am I in?

There are two different kinds of window, and they take different kinds of typing.

**A plain terminal window** is where you type computer commands. On Windows it's called
**PowerShell**, and each line starts with something like this, followed by a blinking
cursor:

```
PS C:\Users\YourName>
```

**Claude Code** is a program that runs *inside* that window. Once it starts, the window
shows a Claude welcome box and an input box with a `>` in it. There you type messages to
Claude in plain English, plus slash commands like `/exit`.

Typing `claude` starts Claude Code. If Claude Code is already running and you type
`claude`, you get a second copy. To get from Claude Code back to the plain window, type
`/exit` and press Enter.

**Pasting:** paste with **Ctrl+V** or a **right-click** (on a Mac, Cmd+V). Press
**Enter** after each command.

**Opening PowerShell:** press the **Windows key**, type `PowerShell`, and click
**Windows PowerShell**. On a Mac, press Cmd+Space, type `Terminal`, and press Enter.

---

## Part 2: install Claude Code, Python and Node.js (once)

In a plain window, type each line below and press Enter. Each should print a version
number.

| Type this | Working looks like | If it says "not recognized" (or the Microsoft Store opens) |
|---|---|---|
| `claude --version` | `2.1.200 (Claude Code)` | Paste `irm https://claude.ai/install.ps1 \| iex` and press Enter. On a Mac: `curl -fsSL https://claude.ai/install.sh \| bash`. Needs a paid Claude plan. |
| `python --version` | `Python 3.12.4` | Go to python.org → Downloads, run the installer, and on the **first** screen tick **Add python.exe to PATH**. On a Mac, type `python3` instead of `python` everywhere. |
| `node --version` | `v22.11.0` | Go to nodejs.org, download the **LTS** version, and run it with the default choices. |

After installing anything, **close the window and open a new one** before checking again.

`claude --version` only prints a number; it doesn't start Claude Code.

**Python is optional here.** If you skip it, Lectern notices when you give it a YouTube
link and asks whether to install Python for you, walk you through installing it yourself,
or let you paste the transcript instead.

Then install the transcript library. Type this and press Enter:

```
pip install youtube-transcript-api
```

It should end with "Successfully installed…" or "Requirement already satisfied". If
`pip` is "not recognized", use `python -m pip install youtube-transcript-api`.

---

## Part 3: install the Lectern skill for Claude Code (once, and again for updates)

Claude Code doesn't see skills you uploaded to the Claude app, so it needs its own copy.

**Easiest:** start Claude Code (type `claude` and press Enter), then send it this
message, putting the real location of your `.skill` file in place of the example path:

```
Please unpack the zip archive "C:\Users\YourName\Downloads\lectern-transcript-study-guide.skill"
into my personal Claude Code skills folder, so that
%USERPROFILE%\.claude\skills\lectern-transcript-study-guide\SKILL.md exists, replacing
any older copy. Then confirm the file is there.
```

Choose **Yes** when it asks permission. Then type `/exit`, press Enter, and type `claude`
to start a fresh copy that can see Lectern.

**Or by hand in PowerShell.** Replace the path in the first line with your file's
location. Paste each line and press Enter:

```
Copy-Item "C:\Users\YourName\Downloads\lectern-transcript-study-guide.skill" "$env:TEMP\lectern.zip"
Expand-Archive "$env:TEMP\lectern.zip" "$env:USERPROFILE\.claude\skills" -Force
Test-Path "$env:USERPROFILE\.claude\skills\lectern-transcript-study-guide\SKILL.md"
```

The last line should print `True`.

On a Mac:
`mkdir -p ~/.claude/skills && unzip -o ~/Downloads/lectern-transcript-study-guide.skill -d ~/.claude/skills`

---

## Part 4: make a study guide

1. Open a plain PowerShell window.
2. Go to the folder where you want the study guide saved. Type `cd`, a space, then the
   folder path in quotes, and press Enter. For example:

   ```
   cd "C:\Users\YourName\Documents\Study Guides"
   ```

   (The folder must already exist. Create it in File Explorer first if needed.)
   Shortcut: open the folder in File Explorer, click the address bar, type `powershell`,
   and press Enter. A PowerShell window opens already inside that folder.
3. Type `claude` and press Enter.
4. In the Claude Code input box, type the skill name, a space, and the video link, then
   press Enter:

   ```
   /lectern-transcript-study-guide https://www.youtube.com/watch?v=VIDEO_ID
   ```

5. Answer the questions. Allow it to run Python and Node when it asks. The `.docx`
   and/or `.md` files appear in that folder.
6. When you're done, type `/exit` and press Enter.

---

## If something goes wrong

- **"network_blocked" on your home connection:** YouTube is temporarily refusing your
  connection, usually after many requests. Wait an hour, or paste the transcript instead.
- **"no_captions":** the video has no transcript at all. Lectern can't make one from the audio.
- **"not_installed":** the transcript add-on is missing. Lectern asks to install it for
  you; say yes, or run the pip step in Part 2 again.
- **`/lectern-transcript-study-guide` isn't recognized:** Part 3 didn't take, or Claude
  Code was already running when you installed it. Type `/exit`, then `claude`, and try
  again.
- **Words look a little off:** auto-generated captions have no punctuation and sometimes
  mishear names. Lectern writes from them as they are, so check proper names in the guide.
