import { useEffect, useMemo, useRef, useState } from 'react';
import { ASSET_URL } from '../api/http';
import { PHOTO_LABELS } from '../constants';

const PhotoGallery = ({ photos = [], canDelete = false, onDelete, canEditLabel = false, onUpdateLabel, labels = PHOTO_LABELS }) => {
  const [previewPhotoId, setPreviewPhotoId] = useState(null);
  const previewPhoto = photos.find((photo) => photo.id === previewPhotoId);
  const previewOpen = Boolean(previewPhoto);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editedLabel, setEditedLabel] = useState('');
  const [savingLabel, setSavingLabel] = useState(false);
  const [labelError, setLabelError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const closeRef = useRef(null);
  const openerRef = useRef(null);
  const editRef = useRef(null);
  const selectRef = useRef(null);
  const restoreEditFocus = useRef(false);
  const busy = deleting || savingLabel;

  const sortedPhotos = useMemo(
    () => [...photos].sort((a, b) => new Date(b.uploadedAt || 0) - new Date(a.uploadedAt || 0)),
    [photos]
  );

  useEffect(() => {
    if (!previewOpen) return;
    const opener = openerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (opener?.isConnected) opener.focus();
    };
  }, [previewOpen]);

  useEffect(() => {
    if (editing && !busy) selectRef.current?.focus();
    else if (!busy && restoreEditFocus.current) {
      restoreEditFocus.current = false;
      editRef.current?.focus();
    }
  }, [editing, busy]);

  const openPreview = (event, photo) => {
    openerRef.current = event.currentTarget;
    setEditing(false);
    setLabelError('');
    setDeleteError('');
    setPreviewPhotoId(photo.id);
  };

  const closePreview = () => {
    if (!busy) setPreviewPhotoId(null);
  };
  const stopEditing = () => {
    restoreEditFocus.current = true;
    setEditing(false);
  };

  const handleDelete = async () => {
    if (!onDelete || busy || !window.confirm('Supprimer cette photo ?')) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await onDelete(previewPhoto);
    } catch (err) {
      setDeleteError(err.message || 'Suppression impossible');
    } finally {
      setDeleting(false);
    }
  };

  const handleSaveLabel = async (event) => {
    event.preventDefault();
    if (!onUpdateLabel || busy) return;
    setSavingLabel(true);
    setLabelError('');
    try {
      await onUpdateLabel(previewPhoto, editedLabel);
      stopEditing();
    } catch (err) {
      setLabelError(err.message || 'Modification impossible');
    } finally {
      setSavingLabel(false);
    }
  };

  const handlePreviewKeys = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closePreview();
    }
    if (event.key === 'Tab') {
      const controls = event.currentTarget.querySelectorAll('button:not(:disabled), select:not(:disabled)');
      if (!controls.length) {
        event.preventDefault();
        return;
      }
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  if (!sortedPhotos.length) return null;

  return (
    <>
      <div className="photo-grid thumbnails">
        {sortedPhotos.map((photo, index) => (
          <figure key={photo.id} className="photo-card">
            <button type="button" className="photo-thumb" aria-label={`Ouvrir la photo ${index + 1}${photo.label ? ` : ${photo.label}` : ''}`}
              onClick={(event) => openPreview(event, photo)}>
              <img src={`${ASSET_URL}${photo.url}`} alt="" loading="lazy" />
            </button>
            <figcaption className="photo-meta-main">{photo.label || 'Sans libellé'}</figcaption>
          </figure>
        ))}
      </div>
      {previewPhoto && (
        <div className="photo-modal photo-preview" role="dialog" aria-modal="true" aria-labelledby="photo-preview-title"
          onClick={closePreview} onKeyDown={handlePreviewKeys}>
          <div className="photo-modal-content" onClick={(event) => event.stopPropagation()}>
            <button ref={closeRef} type="button" className="photo-modal-close" onClick={closePreview} disabled={busy}>
              Fermer
            </button>
            <img src={`${ASSET_URL}${previewPhoto.url}`} alt={`Mission ${previewPhoto.missionId || previewPhoto.id}`} />
            <div className="photo-modal-meta">
              <h3 id="photo-preview-title">{previewPhoto.label || 'Sans libellé'}</h3>
              {previewPhoto.uploadedAt && <p>Ajoutée le {new Date(previewPhoto.uploadedAt).toLocaleString()}</p>}
            </div>
            {canEditLabel && onUpdateLabel && (
              <button ref={editRef} className="btn btn-outline photo-preview-edit" type="button" disabled={busy}
                aria-expanded={editing}
                onClick={() => { setEditing(!editing); setEditedLabel(previewPhoto.label || ''); setLabelError(''); }}>
                Modifier le libellé
              </button>
            )}
            {editing && (
              <form className="photo-label-editor" onSubmit={handleSaveLabel}>
                <label className="form-field">
                  <span>Libellé</span>
                  <select ref={selectRef} value={editedLabel}
                    onChange={(event) => setEditedLabel(event.target.value)} disabled={busy}>
                    <option value="">Sans libellé</option>
                    {previewPhoto.label && !labels.includes(previewPhoto.label) && <option value={previewPhoto.label}>{previewPhoto.label}</option>}
                    {labels.map((label) => <option key={label} value={label}>{label}</option>)}
                  </select>
                </label>
                {labelError && <p role="alert" className="text-danger">{labelError}</p>}
                <div className="photo-label-actions">
                  <button className="btn btn-primary" type="submit" disabled={busy}>
                    {savingLabel ? 'Enregistrement...' : 'Enregistrer'}
                  </button>
                  <button className="btn btn-outline" type="button" disabled={busy} onClick={stopEditing}>Annuler</button>
                </div>
              </form>
            )}
            {!editing && canDelete && onDelete && (
              <button type="button" className="btn btn-link text-danger photo-preview-delete" onClick={handleDelete} disabled={busy}>
                {deleting ? 'Suppression...' : 'Supprimer'}
              </button>
            )}
            {deleteError && <p role="alert" className="text-danger">{deleteError}</p>}
          </div>
        </div>
      )}
    </>
  );
};

export default PhotoGallery;
