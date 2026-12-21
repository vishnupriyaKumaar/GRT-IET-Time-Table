const express = require('express');
const router = express.Router();
const { generate, buildSchedule, buildFacultyGrid, buildLabGrid } = require('../utils/generator');
const { toCSV, toExcel, toLabExcel, toPDF, toWord, streamDepartmentZip } = require('../utils/exporters');
const Timetable = require('../models/Timetable');

// Sends a finished file to the browser in small chunks instead of one big
// res.send(). On Vercel a normal response is capped at 4.5 MB (a Word file
// with many classes and a logo can pass that), while STREAMED responses have
// no such cap - so every file download goes through here.
async function sendFile(res, buf, contentType, filename) {
  const data = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  const CHUNK = 64 * 1024;
  for (let i = 0; i < data.length; i += CHUNK) {
    if (!res.write(data.subarray(i, i + CHUNK))) {
      await new Promise((resolve) => res.once('drain', resolve));
    }
  }
  res.end();
}

// POST /api/timetable/generate  { config } -> { result, schedule, facultyGrid }
router.post('/generate', (req, res) => {
  try {
    const config = req.body.config;
    if (!config) return res.status(400).json({ error: 'Missing config' });
    const result = generate(config);
    const schedule = buildSchedule(config);
    const facultyGrid = buildFacultyGrid(config, result.grids);
    const labGrid = buildLabGrid(config, result.grids);
    res.json({ result, schedule, facultyGrid, labGrid });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Generation failed', detail: err.message });
  }
});

// POST /api/timetable/save { name, config, result } -> { id }
router.post('/save', async (req, res) => {
  try {
    const { name, config } = req.body;
    if (!config) return res.status(400).json({ error: 'Missing config' });
    const doc = await Timetable.create({ name, config });
    res.json({ id: doc._id, sizeBytes: doc.sizeBytes, logoDropped: doc.logoDropped });
  } catch (err) {
    console.error('save failed:', err.message);
    res.status(err.status || 500).json({ error: err.status ? err.message : `Could not save: ${err.message}` });
  }
});

// GET /api/timetable  -> list of saved timetables (id, name, createdAt)
router.get('/', async (req, res) => {
  try {
    const docs = await Timetable.find();
    res.json(docs);
  } catch (err) {
    console.error('list failed:', err.message);
    res.status(500).json({ error: `Could not load saved timetables: ${err.message}` });
  }
});

// GET /api/timetable/:id -> full saved timetable
router.get('/:id', async (req, res) => {
  try {
    const doc = await Timetable.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Not found' });
    res.json(doc);
  } catch (err) {
    console.error('load failed:', err.message);
    res.status(500).json({ error: `Could not load that timetable: ${err.message}` });
  }
});
// DELETE /api/timetable/:id
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await Timetable.deleteById(req.params.id);

    if (!deleted) {
      return res.status(404).json({ error: 'Saved timetable not found' });
    }

    res.json({
      success: true,
      message: 'Timetable deleted successfully'
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: 'Could not delete timetable',
      detail: err.message
    });
  }
});
// POST /api/timetable/export/:format  { config, result, className?, classIds? } -> file download
// format: csv | excel | pdf | word
// classIds (optional): only include these classes - omit/empty for every class, same as before.
router.post('/export/:format', async (req, res) => {
  try {
    const { format } = req.params;
    const { config, result, className, classIds } = req.body;
    if (!config || !result) return res.status(400).json({ error: 'Missing config/result' });
    const grids = result.grids;

    if (format === 'csv') {
      const csv = toCSV(config, grids, className);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="timetable-${(className || 'class').replace(/\s+/g, '_')}.csv"`);
      return res.send(csv);
    }
    if (format === 'excel') {
      const buf = await toExcel(config, grids, classIds);
      return sendFile(res, buf, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'timetable.xlsx');
    }
    if (format === 'lab-excel') {
      const buf = await toLabExcel(config, grids, classIds);
      return sendFile(res, buf, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'timetable-lab-view.xlsx');
    }
    if (format === 'pdf') {
      const buf = await toPDF(config, grids, classIds);
      return sendFile(res, buf, 'application/pdf', 'timetable.pdf');
    }
    if (format === 'word') {
      const buf = await toWord(config, grids, classIds);
      return sendFile(res, buf, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'timetable.docx');
    }
    res.status(400).json({ error: 'Unknown format. Use csv, excel, lab-excel, pdf, or word.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Export failed', detail: err.message });
  }
});

// POST /api/timetable/export-zip/:format  { config, result, classIds? } -> ZIP download
// One file per department (one CSV per class for the csv format) instead
// of a single combined file - the "Download all" / multi-select flow.
// classIds omitted/empty means every department/class currently in config.
router.post('/export-zip/:format', async (req, res) => {
  const { format } = req.params;
  try {
    const { config, result, classIds } = req.body;
    if (!config || !result) return res.status(400).json({ error: 'Missing config/result' });
    if (!['csv', 'excel', 'pdf', 'word'].includes(format)) {
      return res.status(400).json({ error: 'Unknown format. Use csv, excel, pdf, or word.' });
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="timetables-${format}.zip"`);
    await streamDepartmentZip(config, result.grids, format, classIds, res);
  } catch (err) {
    console.error(err);
    // The zip may already be streaming by the time something fails, so a
    // JSON error body can't always be sent - just end the response in
    // that case rather than crashing on "headers already sent".
    if (!res.headersSent) {
      res.status(500).json({ error: 'ZIP export failed', detail: err.message });
    } else {
      res.end();
    }
  }
});

module.exports = router;
