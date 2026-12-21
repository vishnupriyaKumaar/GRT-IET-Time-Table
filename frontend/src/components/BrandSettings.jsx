import React, { useRef, useState } from 'react';

const MAX_LOGO_BYTES = 2 * 1024 * 1024; // 2MB - plenty for a crisp logo, keeps saved configs light
// Logos wider than this are shrunk in the browser before being stored. The
// logo travels with every generate / export / save request, and a hosted
// (Vercel) API only accepts requests up to ~4.5 MB - a resized logo keeps
// every download and save comfortably under that, and a saved timetable
// must stay under 100 KB in total.
const MAX_LOGO_WIDTH = 320; // small + crisp enough for headers and exports; keeps saves far below 100 KB

function shrinkPngDataUrl(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.width <= MAX_LOGO_WIDTH) return resolve(dataUrl);
      const scale = MAX_LOGO_WIDTH / img.width;
      const canvas = document.createElement('canvas');
      canvas.width = MAX_LOGO_WIDTH;
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      try { resolve(canvas.toDataURL('image/png')); } catch { resolve(dataUrl); }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Lets the college replace the crest logo used across the website header,
 * login screen, and every exported Excel/PDF/Word file - without touching
 * any code - and choose whether the "(An Autonomous Institution)" line
 * appears under the institute name. Stored on config.brand, so it's saved
 * and reloaded with the rest of the setup.
 */
export default function BrandSettings({ config, setConfig }) {
  const fileRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  const [warn, setWarn] = useState('');
  const brand = config.brand || { logoDataUrl: null, showAutonomousLine: false };

  const update = patch => setConfig(c => ({ ...c, brand: { ...(c.brand || {}), ...patch } }));

  const handleFile = (file) => {
    setWarn('');
    if (!file) return;
    if (file.type !== 'image/png') {
      setWarn('Please upload a PNG image (ideally a transparent-background logo).');
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setWarn('That image is a bit large - please use a logo under 2MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => update({ logoDataUrl: await shrinkPngDataUrl(reader.result) });
    reader.readAsDataURL(file);
  };

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>🖼️ Branding</h2>
      </div>
      <div className="panel-body">
        <p className="hint" style={{ marginTop: -4, marginBottom: 14 }}>
          Replace the logo shown on this website and inside every downloaded Excel, PDF, and Word file.
        </p>
        <div className="brand-settings-row">
          <div
            className={'logo-dropzone' + (dragOver ? ' drag' : '')}
            onClick={() => fileRef.current && fileRef.current.click()}
            onDragOver={e => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={e => { e.preventDefault(); setDragOver(false); handleFile(e.dataTransfer.files && e.dataTransfer.files[0]); }}
            title="Click or drop a PNG logo here"
          >
            {brand.logoDataUrl
              ? <img src={brand.logoDataUrl} alt="Custom logo" className="logo-preview" />
              : <img src="/brand/dept-crest-logo.png" alt="Default GRT crest" className="logo-preview default" />}
            <div className="logo-dropzone-label">
              {brand.logoDataUrl ? 'Click to replace' : 'Click or drop a PNG logo'}
            </div>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png"
            style={{ display: 'none' }}
            onChange={e => handleFile(e.target.files && e.target.files[0])}
          />

          <div className="brand-settings-controls">
            <div className="checkline">
              <input
                type="checkbox"
                id="showAutonomousLine"
                checked={!!brand.showAutonomousLine}
                onChange={e => update({ showAutonomousLine: e.target.checked })}
              />
              <label htmlFor="showAutonomousLine">Show the "(An Autonomous Institution)" line under the institute name</label>
            </div>
            {brand.logoDataUrl && (
              <button type="button" className="btn small" onClick={() => update({ logoDataUrl: null })}>
                Remove custom logo (use default GRT crest)
              </button>
            )}
            {warn && <div className="warn-inline">{warn}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
