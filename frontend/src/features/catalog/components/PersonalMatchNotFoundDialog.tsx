import { ModalDialog } from '../../../components/shared/ModalDialog';

export function PersonalMatchNotFoundDialog({ title, status, onManualMatch, onFindYouTubeMatches, onSearchYouTube, onClose }: {
  title: string;
  status: string;
  onManualMatch: () => void;
  onFindYouTubeMatches: () => void;
  onSearchYouTube: () => void;
  onClose: () => void;
}) {
  return <ModalDialog label="Personal music match not found" onClose={onClose}>
    <div className="artist-summary-dialog-header"><h2>Local track unavailable</h2></div>
    <p>{status}</p>
    <p>Search YouTube for <strong>{title}</strong> or choose a local album folder manually.</p>
    <div className="form-actions">
      <button type="button" onClick={onManualMatch}>Make Manual Match</button>
      <button type="button" onClick={onFindYouTubeMatches}>Find YouTube Matches</button>
      <button type="button" onClick={onSearchYouTube}>Search YouTube</button>
      <button type="button" className="secondary-button" onClick={onClose}>Close</button>
    </div>
  </ModalDialog>;
}
