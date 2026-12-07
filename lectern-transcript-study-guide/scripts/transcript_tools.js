#!/usr/bin/env node
/*
 * transcript_tools.js — deterministic text-processing helpers ported from
 * the Lectern artifact (Lectern_beta_2026_07_24b.html). No DOM, no UI state.
 *
 * Usage (all read/write JSON, either via --in <file> or stdin, and print
 * the result JSON to stdout):
 *
 *   node transcript_tools.js detect-timestamps --in request.json
 *     request.json: { "transcript": "..." }
 *     -> { ok, count, first, last, firstFmt, lastFmt }
 *
 *   node transcript_tools.js trim --in request.json
 *     request.json: { "transcript": "...", "keep": [{"from":"12:00","to":"14:20"}], "omit": [...] }
 *     (from/to accept m:ss, h:mm:ss, or "" for open-ended; keep/omit optional, default [];
 *      optional "duration" gives the real end of the recording)
 *     Whole timestamped blocks are kept or removed, so `ranges` reports what was
 *     actually affected and `warnings` flags any range that differs from the request.
 *     -> { text, applied, removed, summary, ranges, warnings: [], problems: [] }
 *
 *   node transcript_tools.js locate-text --in request.json
 *     request.json: { "transcript": "...", "passages": [{"start": "...", "end": "..."}],
 *                     "duration": "optional m:ss / h:mm:ss" }
 *     Dry run, cuts nothing: for each passage reports from/to times (from the
 *     transcript's own timestamps, or estimated from position x duration),
 *     startPct/endPct, words and a preview, so the user can check it first.
 *     -> { timestamps, passages: [{index, from, to, withinSec, timeBasis, startPct, endPct, words, preview}], problems }
 *
 *   node transcript_tools.js cut-text --in request.json
 *     request.json: { "transcript": "...",
 *                     "cuts": [{"start": "opening words of passage", "end": "closing words"}] }
 *     Removes each passage from its opening phrase through its closing phrase,
 *     located by text alone - for transcripts with no timestamps.
 *     -> { text, applied, removed, removedWords, summary, cuts: [...], problems: [] }
 *
 *   node transcript_tools.js slice-chapters --in request.json
 *     request.json: { "transcript": "...", "chapters": [{"startMarker":"..."}, ...] }
 *     -> { slices: ["...", "..."] }   one slice per chapter, in order
 *
 * All commands exit 0 with a JSON error object on recoverable failure
 * (e.g. no timestamps found) — exit 1 only on malformed input.
 */
'use strict';

const fs = require('fs');

/* ---------------- shared: read input ---------------- */
function readInput(argv){
  const inFlagIdx = argv.indexOf('--in');
  if(inFlagIdx !== -1 && argv[inFlagIdx + 1]){
    return JSON.parse(fs.readFileSync(argv[inFlagIdx + 1], 'utf8'));
  }
  return JSON.parse(fs.readFileSync(0, 'utf8')); // stdin
}
function output(obj){ process.stdout.write(JSON.stringify(obj, null, 2) + '\n'); }
function fail(msg){ process.stderr.write('Error: ' + msg + '\n'); process.exit(1); }

/* ============================================================
   Timestamp detection — ported verbatim from findTimestamps() etc.
   in the Lectern artifact. Conservative by design: every m:ss /
   h:mm:ss token is a candidate, but only the longest run of
   candidates whose times never go backwards is treated as the
   real timeline. That discards a runtime quoted in prose ("50:45"),
   a ratio ("1:2"), or a scripture reference, without needing to
   know what they were.
   ============================================================ */
const TS_TOKEN = /(?:^|[\s[(\u2013\u2014-])((?:\d{1,2}:)?\d{1,2}:\d{2})(?=$|[\s\])\u2013\u2014,.-])/g;
const MIN_MARKERS = 3;

function parseTime(str){
  const s = String(str == null ? '' : str).trim();
  if(!s) return null;                                   // blank = open-ended
  if(!/^\d{1,3}(:\d{1,2}){0,2}$/.test(s)) return NaN;   // unreadable
  const p = s.split(':').map(Number);
  if(p.some(n => Number.isNaN(n))) return NaN;
  if(p.length === 1) return p[0];                       // bare seconds
  if(p.length === 2) return p[0] * 60 + p[1];           // m:ss
  return p[0] * 3600 + p[1] * 60 + p[2];                // h:mm:ss
}
function fmtTime(sec){
  if(sec == null || !isFinite(sec)) return '';
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  const pad = n => (n < 10 ? '0' : '') + n;
  return h ? (h + ':' + pad(m) + ':' + pad(ss)) : (m + ':' + pad(ss));
}

// Longest non-decreasing subsequence — returns the indices to keep.
function longestNonDecreasing(vals){
  const n = vals.length;
  if(!n) return [];
  const tails = [], tailIdx = [], prev = new Array(n).fill(-1);
  for(let i = 0; i < n; i++){
    let lo = 0, hi = tails.length;
    while(lo < hi){ const mid = (lo + hi) >> 1; if(tails[mid] <= vals[i]) lo = mid + 1; else hi = mid; }
    tails[lo] = vals[i]; tailIdx[lo] = i;
    prev[i] = lo > 0 ? tailIdx[lo - 1] : -1;
  }
  const out = [];
  for(let k = tailIdx[tails.length - 1]; k >= 0; k = prev[k]) out.push(k);
  return out.reverse();
}

/* Split a transcript into timed segments with the timestamp tokens removed. */
function findTimestamps(raw){
  const text = String(raw || '');
  const cand = [];
  TS_TOKEN.lastIndex = 0;
  let m;
  while((m = TS_TOKEN.exec(text)) !== null){
    const at = m.index + m[0].indexOf(m[1]);
    const sec = parseTime(m[1]);
    if(sec == null || Number.isNaN(sec)) continue;
    cand.push({ sec, start: at, end: at + m[1].length });
    if(cand.length > 40000) break; // pathological input guard
  }
  if(cand.length < MIN_MARKERS) return { ok: false, count: cand.length, segments: [], first: 0, last: 0 };

  const keep = longestNonDecreasing(cand.map(c => c.sec)).map(i => cand[i]);
  if(keep.length < MIN_MARKERS || keep[keep.length - 1].sec - keep[0].sec < 30)
    return { ok: false, count: keep.length, segments: [], first: 0, last: 0 };

  const segments = [];
  const head = text.slice(0, keep[0].start).trim();
  if(head) segments.push({ sec: 0, endSec: keep[0].sec, text: head });
  for(let i = 0; i < keep.length; i++){
    const bodyEnd = (i + 1 < keep.length) ? keep[i + 1].start : text.length;
    const body = text.slice(keep[i].end, bodyEnd).trim();
    const endSec = (i + 1 < keep.length) ? keep[i + 1].sec : keep[i].sec + 30;
    if(body) segments.push({ sec: keep[i].sec, endSec, text: body });
  }
  return { ok: true, count: keep.length, segments, marks: keep, first: keep[0].sec, last: keep[keep.length - 1].sec };
}

/* Apply keep/omit ranges (already-parsed {from,to} time strings). No UI/DOM —
   ranges come straight from the request JSON. Bad ranges are reported in
   `problems` rather than thrown, so the caller can relay them conversationally. */
const CLOSE_ENOUGH = 5; // seconds a cut may differ from the request without a warning

function trimTranscript(raw, keepRanges, omitRanges, duration){
  const parsed = findTimestamps(raw);
  const out = { text: raw, hasTs: parsed.ok, parsed, applied: false, removed: 0, summary: '',
                ranges: [], warnings: [], problems: [] };
  if(!parsed.ok) return out;
  const dur = parseTime(duration);
  const lastSeg = parsed.segments[parsed.segments.length - 1];
  if(dur != null && !Number.isNaN(dur) && lastSeg && dur > lastSeg.sec) lastSeg.endSec = dur;

  const readRanges = (list) => {
    const good = [], bad = [];
    (list || []).forEach(r => {
      const f = parseTime(r.from), t = parseTime(r.to);
      if(Number.isNaN(f) || Number.isNaN(t)){ bad.push('unreadable time in range ' + JSON.stringify(r)); return; }
      const from = f == null ? 0 : f, to = t == null ? Infinity : t;
      if(to <= from){ bad.push('end time ' + fmtTime(to) + ' is not after start time ' + fmtTime(from)); return; }
      good.push({ from, to });
    });
    return { good, bad };
  };
  const keeps = readRanges(keepRanges);
  const omits = readRanges(omitRanges);
  out.problems = keeps.bad.concat(omits.bad);
  if(out.problems.length) return out;

  const useKeep = keeps.good.length > 0;
  const overlaps = (s, r) => s.sec < r.to && s.endSec > r.from;
  const kept = parsed.segments.filter(s => {
    if(useKeep && !keeps.good.some(r => overlaps(s, r))) return false;
    if(omits.good.some(r => overlaps(s, r))) return false;
    return true;
  });

  out.text = kept.map(s => s.text).join('\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  out.applied = useKeep || omits.good.length > 0;
  out.removed = raw.trim().length - out.text.length;

  // Report the stretch each range really covered, not just the one asked for.
  const describe = (r, kind) => {
    const asked = fmtTime(r.from) + '\u2013' + (isFinite(r.to) ? fmtTime(r.to) : 'end');
    const hit = parsed.segments.filter(s => overlaps(s, r));
    if(!hit.length){
      out.ranges.push({ kind, asked, actual: null });
      out.warnings.push(kind + ' ' + asked + ': no transcript text falls in this range');
      return '';
    }
    const first = hit[0], last = hit[hit.length - 1];
    const toEnd = last === lastSeg;
    const actual = fmtTime(first.sec) + '\u2013' + (toEnd ? 'end' : fmtTime(last.endSec));
    const off = Math.max(Math.abs(r.from - first.sec),
                         isFinite(r.to) ? Math.abs(last.endSec - r.to) : 0);
    out.ranges.push({ kind, asked, actual });
    if(off <= CLOSE_ENOUGH) return asked;
    out.warnings.push(kind + ' ' + asked + ': the timestamps are too far apart to be exact; this covers ' + actual);
    return actual;
  };
  const parts = [];
  const used = useKeep ? keeps.good.map(r => describe(r, 'keep')).filter(Boolean) : [];
  const skipped = omits.good.map(r => describe(r, 'omit')).filter(Boolean);
  if(used.length) parts.push('used ' + used.join(', '));
  if(skipped.length) parts.push('skipped ' + skipped.join(', '));
  out.summary = parts.length ? ('Transcript trimmed before generating: ' + parts.join('; ') + '.') : '';
  return out;
}

/* ============================================================
   Chapter slicing — locate each chapter's verbatim startMarker
   in the transcript and cut a padded slice for that chapter only,
   so each chapter is written from focused source text rather than
   the whole transcript.
   ============================================================ */
const SLICE_PAD = 600; // characters of context bled in on either side of a cut

/* Words of a quoted phrase may be split across caption lines, with a timestamp in
   between ("...literally\n12:23 his whole life"), so allow one between any two words. */
const WORD_GAP = '[^A-Za-z0-9]+(?:(?:\\d{1,2}:)?\\d{1,2}:\\d{2}[^A-Za-z0-9]+)?';

function escRe(s){ return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

function markerIndex(transcript, marker){
  if(!marker) return -1;
  const words = String(marker).trim().split(/\s+/).slice(0, 10)
    .map(w => w.replace(/[^A-Za-z0-9']/g, '')).filter(Boolean);
  if(words.length < 3) return -1;
  for(let take = words.length; take >= 3; take--){
    try{
      const re = new RegExp(words.slice(0, take).map(escRe).join(WORD_GAP), 'i');
      const m = re.exec(transcript);
      if(m) return m.index;
    } catch(e){ /* malformed marker, try shorter */ }
  }
  return -1;
}

function buildSlices(transcript, chapters){
  const n = chapters.length;
  const pos = chapters.map(c => markerIndex(transcript, c.startMarker));
  pos[0] = 0;
  for(let i = 1; i < n; i++){
    if(pos[i] > (pos[i - 1] || 0)) continue;
    let j = i + 1;
    while(j < n && pos[j] <= pos[i - 1]) j++;
    const end = j < n ? pos[j] : transcript.length;
    const span = (end - pos[i - 1]) / (j - i + 1);
    pos[i] = Math.round(pos[i - 1] + span);
  }
  return chapters.map((c, i) => {
    const start = Math.max(0, pos[i] - (i === 0 ? 0 : SLICE_PAD));
    const end = Math.min(transcript.length, (i + 1 < n ? pos[i + 1] : transcript.length) + SLICE_PAD);
    return transcript.slice(start, end);
  });
}

/* ============================================================
   Text-based cuts - for transcripts with no timestamps. Each cut is
   a passage named by its opening and closing words (quoted verbatim
   from the transcript). Matching ignores case, punctuation and
   whitespace differences, the same way chapter markers are matched.
   The closing phrase is searched for only after the opening phrase.
   ============================================================ */
const CUT_MAX_SHARE = 0.4; // refuse cuts that together remove > 40% of the text

function phraseWords(phrase){
  return String(phrase || '').trim().split(/\s+/)
    .map(w => w.replace(/[^A-Za-z0-9']/g, '')).filter(Boolean);
}

/* Find a phrase at or after `from`. Returns {start, end} or null.
   If the full phrase isn't found, retries with shorter versions, keeping the
   first words (for an opening phrase) or the last words (for a closing one). */
function findPhrase(text, phrase, from, keepEnd){
  const words = phraseWords(phrase);
  if(words.length < 3) return null;
  for(let take = words.length; take >= 3; take--){
    const part = keepEnd ? words.slice(words.length - take) : words.slice(0, take);
    try{
      const re = new RegExp(part.map(escRe).join(WORD_GAP), 'ig');
      re.lastIndex = from;
      const m = re.exec(text);
      if(m) return { start: m.index, end: m.index + m[0].length };
    } catch(e){ /* try shorter */ }
  }
  return null;
}

/* Locate each {start, end} phrase pair. Returns { spans, problems }. */
function locateSpans(text, cuts, noun){
  const spans = [], problems = [];
  (cuts || []).forEach((c, i) => {
    const label = (noun || 'cut') + ' ' + (i + 1);
    if(phraseWords(c.start).length < 3 || phraseWords(c.end).length < 3){
      problems.push(label + ': opening and closing phrases need at least 3 words each'); return;
    }
    const s = findPhrase(text, c.start, 0, false);
    if(!s){ problems.push(label + ': opening phrase not found: "' + c.start + '"'); return; }
    const e = findPhrase(text, c.end, s.end, true);
    if(!e){ problems.push(label + ': closing phrase not found after the opening: "' + c.end + '"'); return; }
    // Take any punctuation that closes the passage, so no stray ". ." is left behind.
    const tail = /^[.!?,;:\u2026"'\u201D\u2019)\]]*/.exec(text.slice(e.end));
    spans.push({ i, start: s.start, end: e.end + (tail ? tail[0].length : 0) });
  });
  return { spans, problems };
}

// Word count that ignores timestamp tokens (m:ss / h:mm:ss).
function countWords(t){
  return String(t).split(/\s+/).filter(w => w && !/^\d{1,2}(:\d{2}){1,2}$/.test(w)).length;
}

function preview(passage){
  return passage.length > 160 ? passage.slice(0, 80) + ' \u2026 ' + passage.slice(-70) : passage;
}

/* Dry run for review: where is each passage? Uses the transcript's own
   timestamps when it has them (exact to the caption line), otherwise
   estimates from position x duration when a duration is supplied. */
function locateText(raw, passages, duration){
  const text = String(raw || '');
  const { spans, problems } = locateSpans(text, passages, 'passage');
  const ts = findTimestamps(text);
  const dur = parseTime(duration);
  const out = { timestamps: ts.ok, passages: [], problems };
  spans.forEach(sp => {
    const passage = text.slice(sp.start, sp.end);
    const r = { index: sp.i, words: countWords(passage),
                startPct: Math.round(1000 * sp.start / text.length) / 10,
                endPct: Math.round(1000 * sp.end / text.length) / 10,
                preview: preview(passage) };
    if(ts.ok){
      const marks = ts.marks;
      let a = 0, ai = -1; for(let k = 0; k < marks.length && marks[k].start <= sp.start; k++){ a = marks[k].sec; ai = k; }
      let b = null, bi = marks.length;
      for(let k = 0; k < marks.length; k++){ if(marks[k].start >= sp.end){ b = marks[k].sec; bi = k; break; } }
      const lastSec = marks[marks.length - 1].sec;
      const end = (dur != null && !Number.isNaN(dur) && dur >= lastSec) ? dur : lastSec + 30;
      if(b == null) b = end; // past the last timestamp: the recording's end, if known
      // How far off from/to could be: the longer of the two blocks at the edges.
      const at = k => k < 0 ? 0 : (k < marks.length ? marks[k].sec : end);
      r.withinSec = Math.max(at(ai + 1) - a, b - at(bi - 1));
      r.from = fmtTime(a); r.to = fmtTime(b); r.timeBasis = 'timestamps';
    } else if(dur != null && !Number.isNaN(dur) && dur > 0){
      r.from = fmtTime(dur * sp.start / text.length);
      r.to = fmtTime(dur * sp.end / text.length);
      r.timeBasis = 'estimated from position';
    }
    out.passages.push(r);
  });
  return out;
}

function cutText(raw, cuts){
  const text = String(raw || '');
  const out = { text, applied: false, removed: 0, removedWords: 0, summary: '', cuts: [], problems: [] };
  const located = locateSpans(text, cuts, 'cut');
  const spans = located.spans;
  out.problems = located.problems;
  if(out.problems.length) return out;

  spans.sort((a, b) => a.start - b.start);
  const merged = [];
  spans.forEach(sp => {
    const last = merged[merged.length - 1];
    if(last && sp.start <= last.end) last.end = Math.max(last.end, sp.end);
    else merged.push({ start: sp.start, end: sp.end });
  });

  const total = merged.reduce((n, m) => n + (m.end - m.start), 0);
  if(total > text.length * CUT_MAX_SHARE){
    out.problems.push('these cuts would remove ' + Math.round(100 * total / text.length) +
      '% of the transcript - check the phrases match the intended passages');
    return out;
  }

  let kept = '', at = 0;
  merged.forEach(m => {
    const passage = text.slice(m.start, m.end);
    out.cuts.push({ chars: passage.length, words: countWords(passage),
                    preview: preview(passage) });
    kept += text.slice(at, m.start) + ' ';
    at = m.end;
  });
  kept += text.slice(at);
  out.text = kept.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  out.applied = merged.length > 0;
  out.removed = total;
  out.removedWords = out.cuts.reduce((n, c) => n + c.words, 0);
  if(out.applied)
    out.summary = 'Transcript trimmed before generating: removed ' + merged.length +
      (merged.length === 1 ? ' passage' : ' passages') + ' (about ' + out.removedWords + ' words).';
  return out;
}

/* ---------------- CLI dispatch ---------------- */
const cmd = process.argv[2];
const argv = process.argv.slice(3);

try{
  if(cmd === 'detect-timestamps'){
    const { transcript } = readInput(argv);
    const r = findTimestamps(transcript || '');
    output({ ok: r.ok, count: r.count, first: r.first, last: r.last,
              firstFmt: fmtTime(r.first), lastFmt: fmtTime(r.last) });

  } else if(cmd === 'trim'){
    const { transcript, keep, omit, duration } = readInput(argv);
    const r = trimTranscript(transcript || '', keep || [], omit || [], duration);
    output({ text: r.text, applied: r.applied, removed: r.removed, summary: r.summary,
              ranges: r.ranges, warnings: r.warnings, problems: r.problems });

  } else if(cmd === 'cut-text'){
    const { transcript, cuts } = readInput(argv);
    if(!Array.isArray(cuts)) fail('cuts array required');
    output(cutText(transcript || '', cuts));

  } else if(cmd === 'locate-text'){
    const { transcript, passages, duration } = readInput(argv);
    if(!Array.isArray(passages)) fail('passages array required');
    output(locateText(transcript || '', passages, duration));

  } else if(cmd === 'slice-chapters'){
    const { transcript, chapters } = readInput(argv);
    if(!Array.isArray(chapters) || !chapters.length) fail('chapters array required');
    output({ slices: buildSlices(transcript || '', chapters) });

  } else {
    fail('Unknown command "' + cmd + '". Use: detect-timestamps | trim | locate-text | cut-text | slice-chapters');
  }
} catch(e){
  fail(e && e.message ? e.message : String(e));
}
