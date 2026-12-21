import React, { useState } from 'react';
import { login } from '../auth.js';
import PasswordInput from './PasswordInput.jsx';

export default function Login({ onSuccess, notice }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      await login(password);
      onSuccess();
    } catch (err) {
      setError(err.message || 'Incorrect password.');
      setLoading(false);
    }
  };

  return (
    <div className="login-screen">
      <form className="login-card panel" onSubmit={submit}>
        <div className="login-logo-row">
          <img
            src="/brand/dept-crest-logo.png"
            alt="GRT Institute of Engineering and Technology, Tiruttani"
            className="login-logo"
          />
          <div className="login-logo-text">
            <span className="brand-name">GRT Institute of Engineering and Technology, Tiruttani</span>
          </div>
        </div>
        <h1 className="login-title">Timetable Generator</h1>
        <p className="hint">This app is password protected. Enter the access password to continue.</p>

        {notice && <div className="notice-box" role="status">{notice}</div>}

        <div className="field span2">
          <label htmlFor="app-password">Password</label>
          <PasswordInput
            id="app-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            autoComplete="current-password"
            autoFocus
            required
          />
        </div>

        {error && <p className="error-text" role="alert">{error}</p>}

        <button className="btn primary large login-submit" type="submit" disabled={loading}>
          {loading ? 'Checking…' : 'Unlock'}
        </button>

        <div className="login-copyright">
          <span>&copy; CopyRights - Department of Computer Science <span className="nowrap">( Batch : 2024-2028 )</span></span>
        </div>
      </form>
    </div>
  );
}
