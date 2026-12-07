# Installing Python for Lectern

Lectern can fetch a YouTube video's transcript for you, word for word, from just the link. That one feature uses a small Python script, so it needs **Python 3** on your computer. Everything else in Lectern works without Python.

You only do this once. Keep the Claude Code session open while you install: when you're done, go back to it and type **done**. You don't need to restart Claude.

---

## Windows

1. In your web browser, go to **python.org/downloads**.
2. Under "Download the latest version for Windows", click the smaller link **Or get the standalone installer for Python 3.x**. (Not the big "Python install manager" button.) If you don't see that link, go to **python.org/downloads/windows** and click **Download Windows installer (64-bit)** under the newest release.
3. Open the file you downloaded (it's in your Downloads folder, named like `python-3.15.2-amd64.exe`).
4. On the **first** screen, tick the box at the bottom: **Add python.exe to PATH**. Then click **Install Now**.
5. If Windows asks "Do you want to allow this app to make changes to your device?", click **Yes**.
6. When it says **Setup was successful**, click **Close**.
7. Go back to Claude Code and type **done**.

## Mac

1. In your web browser, go to **python.org/downloads**.
2. Click **Download Python 3.x** (the yellow button). It downloads a file ending in `.pkg`.
3. Open that file and click **Continue** through the screens, then **Agree** and **Install**. Enter your Mac password if asked.
4. When it says the installation was successful, click **Close**. (A Finder window may open; you can close it.)
5. Go back to Claude Code and type **done**.

## Linux

Open a terminal and run your distribution's install command, for example `sudo apt install python3 python3-pip python3-venv` on Ubuntu or Debian. Then go back to Claude Code and type **done**.

---

## The transcript add-on

Lectern also needs a free add-on called **youtube-transcript-api**. It is open source, needs no account, login or key, and reads the same captions YouTube shows under **Show transcript**. Lectern asks your permission, then installs it with one command. You don't need to do anything for it.

## If Lectern still can't find Python

- **Windows:** make sure the installer finished ("Setup was successful"). If you closed it early, run the downloaded file again and choose **Repair**.
- **Windows, the Microsoft Store opened:** that's Windows' placeholder for Python, not the real thing. Close the Store and follow the Windows steps above.
- **Mac:** make sure the installer said it was successful, then type **done** again.
- **Still stuck:** you can skip the automatic fetch and paste the transcript instead. On the video's YouTube page, click **…more** under the title, then **Show transcript**. Select all the text in the transcript panel, copy it, and paste it into Claude.

## Is the automatic fetch safe to use?

Yes, for normal personal use. Lectern makes about two requests per video and fetches each video only once. It never logs in to YouTube or uses your account. If you fetch a lot of videos in a short time, YouTube may temporarily refuse your connection (usually for an hour or so). If that happens, wait, or paste the transcript instead.
