import { useEffect, useState } from 'react';
import { musicLibraryApi } from '../api/music-library-api';

type Listing = {
  folders: { name: string; path: string }[];
  parent: string | null;
};

type Props = {
  current: string | null;
  disabled: boolean;
  onSave: (folder: string) => Promise<boolean | undefined>;
};

export function MusicFolderPicker({ current, disabled, onSave }: Props) {
  const [open, setOpen] = useState(false);
  const [folder, setFolder] = useState('');
  const [listing, setListing] = useState<Listing>();
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setListing(undefined);
    setError('');
    void musicLibraryApi.browse(folder, controller.signal).then(async response => {
      if (!response.ok) throw new Error();
      const data: Listing = await response.json();
      if (!controller.signal.aborted) setListing(data);
    }).catch(() => {
      if (!controller.signal.aborted) setError('Folder unavailable. Reconnect the drive or return to Drives.');
    });
    return () => controller.abort();
  }, [open, folder, refresh]);

  async function selectFolder() {
    if (current && current !== folder && !window.confirm('Changing folders clears the current track index. Scan the new folder to rebuild it. Continue?')) return;
    if (current === folder || await onSave(folder)) setOpen(false);
  }

  if (!open) return <button disabled={disabled} onClick={() => { setFolder(''); setOpen(true); }}>
    {current ? 'Change folder' : 'Choose folder'}
  </button>;

  return <section className="music-folder-picker" aria-label="Choose a music folder">
    <div className="form-actions">
      {folder && <button className="secondary-button" onClick={() => setFolder(listing?.parent ?? '')}>
        {listing?.parent ? 'Up one folder' : 'Drives'}
      </button>}
      <button className="secondary-button" onClick={() => setRefresh(value => value + 1)}>Refresh</button>
      <button className="secondary-button" onClick={() => setOpen(false)}>Cancel</button>
    </div>
    <p className="hint">{folder || 'Choose a local folder or an attached drive.'}</p>
    {error ? <p role="alert">{error}</p> : !listing ? <p role="status">Loading folders...</p> :
      <ul>{listing.folders.map(item => <li key={item.path}>
        <button className="music-folder-row" onClick={() => setFolder(item.path)}>{item.name}<span aria-hidden="true">&gt;</span></button>
      </li>)}</ul>}
    {listing && !listing.folders.length && <p className="hint">No subfolders here.</p>}
    {folder && <button disabled={!listing || disabled} onClick={() => void selectFolder()}>Use this folder</button>}
  </section>;
}
