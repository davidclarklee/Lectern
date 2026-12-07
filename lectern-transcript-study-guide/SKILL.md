---
name: lectern-transcript-study-guide
description: >
  Turn a long spoken-word transcript (YouTube video, podcast, lecture, course recording)
  into a study guide that helps a reader understand the subject: numbered chapters, short
  sections and shaded key-point review boxes, as a real .docx and/or Markdown. Fetches a
  YouTube transcript word for word from a link when run in Claude Code on the user's own
  machine; elsewhere asks for a pasted transcript and offers CLI setup instructions. Use
  when the user pastes, uploads or links a transcript or YouTube video and wants a study
  guide, course notes, a chapter breakdown or a document to learn from, e.g. "make a
  study guide from this", "turn this transcript into notes", "chapterize this",
  "Lectern". Not for transcripts under a few hundred words, non-transcript documents,
  or plain summaries.
---

# Lectern: Transcript to Study Guide

Turn a raw transcript into a chaptered study guide whose job is to help the reader
**understand** the subject: numbered chapters, each broken into short sections, with
shaded "Review / Recall" boxes that restate the key points. The guide teaches and
summarizes. It never quizzes: no questions, no self-tests, no fill-in-the-blanks.

Output is a real `.docx` (genuine OOXML, built by a bundled script) and/or a Markdown
version. Read the transcript once; every step below works from that one reading.

## Process overview

1. **Get the transcript.** Pasted text, an uploaded file, or a YouTube link fetched by
   `scripts/fetch_youtube_transcript.py` where the network allows it. Before the first
   fetch, check that Python is installed; if it isn't, ask the user how to continue.
2. **Scan once.** Detect timestamps and infer metadata from the same read.
3. **Ask, then confirm.** One multiple-choice batch (format, review boxes, trim). If
   anything is to be cut, a second batch: one Cut/Keep chip per passage, each with its
   time range so the user can check it. Then one plain-text confirmation of every
   setting plus title and author.
4. **Outline.** Content-driven chapters, each with a verbatim `startMarker`.
5. **Slice.** `transcript_tools.js slice-chapters`.
6. **Write.** Each chapter from its own slice, silently.
7. **Build.** `build_docx.js` for the `.docx`, and/or the Markdown.

### Which interface am I in?

This matters only for Step 1 and Step 7.

- **Claude Code on the user's machine (the CLI, or a local session in the desktop app's
  Code tab):** you run commands on the user's own computer and write files into their
  current folder. Everything below that says "the CLI" covers both. The YouTube fetch normally works.
- **claude.ai chat, Cowork, or a cloud Code session:** you work in a cloud or sandboxed workspace behind a network
  allowlist. YouTube is refused. The fetch script reports this as `network_blocked`.

When unsure, just try the fetch: its result tells you.

**Question tool:** use whatever multiple-choice tool this interface provides
(`ask_user_input_v0` in claude.ai chat, `AskUserQuestion` in Cowork and Claude Code).
Everything below calls it "the chips". Keep every question to at most 4 options.

## Step 1: Get the transcript

**Pasted or uploaded text.** Use it as-is. For an uploaded .docx/.pdf/.txt, extract the
text with ordinary file tools (the docx/pdf skills help if needed). No OCR: a scanned,
image-only PDF extracts as empty. Say so rather than generating from nothing.

**A YouTube link.** First check for Python (below), then fetch.

### Python check (the CLI only)

The fetcher is the only part of Lectern that uses Python. In claude.ai chat, Cowork or a
cloud session, skip this check and go straight to the fetch: it will report
`network_blocked`, and installing Python wouldn't help there.

1. **Look for Python.** Try, in order: `~/.lectern-venv/bin/python` (Windows:
   `%USERPROFILE%\.lectern-venv\Scripts\python.exe`), then `python`, `python3`, `py -3`,
   each with `--version`. Stop at the first one that prints `Python 3.…` and use that
   exact command as `<python>` everywhere below. Anything else counts as not found,
   including Windows' "Python was not found; run without arguments to install from the
   Microsoft Store" message. Never open the Microsoft Store. On a Mac, if
   `xcode-select -p` fails, `/usr/bin/python3` is only a stub that opens an install
   pop-up: don't run `python3` there; check the locations in step 2 instead.
2. **Look for a copy that is installed but not on the PATH**, e.g. one installed earlier
   in this session (the running session doesn't see PATH changes until it restarts).
   Windows: `%LOCALAPPDATA%\Programs\Python\Python3*\python.exe`, then
   `C:\Program Files\Python3*\python.exe`. Mac: `/opt/homebrew/bin/python3`,
   `/usr/local/bin/python3`, `/Library/Frameworks/Python.framework/Versions/3.*/bin/python3`.
   If one prints `Python 3.…`, use its full path as `<python>`.
3. **Found:** go on to the fetch. Don't mention Python.
4. **Not found:** before anything else, ask one chip question (header `Python`). The
   Turn 1 cards come later, once the transcript is in hand, because the trim options
   depend on it.

   **"Python isn't installed on this computer. Lectern uses it to fetch the YouTube
   transcript for you. How would you like to continue?"**

   1. **Install it for me:** "I'll install Python and a free transcript add-on. You
      approve each command."
   2. **I'll install it myself:** "You get step-by-step instructions, then we carry on
      here."
   3. **Skip the fetch; I'll paste or upload it:** "Nothing is installed. You add the
      transcript yourself."

   Install nothing without a clear yes, from this card or from a message that plainly
   asks you to install it. The chat-box rules in Step 3 apply to this card.

**Option 1: install it for them.** Say in one line what you're about to run, then run it.
Claude Code shows its own permission prompt for the command, and the user must approve
that too.

- **Windows:** `winget install --id Python.Python.3.14 -e --accept-package-agreements --accept-source-agreements --override "/quiet InstallAllUsers=0 PrependPath=1 Include_launcher=1 InstallLauncherAllUsers=0"`.
  It installs for this user only and usually needs no administrator rights. If Windows
  asks "Do you want to allow this app to make changes?", tell the user to click **Yes**.
- **Mac:** if `brew --version` works, run `brew install python`. Otherwise run
  `xcode-select --install` and tell the user: "A window will appear: click **Install**,
  wait until it says the software was installed (this can take several minutes), then
  type **done** here."
- **Linux:** installing needs the user's password, so give them the command to run
  themselves (`sudo apt install python3 python3-pip python3-venv`, or their
  distribution's equivalent) and wait for "done".

Then find the new Python with steps 1 and 2 (usually step 2: it isn't on this session's
PATH yet). Install the add-on as described for `not_installed` below; that's covered by
this card's yes, so don't show the add-on card. Then fetch. No restart and no new session
are needed. If winget is missing or any step fails, say so in one line and continue as
Option 2.

**Option 2: they install it themselves.** Copy `references/install-python.md` into the
user's current folder as `Lectern-Install-Python.md` and give its path. Also put the
short steps for their system in the chat (Windows or Mac; one line for Linux), taken from
that file, and end with: "Type **done** here when it's finished. You don't need to
restart Claude." On "done", run steps 1 and 2 again. If it's still not found, say so in
one line, point to the file's "If Lectern still can't find Python" part, and show the
Python card again.

**Option 3: they skip the fetch.** Give these steps in chat, then wait:

- **To paste:** on the video's YouTube page, click **…more** under the title to open the
  description, scroll down and click **Show transcript**. Click the first line of the
  transcript panel, scroll to the end and Shift+click the last line to select it all,
  copy it (Ctrl+C, or Cmd+C on a Mac), and paste it here (Ctrl+V or Cmd+V).
- **To upload:** paste it into a text file, save it (e.g. `transcript.txt`), then drag
  the file into this chat or type its full path here.

When the transcript arrives, continue at Step 2.

### Fetching responsibly

The fetcher reads the same captions YouTube shows under **Show transcript**, plus the
video's public title and channel. It uses no login, cookies, proxies or API key, and
makes about two requests per video. Heavy use can get the user's internet connection
temporarily refused by YouTube, so:

- **Fetch each video once.** If `transcript_<id>.txt` is already in the work folder,
  read it instead of fetching again, and say so in one line (title and author then come
  from Turn 2).
- **Never retry a failed fetch on your own,** never loop, and never try another route.
- **One video at a time.** If the user asks for several, fetch them one after another,
  not all at once, and suggest a pause after five or so.
- Never add cookies, a login, a proxy or an API key to the fetch, even if asked.

### Fetch

```
<python> scripts/fetch_youtube_transcript.py "<url>" --out <work-folder>/transcript_<id>.txt
```

In the CLI, `<work-folder>` is the user's current folder; elsewhere use your own scratch
folder (and plain `python`, or `python3` if that isn't found). Read its JSON result:

- **`ok: true`:** read the file it wrote. It has one timestamped line per caption (`m:ss text…`, YouTube's
  own format), which is what Step 2's timestamp tools expect. Carry `title` into `meta.originalTitle`,
  `author` into `meta.author`, and `url` and `duration` into `meta`. If `captions` is
  `auto-generated`, mention once, in the Step 3 confirmation, that auto captions can
  mishear names. `>>` marks a change of speaker: use it to tell voices apart, but never
  carry it into the guide.
- **`not_installed`:** (YouTube is reachable; only the library is missing.) Unless the
  user already said yes on the Python card, ask one chip question first (header
  `Add-on`): **"Lectern needs a free add-on, youtube-transcript-api, to read YouTube's
  captions. It's open source, needs no account or key, and installs with one command.
  Install it?"** Options: **Yes, install it** / **No, I'll paste or upload the
  transcript**. The chat-box rules apply; only a clear yes installs.
  - **Yes:** run `<python> -m pip install youtube-transcript-api` once (Claude Code also
    asks permission for the command), then rerun the fetcher. If pip refuses with
    "externally-managed-environment" (common with Homebrew and Linux Pythons), make a
    private environment instead: `<python> -m venv ~/.lectern-venv` (Windows:
    `%USERPROFILE%\.lectern-venv`), then use that environment's Python (Python check,
    step 1) for the install and the fetch.
  - **No:** give the Option 3 paste/upload steps above and wait.
  - If the install is refused or fails, don't retry or work around it. In the CLI, say
    so and give the Option 3 steps; elsewhere go to "Paste or switch to the CLI" below.
- **`no_captions` / `video_unavailable` / `invalid_url`:** tell the user plainly and ask
  for a pasted transcript or a corrected link.
- **`network_blocked`** (normal in claude.ai chat and Cowork): this interface can't reach
  YouTube. **Do not try other routes** (curl, a different library, a mirror, a browser).
  Go to "Paste or switch to the CLI" below.

**No transcript and no link.** In the CLI, ask for a YouTube link or a pasted transcript.
Anywhere else, go to "Paste or switch to the CLI".

### Paste or switch to the CLI

Say in one or two sentences that this interface can't fetch YouTube transcripts, so there
are two ways forward: paste the transcript here, or run Lectern in Claude Code (the CLI)
on their own computer, where it fetches the transcript automatically. If the problem was a refused or failed
install, say that instead. Give the paste steps
in one line: on the YouTube page, open the description (**…more**), click **Show
transcript**, select all the text in the transcript panel, copy it, and paste it here.

Then ask one chip question: **"How would you like to continue?"**

1. I'll paste the transcript here
2. I'll use the CLI: send me step-by-step instructions
3. I'll use the CLI: I already know how

- **Option 1:** wait for the paste, then continue at Step 2.
- **Option 2:** copy `references/cli-quickstart.md` into the outputs folder as
  `Lectern-CLI-quickstart.md` and present it as a downloadable file. The desktop app
  renders it if they open it instead of downloading. Add one line saying the same
  `.skill` file they installed here is what Part 3 of the guide unpacks, and stop there.
- **Option 3:** remind them of the one command,
  `/lectern-transcript-study-guide <youtube-url>`, run from the folder where they want the
  guide saved, and stop there.

Free text here (e.g. they paste the transcript straight into the answer) is fine: if it
looks like a transcript, use it.

## Step 2: Scan once (timestamps and metadata)

**Timestamps.** Run:

```
node scripts/transcript_tools.js detect-timestamps --in <request.json>
```

with `request.json` = `{"transcript": "<full text>"}`. It returns
`{ok, count, first, last, firstFmt, lastFmt}`. `ok: true` means a real timeline exists.
Timestamps are cut points only and never appear in the guide.

**Keep the original text, timestamps and all, until Step 3 is done.** Step 3 locates
passages in it to show the user exact times. "Applying the trim" at the end of Step 3
always strips the timestamps, even when nothing is cut. Otherwise `m:ss` tokens end up
inside chapter markers.

**Metadata.** From the same read (no second pass), infer what you can for the cover:

- a working `title`: the guide's own title, from the transcript's language or topic;
- `meta.originalTitle`: the video's or episode's published title, if known (from the
  fetcher, or stated in the pasted text);
- `meta.author`: presenter or channel;
- `meta.source`: a course, publication, or show name distinct from the author;
- `meta.url`: only if actually present. Never invent one;
- `meta.duration`.

## Step 3: Ask, then confirm

Two short turns, or three when something is to be cut, in this order.

### Turn 1: the chips

One chip batch, questions **in exactly this order**: output format, review boxes, trim.

1. **Output format:** `.docx`, Markdown, or both. Recommend both: Markdown is readable
   immediately, `.docx` is the polished download.

2. **Review boxes:** two options.
   - **Key points (recommended):** boxes placed right after the strongest key points, plus
     a summary box for any chapter that would otherwise have none. Every chapter gets at
     least one.
   - **One per chapter:** a single summary box at the end of each chapter.

3. **Trim:** always asked. The options depend on whether Step 2 found timestamps:
   - **With timestamps:** use the whole thing; find and cut any sponsor read, ad break or
     promo for me; trim the intro and/or outro; I'll name the stretch to cut.
   - **Without timestamps:** use the whole thing; find and cut any sponsor read, ad break
     or promo for me; I'll describe what to cut (e.g. "the intro", "the part about the
     merch store").

Trim goes last because it is the question most likely to get a typed answer, and a typed
answer is the trigger for the bug below.

### Turn 1b: review each passage before anything is cut

Run this turn whenever **you** decide what a cut covers: promotional content you found,
an intro or outro, or a part the user described. Skip it only for exact time ranges the
user typed themselves ("cut 2:10 to 3:45"). For those, run `trim` as a dry run (discard its `text`) and go
to Turn 2. If it returns `warnings`, show the user the `actual` range there, because
widely spaced timestamps make a cut larger than requested. Nothing is cut
without the user approving that specific passage.

**1. Find the passages** from the text you already hold (no second read).

Promotional content means sponsor reads ("this video is brought to you by…"), ad-break
lead-ins, the creator's own appeals (Patreon, channel memberships, donations, merch,
courses, newsletters), and calls to like and subscribe. Start each passage at its lead-in
sentence and end it at the last sentence before real content resumes. Don't include
passing mentions inside real content, or jokes about sponsors.

**Describe each one by what it actually says, not by a guess about the channel.** Say
"the creator's own appeal for Patreon support and channel memberships", not "sponsor
read", unless a third-party sponsor is actually named. If the creator labels it ("what
follows is an advertisement"), quote that. Captions can mishear, and the user may know
the channel better than the transcript suggests. Your job is to show them the passage
so they can check it, not to assert what it is.

**2. Locate them.** For each passage, copy its first and last words exactly (6–10 words
each, like a chapter marker), and run a dry run on the **original** transcript, which
still has its timestamps if it had any:

```
node scripts/transcript_tools.js locate-text --in <request.json>
```

with `{"transcript": "...", "passages": [{"start": "...", "end": "..."}], "duration": "<meta.duration if known>"}`.
It cuts nothing. For each passage it returns `from`/`to` with a `timeBasis` (`timestamps`,
which is accurate to about `withinSec` seconds, or `estimated from position` when only the duration
is known), plus `startPct`/`endPct`, `words` and a `preview`. If `problems` is non-empty,
fix the phrases and rerun.

**3. Show them, then ask.** In plain text, list each passage:

- its number and time range: "31:21–33:26" (say "about" if `withinSec` is over 5), or "about 31:20–33:30 (estimated)", or
  "about 93–100% of the way through" when there's no time at all;
- the kind of passage, and one sentence on what it says;
- its quoted opening and closing words, and roughly how many words it covers;
- a jump link when you know the URL and have a time:
  `https://www.youtube.com/watch?v=<id>&t=<seconds>s`, starting about 10 seconds early
  (30 seconds early for an estimate, or when `withinSec` is over 5).

If there are no timestamps, add one line on how to check: open the video's transcript
panel (**…more → Show transcript**) and use Ctrl+F (Cmd+F on a Mac) for the opening
words.

Then ask **one chip question per passage**, in time order, at most 4 per batch: "Cut
passage 1 (31:21–33:26, the creator's own Patreon/membership appeal)?" with the options
**Cut it**, **Keep it**, and **Cut only part of it (I'll say which)**. If there are more
than 8 passages, group similar ones (e.g. "all 5 like-and-subscribe reminders") so it
stays at two batches at most.

The free-text check from the chip-bug section applies here too. If you found nothing,
skip the chips and say so in Turn 2.

**4. Apply the decisions after the user says "go" in Turn 2:**

1. **Passages to cut:** run `cut-text` on the original transcript.

   ```
   node scripts/transcript_tools.js cut-text --in <request.json>
   ```

   with `{"transcript": "...", "cuts": [{"start": "...", "end": "..."}]}`, using the
   same phrases you located. It works with or without timestamps. As a safety check, it
   refuses cuts that would remove more than 40% of the transcript.
2. **If the transcript has timestamps,** run `trim` on that result, always. Pass any
   exact time ranges the user typed as `omit` (or `keep`), times in `"m:ss"`/`"h:mm:ss"`
   form with `""` for open-ended, or leave both empty. This also strips every timestamp.

   ```
   node scripts/transcript_tools.js trim --in <request.json>
   ```

   with `{"transcript": "...", "keep": [...], "omit": [...], "duration": "<meta.duration if known>"}`.

Use the final `text` as the working transcript. For the guide's `trim` field, join the
`summary` strings that aren't empty. If `problems` comes back, fix the phrases or times
and rerun once. If it still fails, tell the user which passage couldn't be cut and ask
how to proceed.

### Turn 2: confirm everything in plain text

Before writing anything, send one short message that lists:

- the three settings as you understood them (format, review boxes, trim);
- if trimming: each passage as decided in Turn 1b, as "cut" or "keep" with its time range
  and kind, plus any exact time ranges the user typed. A decision that came back from a
  card that may not have been shown (see the free-text check) is listed as a question,
  not as decided;
- the title you plan to use, with a better alternative if one stands out;
- the original video title, if known, which goes on the cover as "Original title";
- the author/channel you inferred, asking them to confirm or supply it.

End with: **"Reply 'go' to build it, or tell me what to change."** Then wait.

Rules for this turn:

- Attribution is optional. If they skip it, omit the field. Never write "Unknown", never
  re-ask, never block on it.
- If `meta.source` would just repeat the author's name, drop `source`.
- If they correct anything, apply it and build. Don't confirm a second time unless the
  change is large.

### If the user types in the chat box instead of using the cards

Typing in the main chat box can close the whole batch. The cards come back unanswered
(e.g. "User did not answer this question") and the text arrives as an ordinary message.
This applies to every chip batch in this skill. Don't treat it as a refusal, and don't
fill in defaults:

1. **Use the message as the answer to the first unanswered card**, as if they had typed
   it under "Other". If it plainly answers a different card, or several, assign it to
   those instead. If it's a question, a correction or a request to stop, deal with that
   first; it isn't an answer to any card.
2. **Show the remaining unanswered cards again**, in the same order, in a new batch.
   Leave out the ones now answered. Say in one line what you took the message to mean.
   A notice such as "do not re-ask" covers what the message answered; the user wants the
   remaining cards shown.
3. **Repeat until no card is left.** The user may answer every card in the chat box, one
   at a time. Each answer removes a card, so after each one show whatever remains, even if
   that is a single card. Example: "both" sets the format, so show review boxes and trim;
   "key points" sets the boxes, so show trim alone; "use the whole thing" sets trim, so go
   on to Turn 2. A chat answer to the last card counts exactly like a tap.
4. **If a message answers no card,** deal with it, then show the remaining cards again. If
   the same first card gets no answer twice in a row, set that card aside and show the
   others.
5. **Never switch to plain text while a card is still waiting its turn,** however many
   times the user types in the chat box. Only when every card has been answered or set
   aside, go on to Turn 2 and ask there for any that were set aside. Don't build until each
   one is answered. The one exception: if the user asks to stop, stop.

In Turn 1b, a chat message approves a cut only if it clearly says to cut that passage.
Otherwise the passage is still undecided: show its card again.

The same goes for the Python and Add-on cards in Step 1: a chat message is a yes to
installing only if it plainly says to install. A pasted transcript answers either card as
"I'll paste" (go to Step 2). Otherwise deal with the message and show the card again.
These cards are never set aside and never answered for the user: nothing is installed,
and Turn 1 isn't shown, until one of their options is chosen. After that decision, the
Turn 1 cards follow the usual rules above.

### Why Turn 2 exists: the chip bug

Chip batches have returned answers for questions the user never saw. Two observations:

- **2026-08-01, claude.ai chat (`ask_user_input_v0`):** the user typed a free-text answer
  into card 1 of 3. Cards 2 and 3 never rendered, yet came back "answered".
- **2026-10-24, Claude desktop app / Cowork (`AskUserQuestion`):** in a 3-question test,
  the user never saw card 1, but it came back answered with a listed option. Cards 2 and
  3 were real.

So "did every question come back answered?" proves nothing. All of them always do. Two
defences, both required:

1. **Free-text check:** if any answer matches none of the options you offered, treat
   every later question in that batch as unanswered. Don't use the returned values, and
   don't fall back to defaults. Its value goes into Turn 2 as a question instead.
2. **Turn 2 itself:** the user sees every value before anything is built, so a value they
   never chose gets caught while it's still free to fix.

Once the bug is confirmed fixed in every interface, the ordering rule and the free-text
check can be relaxed. Keep Turn 2: it also carries title and attribution.

## Step 4: Outline

Organize chapters the way a course syllabus would. **Chapter count is fully
content-driven**: no target range, minimum, or maximum. Don't invent chapters the content
doesn't support.

For each chapter, choose a `startMarker`: 6–10 consecutive words copied exactly from the
working transcript, where that chapter begins. Accuracy matters more than elegance.

## Step 5: Slice

```
node scripts/transcript_tools.js slice-chapters --in <request.json>
```

with `{"transcript": "<working transcript>", "chapters": [{"startMarker": "..."}, ...]}`
in order. It returns one padded slice per chapter. Write each chapter from its own slice
only.

## Step 6: Write each chapter

The reader's goal is to understand the material. Write to explain, not to test.

Break each chapter into 3–6 numbered sections, each one of:

- **`prose`:** explanation, argument, narrative, or worked example. 1–2 paragraphs of
  3–7 full sentences.
- **`list`:** use whenever the source enumerates a set (types, steps, phases, tactics,
  checklists, a numbered plan). Each item gets a short bold label plus its explanation. An
  optional `lead` sentence introduces the list.

Throughout:

- Preserve every specific: numbers, percentages, prices, dates, names of brands, products,
  tools and people, and exact example phrases.
- Keep the source's own terminology and coined phrases.
- Explain why things matter and how ideas connect. That is what turns notes into
  understanding.
- Write as a study guide addressing the reader. Not "the speaker explains". Attribute to
  "the video" or "the course" only when a claim needs it.
- Add no facts, statistics, or examples that aren't in the source.
- **No questions to the reader anywhere**: no quizzes, self-tests, "can you explain…?",
  "test yourself", or fill-in-the-blanks.
- Section headings: a few words, sentence case, no numbering (builders add it).
- List labels: the term plus a space and an em dash, e.g. `"Crawl —"`.

### Review boxes

A review box is a short list of **statements** (2–5 bullets, each under 25 words) that
restate the key point(s) just covered: what it is, why it matters, how it connects. It is
never a question.

**Key points mode (default):**

1. As you draft, mark sections that deliver a **key point worth anchoring**: a definition
   the rest depends on, a core argument or framework, a rule, number or threshold the
   reader must keep, or a conclusion that ties several sections together.
2. Put a box on the section that completes each of the strongest of these, in that
   section's `recall` field. Prioritize: most chapters warrant one or two, and a long,
   dense chapter can warrant three. Don't spread boxes evenly, don't box every section,
   and never box a section that's only setup, anecdote or transition.
3. After drafting the chapter, if no section carries a box, add a **chapter summary box**
   to its last section: 3–5 statements summing up the chapter's main points.

**One per chapter mode:** one summary box (3–6 statements) on each chapter's last section
only.

## Step 7: Assemble and build

Guide object:

```json
{
  "title": "string",
  "meta": { "originalTitle": "", "source": "", "author": "", "url": "", "duration": "" },
  "trim": "optional: the trim summary from Step 3, omit if nothing was trimmed",
  "chapters": [
    {
      "title": "string",
      "subtitle": "one sentence, under 20 words",
      "sections": [
        { "heading": "string", "kind": "prose", "paragraphs": ["...", "..."],
          "recall": ["optional: omit the field if this section has no box"] },
        { "heading": "string", "kind": "list", "lead": "optional",
          "items": [ { "label": "Crawl —", "text": "..." }, { "text": "no-label item" } ] }
      ]
    }
  ]
}
```

`recall` lives on sections, not chapters. Omit any `meta` field that's empty, and omit
`originalTitle` when it's the same as `title`.

Write the JSON to a temp file, then:

```
node scripts/build_docx.js <guide.json> <output.docx>
```

This produces a genuine WordprocessingML `.docx`: Times New Roman, deep-teal (`#1F5C4B`)
accents, a contents list, one page break per chapter, and soft-teal shaded
"REVIEW / RECALL" boxes after whichever sections carry them.

**Markdown** uses the same structure: `# title`, an *Original title* line if present,
metadata lines, `## Contents`, a `#` heading per chapter with numbered `##` sections, and
a `>` blockquote box directly after any section that carries `recall`.

**Delivering:**

- **CLI:** write both files into the user's current folder with a filename from the title
  (e.g. `Two-Types-of-AI-Agents-Study-Guide.docx`), and give the paths.
- **claude.ai chat / Cowork:** save to the outputs folder and present the `.docx` as a
  download. Render the Markdown inline or as an artifact.

## Notes

- `build_docx.js` needs only `scripts/jszip.bundle.js`, a self-contained bundle (not
  `node_modules`, deliberately). Nothing to install for Node.
- The fetcher needs Python 3 and `youtube-transcript-api` (pip). They are the only
  installs, only for the YouTube path, and only after the user says yes on a card (Step
  1). `references/install-python.md` is the user-facing install guide.
- The cover's fixed label is "REVIEWABLE STUDY GUIDE", hardcoded in `build_docx.js`.
  Never use "Reviewable Chunks" or other prototype naming.
- `references/cli-quickstart.md` is user-facing. Hand it over as a file. Don't paste it
  into chat.
