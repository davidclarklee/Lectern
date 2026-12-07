#!/usr/bin/env python3
"""
fetch_youtube_transcript.py: pull a YouTube video's caption transcript, word for
word, and write it to a text file Lectern can work from.

Only works where this machine can reach youtube.com directly, e.g. Claude Code
running in the user's own terminal. Cloud sandboxes (claude.ai chat, Cowork) are
normally refused by a network proxy; the script reports that as
"network_blocked" so the skill can fall back to asking for a pasted transcript.

Usage:
    python fetch_youtube_transcript.py <youtube-url-or-id> [--out FILE]
                                       [--plain] [--group SECONDS] [--lang CODE]

Output file (default transcript_<id>.txt in the current folder):
    Timestamped lines, one per caption (--group N merges them into N-second blocks,
    but then cuts by time are only accurate to about N seconds):
        0:00 Hey everybody, how's it going?
        0:03 So the first thing ...
    That format is what transcript_tools.js detect-timestamps / trim read, so
    trimming by time works. --plain writes one block of text with no timestamps.

Stdout: one JSON object, e.g.
    {"ok": true, "video_id": "...", "out": "...", "title": "...", "author": "...",
     "url": "...", "duration": "12:34", "language": "English", "captions": "auto-generated",
     "segments": 412, "words": 5120}
or, on failure (exit code 2):
    {"ok": false, "error": "network_blocked" | "not_installed" | "invalid_url" |
                           "no_captions" | "video_unavailable" | "other",
     "detail": "..."}

Requires: pip install youtube-transcript-api   (works with 0.x and 1.x)
Title/channel come from YouTube's public oEmbed endpoint (no API key) and are
optional: if that lookup fails, the transcript is still returned.
"""
import argparse
import json
import re
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request


def emit(obj, code=0):
    print(json.dumps(obj, ensure_ascii=False, indent=2))
    sys.exit(code)


def fail(kind, detail):
    emit({"ok": False, "error": kind, "detail": str(detail)[:600]}, 2)


def video_id_from(s):
    s = s.strip()
    m = re.search(r"(?:v=|youtu\.be/|/shorts/|/embed/|/live/)([0-9A-Za-z_-]{11})", s)
    if m:
        return m.group(1)
    if re.fullmatch(r"[0-9A-Za-z_-]{11}", s):
        return s
    return None


def fmt_time(sec):
    s = max(0, int(round(sec)))
    h, m, ss = s // 3600, (s % 3600) // 60, s % 60
    return f"{h}:{m:02d}:{ss:02d}" if h else f"{m}:{ss:02d}"


def classify(exc):
    name = type(exc).__name__
    msg = str(exc)
    low = msg.lower()
    if name in ("RequestBlocked", "IpBlocked", "ProxyError", "ConnectionError",
                "SSLError", "ConnectTimeout", "ReadTimeout", "PoTokenRequired") \
            or "403" in msg or "tunnel" in low or "proxy" in low \
            or "max retries" in low or "name resolution" in low \
            or "blocking requests from your ip" in low:
        return "network_blocked"
    if name in ("TranscriptsDisabled", "NoTranscriptFound", "NoTranscriptAvailable"):
        return "no_captions"
    if name in ("VideoUnavailable", "VideoUnplayable", "AgeRestricted", "InvalidVideoId"):
        return "video_unavailable"
    return "other"


def oembed(video_id):
    """Title + channel name, best effort. Returns {} on any failure."""
    url = ("https://www.youtube.com/oembed?format=json&url=" +
           urllib.parse.quote(f"https://www.youtube.com/watch?v={video_id}", safe=""))
    try:
        with urllib.request.urlopen(url, timeout=10) as r:
            d = json.loads(r.read().decode("utf-8"))
        return {"title": d.get("title", ""), "author": d.get("author_name", "")}
    except Exception:
        return {}


def youtube_unreachable():
    """Return the reason if this machine can't reach YouTube at all, else None.

    Only used when the library is missing, so nobody is asked to install
    something that can't work here.
    """
    try:
        urllib.request.urlopen("https://www.youtube.com/robots.txt", timeout=10).close()
    except urllib.error.HTTPError:
        return None  # YouTube answered, so it is reachable
    except Exception as e:
        if isinstance(getattr(e, "reason", e), ssl.SSLError):
            return None  # local certificate setup; the library brings its own
        return f"{type(e).__name__}: {e}"
    return None


def fetch(video_id, lang):
    """Return (rows, language_name, is_generated). rows = [(start, duration, text)]."""
    from youtube_transcript_api import YouTubeTranscriptApi as Api

    prefs = [lang] + [c for c in ("en", "en-US", "en-GB") if c != lang]

    # Old 0.x API (class methods, dict rows)
    if hasattr(Api, "get_transcript"):
        try:
            data = Api.get_transcript(video_id, languages=prefs)
        except Exception as e:
            if classify(e) != "no_captions":
                raise
            tl = Api.list_transcripts(video_id)
            t = next(iter(tl))
            data = t.fetch()
            return ([(d["start"], d.get("duration", 0), d["text"]) for d in data],
                    t.language, t.is_generated)
        return [(d["start"], d.get("duration", 0), d["text"]) for d in data], "", None

    # New 1.x API (instance, snippet objects)
    api = Api()
    try:
        t = api.fetch(video_id, languages=prefs)
    except Exception as e:
        if type(e).__name__ != "NoTranscriptFound":
            raise
        # No English: take whatever exists, manual captions first.
        tl = list(api.list(video_id))
        tl.sort(key=lambda x: x.is_generated)
        if not tl:
            raise
        t = tl[0].fetch()
    rows = [(s.start, getattr(s, "duration", 0), s.text) for s in t]
    return rows, getattr(t, "language", ""), getattr(t, "is_generated", None)


def clean(text):
    text = text.replace("\n", " ")
    text = re.sub(r"\[(?:music|applause|laughter|laughs|cheering|clears throat|snorts|sighs|coughs|gasps)\]", "", text, flags=re.I)
    return re.sub(r"\s+", " ", text).strip()


def build_text(rows, plain, group):
    if plain:
        return " ".join(t for t in (clean(r[2]) for r in rows) if t)
    paras, cur, cur_start = [], [], None
    for start, _dur, text in rows:
        t = clean(text)
        if not t:
            continue
        if cur_start is None:
            cur_start = start
        elif start - cur_start >= group:
            paras.append(f"{fmt_time(cur_start)} " + " ".join(cur))
            cur, cur_start = [], start
        cur.append(t)
    if cur:
        paras.append(f"{fmt_time(cur_start)} " + " ".join(cur))
    return "\n".join(paras)


def main():
    ap = argparse.ArgumentParser(description="Fetch a YouTube transcript for Lectern.")
    ap.add_argument("video", help="YouTube URL or 11-character video ID")
    ap.add_argument("--out", help="output file (default transcript_<id>.txt)")
    ap.add_argument("--plain", action="store_true", help="no timestamps")
    ap.add_argument("--group", type=float, default=1, help="seconds per timestamped line")
    ap.add_argument("--lang", default="en", help="preferred caption language code")
    a = ap.parse_args()

    vid = video_id_from(a.video)
    if not vid:
        fail("invalid_url", f"No 11-character YouTube video ID found in: {a.video}")

    try:
        import youtube_transcript_api  # noqa: F401
    except ImportError:
        blocked = youtube_unreachable()
        if blocked:
            fail("network_blocked", blocked)
        fail("not_installed", "Run: pip install youtube-transcript-api")

    try:
        rows, language, generated = fetch(vid, a.lang)
    except Exception as e:
        fail(classify(e), f"{type(e).__name__}: {e}")

    if not rows:
        fail("no_captions", "The transcript came back empty.")

    text = build_text(rows, a.plain, a.group)
    out = a.out or f"transcript_{vid}.txt"
    with open(out, "w", encoding="utf-8") as f:
        f.write(text + "\n")

    end = rows[-1][0] + (rows[-1][1] or 0)
    meta = oembed(vid)
    emit({
        "ok": True,
        "video_id": vid,
        "out": out,
        "title": meta.get("title", ""),
        "author": meta.get("author", ""),
        "url": f"https://www.youtube.com/watch?v={vid}",
        "duration": fmt_time(end),
        "language": language,
        "captions": "" if generated is None else ("auto-generated" if generated else "creator-provided"),
        "timestamps": not a.plain,
        "segments": len(rows),
        "words": len(re.sub(r"(?m)^\d+(?::\d\d){1,2} ", "", text).split()),
    })


if __name__ == "__main__":
    main()
