const PhotoPdfButton = ({ count, busy, disabled, all = false, phaseLabel, onClick, format = 'PDF' }) => (
  <button
    type="button"
    className={`btn photo-pdf-button ${all && format === 'PDF' ? 'btn-primary' : 'btn-secondary'}`}
    disabled={disabled || count === 0}
    onClick={onClick}
    aria-busy={busy}
    aria-label={all ? `Telecharger toutes les photos en ${format}` : `Telecharger les photos de la phase ${phaseLabel} en ${format}`}
    title={count === 0 ? 'Aucune photo a telecharger' : `${count} photo(s) dans un seul ${format}`}
  >
    {busy ? (
      <span className="photo-pdf-spinner" aria-hidden="true" />
    ) : (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4" />
      </svg>
    )}
    <span>{busy ? 'Génération…' : all ? `Toutes les photos en ${format}` : `Photos en ${format}`}</span>
    <span className="photo-pdf-count" aria-hidden="true">{count}</span>
  </button>
);

export default PhotoPdfButton;
