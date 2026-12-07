#!/usr/bin/env node
/*
 * build_docx.js — ported directly from the Lectern artifact's
 * OOXML builders (wRun, wPara, wRecallTable, docxStyles, docxNumbering,
 * docxBody, buildDocxBlob in Lectern_beta_2026_07_24b.html), adapted to
 * write a real file instead of a browser Blob. This writes a genuine
 * WordprocessingML package (not HTML renamed to .doc), so headings, page
 * breaks, bullet numbering, and the shaded recall tables all survive
 * intact in Word / Google Docs / LibreOffice.
 *
 * Usage:
 *   node build_docx.js <guide.json> <output.docx>
 *
 * guide.json shape:
 * {
 *   "title": "string",
 *   "meta": { "originalTitle": "", "source": "", "author": "", "url": "", "duration": "" },  // all optional
 *   // originalTitle = the video/episode's own published title, shown under the
 *   // generated title for reference. Omit when it is the same as "title".
 *   "trim": "optional one-line note, e.g. summary of a timestamp trim",
 *   "chapters": [
 *     {
 *       "title": "string",
 *       "subtitle": "optional one-sentence description",
 *       "sections": [
 *         { "heading": "string", "kind": "prose", "paragraphs": ["...", "..."],
 *           "recall": ["optional", "recall bullets for this section - omit if none"] },
 *         { "heading": "string", "kind": "list", "lead": "optional",
 *           "items": [ { "label": "Crawl \u2014", "text": "..." }, { "text": "..." } ] }
 *       ]
 *     }
 *   ],
 *   // "recall" is attached per-section, wherever a self-contained idea cluster
 *   // completes. A chapter may end up with zero, one, or several recall boxes -
 *   // there is no chapter-level "recall" field.
 *   "interrupted": false,          // optional
 *   "interruptReason": ""          // optional, shown only if interrupted
 * }
 */
'use strict';

const fs = require('fs');
const path = require('path');
const JSZip = require(path.join(__dirname, 'jszip.bundle.js'));

const ACCENT_HEX = '1F5C4B';
const SOFT_HEX   = 'EAF2EF';
const DOC_FONT   = 'Times New Roman';

function xesc(s){
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}
function wRun(text, o){
  o = o || {};
  let rPr = '';
  if(o.bold)   rPr += '<w:b/>';
  if(o.italic) rPr += '<w:i/>';
  if(o.color)  rPr += '<w:color w:val="' + o.color + '"/>';
  if(o.size)   rPr += '<w:sz w:val="' + o.size + '"/><w:szCs w:val="' + o.size + '"/>';
  if(o.underline) rPr += '<w:u w:val="single"/>';
  return '<w:r>' + (rPr ? '<w:rPr>' + rPr + '</w:rPr>' : '') +
         '<w:t xml:space="preserve">' + xesc(text) + '</w:t></w:r>';
}
function wPara(runs, o){
  o = o || {};
  let pPr = '';
  if(o.style)     pPr += '<w:pStyle w:val="' + o.style + '"/>';
  if(o.pageBreak) pPr += '<w:pageBreakBefore/>';
  if(o.bullet)    pPr += '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>';
  if(o.spacing)   pPr += '<w:spacing ' + o.spacing + '/>';
  if(o.align)     pPr += '<w:jc w:val="' + o.align + '"/>';
  return '<w:p>' + (pPr ? '<w:pPr>' + pPr + '</w:pPr>' : '') + (runs || []).join('') + '</w:p>';
}
function wRecallTable(lines){
  const border = v => '<w:' + v + ' w:val="single" w:sz="6" w:space="0" w:color="' + ACCENT_HEX + '"/>';
  let inner = wPara([wRun('REVIEW / RECALL', { bold: true, color: ACCENT_HEX, size: 18 })], { spacing: 'w:after="60"' });
  lines.forEach(l => { inner += wPara([wRun(l, { size: 20 })], { bullet: true, spacing: 'w:after="40"' }); });
  return '<w:tbl>' +
    '<w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>' +
      border('top') + border('left') + border('bottom') + border('right') +
      '<w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/>' +
      '<w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>' +
    '</w:tblBorders><w:tblCellMar>' +
      '<w:top w:w="120" w:type="dxa"/><w:left w:w="180" w:type="dxa"/>' +
      '<w:bottom w:w="120" w:type="dxa"/><w:right w:w="180" w:type="dxa"/>' +
    '</w:tblCellMar></w:tblPr>' +
    '<w:tblGrid><w:gridCol w:w="10080"/></w:tblGrid>' +
    '<w:tr><w:tc><w:tcPr><w:tcW w:w="5000" w:type="pct"/>' +
      '<w:shd w:val="clear" w:color="auto" w:fill="' + SOFT_HEX + '"/></w:tcPr>' +
      inner + '</w:tc></w:tr></w:tbl>' +
    wPara([], { spacing: 'w:after="120"' });
}

function docxStyles(){
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:docDefaults><w:rPrDefault><w:rPr>' +
      '<w:rFonts w:ascii="' + DOC_FONT + '" w:hAnsi="' + DOC_FONT + '" w:eastAsia="' + DOC_FONT + '" w:cs="' + DOC_FONT + '"/>' +
      '<w:sz w:val="22"/><w:szCs w:val="22"/>' +
    '</w:rPr></w:rPrDefault>' +
    '<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
    '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
      '<w:pPr><w:spacing w:after="160"/></w:pPr>' +
      '<w:rPr><w:b/><w:color w:val="' + ACCENT_HEX + '"/><w:sz w:val="44"/><w:szCs w:val="44"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
      '<w:pPr><w:spacing w:before="0" w:after="60"/>' +
      '<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="' + ACCENT_HEX + '"/></w:pBdr></w:pPr>' +
      '<w:rPr><w:b/><w:color w:val="222222"/><w:sz w:val="30"/><w:szCs w:val="30"/></w:rPr></w:style>' +
    '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
      '<w:pPr><w:spacing w:before="260" w:after="100"/></w:pPr>' +
      '<w:rPr><w:b/><w:color w:val="222222"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>' +
  '</w:styles>';
}

function docxNumbering(){
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>' +
      '<w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="\u2022"/>' +
      '<w:lvlJc w:val="left"/><w:pPr><w:ind w:left="432" w:hanging="259"/></w:pPr>' +
      '<w:rPr><w:rFonts w:ascii="' + DOC_FONT + '" w:hAnsi="' + DOC_FONT + '" w:hint="default"/></w:rPr></w:lvl>' +
    '</w:abstractNum>' +
    '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>' +
  '</w:numbering>';
}

function docxBody(g){
  const m = g.meta || {};
  const hasUrl = !!m.url;
  let b = '';

  /* ---- cover ---- */
  b += wPara([wRun('REVIEWABLE STUDY GUIDE', { bold: true, color: ACCENT_HEX, size: 22 })], { spacing: 'w:after="40"' });
  b += wPara([wRun(g.title)], { style: 'Title' });
  if(m.originalTitle && m.originalTitle !== g.title)
    b += wPara([wRun('Original title: ', { italic: true, color: '555555' }), wRun(m.originalTitle, { italic: true })], { spacing: 'w:after="120"' });
  if(m.source)   b += wPara([wRun(m.source, { bold: true, italic: true })], { spacing: 'w:after="20"' });
  if(m.author)   b += wPara([wRun(m.author, { bold: true, italic: true })], { spacing: 'w:after="20"' });
  if(hasUrl){
    b += wPara([wRun('Source URL', { italic: true })], { spacing: 'w:after="0"' });
    b += '<w:p><w:pPr><w:spacing w:after="20"/></w:pPr><w:hyperlink r:id="rIdLink">' +
         wRun(m.url, { color: '1155CC', underline: true }) + '</w:hyperlink></w:p>';
  }
  if(m.duration) b += wPara([wRun(m.duration, { bold: true, italic: true })], { spacing: 'w:after="200"' });

  b += wPara([wRun('Each chapter is split into numbered sections, with shaded review boxes that sum up the key points as you go.', { italic: true })],
             { spacing: g.trim ? 'w:after="60"' : 'w:after="360"' });
  if(g.trim)
    b += wPara([wRun(g.trim, { italic: true, color: '555555', size: 20 })], { spacing: 'w:after="360"' });

  /* ---- contents ---- */
  b += wPara([wRun('Contents')], { style: 'Heading2' });
  (g.chapters || []).forEach((c, i) => { b += wPara([wRun((i + 1) + '. ' + c.title)], { spacing: 'w:after="40"' }); });

  /* ---- chapters ---- */
  (g.chapters || []).forEach((c, i) => {
    b += wPara([], { pageBreak: true });
    b += wPara([wRun('Chapter ' + (i + 1) + ' \u2014 ', { bold: true, color: ACCENT_HEX }), wRun(c.title, { bold: true })], { style: 'Heading1' });
    if(c.subtitle) b += wPara([wRun(c.subtitle, { italic: true, color: '555555' })], { spacing: 'w:after="240"' });

    (c.sections || []).forEach((s, j) => {
      b += wPara([wRun((i + 1) + '.' + (j + 1) + '  ', { bold: true, color: ACCENT_HEX }), wRun(s.heading, { bold: true })], { style: 'Heading2' });
      if(s.kind === 'list'){
        if(s.lead) b += wPara([wRun(s.lead)], { spacing: 'w:after="120"' });
        (s.items || []).forEach(it => {
          const runs = it.label
            ? [wRun(it.label, { bold: true }), wRun(' ' + it.text)]
            : [wRun(it.text)];
          b += wPara(runs, { bullet: true, spacing: 'w:after="60"' });
        });
      } else {
        (s.paragraphs || []).forEach(p => { b += wPara([wRun(p)], { spacing: 'w:after="120"' }); });
      }
      /* A recall box belongs to whichever section just completed an idea
         cluster — it lives on the section object itself, not once per
         chapter. A chapter may end up with zero, one, or several. */
      if(s.recall && s.recall.length) b += wRecallTable(s.recall);
    });
  });

  if(g.interrupted){
    b += wPara([wRun('Output generation was interrupted.', { bold: true, color: ACCENT_HEX })],
               { spacing: 'w:before="360" w:after="40"' });
    if(g.interruptReason)
      b += wPara([wRun(g.interruptReason, { italic: true, color: '555555' })], { spacing: 'w:after="120"' });
  }

  b += '<w:sectPr><w:pgSz w:w="12240" w:h="15840"/>' +
       '<w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="720" w:footer="720" w:gutter="0"/>' +
       '</w:sectPr>';
  return b;
}

async function buildDocxFile(g, outPath){
  const hasUrl = !!(g.meta && g.meta.url);
  const zip = new JSZip();

  zip.file('[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
    '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' +
    '</Types>');

  zip.folder('_rels').file('.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
    '</Relationships>');

  const word = zip.folder('word');
  word.folder('_rels').file('document.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>' +
    (hasUrl ? '<Relationship Id="rIdLink" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="' + xesc(g.meta.url) + '" TargetMode="External"/>' : '') +
    '</Relationships>');

  word.file('styles.xml', docxStyles());
  word.file('numbering.xml', docxNumbering());
  word.file('document.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<w:body>' + docxBody(g) + '</w:body></w:document>');

  const buf = await zip.generateAsync({
    type: 'nodebuffer',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    compression: 'DEFLATE'
  });
  fs.writeFileSync(outPath, buf);
}

/* ---------------- CLI ---------------- */
const [, , guidePath, outPath] = process.argv;
if(!guidePath || !outPath){
  process.stderr.write('Usage: node build_docx.js <guide.json> <output.docx>\n');
  process.exit(1);
}
let guide;
try{
  guide = JSON.parse(fs.readFileSync(guidePath, 'utf8'));
} catch(e){
  process.stderr.write('Could not read/parse guide JSON: ' + e.message + '\n');
  process.exit(1);
}
buildDocxFile(guide, outPath)
  .then(() => { process.stdout.write('Wrote ' + outPath + '\n'); })
  .catch(e => { process.stderr.write('Failed to build docx: ' + (e.message || e) + '\n'); process.exit(1); });
