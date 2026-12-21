import React, { useEffect, useState } from 'react';
import { changePassword } from '../auth.js';
import PasswordInput from './PasswordInput.jsx';

const MIN_LENGTH = 8;

export default function ChangePasswordModal({ open, onClose }) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  // start with a clean form every time the window is opened
  useEffect(() => {
    if (open) {
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setError('');
      setBusy(false);
      setDone(false);
    }
  }, [open]);

  // Esc closes the window
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setError('');

    if (!oldPassword) return setError('Enter your current password.');
    if (newPassword.length < MIN_LENGTH) return setError(`The new password must be at least ${MIN_LENGTH} characters long.`);
    if (newPassword === oldPassword) return setError('The new password must be different from the current one.');
    if (newPassword !== confirmPassword) return setError('The new password and the confirmation do not match.');

    setBusy(true);
    try {
      await changePassword(oldPassword, newPassword);
      setDone(true);
    } catch (err) {
      // a "session expired" error swaps the whole screen to the login page, so
      // this only needs to show the other kinds of failure (wrong old password etc.)
      setError(err.message || 'Could not change the password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => { if (!busy) onClose(); }}>
      <div
        className="modal change-pw-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-pw-title"
        onClick={e => e.stopPropagation()}
      >
        <div className="export-modal-head">
          <div className="export-modal-icon" aria-hidden="true">🔑</div>
          <div>
            <h3 id="change-pw-title">Change password</h3>
            <p className="hint">Enter your current password, then choose a new one.</p>
          </div>
        </div>

        {done ? (
          <>
            <div className="success-box" role="status">
              Password changed. Use the new password the next time you log in
              (other devices will be asked to log in again).
            </div>
            <div className="modal-actions">
              <button type="button" className="btn primary" onClick={onClose}>Done</button>
            </div>
          </>
        ) : (
          <form onSubmit={submit}>
            <div className="field" style={{ marginBottom: 14 }}>
              <label htmlFor="cp-old">Current password</label>
              <PasswordInput
                id="cp-old"
                value={oldPassword}
                onChange={e => setOldPassword(e.target.value)}
                placeholder="Current password"
                autoComplete="current-password"
                autoFocus
                required
                disabled={busy}
              />
            </div>
            <div className="field" style={{ marginBottom: 14 }}>
              <label htmlFor="cp-new">New password</label>
              <PasswordInput
                id="cp-new"
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                placeholder={`At least ${MIN_LENGTH} characters`}
                autoComplete="new-password"
                required
                disabled={busy}
              />
            </div>
            <div className="field" style={{ marginBottom: 6 }}>
              <label htmlFor="cp-confirm">Confirm new password</label>
              <PasswordInput
                id="cp-confirm"
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                placeholder="Type the new password again"
                autoComplete="new-password"
                required
                disabled={busy}
              />
            </div>

            {error && <div className="warning-box" role="alert" style={{ marginTop: 12, marginBottom: 0 }}>{error}</div>}

            <div className="modal-actions">
              <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Cancel</button>
              <button type="submit" className="btn primary" disabled={busy}>
                {busy ? 'Saving…' : 'Change password'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
