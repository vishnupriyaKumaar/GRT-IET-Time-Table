// "User Guidelines" support: lets a logged-in user download the complete
// project ZIP (source code, without secrets) that is stored inside the app at
//   backend/assets/downloads/GRT-TimeTable-FIXED.zip
// It is served through the API (not as a public static file) so only people
// who know the app password can get the source code.
const path = require('path');
const fs = require('fs');
const express = require('express');

const router = express.Router();

const ZIP_NAME = 'GRT-TimeTable-FIXED.zip';
const ZIP_PATH = path.join(__dirname, '..', 'assets', 'downloads', ZIP_NAME);

router.get('/download', (req, res) => {
  if (!fs.existsSync(ZIP_PATH)) {
    return res.status(404).json({
      error: 'The project ZIP is not stored in this copy of the app. ' +
        'Put GRT-TimeTable-FIXED.zip into backend/assets/downloads/ and redeploy.',
    });
  }
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${ZIP_NAME}"`);
  res.setHeader('Content-Length', fs.statSync(ZIP_PATH).size);
  fs.createReadStream(ZIP_PATH).pipe(res);
});

module.exports = router;
