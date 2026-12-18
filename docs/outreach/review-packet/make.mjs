// Builds the Open Chiari medical review packet (one PDF per organization) from the project's own files, so the packet
// always matches the site: the evidence tables come from docs/EVIDENCE.md, the model numbers from the Explorer's
// accuracy panel (src/i18n/en.json). Approved by Matthew on 2026-11-06. Nothing here is sent automatically.
// Run from the repository root: node docs/outreach/review-packet/make.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = dirname(fileURLToPath(import.meta.url));
const REPO = join(OUT, '../../..');
const SITE = 'https://openchiari.org';
const en = JSON.parse(readFileSync(join(REPO, 'src/i18n/en.json'), 'utf8'));
const evidence = readFileSync(join(REPO, 'docs/EVIDENCE.md'), 'utf8');
const DATE = 'December 2026';

const ORGS = [
  {
    id: 'bjcsf',
    name: 'Bobby Jones Chiari & Syringomyelia Foundation',
    greeting: 'Dear Dorothy Poppe and the Bobby Jones CSF team',
    board: 'your Scientific Education & Advisory Board',
    why: 'Your research colloquium, registry and research grants are a big part of why so much is now known about Chiari I, and the people you serve are exactly the people this site is for.',
  },
  {
    id: 'conquer',
    name: 'Conquer Chiari',
    greeting: 'Dear Rick Labuda and the Conquer Chiari team',
    board: 'the doctors and researchers who advise Conquer Chiari',
    why: 'Your patient education materials have helped a lot of families, and you have a clear sense of what people need to understand after a diagnosis.',
  },
  {
    id: 'asap',
    name: 'ASAP: American Syringomyelia & Chiari Alliance Project',
    greeting: 'Dear Patrice Schaublin and the ASAP team',
    board: 'your Medical Advisory Board',
    why: 'You support patients and families directly, including people living with a syrinx, and the site has a view of Chiari I with a syrinx that I want to be sure is right.',
  },
  {
    id: 'tullous',
    name: 'Micam Tullous, MD',
    greeting: 'Dear Dr. Tullous',
    opening: "My name is Matthew Borgfeld. When I was five years old, you operated on me for Chiari malformation. I was too young to remember much of it, but I know I owe you a great deal.",
    why: "As a pediatric neurosurgeon, you know better than almost anyone what families need to understand before and after Chiari surgery.",
    ask: "Would you be willing to spend an hour or two looking it over, especially the surgery steps and the pages for parents and children? If you can't, I'd be grateful for the name of a colleague who might.",
    thanks: "Thank you for considering it, and thank you for the care you gave me all those years ago.",
  },
];

// Personal details Matthew doesn't want in the public repository (for example, the date of his surgery) live in
// private.json beside this file, which git ignores: { "contact": "reply address", "<id>": { "opening": "..." } }.
// Without it, the packets are built from the text above, with the site's public address. The PDFs are git-ignored too,
// since they can carry these details.
let CONTACT = 'hello@openchiari.org';
{
  const privateFile = join(OUT, 'private.json');
  if (existsSync(privateFile)) {
    const extra = JSON.parse(readFileSync(privateFile, 'utf8'));
    if (extra.contact) CONTACT = extra.contact;
    for (const o of ORGS) Object.assign(o, extra[o.id] ?? {});
  }
}

// ---------- Markdown table cells to HTML ----------
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function md(s) {
  // The project's own file paths (audit reports, drafts, saved sources) mean nothing to a reader of the packet: they
  // are kept in the public history, so the packet says that once, in the intro to the tables, instead.
  const PATH = '`[^`]*(?:\\.md|\\.json|\\.py|\\.mjs|/)[^`]*`';
  s = s
    .replace(new RegExp(`[;,]?\\s*(?:saved cop(?:y|ies)(?: in)?|checks?|drafts?|audits?|reports?)?:?\\s*${PATH}(?:\\s*(?:,|and)\\s*${PATH})*(?:\\s*\\([^)]*\\))?`, 'gi'), '')
    .replace(/\(\s*[;,]?\s*\)/g, '')
    .replace(/\s*([;,])\s*([;,.])/g, '$2')
    .replace(/;\s*\./g, '.');
  let h = esc(s.replace(/\\\|/g, '|'));
  h = h.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');
  h = h.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  h = h.replace(/~~([^~]+)~~/g, '<s>$1</s>');
  h = h.replace(/`([^`]+)`/g, '<code>$1</code>');
  return h;
}
/** The first markdown table under a heading ("## X" or "### X"), as rows of cells. */
function tableUnder(heading) {
  const start = evidence.indexOf(`\n${heading}\n`);
  if (start < 0) throw new Error(`missing ${heading}`);
  const lines = evidence.slice(start).split('\n').slice(2);
  const rows = [];
  let inTable = false;
  for (const line of lines) {
    if (line.startsWith('|')) {
      inTable = true;
      if (/^\|\s*-+/.test(line)) continue;
      rows.push(line.replace(/^\|\s?|\s?\|$/g, '').split(/\s\|\s(?![^[]*\])/).map((c) => c.trim()));
    } else if (inTable) break;
    else if (line.startsWith('## ')) break;
  }
  return rows;
}
function htmlTable(rows, widths, cls = '') {
  const [head, ...body] = rows;
  return `<table class="${cls}"><colgroup>${widths.map((w) => `<col style="width:${w}">`).join('')}</colgroup>
<thead><tr>${head.map((c) => `<th>${md(c)}</th>`).join('')}</tr></thead>
<tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${md(c)}</td>`).join('')}</tr>`).join('\n')}</tbody></table>`;
}
/** A paragraph that starts with "**Label" (e.g. the midline simplification). */
function para(label) {
  const line = evidence.split('\n').find((l) => l.startsWith(`**${label}`));
  return line ? `<p class="small">${md(line)}</p>` : '';
}

// ---------- Model numbers, from the Explorer's accuracy panel ----------
const acc = en.explorer.accuracy;
const VIEW = { typical: 'Typical anatomy', chiari: 'Chiari I', syrinx: 'Chiari I with syrinx', surgery: 'After surgery' };
const accuracyTable = `<table class="acc"><colgroup><col style="width:16%"><col style="width:20%"><col style="width:30%"><col style="width:34%"></colgroup>
<thead><tr><th>View</th><th>${acc.feature}</th><th>${acc.model}</th><th>${acc.published}</th></tr></thead><tbody>
${Object.entries(acc.rows).flatMap(([v, rows]) => rows.map((r, i) => `<tr>${i === 0 ? `<td rowspan="${rows.length}"><b>${VIEW[v]}</b></td>` : ''}<td>${esc(r.feature)}</td><td>${esc(r.model)}</td><td>${esc(r.published)}</td></tr>`)).join('\n')}
</tbody></table>`;

// ---------- Pages ----------
const link = (path, text) => `<a href="${SITE}${path}">${text ?? `openchiari.org${path}`}</a>`;

function letter(o) {
  return `<section class="page letter">
<p class="date">${DATE}</p>
<p>${o.greeting},</p>
<p>${o.opening ?? 'My name is Matthew Borgfeld. I have Chiari malformation, and I had surgery for it when I was five years old. I was too young to remember much of it.'} What has stayed with me is how much my parents had to take in at once: an MRI report full of unfamiliar words, a diagnosis most people had never heard of, and a surgery on their child's head.</p>
<p>I built <b>Open Chiari</b> (${link('/', 'openchiari.org')}) for people in that position: adults who have just been told they have Chiari I, and parents of children facing surgery. Its centerpiece is a 3D model they can turn and cut open to see the cerebellar tonsils, the skull opening, the flow of spinal fluid, a syrinx, and what decompression surgery changes. Around it are plain-language pages: what the words on an MRI report mean, questions to take to appointments, a symptom diary, help for explaining surgery to a child, and recruiting research studies. The whole site is also in Spanish.</p>
<p>It is free and will stay free. It has no ads, no accounts and no tracking, and it never tries to diagnose anyone: it explains, and points people back to their own doctors. The code is open source, and the 3D model is free for anyone to use.</p>
<p>I'm a patient, not a clinician. Every medical sentence on the site is tied to a published source, and I've had each one checked against those sources with AI-assisted reviews. But <b>no medical professional has reviewed the site yet</b>, and the site says so plainly. That's why I'm writing to you.</p>
<p>${o.why} ${o.ask ?? `Would you, or someone from ${o.board}, be willing to spend an hour or two looking it over?`} The rest of this packet sets out exactly what to look at and the questions where an expert's eye matters most. Comments in any form are welcome: a list of what's wrong, misleading or missing is plenty.</p>
<p>With your permission, the site would credit you by name and role, with the date and exactly what you reviewed. Or it can credit no one by name, if you prefer. I would never describe the site as reviewed or endorsed by you beyond what you agree to in writing.</p>
<p>${o.thanks ?? 'Thank you for considering it, and for the work you already do for people with Chiari.'}</p>
<p class="sign">Matthew Borgfeld<br>Open Chiari · ${link('/', 'openchiari.org')} · <a href="mailto:${CONTACT}">${CONTACT}</a></p>
</section>`;
}

const summary = `<section class="page">
<h1>Open Chiari at a glance</h1>
<dl class="facts">
<dt>What it is</dt><dd>A free website that helps people see and understand Chiari malformation type I, built around an interactive 3D model of the head and neck. ${link('/')}</dd>
<dt>Who it's for</dt><dd>Adults newly diagnosed with Chiari I, and parents of children who have it or are having surgery for it. Built for phones first.</dd>
<dt>What it never does</dt><dd>Diagnose, interpret anyone's own scan, or give medical advice. Every page ends with "Not medical advice. Talk to your doctor about your own care."</dd>
<dt>Privacy</dt><dd>No accounts, no cookies, no ads, no personal or health data collected. ${link('/privacy/', 'Privacy policy')}</dd>
<dt>Open</dt><dd>Code under the MIT license; 3D model under CC BY-SA 4.0, adapted from Z-Anatomy and BodyParts3D, with a citable copy on Zenodo (doi:10.5281/zenodo.23983232). ${link('/model/', 'Open model page')}</dd>
<dt>Languages</dt><dd>English and Spanish. The Spanish has been checked by back-translation and is marked on the site as waiting for a medical translator's review.</dd>
<dt>Who made it</dt><dd>Matthew Borgfeld, a Chiari patient, as an independent project, built with AI coding tools. Not affiliated with any company, hospital or nonprofit, and it takes no donations.</dd>
</dl>
<h2>How the medical content is checked today</h2>
<ol>
<li><b>A published source for every medical sentence.</b> NINDS, MedlinePlus, major medical centers and peer-reviewed research, opened and read, not just searched. Each is listed in the ${link('/evidence/', 'evidence notes')} and in the tables at the back of this packet.</li>
<li><b>Automatic measurements.</b> Every number in the evidence notes that can be measured on the 3D model (for example, how far the tonsils extend below the line across the skull opening) is measured by a script each time the model changes.</li>
<li><b>Independent AI-assisted audits.</b> A separate reviewer that didn't write the text compares it against the opened sources and reports problems; reports are kept in the project's public history.</li>
<li><b>Comparison with real MRI.</b> The 3D views are compared with public MRI data of healthy volunteers.</li>
<li><b>Matthew approves</b> every medical sentence before it goes live.</li>
</ol>
<p class="note"><b>What's missing is a person with medical training.</b> That's the gap this request is meant to close.</p>
</section>`;

const ask = `<section class="page">
<h1>What we're asking</h1>
<p>About <b>one to two hours</b>. Please look at the items below and tell us what is wrong, misleading or missing. You don't need to rewrite anything; a list of comments, notes on a printout, or a reply email is plenty. Anything you'd rather not look at, skip.</p>
<table class="scope"><colgroup><col style="width:30%"><col style="width:52%"><col style="width:18%"></colgroup>
<thead><tr><th>What</th><th>Where</th><th>About</th></tr></thead><tbody>
<tr><td><b>The medical text</b>, with its sources</td><td>${link('/evidence/')} and the tables at the back of this packet</td><td>30–45 min</td></tr>
<tr><td><b>The four 3D views</b>: typical anatomy, Chiari I, Chiari I with syrinx, after decompression</td><td>${link('/explorer/#typ.side', 'Typical')} · ${link('/explorer/#c1.side', 'Chiari I')} · ${link('/explorer/#syr.side', 'with syrinx')} · ${link('/explorer/#dec.side', 'after surgery')}. Turn on Labels and Measure; try "Realistic" for the detailed model</td><td>20 min</td></tr>
<tr><td><b>What happens in surgery, step by step</b></td><td>${link('/explorer/#dec.side', 'Explorer, After surgery')}, then "What happens in surgery"</td><td>10 min</td></tr>
<tr><td><b>Reading your MRI report</b>: 13 report terms and a labeled healthy MRI</td><td>${link('/mri/')}</td><td>15 min</td></tr>
<tr><td><b>When to call after surgery</b> (the warning signs list)</td><td>${link('/prep/', 'openchiari.org/prep/')}, under "Going home from the hospital"</td><td>5 min</td></tr>
<tr><td><b>Helping your child</b>: a picture story for children, parent tips and a school sheet</td><td>${link('/children/')}</td><td>10 min</td></tr>
</tbody></table>
<h2>How to reply</h2>
<p>Reply to Matthew at <a href="mailto:${CONTACT}">${CONTACT}</a>, in any form, whenever it suits you. There's no deadline, and you're free to say no or stop at any point.</p>
<h2>What happens with your comments</h2>
<ol>
<li>Each comment becomes a proposed fix with its source, checked the same way as everything else on the site.</li>
<li>Fixes are published, and every change is visible in the site's public history.</li>
<li>Only then does the site credit the review, with your agreement, exactly as below.</li>
</ol>
<h2>Credit, and what we promise</h2>
<ul>
<li><b>Your choice of credit:</b> your name and role, your role only, your organization's name, or nothing at all. Shown on the About page with the date and exactly what you reviewed (for example, "reviewed the medical text and 3D views on [date]").</li>
<li><b>We never claim more than you did.</b> No "medically reviewed" on anything you didn't look at, and no endorsement unless you give one in writing, in your own words.</li>
<li><b>The date stays with the claim.</b> If the content changes a lot afterwards, the change is flagged and we'd ask before keeping your name on it.</li>
</ul>
</section>`;

const questions = `<section class="page">
<h1>Where an expert's eye matters most</h1>
<p>These are the places where we made a judgment call, simplified on purpose, or where the published sources disagree. If you only have a few minutes, these are the ones to look at.</p>
<ol class="questions">
<li><b>The 5 mm measurement.</b> The site says about 5 mm is the traditional cutoff, that the number doesn't always match how someone feels, and that doctors also look at tonsil shape, fluid flow and a syrinx. Is that the right balance for a newly diagnosed reader? (Evidence row 7; row 15 for "about 12 mm on average, 5 to 25 mm".)</li>
<li><b>Coughing and the classic headache.</b> The 3D Explorer explains what a cough does to spinal fluid, gives one explanation for Chiari I, and says researchers don't all agree. Is it fair, and is the animation (fluid marks moving up, then back) misleading? (Rows 18 to 21.)</li>
<li><b>The words on an MRI report.</b> In particular, the note that "herniation" on a Chiari report usually describes the same finding as tonsillar ectopia, and the explanation of how "7 mm below" is measured. (Row 29.)</li>
<li><b>The labeled healthy MRI.</b> Markers on a public, healthy volunteer's midline T2 scan (cerebrum, cerebellum, fourth ventricle, brainstem, cord, spinal fluid, C2). We deliberately left the tonsil tip and the edges of the foramen magnum unmarked. Are the markers placed correctly? (Row 31.)</li>
<li><b>When to call after surgery.</b> 911 first for the emergencies listed, then the surgical team right away for a fever, changes at the incision, clear fluid leaking, a worsening headache and the other signs listed. Anything missing or wrongly urgent? (Row 30.)</li>
<li><b>Surgery, step by step.</b> Shown as "one common version" (bone removed at the back of the skull opening and part of C1, often a dural patch), with a note that surgeons differ. (Row 28; "After decompression" table.)</li>
<li><b>The 3D model's shapes.</b> Tonsils about 12 mm below the line and peg-shaped in Chiari I; the syrinx in the neck part of the cord, beaded, about 5 vertebrae long; about 30 × 25 mm of bone removed. The tonsils are drawn at their lowest point on the midline view, as MRI measures them, though they really sit just to either side. (The model tables at the back.)</li>
<li><b>Words for children.</b> The picture story uses "special sleep" for anesthesia and says "You didn't do anything to cause it." Is the tone right for young children, and is it accurate? (Rows 25 to 27.)</li>
</ol>
<h2 style="break-before: page">How close the 3D model is to published measurements</h2>
<p class="small">This is the "How close is this to real anatomy?" panel in the Explorer. Each number is measured automatically on the model whenever it changes. Real people vary; the model is one representative example.</p>
${accuracyTable}
</section>`;

const tables = `<section class="page appendix">
<h1>Every medical statement and its sources</h1>
<p class="small">From the site's evidence notes (${link('/evidence/')}), ${DATE}. "Opened" means the source itself was read, not just a search summary; quotes in quotation marks are from the opened source. The full audit reports and saved copies of the sources are in the project's public history on GitHub. <b>Verdicts:</b> Verified: an authoritative source states it directly. Partly supported: true with a qualifier, and the site wording carries it. Simplified: accurate in substance but drawn or worded simply for patients, and the site says so.</p>
<h2>Medical claims</h2>
${htmlTable(tableUnder('## Medical claims'), ['4%', '11%', '38%', '13%', '34%'], 'claims')}
<h2>3D Explorer: what each structure's card says</h2>
${htmlTable(tableUnder('### Explorer structure cards'), ['14%', '34%', '12%', '40%'], 'claims')}
<h2>3D model: typical and Chiari I</h2>
${para('McRae line')}
${htmlTable(tableUnder('## 3D model shapes'), ['16%', '28%', '26%', '30%'], 'claims')}
${para('Midline simplification')}
<h2>3D model: syrinx</h2>
${htmlTable(tableUnder('## Syrinx'), ['16%', '44%', '40%'], 'claims')}
<h2>3D model: after decompression</h2>
${htmlTable(tableUnder('## After decompression'), ['16%', '44%', '40%'], 'claims')}
</section>`;

const css = `
@page { size: Letter; margin: 0.7in 0.75in 0.75in; }
* { box-sizing: border-box; }
body { font-family: 'Source Serif 4', Georgia, serif; color: #1C1D21; font-size: 10.5pt; line-height: 1.42; margin: 0; }
h1, h2, .facts dt, th, .cover-title, .sign { font-family: 'IBM Plex Sans', system-ui, sans-serif; }
h1 { font-size: 20pt; line-height: 1.15; margin: 0 0 12pt; color: #5B027E; }
h2 { font-size: 12pt; margin: 12pt 0 5pt; }
a { color: #1F5F8B; }
.page { break-after: page; }
.page:last-child { break-after: auto; }
.cover { display: flex; flex-direction: column; justify-content: space-between; min-height: 9.4in; }
.cover-title { font-size: 30pt; line-height: 1.1; font-weight: 600; color: #5B027E; margin: 1.6in 0 12pt; }
.cover .sub { font-size: 14pt; color: #4A4B52; max-width: 5.5in; }
.cover .for { font-family: 'IBM Plex Sans', sans-serif; font-size: 12pt; margin-top: 28pt; }
.cover .contents { font-family: 'IBM Plex Sans', sans-serif; font-size: 10pt; color: #4A4B52; }
.cover .contents ol { padding-left: 1.2em; margin: 4pt 0 0; }
.letter p { margin: 0 0 10pt; }
.letter .date { color: #5E5F66; }
.letter .sign { margin-top: 16pt; }
.facts { display: grid; grid-template-columns: 1.3in 1fr; gap: 6pt 14pt; margin: 0 0 8pt; }
.facts dt { font-weight: 600; font-size: 10pt; }
.facts dd { margin: 0; }
ol, ul { padding-left: 1.3em; }
li { margin-bottom: 3pt; }
.note { padding: 8pt 12pt; border-left: 3px solid #5B027E; background: #F5F5F3; }
.small { font-size: 9pt; color: #4A4B52; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; margin: 4pt 0 10pt; }
th, td { text-align: left; vertical-align: top; padding: 4pt 5pt; border-bottom: 1px solid #D9D8D3; overflow-wrap: anywhere; }
th { font-size: 9pt; color: #5E5F66; font-weight: 600; border-bottom: 1.5px solid #1C1D21; }
tr { break-inside: avoid; }
table.scope td, table.acc td { font-size: 10pt; }
table.claims td { font-size: 7.6pt; line-height: 1.35; }
table.claims a { color: #1F5F8B; }
.questions li { margin-bottom: 7pt; }
.appendix h2 { break-after: avoid; }
`;

function packet(o) {
  const cover = `<section class="page cover"><div>
<div class="cover-title">Open Chiari<br>Medical review packet</div>
<p class="sub">A free, open-source website that helps people see and understand Chiari malformation type I. A request for a short review of its medical content.</p>
<p class="for">Prepared for ${o.name}<br>${DATE}</p></div>
<div class="contents"><b>In this packet</b><ol>
<li>A letter from Matthew Borgfeld</li><li>Open Chiari at a glance</li><li>What we're asking, and how credit works</li>
<li>Where an expert's eye matters most</li><li>Every medical statement and its sources</li></ol></div></section>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Open Chiari medical review packet: ${esc(o.name)}</title><style>${css}</style></head>
<body>${cover}${letter(o)}${summary}${ask}${questions}${tables}</body></html>`;
}

const browser = await chromium.launch();
const page = await browser.newPage();
for (const o of ORGS) {
  await page.setContent(packet(o), { waitUntil: 'load' });
  await page.pdf({
    path: join(OUT, `Open-Chiari-review-packet-${o.id}.pdf`),
    format: 'Letter',
    printBackground: true,
    displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate: `<div style="font-family:system-ui,sans-serif;font-size:7.5pt;color:#888;width:100%;padding:0 0.75in;display:flex;justify-content:space-between"><span>Open Chiari · medical review packet · ${o.name}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
    margin: { top: '0.7in', bottom: '0.75in', left: '0.75in', right: '0.75in' },
  });
  console.log('wrote', o.id);
}
await browser.close();
