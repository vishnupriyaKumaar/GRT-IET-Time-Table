import React, { useEffect, useState } from 'react';
import { listTimetables, getTimetableById, deleteTimetable } from '../api.js';

export default function SavedDashboard({ open, onClose, onLoad, justSavedId }) {
  const [items, setItems] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState('');
  const [idInput, setIdInput] = useState('');
  const [idBusy, setIdBusy] = useState(false);
  const [idError, setIdError] = useState('');
  const [openBusyId, setOpenBusyId] = useState(null);
  const [deleteBusyId, setDeleteBusyId] = useState(null);
  const [copiedId, setCopiedId] = useState('');

  useEffect(() => {
    if (!open) return;
    refresh();
    setIdInput('');
    setIdError('');
  }, [open]);

  const refresh = async () => {
    setLoadingList(true);
    setListError('');
    try {
      const docs = await listTimetables();
      setItems(docs);
    } catch (e) {
      setListError(e.message || 'Could not load saved timetables. Check the Firebase settings on the server.');
    } finally {
      setLoadingList(false);
    }
  };

  if (!open) return null;

  const copyId = async (id) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1500);
    } catch (e) { /* clipboard not available - ignore */ }
  };

  const loadRow = async (id) => {
    setOpenBusyId(id);
    try {
      const doc = await getTimetableById(id);
      onLoad(doc);
    } catch (e) {
      setListError('Could not load that saved timetable.');
    } finally {
      setOpenBusyId(null);
    }
  };

  const loadById = async () => {
    const id = idInput.trim();
    if (!id) return;
    setIdBusy(true);
    setIdError('');
    try {
      const doc = await getTimetableById(id);
      onLoad(doc);
    } catch (e) {
      setIdError(e.message || 'Could not find a saved timetable with that ID.');
    } finally {
      setIdBusy(false);
    }
  };
  // Delete asks for confirmation first (this can't be undone), and only
  // disables THIS row's own two buttons while it runs - opening a
  // different saved timetable at the same time is still allowed.
  const deleteRow = async (id, name) => {
    const confirmed = window.confirm(`Delete "${name || 'Untitled timetable'}"? This can't be undone.`);
    if (!confirmed) return;

    setDeleteBusyId(id);
    try {
      await deleteTimetable(id);
      setItems(prev => prev.filter(item => item._id !== id));
    } catch (e) {
      setListError(e.message || 'Could not delete the saved timetable.');
    } finally {
      setDeleteBusyId(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal dashboard-modal" onClick={e => e.stopPropagation()}>
        <h3>Saved timetables dashboard</h3>
        <p className="hint">Every timetable you save shows up here. Click "Open" to bring it back into the editor, or paste an ID below if someone shared one with you.</p>

        <div className="load-by-id-row">
          <div className="field" style={{ flex: 1, marginBottom: 0 }}>
            <label>Have a timetable ID?</label>
            <input
              placeholder="Paste the saved ID here (e.g. 6a8a7576…)"
              value={idInput}
              onChange={e => setIdInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') loadById(); }}
            />
          </div>
          <button className="btn" onClick={loadById} disabled={idBusy || !idInput.trim()}>
            {idBusy ? 'Opening…' : 'Open by ID'}
          </button>
        </div>
        {idError && <div className="warning-box" style={{ marginTop: 10 }}>{idError}</div>}

        <div className="saved-list-head">
          <span>All saved timetables</span>
          <button className="btn ghost small" onClick={refresh} disabled={loadingList}>
            {loadingList ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>

        {listError && <div className="warning-box">{listError}</div>}
        {!listError && loadingList && <div className="hint" style={{ padding: '10px 0' }}>Loading…</div>}
        {!listError && !loadingList && items.length === 0 && (
          <div className="empty">Nothing saved yet. Generate a timetable, then click "Save to database".</div>
        )}

        <div className="saved-list">
          {items.map(doc => (
            <div className={'saved-item' + (doc._id === justSavedId ? ' just-saved' : '')} key={doc._id}>
              <div className="saved-item-main">
                <div className="saved-item-name">{doc.name || 'Untitled timetable'}{doc._id === justSavedId ? <span className="new-badge">Just saved</span> : null}</div>
                <div className="saved-item-meta">
                  <span>{doc.createdAt ? new Date(doc.createdAt).toLocaleString() : ''}</span>
                  <button type="button" className="id-copy" onClick={() => copyId(doc._id)} title="Copy ID">
                    ID: {doc._id} {copiedId === doc._id ? '✓ copied' : '⧉'}
                  </button>
                </div>
              </div>
              <div className="saved-item-actions">
                <button
                  type="button"
                  className="btn small"
                  onClick={() => loadRow(doc._id)}
                  disabled={openBusyId === doc._id || deleteBusyId === doc._id}
                >
                  {openBusyId === doc._id ? 'Opening…' : 'Open'}
                </button>
                <button
                  type="button"
                  className="btn small danger"
                  onClick={() => deleteRow(doc._id, doc.name)}
                  disabled={openBusyId === doc._id || deleteBusyId === doc._id}
                  title="Delete this saved timetable"
                >
                  {deleteBusyId === doc._id ? 'Deleting…' : '🗑 Delete'}
                </button>
              </div>
            </div>
          ))}
        </div>

        <div style={{ marginTop: 18, textAlign: 'right' }}>
          <button className="btn ghost" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
