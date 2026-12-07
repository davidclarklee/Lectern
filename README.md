# Lectern

**Turn a long video, podcast or lecture transcript into a study guide you can actually learn from.**

Lectern is a skill for Claude. Give it a YouTube link or a pasted transcript, and it writes a chaptered study guide with short sections and shaded **Review / Recall** boxes that restate the key points. You get a real Word document (`.docx`), a Markdown file, or both.

**Just paste the link.** In Claude Code on your own computer, Lectern fetches the video's full transcript word for word by itself, using a small bundled Python script, so there's no copying and pasting. If Python isn't installed yet, Lectern asks whether to install it for you, walk you through it, or let you paste the transcript instead.

### Sample

| Cover page | A chapter page |
|---|---|
| ![The cover of a Lectern study guide](docs/sample-cover.png) | ![A chapter page with two Review / Recall boxes](docs/sample-page.png) |

*Two pages from a guide Lectern made from [Warren Buffett's final lessons for all of us](https://www.youtube.com/watch?v=jCMF02KQpXM) by Chris Norlund. The ideas and the video belong to their creator; the pages are shown only as a short example of Lectern's output.*

---

## What you get

- **Numbered chapters** based on the content itself, the way a course syllabus is organized
- **Short sections** of explanation, plus clean bulleted lists wherever the speaker lists steps, types or tactics
- **Review / Recall boxes** after the most important points, so the main ideas stand out
- **A cover page** with the guide title, the video's original title, author, link and length
- **Every specific kept:** numbers, prices, dates, names and the speaker's own terms

Lectern is built to help you *understand* the material. It summarizes and explains. It never quizzes you.

## How it works

1. **Get the transcript.** Paste it, upload it, or give a YouTube link and Lectern fetches it for you (see [Where it runs](#where-it-runs)). If fetching needs Python and it isn't installed, Lectern asks first: install it for you, show you how, or skip to pasting.
2. **Answer three quick questions:** output format, how to place review boxes, and whether to trim anything.
3. **Approve any cuts.** If you ask Lectern to remove sponsor reads, promos or an intro, it shows you each passage with its time range and a jump link. Nothing is cut until you approve it.
4. **Confirm and go.** Lectern lists every setting, the title and the author, and waits for your "go".
5. **Download your guide.** The `.docx` and/or `.md` file is saved for you.

## Where it runs

| Where | Pasted or uploaded transcript | YouTube link (automatic fetch) |
|---|---|---|
| Claude Code on your own computer (terminal, or a local session in the desktop app's Code tab) | Yes | Yes |
| Claude.ai chat, Cowork, cloud Code sessions | Yes | No. YouTube is blocked there, so Lectern asks you to paste the transcript or offers step-by-step setup for Claude Code |

## Install

Download `lectern-transcript-study-guide.skill` from the [Releases](../../releases) page. (A `.skill` file is a zip archive.)

**Claude app (chat and Cowork):** open **Customize → Skills** and upload the file. To update, delete the old Lectern first, then upload the new one.

**Claude Code:** unzip the file into your personal skills folder so that this file exists:

```
~/.claude/skills/lectern-transcript-study-guide/SKILL.md
```

On Windows (PowerShell):

```powershell
Copy-Item "$HOME\Downloads\lectern-transcript-study-guide.skill" "$env:TEMP\lectern.zip"
Expand-Archive "$env:TEMP\lectern.zip" "$env:USERPROFILE\.claude\skills" -Force
```

On a Mac:

```bash
mkdir -p ~/.claude/skills && unzip -o ~/Downloads/lectern-transcript-study-guide.skill -d ~/.claude/skills
```

Then restart Claude Code. A beginner-friendly walkthrough is in [`references/cli-quickstart.md`](lectern-transcript-study-guide/references/cli-quickstart.md).

### Requirements for Claude Code

- **Node.js** (LTS) to build the `.docx`. Nothing to `npm install`.
- **Python 3** and the free `youtube-transcript-api` add-on, only for automatic YouTube fetching. You don't have to set these up first: if either is missing, Lectern asks your permission and can install them for you (or walk you through it).

## Usage

In Claude Code, from the folder where you want the guide saved:

```
/lectern-transcript-study-guide https://www.youtube.com/watch?v=VIDEO_ID
```

Anywhere else, paste a transcript and say something like *"make a study guide from this"* or *"Lectern this transcript."*

## What's inside

```
lectern-transcript-study-guide/
├── SKILL.md                          The skill's instructions for Claude
├── references/
│   ├── cli-quickstart.md             Step-by-step Claude Code setup for non-terminal users
│   └── install-python.md             Plain-English Python install guide, handed out on request
└── scripts/
    ├── fetch_youtube_transcript.py   Fetches YouTube captions word for word
    ├── transcript_tools.js           Finds timestamps, locates and cuts passages, splits chapters
    ├── build_docx.js                 Builds the Word document
    └── jszip.bundle.js               Bundled zip library (no install needed)
```

Scripts handle the mechanical work (fetching, cutting, building the file). Claude handles the judgment (chapters, writing, review boxes).

## Good to know

- **Captions:** auto-generated YouTube captions can mishear names. Check proper names in the finished guide.
- **No captions, no guide:** Lectern can't create a transcript from audio.
- **Short content:** works best on transcripts of a few hundred words or more. It isn't meant for plain one-paragraph summaries.
- **Be considerate with YouTube:** the fetcher makes about two requests per video, fetches each video only once, and never logs in or uses your account. Heavy use can get your connection temporarily rate-limited.

## License

[MIT](LICENSE). The bundled JSZip library is used under its MIT license; see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
