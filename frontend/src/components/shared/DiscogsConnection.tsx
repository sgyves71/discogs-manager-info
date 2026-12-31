import { useState } from 'react';
import { ModalDialog } from './ModalDialog';

type Props = {
  onBrowse: () => void;
  onConnected: () => void;
  connected: boolean;
};

export function DiscogsConnection({ onBrowse, onConnected, connected }: Props) {
  const [editing, setEditing] = useState(connected);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  return <ModalDialog label="Discogs connection" onClose={onBrowse}>
    <h2>{connected ? 'Change Discogs token' : 'Connect Discogs'}</h2>
    {!editing ? <>
      <p>Connect to search releases, check prices and sync your collection. You can still browse your saved catalog.</p>
      <div className="form-actions">
        <button onClick={() => setEditing(true)}>Connect Discogs</button>
        <button className="secondary-button" onClick={onBrowse}>Browse saved catalog</button>
      </div>
    </> : <form onSubmit={async event => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      setSaving(true);
      setError('');
      try {
        const response = await fetch('/api/discogs/settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ setupCode: values.get('setupCode'), token: values.get('token') }),
        });
        if (!response.ok) throw new Error((await response.json()).error);
        onConnected();
      } catch (error) {
        setError(error instanceof Error ? error.message : 'Connection failed.');
      } finally {
        setSaving(false);
      }
    }}>
      <p>Read .discogs-setup-code in the catalog database folder on the computer running DiscKeeper. Enter that code and your personal Discogs token.</p>
      <label>Setup code<input name="setupCode" type="password" autoComplete="off" required /></label>
      <label>Discogs token<input name="token" type="password" autoComplete="off" required /></label>
      {error && <p role="alert">{error}</p>}
      <div className="form-actions">
        <button disabled={saving}>{saving ? 'Checking...' : 'Test and save'}</button>
        <button type="button" className="secondary-button" onClick={onBrowse} disabled={saving}>Cancel</button>
      </div>
    </form>}
  </ModalDialog>;
}
