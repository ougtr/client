import { useEffect, useRef, useState } from 'react';

const CameraIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    <path d="M3 7h4l2-3h6l2 3h4v13H3z" strokeLinejoin="round" />
    <circle cx="12" cy="13" r="4" />
  </svg>
);

export const PhotoCameraButton = ({ phaseLabel, onClick, disabled }) => (
  <button type="button" className="btn btn-primary photo-camera-button" disabled={disabled}
    aria-label={`Ajouter des photos - phase ${phaseLabel}`} onClick={onClick}>
    <CameraIcon /> <span>Prendre</span>
  </button>
);

const cameraError = (error) => {
  if (['NotAllowedError', 'PermissionDeniedError'].includes(error.name)) {
    return 'Acces a la camera refuse. Autorisez la camera dans les reglages du navigateur puis reessayez.';
  }
  if (error.name === 'NotFoundError') return 'Aucune camera disponible sur cet appareil.';
  if (error.name === 'NotReadableError') return 'La camera est utilisee par une autre application. Fermez-la puis reessayez.';
  return 'Impossible de demarrer la camera. Verifiez son autorisation puis reessayez.';
};

const MissionPhotoCamera = ({ phase, onUpload, onClose }) => {
  const videoRef = useRef(null);
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const streamRef = useRef(null);
  const shotsRef = useRef([]);
  const mountedRef = useRef(false);
  const captureLock = useRef(false);
  const uploadLock = useRef(false);
  const previews = useRef(new Set());
  const [shots, setShots] = useState([]);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(true);
  const [capturing, setCapturing] = useState(false);
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState({ sent: 0, total: 0 });

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };
  const release = (items) => items.forEach((shot) => {
    URL.revokeObjectURL(shot.preview);
    previews.current.delete(shot.preview);
  });
  const updateShots = (next) => { shotsRef.current = next; setShots(next); };

  useEffect(() => {
    mountedRef.current = true;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const urls = previews.current;
    return () => {
      mountedRef.current = false;
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const video = videoRef.current;
    setReady(false);
    setError('');
    setStarting(true);
    const start = async () => {
      if (window.isSecureContext === false) {
        setError('La camera necessite une connexion HTTPS. Ouvrez la version securisee du site.');
        setStarting(false);
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Ce navigateur ne permet pas l acces a la camera. Utilisez un navigateur mobile compatible.');
        setStarting(false);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } },
        });
        if (cancelled || document.visibilityState === 'hidden') {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        video.srcObject = stream;
        await video.play();
        if (!cancelled) setStarting(false);
      } catch (err) {
        if (!cancelled) {
          stopCamera();
          setReady(false);
          setError(cameraError(err));
          setStarting(false);
        }
      }
    };
    start();
    const visibility = () => {
      if (document.visibilityState === 'hidden') {
        stopCamera();
        setReady(false);
      } else {
        setAttempt((current) => current + 1);
      }
    };
    document.addEventListener('visibilitychange', visibility);
    return () => {
      cancelled = true;
      stopCamera();
      video.srcObject = null;
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [attempt]);

  const close = () => {
    if (uploadLock.current || captureLock.current) return;
    if (shotsRef.current.length && !window.confirm('Abandonner les photos non envoyees ?')) return;
    onClose();
  };

  const capture = async () => {
    if (!ready || captureLock.current || uploadLock.current || shotsRef.current.length >= 10) return;
    captureLock.current = true;
    setCapturing(true);
    setError('');
    try {
      const video = videoRef.current;
      if (!video.videoWidth || !video.videoHeight) throw new Error('Camera pas encore prete');
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 2560 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Capture indisponible');
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve, reject) => canvas.toBlob(
        (result) => result ? resolve(result) : reject(new Error('Capture impossible')), 'image/jpeg', 0.92
      ));
      if (!mountedRef.current) return;
      const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      const file = new File([blob], `prise-${phase.value}-${id}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
      const preview = URL.createObjectURL(file);
      previews.current.add(preview);
      updateShots([...shotsRef.current, { id, file, preview }]);
    } catch (err) {
      if (mountedRef.current) setError('La photo n a pas pu etre prise. Reessayez.');
    } finally {
      captureLock.current = false;
      if (mountedRef.current) setCapturing(false);
    }
  };

  const send = async () => {
    if (uploadLock.current || captureLock.current || !shotsRef.current.length) return;
    const selection = shotsRef.current;
    uploadLock.current = true;
    setSending(true);
    setError('');
    setProgress({ sent: 0, total: selection.length });
    try {
      await onUpload(selection.map((shot) => shot.file), phase.value, (sent, total) => {
        if (mountedRef.current) setProgress({ sent, total });
      });
      if (mountedRef.current) { release(selection); updateShots([]); }
    } catch (err) {
      if (mountedRef.current) {
        const sent = err.uploadedCount || 0;
        release(selection.slice(0, sent));
        updateShots(selection.slice(sent));
        setError(`${sent ? `${sent}/${selection.length} photos envoyees. ` : ''}${err.message || 'Envoi impossible. Reessayez avec les photos restantes.'}`);
      }
    } finally {
      uploadLock.current = false;
      if (mountedRef.current) setSending(false);
    }
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') { event.preventDefault(); close(); }
    if (event.key !== 'Tab') return;
    const buttons = [...dialogRef.current.querySelectorAll('button:not(:disabled)')];
    if (!buttons.length) { event.preventDefault(); return; }
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };

  return (
    <div className="mission-camera" ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="mission-camera-title" onKeyDown={handleKeyDown}>
      <div className="mission-camera-panel">
        <div className="mission-camera-header">
          <div><h2 id="mission-camera-title">Photos : {phase.label}</h2><p aria-live="polite">{shots.length}/10 photos dans ce lot</p></div>
          <button ref={closeRef} type="button" className="btn btn-secondary" onClick={close} disabled={sending || capturing}>Fermer</button>
        </div>
        <div className="mission-camera-view">
          <video ref={videoRef} autoPlay muted playsInline aria-label="Apercu de la camera"
            onLoadedMetadata={() => setReady(Boolean(streamRef.current && videoRef.current.videoWidth && videoRef.current.videoHeight))} />
        </div>
        {starting && <p role="status">Demarrage de la camera… Autorisez son acces si le navigateur le demande.</p>}
        {error && <div className="mission-camera-error" role="alert">{error}</div>}
        {!starting && !ready && <button type="button" className="btn btn-secondary" disabled={sending} onClick={() => setAttempt((current) => current + 1)}>Reessayer la camera</button>}
        {shots.length > 0 && <div className="mission-camera-shots" aria-label="Aperçus du lot">
          {shots.map((shot, index) => (
            <div className="mission-camera-shot" key={shot.id}>
              <img src={shot.preview} alt={`Prise ${index + 1}`} />
              <button type="button" aria-label={`Retirer la photo ${index + 1}`} disabled={sending || capturing}
                onClick={() => { release([shot]); updateShots(shotsRef.current.filter((item) => item.id !== shot.id)); }}>×</button>
            </div>
          ))}
        </div>}
        {shots.length === 10 && <p role="status">Lot complet. Envoyez ces photos pour commencer un nouveau lot.</p>}
        <div className="mission-camera-actions">
          <button type="button" className="btn btn-secondary" disabled={!ready || starting || capturing || sending || shots.length >= 10} onClick={capture}>
            <CameraIcon /> {capturing ? 'Capture…' : 'Prendre une photo'}
          </button>
          <button type="button" className="btn btn-primary" disabled={!shots.length || capturing || sending} onClick={send}>
            {sending ? `Envoi ${progress.sent}/${progress.total}…` : `Envoyer (${shots.length})`}
          </button>
        </div>
      </div>
    </div>
  );
};

export default MissionPhotoCamera;
