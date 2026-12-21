const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const { PNG } = require('pngjs');
const archiver = require('archiver');
const { Document, Packer, Paragraph, Table, TableRow, TableCell, TextRun, HeadingLevel, WidthType, Header,
  ImageRun, VerticalAlign, HorizontalPositionAlign, VerticalPositionAlign, TextWrappingType, PageOrientation,
  TableLayoutType } = require('docx');
const { buildSchedule, buildLabGrid } = require('./generator');

const WATERMARK_PATH = path.join(__dirname, '..', 'assets', 'watermark-logo.png');
const CREST_PATH = path.join(__dirname, '..', 'assets', 'crest-logo.png');

const DEFAULT_INSTITUTE_NAME = 'GRT INSTITUTE OF ENGINEERING AND TECHNOLOGY, TIRUTTANI';
const DEFAULT_INSTITUTE_SUB = '(AN AUTONOMOUS INSTITUTION)';

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
function toRoman(n) { return ROMAN[n] || String(n); }

const THIN = { style: 'thin', color: { argb: 'FF000000' } };
const ALL_BORDERS = { top: THIN, left: THIN, bottom: THIN, right: THIN };
const ACCENT_ARGB = 'FF2F6F62';
const ACCENT_SOFT_ARGB = 'FFDCEAE5';
const ACCENT_HEX = '#2F6F62';

// Dual-batch parallel lab colour coding, per request: Batch 1 (the "A"
// half of a parallel lab session) prints in purple, Batch 2 (the "B"
// half) prints in yellow. Excel can't fill two different background
// colours inside one shared cell, so each batch's own line of text
// within the cell is coloured individually instead (rich text runs) -
// that's what actually lets both colours show up together the way a
// single flat cell fill never could.
const BATCH_A_ARGB = 'FF7030A0'; // purple
const BATCH_B_ARGB = 'FFCC9900'; // yellow (darkened slightly from pure
                                  // FFFF00 so the bold text stays readable
                                  // on a white/light cell background)

// Lab View (Excel) colour-codes each CLASS with its own fixed colour so
// the same class is always the same colour on every lab sheet in the
// workbook (e.g. "CSE-II-A" is always red, wherever it appears). Cycles
// if there are more than 6 classes. Each entry also carries the text
// colour that stays readable on that fill.
const LAB_CLASS_COLORS = [
  { name: 'Red', fill: 'FFE05252', font: 'FFFFFFFF' },
  { name: 'Yellow', fill: 'FFF1C40F', font: 'FF3B2F00' },
  { name: 'Pink', fill: 'FFFF6FA5', font: 'FFFFFFFF' },
  { name: 'Purple', fill: 'FF9B59B6', font: 'FFFFFFFF' },
  { name: 'Green', fill: 'FF27AE60', font: 'FFFFFFFF' },
  { name: 'Blue', fill: 'FF3498DB', font: 'FFFFFFFF' },
];
function labColorFor(index) {
  return LAB_CLASS_COLORS[index % LAB_CLASS_COLORS.length];
}

/** Institute name/subtitle, pulled from config.brand when the user has set
 * them from the website (Branding panel) - falling back to the college's
 * defaults otherwise. */
function instituteName(config) {
  return (config.brand && config.brand.instituteName) || DEFAULT_INSTITUTE_NAME;
}
function instituteSubLine(config) {
  if (config.brand && config.brand.showAutonomousLine === false) return '';
  return (config.brand && config.brand.instituteSub) || DEFAULT_INSTITUTE_SUB;
}

/** The grid cell always shows the subject name EXACTLY as entered in
 * "Classes, subjects & faculty" - no auto-abbreviation. (This used to run
 * every name through an initialism generator, e.g. "Foundation of Data
 * Science" -> "FDS" - but for a name that was already short/a single word,
 * such as "DM" or "JAVA", that same logic collapsed it down to just its
 * first letter, which is the "only shows one letter" bug. Showing the
 * entered name verbatim, exactly like the on-screen grid already does,
 * fixes that and matches what the user actually typed.) */
function cellText(cell) {
  if (!cell) return '';
  if (cell.activity) return cell.code;
  if (cell.pair) {
    // Dual-batch parallel lab: both halves on their own clearly separated
    // lines, each labelled with which batch attends it, so it reads as
    // two sessions rather than one run-together string.
    return cell.parts.map(p => {
      let t = `BATCH ${p.batch}: ${p.code || ''}`;
      if (p.name) t += `/${p.name}`;
      t += p.room ? ` (${p.room})` : ' (Lab)';
      if (p.faculty) t += `\n${p.faculty}`;
      return t;
    }).join('\n\u2500\u2500\u2500\u2500\u2500\n');
  }
  let t = cell.code || '';
  if (cell.name) t += `/${cell.name}`;
  if (cell.lab) t += cell.room ? ` (${cell.room})` : ' (Lab)';
  if (cell.faculty) t += `\n${cell.faculty}`;
  return t;
}

/** Excel-only counterpart to cellText() for a dual-batch parallel-lab
 * cell: same wording, but returned as ExcelJS "rich text" runs so each
 * batch's line can carry its own font colour (Batch 1/A purple, Batch
 * 2/B yellow) inside the one shared/merged cell. Returns null for any
 * cell that isn't a paired lab session, so callers can fall back to the
 * plain cellText() string for everything else. */
function cellRichText(cell) {
  if (!cell || !cell.pair) return null;
  const runs = [];
  cell.parts.forEach((p, idx) => {
    if (idx > 0) runs.push({ text: '\n\u2500\u2500\u2500\u2500\u2500\n', font: { size: 9, color: { argb: 'FF6B6B6B' } } });
    const color = p.batch === 'B' ? BATCH_B_ARGB : BATCH_A_ARGB;
    let t = `BATCH ${p.batch}: ${p.code || ''}`;
    if (p.name) t += `/${p.name}`;
    t += p.room ? ` (${p.room})` : ' (Lab)';
    runs.push({ text: t, font: { size: 9, bold: true, color: { argb: color } } });
    if (p.faculty) runs.push({ text: `\n${p.faculty}`, font: { size: 9, color: { argb: color } } });
  });
  return runs;
}

function classTitle(cls) {
  return cls.department ? `${cls.name} \u2014 ${cls.department}` : cls.name;
}

/** Groups classes by department (in declared order) so multi-department
 * exports read as one block per department instead of an interleaved list. */
function byDepartment(classes) {
  return [...classes].sort((a, b) => (a.department || '').localeCompare(b.department || ''));
}

/** Narrows config.classes down to the given class ids, for the "select
 * particular departments/classes" export flow. classIds omitted/empty
 * means "everything", which keeps every existing caller (that doesn't
 * pass classIds at all) working exactly as before. Also refuses to
 * silently export nothing if the ids don't match anything current. */
function selectClasses(config, classIds) {
  if (!classIds || !classIds.length) return config.classes;
  const set = new Set(classIds);
  const filtered = config.classes.filter(c => set.has(c.id));
  return filtered.length ? filtered : config.classes;
}

function safeFileName(name) {
  return String(name || 'file').trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, '_') || 'file';
}

/** Groups the (already class-id-filtered) classes by department, returning
 * a Map<departmentName, classId[]> in declared order - the unit of one
 * file in the "download all as ZIP" flow. */
function groupClassIdsByDepartment(config, classIds) {
  const classes = selectClasses(config, classIds);
  const map = new Map();
  byDepartment(classes).forEach(cls => {
    const dept = cls.department || 'General';
    if (!map.has(dept)) map.set(dept, []);
    map.get(dept).push(cls.id);
  });
  return map;
}

function periodHeaders(config) {
  const cols = buildSchedule(config);
  return cols.map(c => `${c.label}\n${c.time}`);
}

/** Builds one display row (aligned to every schedule column, including
 * breaks/lunch) for a class+day, so exports match the on-screen grid. */
function buildRow(config, grids, clsId, day) {
  const cols = buildSchedule(config);
  return cols.map(c => c.type === 'break' ? c.label : cellText(grids[clsId][day][c.index]));
}

/* ---------------- CSV ---------------- */
function toCSV(config, grids, className) {
  const cls = config.classes.find(c => c.name === className) || config.classes[0];
  const headers = ['Day', ...periodHeaders(config).map(h => h.replace('\n', ' '))];
  const rows = [headers.join(',')];
  config.days.forEach(day => {
    const rowCells = buildRow(config, grids, cls.id, day).map(t => `"${(t || '').replace(/\n/g, ' / ').replace(/"/g, '""')}"`);
    rows.push([day, ...rowCells].join(','));
  });
  return rows.join('\n');
}

/* ---------------- Excel (all classes, one sheet each, GRT master-TT layout) ---------------- */

function to12Hour(hhmm) {
  let [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  h = h % 12; if (h === 0) h = 12;
  return `${h}.${m < 10 ? '0' + m : m}${suffix}`;
}

const DAY_LABELS = { Mon: 'MON', Tue: 'TUE', Wed: 'WED', Thu: 'THUR', Fri: 'FRI', Sat: 'SAT' };

/** Builds the list of {code,name,hours,faculty,dept} rows for the
 * "subject key" table beneath the grid - theory subjects, lab subjects,
 * Library, and the Saturday activity block - mirroring the master TT sheet. */
function subjectKeyRows(config, cls) {
  const rows = [];
  cls.subjects.forEach(s => {
    let name = s.name || '';
    if (s.isLab && !/lab/i.test(name)) name += ' Laboratory';
    rows.push({
      code: s.code || '',
      name,
      hours: s.hours,
      faculty: s.faculty || '',
      dept: cls.department || ''
    });
  });
  if (cls.libraryHours > 0) {
    rows.push({ code: 'LIB', name: 'Library', hours: cls.libraryHours, faculty: cls.libraryFaculty || 'Class Advisor', dept: cls.department || '' });
  }
  if (config.reserveSatActivities) {
    // Only ONE combined period (the last hour of Saturday) is actually
    // reserved for all of these activities together - so this always
    // shows 1 hour/week, regardless of how many activity names are listed.
    rows.push({
      code: '\u2014',
      name: (config.satLabels || []).filter(Boolean).join(' / ') || 'COUN/SKILLS/CLUB/ADDITIONAL FACILITIES / SPORTS',
      hours: 1,
      faculty: 'Class Advisor',
      dept: cls.department || ''
    });
  }
  return rows;
}

/** Decodes a custom logo uploaded from the website's Branding panel
 * (config.brand.logoDataUrl, a "data:image/png;base64,..." string saved by
 * the frontend's file-upload control) into a pngjs image. Returns null
 * when there's no custom logo, or it can't be decoded - every caller falls
 * back to the college's default GRT crest in that case, so a bad/missing
 * upload never breaks an export. This is what makes the logo "editable
 * from the website" for Excel/PDF/Word, not just the on-screen header. */
function decodeCustomLogo(config) {
  const dataUrl = config && config.brand && config.brand.logoDataUrl;
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = /^data:image\/png;base64,([a-zA-Z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) return null;
  try {
    return PNG.sync.read(Buffer.from(match[1], 'base64'));
  } catch (e) {
    return null;
  }
}

/** A faded (low-alpha) copy of a logo for use as a page/sheet watermark.
 * Uploaded logos are normally full-strength/opaque, so this fades them
 * down to the same kind of subtle background mark the built-in
 * watermark-logo.png already is. */
function dimPng(png, alphaFactor) {
  const out = new PNG({ width: png.width, height: png.height });
  png.data.copy(out.data);
  for (let i = 3; i < out.data.length; i += 4) out.data[i] = Math.round(out.data[i] * alphaFactor);
  return out;
}

/** Excel's native "sheet background" always TILES the source image to
 * fill the whole worksheet canvas - with a small logo that's what caused
 * the wall of repeated watermarks. There's no tiling toggle in the file
 * format, so instead we pre-render, per sheet, a single transparent
 * canvas exactly as big as that sheet's own content (summing its real
 * column widths / row heights) with ONE copy of the logo centred in it.
 * Used as the background, the second "tile" then falls outside the
 * printed/visible area, so only one watermark ever shows. */
const defaultWatermarkSrc = PNG.sync.read(fs.readFileSync(WATERMARK_PATH));

// Excel/LibreOffice render a worksheet background image roughly 7.5-8x
// smaller than its declared pixel size (empirically measured), so the
// canvas has to be scaled up by that much for one tile to actually cover
// the sheet's content area - otherwise several tiles fit inside it, which
// was the "multiple watermarks" bug. Capped so pathologically large
// sheets don't blow up memory/output size.
const BG_TILE_SCALE = 8.5;
const BG_MAX_DIM = 8000;

function buildWatermarkCanvas(srcPng, canvasW, canvasH) {
  const w = Math.min(Math.max(Math.round(canvasW * BG_TILE_SCALE), srcPng.width), BG_MAX_DIM);
  const h = Math.min(Math.max(Math.round(canvasH * BG_TILE_SCALE), srcPng.height), BG_MAX_DIM);
  const canvas = new PNG({ width: w, height: h }); // transparent by default
  const x = Math.floor((w - srcPng.width) / 2);
  const y = Math.floor((h - srcPng.height) / 2);
  PNG.bitblt(srcPng, canvas, 0, 0, srcPng.width, srcPng.height, x, y);
  return PNG.sync.write(canvas);
}

// Rough char-width-unit -> pixel and point -> pixel conversions. These
// don't need to be exact - they only size the watermark canvas above.
function colWidthToPx(width) { return Math.round((width || 8.43) * 7 + 5); }
function rowHeightToPx(height) { return (height || 15) * (96 / 72); }

function sheetContentPx(ws, numCols, lastRow) {
  let width = 0;
  for (let c = 1; c <= numCols; c++) width += colWidthToPx(ws.getColumn(c).width);
  let height = 0;
  for (let r = 1; r <= lastRow; r++) height += rowHeightToPx(ws.getRow(r).height);
  return { width: Math.max(width, 200), height: Math.max(height, 200) };
}

// classIds: optional subset of class ids to include (default: all).
// opts.sharedWatermark: a previously-built { buffer, pxW, pxH } to reuse
//   instead of re-encoding the watermark PNG, when it's already big enough
//   to cover this call's sheets - see the ZIP export below for why this
//   matters (that's where the same-size watermark gets rebuilt over and
//   over otherwise, which is the slow part of a multi-department export).
// opts.returnWatermark: when true, resolves to { buffer, watermark }
//   instead of just the xlsx buffer, so a caller can pass that watermark
//   into the next toExcel() call via sharedWatermark.
async function toExcel(config, grids, classIds, opts = {}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Timetable Generator';
  wb.created = new Date();

  // Use the college's uploaded custom logo (Branding panel) when present,
  // otherwise fall back to the bundled GRT crest.
  const customLogo = decodeCustomLogo(config);
  const crestImageId = customLogo
    ? wb.addImage({ buffer: PNG.sync.write(customLogo), extension: 'png' })
    : wb.addImage({ filename: CREST_PATH, extension: 'png' });

  const cols = buildSchedule(config);           // period/break columns, in display order
  const numCols = cols.length + 1;              // + the "Day/Time" label column
  const lastColLetter = ws => ws.getColumn(numCols).letter;

  const today = new Date();
  const academicStart = today.getMonth() >= 5 ? today.getFullYear() : today.getFullYear() - 1; // Jun-Dec = current, else previous
  const academicYear = config.academicYear || `${academicStart} - ${academicStart + 1}`;
  const startClock = to12Hour(config.startTime);
  const endClock = to12Hour(cols[cols.length - 1].time.split('\u2013')[1]);

  // Sheets are collected here instead of getting their background image
  // set immediately, so the (slow) watermark canvas can be built ONCE
  // below and shared across every sheet - see the note above
  // buildWatermarkCanvas for why this used to be rebuilt from scratch,
  // per class. With e.g. 14 classes that meant re-encoding a multi-
  // megapixel PNG 14 times with a pure-JS encoder, which was slow enough
  // to make "Download" appear to hang or time out entirely. One shared
  // canvas, sized to the largest sheet, covers every sheet just as well.
  const builtSheets = [];

  byDepartment(selectClasses(config, classIds)).forEach(cls => {
    const rawName = cls.department ? `${cls.department}-${cls.name}` : cls.name;
    const sheetName = (rawName || 'Class').replace(/[\\/*?:[\]]/g, '-').substring(0, 31);
    const ws = wb.addWorksheet(sheetName, {
      pageSetup: {
        orientation: 'landscape',
        paperSize: 9, // A4
        fitToPage: true,
        fitToWidth: 1,
        // Force the WHOLE timetable (grid + subject/faculty legend below
        // it) onto a single A4 page in both directions, not just across -
        // fitToHeight: 0 previously meant "no height limit", which is
        // exactly why printing spilled onto a second page underneath.
        fitToHeight: 1,
        margins: { left: 0.25, right: 0.25, top: 0.3, bottom: 0.3, header: 0, footer: 0 },
      },
    });

    // Column widths: Day/Time narrow, period columns wide, break columns narrow.
    ws.getColumn(1).width = 12;
    cols.forEach((c, i) => { ws.getColumn(i + 2).width = c.type === 'break' ? 9 : 17; });

    let r = 1;

    // --- Row 1: crest + institute name (left) / document-control box (right) ---
    const subLine = instituteSubLine(config);
    ws.mergeCells(r, 1, r, 3);
    ws.getCell(r, 1).value = subLine ? `${instituteName(config)}\n${subLine}` : instituteName(config);
    ws.getCell(r, 1).font = { bold: true, size: 11, color: { argb: ACCENT_ARGB } };
    ws.getCell(r, 1).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 5 };
    ws.mergeCells(r, 4, r, numCols);
    ws.getCell(r, 4).value = 'Issue : A\nRev. Date: \nRevision  : 00\nF/SER/25';
    ws.getCell(r, 4).font = { size: 8, color: { argb: 'FF6B6B6B' } };
    ws.getCell(r, 4).alignment = { vertical: 'middle', horizontal: 'right', wrapText: true };
    ws.getRow(r).height = 46;
    ws.addImage(crestImageId, { tl: { col: 0.08, row: r - 1 + 0.08 }, ext: { width: 38, height: 38 } });
    r++;

    // --- Row 2: title (accent fill, so the sheet reads well at a glance) ---
    ws.mergeCells(r, 1, r, numCols);
    ws.getCell(r, 1).value = `CLASS TIME-TABLE - ACADEMIC YEAR: ${academicYear} -(${config.semesterLabel || 'ODD Semester'})`;
    ws.getCell(r, 1).font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
    ws.getCell(r, 1).alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getCell(r, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ACCENT_ARGB } };
    ws.getRow(r).height = 22;
    r++;

    // --- Row 3: batch/year/sem/sec + time ---
    ws.mergeCells(r, 1, r, numCols);
    ws.getCell(r, 1).value = `BATCH/YEAR/SEM/SEC:- ${classTitle(cls)}                                                                Time: ${startClock} - ${endClock}`;
    ws.getCell(r, 1).font = { bold: true, size: 10 };
    ws.getCell(r, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ACCENT_SOFT_ARGB } };
    ws.getCell(r, 1).alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    ws.getRow(r).height = 18;
    r++;

    // --- Row 4: period header row ---
    const headerRowIdx = r;
    ws.getCell(r, 1).value = 'DAY / TIME';
    let periodCount = 0;
    cols.forEach((c, i) => {
      const cell = ws.getCell(r, i + 2);
      if (c.type === 'break') {
        cell.value = c.label.toUpperCase();
      } else {
        periodCount++;
        cell.value = `PERIOD - ${toRoman(periodCount)}\n${c.time.split('\u2013').map(to12Hour).join(' - ')}`;
      }
    });
    const headerRow = ws.getRow(r);
    headerRow.eachCell({ includeEmpty: true }, cell => {
      cell.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ACCENT_ARGB } };
      cell.border = ALL_BORDERS;
    });
    headerRow.height = 30;
    r++;

    // --- Day rows, with consecutive-identical-subject cells merged (lab blocks) ---
    config.days.forEach((day, dayIdx) => {
      const rowIdx = r;
      ws.getCell(rowIdx, 1).value = DAY_LABELS[day] || day.toUpperCase();
      const rowCells = buildRow(config, grids, cls.id, day);
      let i = 0;
      while (i < rowCells.length) {
        let j = i;
        while (j + 1 < rowCells.length && cols[j + 1].type === cols[i].type && rowCells[j + 1] === rowCells[i] && rowCells[i]) j++;
        const startCol = i + 2, endCol = j + 2;
        if (endCol > startCol) ws.mergeCells(rowIdx, startCol, rowIdx, endCol);
        const gcellAtStart = cols[i].type === 'period' ? grids[cls.id][day][cols[i].index] : null;
        const richRuns = cellRichText(gcellAtStart);
        ws.getCell(rowIdx, startCol).value = richRuns ? { richText: richRuns } : rowCells[i];
        i = j + 1;
      }
      // Subtle zebra striping on the Day/Time label column only, so the
      // grid reads well without competing with the lab/activity cell tints.
      const stripeArgb = dayIdx % 2 === 0 ? 'FFFFFFFF' : 'FFF6F4EE';
      const rowObj = ws.getRow(rowIdx);
      rowObj.eachCell({ includeEmpty: true }, cell => {
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        cell.font = { size: 9 };
        cell.border = ALL_BORDERS;
      });
      ws.getCell(rowIdx, 1).font = { size: 9, bold: true, color: { argb: ACCENT_ARGB } };
      ws.getCell(rowIdx, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: stripeArgb } };
      // fill in borders for cells not explicitly set (merged spans skip inner cells automatically)
      for (let c = 1; c <= numCols; c++) { const cell = ws.getCell(rowIdx, c); cell.border = ALL_BORDERS; }
      // Light tint for lab / Saturday-activity cells, matching the on-screen
      // colour coding, so the printed sheet is just as easy to scan.
      cols.forEach((colDef, idx) => {
        if (colDef.type === 'break') return;
        const gcell = grids[cls.id][day][colDef.index];
        const c = idx + 2;
        // Paired dual-batch lab cells get a neutral near-white tint instead
        // of the flat teal used for a solo lab, so the purple/yellow
        // batch-coloured text (see cellRichText) stays easy to read.
        if (gcell && gcell.lab && gcell.pair) ws.getCell(rowIdx, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF7F5FA' } };
        else if (gcell && gcell.lab) ws.getCell(rowIdx, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE3F0EC' } };
        else if (gcell && gcell.activity) ws.getCell(rowIdx, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFAECD2' } };
      });
      // Taller than before (was 32) so the code/abbreviation + faculty-name
      // lines this cell now carries don't overlap into the row below.
      rowObj.height = 42;
      r++;
    });

    r++; // spacer

    // --- Subject key table ---
    const remaining = numCols - 4; // minus S.No, Sub Code, Hrs/Week, Dept
    const nameSpan = Math.max(1, Math.ceil(remaining / 2));
    const facSpan = Math.max(1, remaining - nameSpan);
    const nameStart = 3, nameEnd = nameStart + nameSpan - 1;
    const hrsCol = nameEnd + 1;
    const facStart = hrsCol + 1, facEnd = facStart + facSpan - 1;
    const deptCol = numCols;

    const keyHeaderRow = r;
    ws.getCell(r, 1).value = 'S.No';
    ws.getCell(r, 2).value = 'Sub Code';
    ws.getCell(r, nameStart).value = 'Name of Subject';
    if (nameEnd > nameStart) ws.mergeCells(r, nameStart, r, nameEnd);
    ws.getCell(r, hrsCol).value = 'Hrs / Week';
    ws.getCell(r, facStart).value = 'Name of the Faculty';
    if (facEnd > facStart) ws.mergeCells(r, facStart, r, facEnd);
    ws.getCell(r, deptCol).value = 'Dept';
    ws.getRow(r).eachCell({ includeEmpty: true }, cell => {
      cell.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ACCENT_ARGB } };
    });
    for (let c = 1; c <= numCols; c++) ws.getCell(r, c).border = ALL_BORDERS;
    r++;

    subjectKeyRows(config, cls).forEach((s, idx) => {
      ws.getCell(r, 1).value = idx + 1;
      ws.getCell(r, 2).value = s.code;
      ws.getCell(r, nameStart).value = s.name;
      if (nameEnd > nameStart) ws.mergeCells(r, nameStart, r, nameEnd);
      ws.getCell(r, hrsCol).value = s.hours;
      ws.getCell(r, facStart).value = s.faculty;
      if (facEnd > facStart) ws.mergeCells(r, facStart, r, facEnd);
      ws.getCell(r, deptCol).value = s.dept;
      ws.getRow(r).eachCell({ includeEmpty: true }, cell => {
        cell.font = { size: 9 };
        cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
      });
      ws.getCell(r, 1).alignment = { horizontal: 'center', vertical: 'middle' };
      ws.getCell(r, hrsCol).alignment = { horizontal: 'center', vertical: 'middle' };
      for (let c = 1; c <= numCols; c++) ws.getCell(r, c).border = ALL_BORDERS;
      r++;
    });

    r++; // spacer

    // --- Class Advisor line ---
    ws.mergeCells(r, 1, r, numCols);
    ws.getCell(r, 1).value = `Class Advisor: ${cls.libraryFaculty || ''}`;
    ws.getCell(r, 1).font = { bold: true, size: 10 };
    r += 2;

    // --- Signature line ---
    const third = Math.max(1, Math.floor(numCols / 3));
    ws.mergeCells(r, 1, r, third);
    ws.mergeCells(r, third + 1, r, numCols - third);
    ws.mergeCells(r, numCols - third + 1, r, numCols);
    ws.getCell(r, 1).value = 'Time Table Incharge';
    ws.getCell(r, third + 1).value = `HOD - ${cls.department || ''}`;
    ws.getCell(r, numCols - third + 1).value = 'PRINCIPAL';
    [1, third + 1, numCols - third + 1].forEach(c => {
      ws.getCell(r, c).font = { bold: true, size: 10 };
      ws.getCell(r, c).alignment = { horizontal: 'center' };
      ws.getCell(r, c).border = { top: THIN };
    });

    // Watermark: exactly one faint crest, sized and centred to this
    // sheet's own content so it doesn't repeat (see buildWatermarkCanvas).
    // The actual canvas is built once, after every sheet's size is known
    // (see below) - here we just record this sheet's content size.
    const { width: pxW, height: pxH } = sheetContentPx(ws, numCols, r - 1);
    builtSheets.push({ ws, pxW, pxH });
    ws.views = [{ showGridLines: false }];
  });

  // Build ONE watermark canvas big enough to cover every sheet (they all
  // share the same column layout, so widths are already equal; heights
  // vary a little with each class's subject count, so use the tallest).
  // A bigger-than-needed canvas is harmless - it just means the second
  // tile falls further outside the visible area - so this is always safe.
  const maxPxW = Math.max(...builtSheets.map(s => s.pxW));
  const maxPxH = Math.max(...builtSheets.map(s => s.pxH));

  let watermarkBuffer, wmPxW, wmPxH;
  const reusable = opts.sharedWatermark && opts.sharedWatermark.pxW >= maxPxW && opts.sharedWatermark.pxH >= maxPxH;
  if (reusable) {
    ({ buffer: watermarkBuffer, pxW: wmPxW, pxH: wmPxH } = opts.sharedWatermark);
  } else {
    const watermarkSrc = customLogo ? dimPng(customLogo, 0.08) : defaultWatermarkSrc;
    watermarkBuffer = buildWatermarkCanvas(watermarkSrc, maxPxW, maxPxH);
    wmPxW = maxPxW; wmPxH = maxPxH;
  }
  const sharedWatermarkImageId = wb.addImage({ buffer: watermarkBuffer, extension: 'png' });
  builtSheets.forEach(({ ws }) => ws.addBackgroundImage(sharedWatermarkImageId));

  const xlsxBuffer = await wb.xlsx.writeBuffer();
  if (opts.returnWatermark) {
    return { buffer: xlsxBuffer, watermark: { buffer: watermarkBuffer, pxW: wmPxW, pxH: wmPxH } };
  }
  return xlsxBuffer;
}

/* ---------------- Excel: Lab View (one sheet per lab room) ---------------- */

/** Same visual language as toExcel() above (crest, institute header, accent
 * title bar, watermark, borders) so the two downloads look like they came
 * from the same document - but one sheet per LAB ROOM instead of per class,
 * showing which class is using that room each period. Each class gets its
 * own fixed colour (see LAB_CLASS_COLORS) so it's obvious at a glance which
 * class a coloured block belongs to, and a colour-key legend is printed
 * under the grid on every sheet. */
async function toLabExcel(config, grids, classIds, opts = {}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Timetable Generator';
  wb.created = new Date();

  const customLogo = decodeCustomLogo(config);
  const crestImageId = customLogo
    ? wb.addImage({ buffer: PNG.sync.write(customLogo), extension: 'png' })
    : wb.addImage({ filename: CREST_PATH, extension: 'png' });

  const cols = buildSchedule(config);
  const numCols = cols.length + 1;

  const today = new Date();
  const academicStart = today.getMonth() >= 5 ? today.getFullYear() : today.getFullYear() - 1;
  const academicYear = config.academicYear || `${academicStart} - ${academicStart + 1}`;
  const startClock = to12Hour(config.startTime);
  const endClock = to12Hour(cols[cols.length - 1].time.split('\u2013')[1]);

  // Only the selected classes take part - both for which rooms show up
  // and for which classes appear in the colour legend - but every class's
  // colour is still picked from its position in the FULL class list, so a
  // class's colour never changes just because the selection changed.
  const selected = selectClasses(config, classIds);
  const selectedFiltered = { ...config, classes: selected };
  const labGrid = buildLabGrid(selectedFiltered, grids);
  const colorForClassName = (name) => {
    const idx = config.classes.findIndex(c => c.name === name);
    return labColorFor(idx === -1 ? 0 : idx);
  };
  const roomNames = Object.keys(labGrid);

  // Classes that appear in a given room's grid (in original config order),
  // so each sheet's colour-key legend only lists the classes that actually
  // show up on THAT sheet, not every class in the whole workbook.
  const classesUsedInRoom = (room) => {
    const names = new Set(
      config.days.flatMap(day => (labGrid[room][day] || []).filter(Boolean).map(c => c.cls))
    );
    return config.classes
      .filter(c => names.has(c.name))
      .map(c => ({ name: c.name, dept: c.department, color: colorForClassName(c.name) }));
  };

  const builtSheets = [];

  if (roomNames.length === 0) {
    // No lab sessions at all: still produce a valid, openable workbook
    // instead of an empty/corrupt file, with a clear message on it.
    const ws = wb.addWorksheet('Lab View');
    ws.getCell(1, 1).value = 'No lab sessions were found for the selected classes.';
    ws.getCell(1, 1).font = { bold: true, size: 12 };
    const xlsxBuffer = await wb.xlsx.writeBuffer();
    return opts.returnWatermark ? { buffer: xlsxBuffer, watermark: null } : xlsxBuffer;
  }

  roomNames.forEach(room => {
    const sheetName = String(room).replace(/[\\/*?:[\]]/g, '-').substring(0, 31);
    const ws = wb.addWorksheet(sheetName, {
      pageSetup: {
        orientation: 'landscape',
        paperSize: 9,
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 1,
        margins: { left: 0.25, right: 0.25, top: 0.3, bottom: 0.3, header: 0, footer: 0 },
      },
    });

    ws.getColumn(1).width = 12;
    cols.forEach((c, i) => { ws.getColumn(i + 2).width = c.type === 'break' ? 9 : 17; });

    let r = 1;

    // --- Row 1: crest + institute name / document-control box (same as class view) ---
    const subLine = instituteSubLine(config);
    ws.mergeCells(r, 1, r, 3);
    ws.getCell(r, 1).value = subLine ? `${instituteName(config)}\n${subLine}` : instituteName(config);
    ws.getCell(r, 1).font = { bold: true, size: 11, color: { argb: ACCENT_ARGB } };
    ws.getCell(r, 1).alignment = { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 5 };
    ws.mergeCells(r, 4, r, numCols);
    ws.getCell(r, 4).value = 'Issue : A\nRev. Date: \nRevision  : 00\nF/SER/25';
    ws.getCell(r, 4).font = { size: 8, color: { argb: 'FF6B6B6B' } };
    ws.getCell(r, 4).alignment = { vertical: 'middle', horizontal: 'right', wrapText: true };
    ws.getRow(r).height = 46;
    ws.addImage(crestImageId, { tl: { col: 0.08, row: r - 1 + 0.08 }, ext: { width: 38, height: 38 } });
    r++;

    // --- Row 2: title (accent fill) ---
    ws.mergeCells(r, 1, r, numCols);
    ws.getCell(r, 1).value = `LAB TIME-TABLE - ACADEMIC YEAR: ${academicYear} -(${config.semesterLabel || 'ODD Semester'})`;
    ws.getCell(r, 1).font = { bold: true, size: 12, color: { argb: 'FFFFFFFF' } };
    ws.getCell(r, 1).alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getCell(r, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ACCENT_ARGB } };
    ws.getRow(r).height = 22;
    r++;

    // --- Row 3: which room + time ---
    ws.mergeCells(r, 1, r, numCols);
    ws.getCell(r, 1).value = `LAB:- ${room}                                                                Time: ${startClock} - ${endClock}`;
    ws.getCell(r, 1).font = { bold: true, size: 10 };
    ws.getCell(r, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ACCENT_SOFT_ARGB } };
    ws.getCell(r, 1).alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    ws.getRow(r).height = 18;
    r++;

    // --- Row 4: period header row (same as class view) ---
    ws.getCell(r, 1).value = 'DAY / TIME';
    let periodCount = 0;
    cols.forEach((c, i) => {
      const cell = ws.getCell(r, i + 2);
      if (c.type === 'break') {
        cell.value = c.label.toUpperCase();
      } else {
        periodCount++;
        cell.value = `PERIOD - ${toRoman(periodCount)}\n${c.time.split('\u2013').map(to12Hour).join(' - ')}`;
      }
    });
    const headerRow = ws.getRow(r);
    headerRow.eachCell({ includeEmpty: true }, cell => {
      cell.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ACCENT_ARGB } };
      cell.border = ALL_BORDERS;
    });
    headerRow.height = 30;
    r++;

    // --- Day rows: which class/subject is in this room, coloured per class ---
    config.days.forEach((day, dayIdx) => {
      const rowIdx = r;
      ws.getCell(rowIdx, 1).value = DAY_LABELS[day] || day.toUpperCase();
      const dayCells = labGrid[room][day] || [];

      // Build one display cell per schedule column (breaks pass through
      // as their label), same shape buildRow() uses for the class sheet,
      // so consecutive identical lab blocks merge the same way.
      const rowCells = cols.map(c => {
        if (c.type === 'break') return { text: c.label, occupant: null };
        const cell = dayCells[c.index];
        if (!cell) return { text: '', occupant: null };
        const text = `${cell.code || ''}${cell.cls ? '\n' + cell.cls : ''}${cell.faculty ? '\n' + cell.faculty : ''}`;
        return { text, occupant: cell.cls };
      });

      let i = 0;
      while (i < rowCells.length) {
        let j = i;
        while (
          j + 1 < rowCells.length &&
          cols[j + 1].type === cols[i].type &&
          rowCells[j + 1].occupant === rowCells[i].occupant &&
          rowCells[i].occupant
        ) j++;
        const startCol = i + 2, endCol = j + 2;
        if (endCol > startCol) ws.mergeCells(rowIdx, startCol, rowIdx, endCol);
        ws.getCell(rowIdx, startCol).value = rowCells[i].text;
        if (rowCells[i].occupant) {
          const color = colorForClassName(rowCells[i].occupant);
          ws.getCell(rowIdx, startCol).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color.fill } };
          ws.getCell(rowIdx, startCol).font = { size: 9, bold: true, color: { argb: color.font } };
        }
        i = j + 1;
      }

      const stripeArgb = dayIdx % 2 === 0 ? 'FFFFFFFF' : 'FFF6F4EE';
      const rowObj = ws.getRow(rowIdx);
      rowObj.eachCell({ includeEmpty: true }, cell => {
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
        if (!cell.font || !cell.font.color) cell.font = { size: 9 };
        cell.border = ALL_BORDERS;
      });
      ws.getCell(rowIdx, 1).font = { size: 9, bold: true, color: { argb: ACCENT_ARGB } };
      ws.getCell(rowIdx, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: stripeArgb } };
      for (let c = 1; c <= numCols; c++) ws.getCell(rowIdx, c).border = ALL_BORDERS;
      rowObj.height = 42;
      r++;
    });

    r++; // spacer

    // --- Colour-key legend: which colour is which class ---
    ws.getCell(r, 1).value = 'Class colour key';
    ws.getCell(r, 1).font = { bold: true, size: 10, color: { argb: ACCENT_ARGB } };
    r++;
    const legendHeaderRow = r;
    ws.getCell(r, 1).value = '';
    ws.getCell(r, 2).value = 'Class';
    ws.getCell(r, 3).value = 'Department';
    ws.getRow(r).eachCell({ includeEmpty: false }, cell => {
      cell.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ACCENT_ARGB } };
      cell.alignment = { horizontal: 'left', vertical: 'middle' };
    });
    for (let c = 1; c <= 3; c++) ws.getCell(legendHeaderRow, c).border = ALL_BORDERS;
    r++;
    classesUsedInRoom(room).forEach(({ name, dept, color }) => {
      ws.getCell(r, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color.fill } };
      ws.getCell(r, 2).value = name;
      ws.getCell(r, 3).value = dept || '';
      for (let c = 1; c <= 3; c++) {
        ws.getCell(r, c).border = ALL_BORDERS;
        ws.getCell(r, c).font = { size: 9 };
        ws.getCell(r, c).alignment = { vertical: 'middle' };
      }
      ws.getRow(r).height = 16;
      r++;
    });

    r += 2;

    // --- Signature line (same as class view, for a matching look) ---
    const third = Math.max(1, Math.floor(numCols / 3));
    ws.mergeCells(r, 1, r, third);
    ws.mergeCells(r, third + 1, r, numCols - third);
    ws.mergeCells(r, numCols - third + 1, r, numCols);
    ws.getCell(r, 1).value = 'Time Table Incharge';
    ws.getCell(r, third + 1).value = 'LAB IN-CHARGE';
    ws.getCell(r, numCols - third + 1).value = 'PRINCIPAL';
    [1, third + 1, numCols - third + 1].forEach(c => {
      ws.getCell(r, c).font = { bold: true, size: 10 };
      ws.getCell(r, c).alignment = { horizontal: 'center' };
      ws.getCell(r, c).border = { top: THIN };
    });

    const { width: pxW, height: pxH } = sheetContentPx(ws, numCols, r - 1);
    builtSheets.push({ ws, pxW, pxH });
    ws.views = [{ showGridLines: false }];
  });

  const maxPxW = Math.max(...builtSheets.map(s => s.pxW));
  const maxPxH = Math.max(...builtSheets.map(s => s.pxH));

  let watermarkBuffer, wmPxW, wmPxH;
  const reusable = opts.sharedWatermark && opts.sharedWatermark.pxW >= maxPxW && opts.sharedWatermark.pxH >= maxPxH;
  if (reusable) {
    ({ buffer: watermarkBuffer, pxW: wmPxW, pxH: wmPxH } = opts.sharedWatermark);
  } else {
    const watermarkSrc = customLogo ? dimPng(customLogo, 0.08) : defaultWatermarkSrc;
    watermarkBuffer = buildWatermarkCanvas(watermarkSrc, maxPxW, maxPxH);
    wmPxW = maxPxW; wmPxH = maxPxH;
  }
  const sharedWatermarkImageId = wb.addImage({ buffer: watermarkBuffer, extension: 'png' });
  builtSheets.forEach(({ ws }) => ws.addBackgroundImage(sharedWatermarkImageId));

  const xlsxBuffer = await wb.xlsx.writeBuffer();
  if (opts.returnWatermark) {
    return { buffer: xlsxBuffer, watermark: { buffer: watermarkBuffer, pxW: wmPxW, pxH: wmPxH } };
  }
  return xlsxBuffer;
}

/* ---------------- PDF (one page per class) ---------------- */
function drawWatermark(doc, customWatermarkBuf) {
  const w = 340;
  const h = w * (472 / 423);
  const x = (doc.page.width - w) / 2;
  const y = (doc.page.height - h) / 2;
  if (customWatermarkBuf) {
    doc.save();
    doc.opacity(0.08);
    doc.image(customWatermarkBuf, x, y, { width: w });
    doc.restore();
  } else {
    doc.image(WATERMARK_PATH, x, y, { width: w });
  }
}

function toPDF(config, grids, classIds) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 30, size: 'A4', layout: 'landscape' });
    const chunks = [];
    doc.on('data', c => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const customLogo = decodeCustomLogo(config);
    const customLogoBuf = customLogo ? PNG.sync.write(customLogo) : null;
    doc.on('pageAdded', () => drawWatermark(doc, customLogoBuf));

    const headers = periodHeaders(config).map(h => h.replace('\n', ' '));
    const subLine = instituteSubLine(config);

    drawWatermark(doc, customLogoBuf); // first page

    byDepartment(selectClasses(config, classIds)).forEach((cls, idx) => {
      if (idx > 0) doc.addPage();
      const logoW = 30;
      const topY = doc.y;
      doc.image(customLogoBuf || CREST_PATH, 30, topY, { width: logoW });
      doc.fillColor(ACCENT_HEX).fontSize(11).font('Helvetica-Bold')
        .text(instituteName(config), 30 + logoW + 10, topY + (subLine ? 2 : 8), { width: 782 - logoW - 10, align: 'center' });
      if (subLine) {
        doc.fillColor('#b03a3a').fontSize(8).font('Helvetica-Bold')
          .text(subLine, 30 + logoW + 10, topY + 16, { width: 782 - logoW - 10, align: 'center' });
      }
      doc.fillColor('#000000');
      doc.y = topY + logoW + 6;
      doc.fontSize(14).font('Helvetica-Bold').text(`Timetable - ${classTitle(cls)}`, { align: 'center' });
      doc.moveDown(0.4);

      const startX = 30;
      let y = doc.y;
      const colWidths = [50, ...headers.map(() => (782 - 50) / headers.length)];
      const headerRowHeight = 30;
      const bodyRowHeight = 42;

      // Rows keep their normal height and only grow when a cell's text would
      // otherwise be cut off (narrower columns with 8+ periods per day).
      function neededHeight(cells, minHeight, bold) {
        doc.fontSize(bold ? 8.5 : 8).font(bold ? 'Helvetica-Bold' : 'Helvetica');
        return Math.max(minHeight, ...cells.map((text, i) =>
          Math.ceil(doc.heightOfString(text || '', { width: colWidths[i] - 6, align: 'center' })) + 10));
      }

      function drawRow(cells, y, rowHeight, bold) {
        let x = startX;
        cells.forEach((text, i) => {
          if (bold) { doc.save(); doc.rect(x, y, colWidths[i], rowHeight).fill(ACCENT_HEX); doc.restore(); }
          doc.rect(x, y, colWidths[i], rowHeight).stroke();
          doc.fillColor(bold ? '#ffffff' : '#000000');
          doc.fontSize(bold ? 8.5 : 8).font(bold ? 'Helvetica-Bold' : 'Helvetica')
            .text(text, x + 3, y + 4, { width: colWidths[i] - 6, height: rowHeight - 8, align: 'center' });
          doc.fillColor('#000000');
          x += colWidths[i];
        });
      }

      const headerCells = ['Day', ...headers];
      const headerHeight = neededHeight(headerCells, headerRowHeight, true);
      drawRow(headerCells, y, headerHeight, true);
      y += headerHeight;

      config.days.forEach(day => {
        const cells = [day, ...buildRow(config, grids, cls.id, day)];
        const rowHeight = neededHeight(cells, bodyRowHeight, false);
        if (y + rowHeight > 555) { doc.addPage(); y = 40; }
        drawRow(cells, y, rowHeight, false);
        y += rowHeight;
      });
    });

    doc.end();
  });
}

/* ---------------- Word (.docx) ---------------- */
const WATERMARK_BYTES = fs.readFileSync(WATERMARK_PATH);

// A fresh Header instance per section - docx.js needs its own ImageRun
// object (and thus its own media relationship) per section, so reusing
// one Header/ImageRun across sections silently drops or corrupts the
// watermark on every section after the first.
function makeWatermarkHeader(bytes) {
  return new Header({
    children: [
      new Paragraph({
        children: [
          new ImageRun({
            type: 'png',
            data: bytes || WATERMARK_BYTES,
            transformation: { width: 380, height: Math.round(380 * (472 / 423)) },
            floating: {
              horizontalPosition: { align: HorizontalPositionAlign.CENTER },
              verticalPosition: { align: VerticalPositionAlign.CENTER },
              wrap: { type: TextWrappingType.NONE },
              behindDocument: true,
              allowOverlap: true
            }
          })
        ]
      })
    ]
  });
}

const CELL_MARGIN = { top: 60, bottom: 60, left: 80, right: 80 };

// Landscape Letter usable width, in twentieths-of-a-point (DXA), after
// 0.5in margins on each side - matches the landscape Excel/PDF layout
// instead of the old default portrait page that squeezed a 10-column
// grid down to broken, wrapped-mid-word text.
const PAGE_MARGIN_DXA = 720;
const USABLE_WIDTH_DXA = 15840 - PAGE_MARGIN_DXA * 2;
const DAY_COL_DXA = 900;

function wordColumnWidths(config) {
  const cols = buildSchedule(config);
  const remaining = USABLE_WIDTH_DXA - DAY_COL_DXA;
  const totalWeight = cols.reduce((s, c) => s + (c.type === 'break' ? 9 : 17), 0);
  return cols.map(c => Math.round(remaining * (c.type === 'break' ? 9 : 17) / totalWeight));
}

async function toWord(config, grids, classIds) {
  const headers = periodHeaders(config).map(h => h.replace('\n', ' '));
  const colWidths = wordColumnWidths(config);
  const customLogo = decodeCustomLogo(config);
  const watermarkBytes = customLogo ? PNG.sync.write(dimPng(customLogo, 0.09)) : WATERMARK_BYTES;
  const ACCENT_HEX_NOHASH = 'FF2F6F62'.slice(2); // docx shading wants RRGGBB, no '#'/alpha

  const sections = byDepartment(selectClasses(config, classIds)).map(cls => {
    const headerRow = new TableRow({
      children: ['Day', ...headers].map((h, i) => new TableCell({
        width: { size: i === 0 ? DAY_COL_DXA : colWidths[i - 1], type: WidthType.DXA },
        children: [new Paragraph({ alignment: 'center', children: [new TextRun({ text: h, bold: true, size: 16, color: 'FFFFFF' })] })],
        margins: CELL_MARGIN,
        verticalAlign: VerticalAlign.CENTER,
        shading: { fill: ACCENT_HEX_NOHASH }
      }))
    });
    const bodyRows = config.days.map(day => new TableRow({
      children: [day, ...buildRow(config, grids, cls.id, day)].map((t, i) =>
        new TableCell({
          width: { size: i === 0 ? DAY_COL_DXA : colWidths[i - 1], type: WidthType.DXA },
          children: String(t || '').split('\n').map(line =>
            new Paragraph({
              alignment: 'center',
              children: [new TextRun({ text: line, size: 16, bold: i === 0 })]
            })
          ),
          margins: CELL_MARGIN,
          verticalAlign: VerticalAlign.CENTER
        })
      )
    }));

    return {
      properties: {
        page: {
          size: { orientation: PageOrientation.LANDSCAPE },
          margin: { top: PAGE_MARGIN_DXA, bottom: PAGE_MARGIN_DXA, left: PAGE_MARGIN_DXA, right: PAGE_MARGIN_DXA }
        }
      },
      headers: { default: makeWatermarkHeader(watermarkBytes) },
      children: [
        new Paragraph({
          alignment: 'center',
          children: [new TextRun({ text: instituteName(config), bold: true, size: 22, color: ACCENT_HEX_NOHASH })]
        }),
        ...(instituteSubLine(config)
          ? [new Paragraph({ alignment: 'center', children: [new TextRun({ text: instituteSubLine(config), bold: true, size: 16, color: 'B03A3A' })] })]
          : []),
        new Paragraph({ text: `Timetable - ${classTitle(cls)}`, heading: HeadingLevel.HEADING_2, alignment: 'center' }),
        new Table({
          width: { size: USABLE_WIDTH_DXA, type: WidthType.DXA },
          layout: TableLayoutType.FIXED,
          rows: [headerRow, ...bodyRows]
        }),
        new Paragraph({ text: '' })
      ]
    };
  });

  const doc = new Document({ sections });
  return Packer.toBuffer(doc);
}

/* ---------------- ZIP (one file per department, for the "download all" flow) ---------------- */

/** Streams a ZIP straight to `outStream` with one exported file per
 * department (one CSV per class for the csv format, since a CSV is
 * inherently a single table). This is what powers "Download all" and the
 * multi-department/multi-class selection in the export modal, so nobody
 * has to click through departments one at a time and download each file
 * separately.
 *
 * For Excel specifically, the (slow, pure-JS) watermark PNG is built once
 * - from whichever selected department has the most rows - and then reused
 * for every other department's workbook, instead of being rebuilt from
 * scratch per file. That reuse is the main reason a multi-department ZIP
 * is meaningfully faster than downloading each department separately used
 * to be. */
async function streamDepartmentZip(config, grids, format, classIds, outStream) {
  if (!['csv', 'excel', 'pdf', 'word'].includes(format)) {
    throw new Error('Unknown format. Use csv, excel, pdf, or word.');
  }

  // Low compression: xlsx/docx/pdf are already-compressed formats, so
  // spending CPU on a high deflate level barely shrinks them further -
  // level 1 keeps zipping fast without meaningfully larger output.
  const archive = archiver('zip', { zlib: { level: 1 } });
  archive.on('warning', () => {});
  archive.pipe(outStream);

  const groups = groupClassIdsByDepartment(config, classIds);

  if (format === 'csv') {
    selectClasses(config, classIds).forEach(cls => {
      const csv = toCSV(config, grids, cls.name);
      archive.append(csv, { name: `${safeFileName(cls.department || 'General')}/${safeFileName(cls.name)}.csv` });
    });
  } else if (format === 'excel') {
    // Build the department with the most subject rows first, so the
    // watermark canvas it produces is big enough to be reused (as-is) by
    // every smaller department that follows.
    const bySize = (dept) => Math.max(0, ...groups.get(dept).map(id => {
      const cls = config.classes.find(c => c.id === id);
      return cls ? cls.subjects.length : 0;
    }));
    const orderedDepts = [...groups.keys()].sort((a, b) => bySize(b) - bySize(a));

    let sharedWatermark = null;
    for (const dept of orderedDepts) {
      const { buffer, watermark } = await toExcel(config, grids, groups.get(dept), {
        sharedWatermark,
        returnWatermark: true,
      });
      if (!sharedWatermark) sharedWatermark = watermark;
      archive.append(Buffer.from(buffer), { name: `${safeFileName(dept)}.xlsx` });
    }
  } else if (format === 'pdf') {
    for (const dept of groups.keys()) {
      const buf = await toPDF(config, grids, groups.get(dept));
      archive.append(buf, { name: `${safeFileName(dept)}.pdf` });
    }
  } else if (format === 'word') {
    for (const dept of groups.keys()) {
      const buf = await toWord(config, grids, groups.get(dept));
      archive.append(Buffer.from(buf), { name: `${safeFileName(dept)}.docx` });
    }
  }

  await archive.finalize();
}

module.exports = { toCSV, toExcel, toLabExcel, toPDF, toWord, streamDepartmentZip };
