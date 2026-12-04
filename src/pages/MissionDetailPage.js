import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import { useAuth } from '../context/AuthContext';
import {
  getMission,
  updateMissionStatus,
  updateMissionReglement,
  uploadMissionPhotos,
  updateMissionPhotoLabel,
  deleteMissionPhoto,
  uploadMissionDocuments,
  deleteMissionDocument,
  downloadMissionPdfBlob,
  downloadMissionPhotosZipBlob,
} from '../api/missions';
import PhotoGallery from '../components/PhotoGallery';
import MissionPhotoCamera, { PhotoCameraButton } from '../components/MissionPhotoCamera';
import { isMobileDevice } from '../utils/isMobileDevice';
import PhotoPdfButton from '../components/PhotoPdfButton';
import DocumentList from '../components/DocumentList';
import StatusBadge from '../components/StatusBadge';
import { MISSION_STATUSES, PHOTO_LABELS, DAMAGE_TYPE_OPTIONS } from '../constants';
import ToastStack from '../components/ToastStack';
import SkeletonBlock from '../components/SkeletonBlock';

const formatStatusLabel = (status) => status.replace(/_/g, ' ');

const saveDownloadedFile = (blob, filename) => {
  const blobUrl = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(blobUrl);
};

const isVatEnabled = (value) => {
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'number') {
    return value !== 0;
  }
  if (typeof value === 'string') {
    return !['0', 'false', 'non', 'off'].includes(value.trim().toLowerCase());
  }
  return value === undefined || value === null ? true : Boolean(value);
};

const parseResponsibilityPercent = (value) => {
  if (value === null || value === undefined || value === '') {
    return 0;
  }
  const normalized = String(value).replace('%', '').replace(',', '.').trim();
  const numeric = Number(normalized);
  if (!Number.isFinite(numeric)) {
    return 0;
  }
  return Math.min(100, Math.max(0, numeric));
};

const applyResponsibilityShare = (amount, responsibilityValue) => {
  const baseAmount = Math.max(0, Number(amount) || 0);
  const responsibilityPercent = parseResponsibilityPercent(responsibilityValue);
  const indemnisationShare = (100 - responsibilityPercent) / 100;
  return Math.max(0, baseAmount * indemnisationShare);
};

const parseMoneyInput = (value) => {
  if (value === null || value === undefined || value === '') {
    return 0;
  }
  const normalized = String(value).replace(/\s+/g, '').replace(',', '.').trim();
  const numeric = Number(normalized);
  return Number.isFinite(numeric) ? numeric : Number.NaN;
};

const formatCirculationDate = (value) => {
  if (!value) {
    return null;
  }
  const trimmed = String(value).trim();
  const slashMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (slashMatch) {
    return trimmed;
  }
  if (/^\d{4}$/.test(trimmed)) {
    return `01/01/${trimmed}`;
  }
  const parsed = dayjs(trimmed);
  return parsed.isValid() ? parsed.format('DD/MM/YYYY') : trimmed;
};

const ENERGY_LABELS = {
  diesel: 'Diesel',
  essence: 'Essence',
  electrique: 'Electrique',
  hybride: 'Hybride',
};

const REFORME_LABELS = {
  economique: 'Economique',
  technique: 'Technique',
};

const DAMAGE_TYPE_LABELS = DAMAGE_TYPE_OPTIONS.reduce((acc, option) => {
  acc[option.value] = option.label;
  return acc;
}, {});

const formatKilometrage = (value) => {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const numberValue = Number(value);
  const displayValue = Number.isFinite(numberValue)
    ? numberValue.toLocaleString('fr-FR')
    : value;
  return `${displayValue} km`;
};

const formatEnergyLabel = (value) => {
  if (!value) {
    return null;
  }
  const normalized = String(value).trim().toLowerCase();
  return ENERGY_LABELS[normalized] || value;
};

const GUARANTEE_LABELS = {
  'dommage collision': 'Dommage collision',
  'bris de glace': 'Bris de glace',
  tierce: 'Tierce',
  rc: 'RC',
  'rc 50%': 'RC 50%',
};

const guaranteeRequiresFranchise = (value) => {
  if (!value) {
    return false;
  }
  const normalized = String(value).trim().toLowerCase();
  return normalized === 'dommage collision' || normalized === 'tierce' || normalized === 'bris de glace';
};

const isTierceGuarantee = (value) => {
  if (!value) {
    return false;
  }
  const normalized = String(value).trim().toLowerCase();
  return normalized === 'tierce' || normalized === 'bris de glace' || normalized === 'dommage collision';
};

const isRc50Guarantee = (value) => String(value || '').trim().toLowerCase() === 'rc 50%';

const getEffectiveResponsibility = (guaranteeType, responsibilityValue) => {
  if (
    isRc50Guarantee(guaranteeType) &&
    (responsibilityValue === null || responsibilityValue === undefined || responsibilityValue === '')
  ) {
    return '50%';
  }
  return responsibilityValue;
};

const formatGuaranteeType = (value) => {
  if (!value) {
    return '-';
  }
  const normalized = String(value).trim().toLowerCase();
  return GUARANTEE_LABELS[normalized] || value;
};

const formatFranchiseRate = (value) => {
  if (value === null || value === undefined || value === '') {
    return '-';
  }
  const num = Number(value);
  const display = Number.isFinite(num) ? num.toFixed(2).replace(/\.00$/, '') : value;
  return `${display} %`;
};

const formatFranchiseAmount = (value) => {
  if (value === null || value === undefined || value === '') {
    return '-';
  }
  const num = Number(value);
  const display = Number.isFinite(num) ? num.toFixed(2) : value;
  return `${display} MAD`;
};

const formatResponsabilite = (value) => {
  if (!value) {
    return '-';
  }
  return value;
};

const formatCurrencyValue = (value) => {
  if (value === null || value === undefined || value === '') {
    return '-';
  }
  const num = Number(value);
  const display = Number.isFinite(num) ? `${num.toFixed(2)} MAD` : `${value} MAD`;
  return display;
};

const formatOptionalPositiveCurrencyValue = (value) => {
  if (value === null || value === undefined || value === '') {
    return '-';
  }
  const num = Number(value);
  if (Number.isFinite(num) && num === 0) {
    return '-';
  }
  return Number.isFinite(num) ? `${num.toFixed(2)} MAD` : `${value} MAD`;
};

const formatReforme = (value) => {
  if (!value) {
    return '-';
  }
  const normalized = String(value).trim().toLowerCase();
  return REFORME_LABELS[normalized] || value;
};

const formatDamageTypeLabel = (value) => {
  if (!value) {
    return '-';
  }
  const normalized = String(value).trim().toLowerCase();
  return DAMAGE_TYPE_LABELS[normalized] || value;
};

const DEFAULT_DAMAGE_TOTALS = {
  totalHt: 0,
  totalTtc: 0,
  totalAfter: 0,
  totalAfterTtc: 0,
};

const DEFAULT_LABOR_TOTALS = {
  totalHours: 0,
  totalHt: 0,
  totalTva: 0,
  totalTtc: 0,
  suppliesHt: 0,
  suppliesTtc: 0,
  grandTotalHt: 0,
  grandTotalTtc: 0,
};

const PHOTO_LABEL_PLACEHOLDER = 'Sans libelle';
const PHOTO_PHASES = [
  { value: 'avant', label: 'Avant' },
  { value: 'en_cours', label: 'En cours' },
  { value: 'apres', label: 'Après' },
];
const DEFAULT_HONORAIRES_FORM = {
  honoraires: '',
  photos: '0',
  deplacement: '0',
};

const MissionDetailPage = () => {
  const { token, isManager, isAgent, user } = useAuth();
  const navigate = useNavigate();
  const { id } = useParams();

  const [mission, setMission] = useState(null);
  const [photos, setPhotos] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [availableLabels, setAvailableLabels] = useState(PHOTO_LABELS);
  const [labelSearch, setLabelSearch] = useState('');
  const [photoLabel, setPhotoLabel] = useState('');
  const [uploadPhase, setUploadPhase] = useState('avant');
  const [mobilePhotoCapture] = useState(isMobileDevice);
  const [cameraPhase, setCameraPhase] = useState(null);
  const [openPhotoPhase, setOpenPhotoPhase] = useState();
  const [photoTools, setPhotoTools] = useState(null);
  const [photoExportScope, setPhotoExportScope] = useState('toutes');
  const [missionActionsOpen, setMissionActionsOpen] = useState(false);
  const [selectedPhotoFiles, setSelectedPhotoFiles] = useState([]);
  const [photoUploadProgress, setPhotoUploadProgress] = useState({ sent: 0, total: 0 });

  useEffect(() => {
    setCameraPhase(null);
    setOpenPhotoPhase(undefined);
    setPhotoTools(null);
    setPhotoExportScope('toutes');
    setMissionActionsOpen(false);
  }, [id]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusError, setStatusError] = useState('');
  const [photoActionError, setPhotoActionError] = useState('');
  const [documentActionError, setDocumentActionError] = useState('');
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [reglementUpdating, setReglementUpdating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [documentUploading, setDocumentUploading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportingHonoraires, setExportingHonoraires] = useState(false);
  const [exportingPhotoFormat, setExportingPhotoFormat] = useState(null);
  const photoDownloadBusy = exportingPhotoFormat !== null;
  const [damages, setDamages] = useState([]);
  const [damageTotals, setDamageTotals] = useState(DEFAULT_DAMAGE_TOTALS);
  const [labors, setLabors] = useState([]);
  const [laborTotals, setLaborTotals] = useState(DEFAULT_LABOR_TOTALS);
  const [toasts, setToasts] = useState([]);
  const [honorairesDialogOpen, setHonorairesDialogOpen] = useState(false);
  const [honorairesForm, setHonorairesForm] = useState(DEFAULT_HONORAIRES_FORM);
  const [honorairesFormError, setHonorairesFormError] = useState('');

  const pushToast = (type, message) => {
    const toastId = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
    setToasts((prev) => [...prev, { id: toastId, type, message }]);
  };

  const dismissToast = (toastId) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== toastId));
  };

  const damageVetusteLoss = Math.max(0, damageTotals.totalTtc - damageTotals.totalAfterTtc);
  const missionLabel = mission?.missionCode ? mission.missionCode : mission ? `#${mission.id}` : '#';
  const totalEvaluationTtc = laborTotals.grandTotalTtc || 0;
  const netEvaluationTtc = Math.max(0, totalEvaluationTtc - damageVetusteLoss);
  const tvaDeductionAmount = mission?.deduireTva ? Math.max(0, laborTotals.grandTotalTva || 0) : 0;
  const { missionFranchiseAmount, missionRecommendedIndemnisation, missionPreviousRecommendedIndemnisation } = useMemo(() => {
    if (!mission) {
      return {
        missionFranchiseAmount: 0,
        missionRecommendedIndemnisation: 0,
        missionPreviousRecommendedIndemnisation: 0,
      };
    }
    const rate = Number(mission.garantieFranchiseTaux) || 0;
    const fixed = Number(mission.garantieFranchiseMontant) || 0;
    const percentValue = (rate / 100) * netEvaluationTtc;
    const previousPercentValue = (rate / 100) * totalEvaluationTtc;
    const franchise = guaranteeRequiresFranchise(mission.garantieType) ? Math.max(percentValue, fixed) : 0;
    const previousFranchise = guaranteeRequiresFranchise(mission.garantieType) ? Math.max(previousPercentValue, fixed) : 0;
    const amountAfterFranchise = Math.max(0, netEvaluationTtc - franchise);
    const previousAmountAfterFranchise = Math.max(0, netEvaluationTtc - previousFranchise);
    const responsibilityValue = isTierceGuarantee(mission.garantieType)
      ? '0%'
      : getEffectiveResponsibility(mission.garantieType, mission.responsabilite);
    const baseIndemnisation = applyResponsibilityShare(amountAfterFranchise, responsibilityValue);
    const previousBaseIndemnisation = applyResponsibilityShare(previousAmountAfterFranchise, responsibilityValue);
    return {
      missionFranchiseAmount: franchise,
      missionRecommendedIndemnisation: Math.max(0, baseIndemnisation - tvaDeductionAmount),
      missionPreviousRecommendedIndemnisation: Math.max(0, previousBaseIndemnisation - tvaDeductionAmount),
    };
  }, [mission, totalEvaluationTtc, netEvaluationTtc, tvaDeductionAmount]);
  const displayedIndemnisation =
    mission && mission.indemnisationFinale !== null && mission.indemnisationFinale !== undefined
      ? Math.abs(Number(mission.indemnisationFinale) - missionPreviousRecommendedIndemnisation) <= 0.01 ||
        Math.abs(Number(mission.indemnisationFinale) - missionRecommendedIndemnisation - tvaDeductionAmount) <= 0.01
        ? missionRecommendedIndemnisation
        : Math.max(0, Number(mission.indemnisationFinale) - tvaDeductionAmount)
      : missionRecommendedIndemnisation;

  const filteredLabels = useMemo(() => {
    const query = labelSearch.trim().toLowerCase();
    if (!query) {
      return availableLabels;
    }
    return availableLabels.filter((label) => label.toLowerCase().includes(query));
  }, [availableLabels, labelSearch]);

  const honorairesPreview = useMemo(() => {
    const honoraires = parseMoneyInput(honorairesForm.honoraires);
    const photos = parseMoneyInput(honorairesForm.photos);
    const deplacement = parseMoneyInput(honorairesForm.deplacement);
    const sanitizedHonoraires = Number.isFinite(honoraires) && honoraires >= 0 ? honoraires : 0;
    const sanitizedPhotos = Number.isFinite(photos) && photos >= 0 ? photos : 0;
    const sanitizedDeplacement = Number.isFinite(deplacement) && deplacement >= 0 ? deplacement : 0;
    const taxe = sanitizedHonoraires * 0.2;
    return {
      honoraires,
      photos,
      deplacement,
      taxe,
      total: sanitizedHonoraires + taxe + sanitizedPhotos + sanitizedDeplacement,
    };
  }, [honorairesForm]);

  const applyMissionResponse = (data) => {
    setMission(data.mission);
    setPhotos(data.photos || []);
    setDocuments(data.documents || []);
    setDamages(data.damages || []);
    setDamageTotals(data.damageTotals || DEFAULT_DAMAGE_TOTALS);
    setLabors(data.labors || []);
    setLaborTotals(data.laborTotals || DEFAULT_LABOR_TOTALS);
    if (Array.isArray(data.photoLabels) && data.photoLabels.length) {
      setAvailableLabels(data.photoLabels);
    }
  };

  useEffect(() => {
    setPhotoLabel((current) => (current && filteredLabels.includes(current) ? current : ''));
  }, [filteredLabels]);

  const fetchMission = async ({ showLoading = true } = {}) => {
    if (showLoading) {
      setLoading(true);
    }
    setError('');
    try {
      const data = await getMission(token, id);
      applyMissionResponse(data);
    } catch (err) {
      setError(err.message || 'Impossible de charger la mission');
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchMission();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, token]);

  const allowedStatuses = useMemo(() => {
    if (!mission) {
      return [];
    }
    const currentIndex = MISSION_STATUSES.indexOf(mission.statut);
    if (currentIndex === -1) {
      return [];
    }
    return MISSION_STATUSES.filter((status, index) => {
      if (index < currentIndex) {
        return false;
      }
      if (!isManager && status === 'terminee') {
        return false;
      }
      return true;
    });
  }, [mission, isManager]);

  const canManageAttachments = useMemo(() => {
    if (isManager) {
      return true;
    }
    if (!mission || !isAgent) {
      return false;
    }
    return mission.agentId === user?.id;
  }, [isManager, isAgent, mission, user]);

  const handleStatusChange = async (statut) => {
    if (!mission || statut === mission.statut) {
      return;
    }
    setStatusError('');
    setStatusUpdating(true);
    try {
      const updated = await updateMissionStatus(token, id, statut);
      setMission(updated);
      pushToast('success', 'Statut mis a jour.');
    } catch (err) {
      setStatusError(err.message || 'Mise a jour impossible');
      pushToast('error', err.message || 'Mise a jour impossible');
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleUploadPhotos = async (event) => {
    event.preventDefault();
    if (uploading) return;
    const form = event.currentTarget;
    setPhotoActionError('');
    const files = selectedPhotoFiles;
    if (!files.length) {
      setPhotoActionError('Selectionnez au moins une photo');
      return;
    }

    if (files.length > 40) {
      setPhotoActionError('Selectionnez au maximum 40 photos');
      return;
    }
    if (photoLabel && !availableLabels.includes(photoLabel)) {
      setPhotoActionError('Veuillez choisir un libelle valide');
      return;
    }

    setUploading(true);
    setPhotoUploadProgress({ sent: 0, total: files.length });
    try {
      const response = await uploadMissionPhotos(token, id, files, {
        phase: uploadPhase,
        label: photoLabel,
        onProgress: (sent, total) => setPhotoUploadProgress({ sent, total }),
        onBatchSaved: (data) => {
          setPhotos(data.photos || []);
          if (data.mission) setMission(data.mission);
        },
      });
      setPhotos(response.photos || []);
      setMission(response.mission || mission);
      form.reset();
      setSelectedPhotoFiles([]);
      setUploadPhase('avant');
      setLabelSearch('');
      setPhotoLabel('');
      setOpenPhotoPhase(uploadPhase);
      pushToast('success', 'Photos importees.');
    } catch (err) {
      const sent = err.uploadedCount || 0;
      setSelectedPhotoFiles(files.slice(sent));
      if (form.elements.photos) form.elements.photos.value = '';
      const message = sent > 0
        ? `${sent}/${files.length} photos importees. ${files.length - sent} restent selectionnees. ${err.message || 'Echec de lenvoi'}`
        : err.message || 'Echec de lenvoi';
      setPhotoActionError(message);
      pushToast('error', message);
    } finally {
      setUploading(false);
    }
  };

  const handleCameraUpload = async (files, phase, onProgress) => {
    if (files.length > 10) throw new Error('10 photos maximum par lot');
    const response = await uploadMissionPhotos(token, id, files, {
      phase,
      label: '',
      onProgress,
      onBatchSaved: (data) => {
        setPhotos(data.photos || []);
        if (data.mission) setMission(data.mission);
      },
    });
    setOpenPhotoPhase(phase);
    pushToast('success', `${files.length} photo(s) envoyee(s).`);
    return response;
  };

  const handleUpdatePhotoLabel = async (photo, label) => {
    try {
      const updated = await updateMissionPhotoLabel(token, id, photo.id, label);
      setPhotos((current) => current.map((item) => item.id === updated.id ? { ...item, ...updated } : item));
      pushToast('success', 'Libelle enregistre.');
    } catch (err) {
      pushToast('error', err.message || 'Modification du libelle impossible');
      throw err;
    }
  };

  const handleDeletePhoto = async (photo) => {
    setPhotoActionError('');
    try {
      const response = await deleteMissionPhoto(token, id, photo.id);
      setPhotos(response.photos || []);
      setMission(response.mission || mission);
      pushToast('success', 'Photo supprimee.');
    } catch (err) {
      setPhotoActionError(err.message || 'Suppression impossible');
      pushToast('error', err.message || 'Suppression impossible');
      throw err;
    }
  };

  const handleUploadDocuments = async (event) => {
    event.preventDefault();
    setDocumentActionError('');
    const files = Array.from(event.target.documents.files || []);
    if (!files.length) {
      setDocumentActionError('Selectionnez au moins un document');
      return;
    }

    setDocumentUploading(true);
    try {
      const response = await uploadMissionDocuments(token, id, files);
      setDocuments(response.documents || []);
      setMission(response.mission || mission);
      event.target.reset();
      pushToast('success', 'Documents importes.');
    } catch (err) {
      setDocumentActionError(err.message || 'Import impossible');
      pushToast('error', err.message || 'Import impossible');
    } finally {
      setDocumentUploading(false);
    }
  };

  const handleDeleteDocument = async (document) => {
    setDocumentActionError('');
    try {
      const response = await deleteMissionDocument(token, id, document.id);
      setDocuments(response.documents || []);
      setMission(response.mission || mission);
      pushToast('success', 'Document supprime.');
    } catch (err) {
      setDocumentActionError(err.message || 'Suppression impossible');
      pushToast('error', err.message || 'Suppression impossible');
      throw err;
    }
  };

  const downloadMissionPdf = async (
    endpoint,
    filename,
    setLoadingState,
    successMessage,
    errorMessage,
    queryParams = null
  ) => {
    if (!id) {
      return;
    }
    setError('');
    setLoadingState(true);
    try {
      const blob = await downloadMissionPdfBlob(token, id, endpoint, { queryParams });
      saveDownloadedFile(blob, filename);
      await fetchMission({ showLoading: false });
      pushToast('success', successMessage);
    } catch (err) {
      setError(err.message || errorMessage);
      pushToast('error', err.message || errorMessage);
    } finally {
      setLoadingState(false);
    }
  };

  const handleReglementToggle = async () => {
    if (!mission || reglementUpdating) {
      return;
    }
    setReglementUpdating(true);
    try {
      const updated = await updateMissionReglement(token, id, !mission.regle);
      setMission(updated);
      pushToast('success', updated.regle ? 'Dossier marque comme regle.' : 'Dossier marque comme non regle.');
    } catch (err) {
      pushToast('error', err.message || 'Mise a jour du reglement impossible');
    } finally {
      setReglementUpdating(false);
    }
  };

  const handleExportReport = async () =>
    downloadMissionPdf('report', `rapport-mission-${id}.pdf`, setExporting, 'Export PDF termine.', 'Export impossible');

  const handleExportPhotos = async (format, phase = null) => {
    if (photoDownloadBusy) return;
    setExportingPhotoFormat(format);
    setPhotoActionError('');
    try {
      const blob = format === 'ZIP'
        ? await downloadMissionPhotosZipBlob(token, id, phase)
        : await downloadMissionPdfBlob(token, id, 'photos-report', { queryParams: phase ? { phase } : null });
      saveDownloadedFile(blob, `photos-mission-${id}-${phase || 'toutes'}.${format.toLowerCase()}`);
      pushToast('success', `${format} des photos téléchargé.`);
    } catch (err) {
      const message = err.message || `Téléchargement du ${format} impossible`;
      setPhotoActionError(message);
      pushToast('error', message);
    } finally {
      setExportingPhotoFormat(null);
    }
  };

  const openHonorairesDialog = () => {
    setHonorairesFormError('');
    setHonorairesDialogOpen(true);
  };

  const closeHonorairesDialog = () => {
    if (exportingHonoraires) {
      return;
    }
    setHonorairesDialogOpen(false);
    setHonorairesFormError('');
  };

  const handleHonorairesFieldChange = (field) => (event) => {
    setHonorairesForm((prev) => ({
      ...prev,
      [field]: event.target.value,
    }));
    if (honorairesFormError) {
      setHonorairesFormError('');
    }
  };

  const handleExportHonoraires = async (event) => {
    if (event) {
      event.preventDefault();
    }
    const values = {
      honoraires: parseMoneyInput(honorairesForm.honoraires),
      photos: parseMoneyInput(honorairesForm.photos),
      deplacement: parseMoneyInput(honorairesForm.deplacement),
    };
    if (
      !Number.isFinite(values.honoraires) ||
      values.honoraires < 0 ||
      !Number.isFinite(values.photos) ||
      values.photos < 0 ||
      !Number.isFinite(values.deplacement) ||
      values.deplacement < 0
    ) {
      setHonorairesFormError('Veuillez saisir des montants valides superieurs ou egaux a 0.');
      return;
    }
    setHonorairesDialogOpen(false);
    await downloadMissionPdf(
      'honoraires-report',
      `note-honoraires-mission-${id}.pdf`,
      setExportingHonoraires,
      "Export note d'honoraires termine.",
      "Export note d'honoraires impossible",
      {
        honoraires: values.honoraires.toFixed(2),
        photos: values.photos.toFixed(2),
        deplacement: values.deplacement.toFixed(2),
      }
    );
  };

  const canSubmitUpload = selectedPhotoFiles.length > 0 && selectedPhotoFiles.length <= 40 &&
    (!photoLabel || availableLabels.includes(photoLabel)) && !uploading;

  const photoGroups = useMemo(
    () => PHOTO_PHASES.map((phase) => ({
      ...phase,
      photos: photos.filter((photo) => (photo.phase || 'avant') === phase.value),
    })),
    [photos]
  );
  const populatedPhotoGroups = photoGroups.filter((group) => group.photos.length > 0);
  const photoCount = populatedPhotoGroups.reduce((count, group) => count + group.photos.length, 0);
  const visiblePhotoGroup = openPhotoPhase === undefined && !mobilePhotoCapture
    ? populatedPhotoGroups[0]
    : populatedPhotoGroups.find((group) => group.value === openPhotoPhase);
  const exportGroup = populatedPhotoGroups.find((group) => group.value === photoExportScope);
  const exportKey = exportGroup?.value || 'toutes';

  if (loading) {
    return (
      <div className="page">
        <SkeletonBlock lines={8} />
        <SkeletonBlock lines={6} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="page">
        <div className="alert alert-error">{error}</div>
        <button type="button" className="btn btn-secondary" onClick={() => navigate(-1)}>
          Retour
        </button>
      </div>
    );
  }

  if (!mission) {
    return (
      <div className="page">
        <p>Mission introuvable.</p>
        <button type="button" className="btn btn-secondary" onClick={() => navigate('/missions')}>
          Retour a la liste
        </button>
      </div>
    );
  }

  const infoItem = (label, value) => (
    <div className="info-item">
      <span className="info-label">{label}</span>
      <span className="info-value">{value || '-'}</span>
    </div>
  );

  return (
    <div className="page mission-detail">
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      <div className="page-header">
        <div>
          <div className="page-breadcrumb">
            <button type="button" className="btn btn-link" onClick={() => navigate('/missions')}>
              Missions
            </button>
            <span>/</span>
            <span className="breadcrumb-chip">Mission {missionLabel}</span>
          </div>
          <div className="mission-title-row">
            <h1>Mission {missionLabel}</h1>
            <button
              type="button"
              className={`reglement-toggle ${mission.regle ? 'is-checked' : ''}`}
              role="checkbox"
              aria-checked={Boolean(mission.regle)}
              onClick={handleReglementToggle}
              disabled={reglementUpdating}
            >
              <span className="reglement-check" aria-hidden="true">
                {mission.regle ? '✓' : ''}
              </span>
              <span>{reglementUpdating ? 'Mise a jour...' : 'Réglé'}</span>
            </button>
          </div>
          <div className="header-chip-list">
            <span className="header-chip">
              Derniere mise a jour {mission.updatedAt ? dayjs(mission.updatedAt).format('DD/MM/YYYY HH:mm') : 'N/A'}
            </span>
            <span className="header-chip">Immatriculation: {mission.vehiculeImmatriculation || '-'}</span>
          </div>
        </div>
        <div className="status-panel">
          <StatusBadge statut={mission.statut} />
          <button type="button" className="btn btn-outline mission-actions-toggle"
            aria-expanded={missionActionsOpen} aria-controls="mission-document-actions"
            onClick={() => setMissionActionsOpen((open) => !open)}>
            Actions du dossier
          </button>
          <div id="mission-document-actions" className={`mission-document-actions${missionActionsOpen ? ' is-open' : ''}`}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={handleExportReport}
              disabled={exporting}
            >
              {exporting ? 'Export...' : "Rapport d'expertise"}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={openHonorairesDialog}
              disabled={exportingHonoraires}
            >
              {exportingHonoraires ? 'Export...' : 'Note honoraires'}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => navigate(`/missions/${mission.id}/preliminary-report-preview`)}
            >
              Rapport préliminaire
            </button>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => navigate(`/missions/${mission.id}/damage-notice-preview`)}
            >
              Avis dommages
            </button>
            {isManager && (
              <button type="button" className="btn btn-primary" onClick={() => navigate(`/missions/${mission.id}/edit`)}>
                Modifier
              </button>
            )}
          </div>
        </div>
      </div>

      <section className="card">
        <h2>Informations principales</h2>
        <div className="info-grid">
          {infoItem('Assureur', mission.assureurNom)}
          {infoItem('Contact assureur', mission.assureurContact)}
          {infoItem("Agence d'assurance", mission.assureurAgenceNom)}
          {infoItem('Contact agence', mission.assureurAgenceContact)}
          {infoItem('Adresse agence', mission.assureurAgenceAdresse)}
          {infoItem('Assure', mission.assureNom)}
          {infoItem('Telephone assure', mission.assureTelephone)}
          {infoItem('Email assure', mission.assureEmail)}
          {infoItem('Responsable', mission.agentLogin || 'Non assigne')}
        </div>
      </section>

      <section className="card">
        <h2>Vehicule</h2>
        <div className="info-grid">
          {infoItem('Marque', mission.vehiculeMarque)}
          {infoItem('Modele', mission.vehiculeModele)}
          {infoItem('Immatriculation', mission.vehiculeImmatriculation)}
          {infoItem(
            'Date de mise en circulation',
            mission.vehiculeAnnee ? formatCirculationDate(mission.vehiculeAnnee) : null
          )}
          {infoItem('Numero de chassis (VIN)', mission.vehiculeVin)}
          {infoItem('Kilometrage', formatKilometrage(mission.vehiculeKilometrage))}
          {infoItem('Puissance fiscale', mission.vehiculePuissanceFiscale)}
          {infoItem('Energie', formatEnergyLabel(mission.vehiculeEnergie))}
          {infoItem(
            'V\u00e9hicule vu - Avant travaux',
            mission.vehiculeVuAvantTravaux ? formatCirculationDate(mission.vehiculeVuAvantTravaux) : null
          )}
          {infoItem(
            'V\u00e9hicule vu - En cours de travaux',
            mission.vehiculeVuEnCoursTravaux ? formatCirculationDate(mission.vehiculeVuEnCoursTravaux) : null
          )}
          {infoItem(
            'V\u00e9hicule vu - Apr\u00e8s travaux',
            mission.vehiculeVuApresTravaux ? formatCirculationDate(mission.vehiculeVuApresTravaux) : null
          )}
        </div>
      </section>

      <section className="card">
        <h2>Sinistre</h2>
        <div className="info-grid">
          {infoItem('Code sinistre', mission.sinistreType)}
          {infoItem('Police', mission.sinistrePolice)}
          {infoItem('Police vehicule adversaire', mission.sinistrePoliceAdverse)}
          {infoItem('Compagnie adverse', mission.assureurAdverseNom)}
          {infoItem('Nom & prenom adverse', mission.sinistreNomAdverse)}
          {infoItem('Immatriculation adverse', mission.sinistreImmatriculationAdverse)}
          {infoItem('Circonstances', mission.sinistreCirconstances)}
          {infoItem('Date', mission.sinistreDate ? dayjs(mission.sinistreDate).format('DD/MM/YYYY') : null)}
        </div>
      </section>

      <section className="card">
        <h2>Description des dommages</h2>
        {damages.length ? (
          <>
            <div className="table-wrapper damage-table">
              <table>
                <thead>
                  <tr>
                    <th>Piece</th>
                    <th>Type</th>
                    <th>Prix HT</th>
                    <th>Vetuste</th>
                    <th>Apres vetuste</th>
                    <th>TVA</th>
                    <th>Prix TTC</th>
                  </tr>
                </thead>
                <tbody>
                  {damages.map((damage) => {
                    const withVat = damage.withVat !== false;
                    const priceTtc =
                      damage.priceTtc !== undefined ? damage.priceTtc : damage.priceHt * (withVat ? 1.2 : 1);
                    return (
                      <tr key={damage.id}>
                        <td>{damage.piece}</td>
                        <td>{formatDamageTypeLabel(damage.pieceType)}</td>
                        <td>{damage.priceHt.toFixed(2)} MAD</td>
                        <td>{damage.vetuste.toFixed(0)}%</td>
                        <td>{damage.priceAfter.toFixed(2)} MAD</td>
                        <td>{withVat ? 'Oui' : 'Non'}</td>
                        <td>{priceTtc.toFixed(2)} MAD</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="damage-totals">
              <div>
                <strong>Total HT :</strong> {damageTotals.totalHt.toFixed(2)} MAD
              </div>
              <div>
                <strong>Total TTC :</strong> {damageTotals.totalTtc.toFixed(2)} MAD
              </div>
              <div>
                <strong>Apres vetuste HT :</strong> {damageTotals.totalAfter.toFixed(2)} MAD
              </div>
              <div>
                <strong>Apres vetuste TTC :</strong> {damageTotals.totalAfterTtc.toFixed(2)} MAD
              </div>
            </div>
          </>
        ) : (
          <p className="muted">Aucun dommage enregistre pour cette mission.</p>
        )}
      </section>

      <section className="card">
        <h2>Synthese</h2>
        {mission?.synthese ? (
          <p>{mission.synthese}</p>
        ) : (
          <p className="muted">Aucune synthese saisie pour cette mission.</p>
        )}
      </section>

      <section className="card">
        <h2>Évaluation de la remise en état</h2>
        {labors.length ? (
          <>
            <div className="table-wrapper damage-table">
              <table>
                <thead>
                  <tr>
                    <th>Main d'œuvre</th>
                    <th>Nombre d'heures</th>
                    <th>Taux horaire</th>
                    <th>TVA</th>
                    <th>Hors taxe</th>
                    <th>T.V.A</th>
                    <th>Total TTC</th>
                  </tr>
                </thead>
                <tbody>
                  {labors.map((labor) => (
                    <tr key={labor.category}>
                      <td>{labor.label}</td>
                      <td>{labor.hours.toFixed(2)}</td>
                      <td>{labor.rate.toFixed(2)} MAD</td>
                      <td>{isVatEnabled(labor.withVat) ? 'Oui' : 'Non'}</td>
                      <td>{labor.horsTaxe.toFixed(2)} MAD</td>
                      <td>{labor.tva.toFixed(2)} MAD</td>
                      <td>{labor.ttc.toFixed(2)} MAD</td>
                    </tr>
                  ))}
                  <tr>
                    <td>Fournitures</td>
                    <td>-</td>
                    <td>-</td>
                    <td>-</td>
                    <td>{laborTotals.suppliesHt.toFixed(2)} MAD</td>
                    <td>{Math.max(0, (laborTotals.suppliesTtc || 0) - (laborTotals.suppliesHt || 0)).toFixed(2)} MAD</td>
                    <td>{(laborTotals.suppliesTtc || 0).toFixed(2)} MAD</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="damage-totals">
              <div>
                <strong>Montant devis initial :</strong>{' '}
                {formatOptionalPositiveCurrencyValue(mission.montantDevisInitial)}
              </div>
              <div>
                <strong>Total main d'œuvre HT :</strong> {laborTotals.totalHt.toFixed(2)} MAD
              </div>
              <div>
                <strong>Total main d'œuvre TTC :</strong> {laborTotals.totalTtc.toFixed(2)} MAD
              </div>
              <div>
                <strong>Fournitures HT :</strong> {laborTotals.suppliesHt.toFixed(2)} MAD
              </div>
              <div>
                <strong>Fournitures TTC :</strong> {laborTotals.suppliesTtc.toFixed(2)} MAD
              </div>
              <div>
                <strong>Montant total TTC :</strong> {laborTotals.grandTotalTtc.toFixed(2)} MAD
              </div>
              <div>
                <strong>Montant TTC après vétusté :</strong> {netEvaluationTtc.toFixed(2)} MAD
              </div>
              <div>
                <strong>Vétusté TTC :</strong> {damageVetusteLoss.toFixed(2)} MAD
              </div>
              {guaranteeRequiresFranchise(mission.garantieType) && (
                <div>
                  <strong>Franchise calculé :</strong> {missionFranchiseAmount.toFixed(2)} MAD
                </div>
              )}
              {mission.deduireTva && (
                <div>
                  <strong>TVA déduite :</strong> {tvaDeductionAmount.toFixed(2)} MAD
                </div>
              )}
              <div>
                <strong>Montant final indemnisation :</strong>{' '}
                {mission ? `${displayedIndemnisation.toFixed(2)} MAD` : '-'}
              </div>
            </div>
            <div className="info-inline-list">
              <div className="info-inline-item">
                <span className="info-inline-label">Type de garantie :</span>
                <span className="info-inline-value">{formatGuaranteeType(mission.garantieType)}</span>
              </div>
              {guaranteeRequiresFranchise(mission.garantieType) && (
                <>
                  <div className="info-inline-item">
                    <span className="info-inline-label">Taux franchise :</span>
                    <span className="info-inline-value">{formatFranchiseRate(mission.garantieFranchiseTaux)}</span>
                  </div>
                  <div className="info-inline-item">
                    <span className="info-inline-label">Franchise (MAD) :</span>
                    <span className="info-inline-value">
                      {formatFranchiseAmount(mission.garantieFranchiseMontant)}
                    </span>
                  </div>
                </>
              )}
            </div>
            <div className="info-grid">
              {infoItem(
                'Responsabilite',
                formatResponsabilite(getEffectiveResponsibility(mission.garantieType, mission.responsabilite))
              )}
            </div>
            <div className="info-grid">
              {infoItem('Reforme', formatReforme(mission.reformeType))}
              {infoItem('Valeur assuree', formatCurrencyValue(mission.valeurAssuree))}
              {infoItem('Valeur venale', formatCurrencyValue(mission.valeurVenale))}
              {infoItem('Valeur epaves', formatCurrencyValue(mission.valeurEpaves))}
            </div>
          </>
        ) : (
          <p className="muted">Pas d'information de main d'œuvre disponible.</p>
        )}
      </section>

      <section className="card">
        <h2>Garage</h2>
        <div className="info-grid">
          {infoItem('Nom', mission.garageNom)}
          {infoItem('Adresse', mission.garageAdresse)}
          {infoItem('Contact', mission.garageContact)}
        </div>
      </section>

      <section className="card">
        <h2>Statut</h2>
        <div className="assignment-summary">
          <span>Responsable actuel : <strong>{mission.agentLogin || 'Non assigne'}</strong></span>
        </div>
        {statusError && <div className="alert alert-error">{statusError}</div>}
        <div className="status-actions">
          {allowedStatuses.map((status) => (
            <button
              key={status}
              type="button"
              className={`btn ${status === mission.statut ? 'btn-secondary' : 'btn-outline'}`}
              disabled={statusUpdating || status === mission.statut}
              onClick={() => handleStatusChange(status)}
            >
              {formatStatusLabel(status)}
            </button>
          ))}
        </div>
      </section>

      <section className="card mission-photos" id="mission-photos" tabIndex={-1} aria-labelledby="mission-photos-title">
        <div className="photo-section-header">
          <h2 id="mission-photos-title">Photos</h2>
          <div className="photo-section-actions">
            {canManageAttachments && !mobilePhotoCapture && (
              <button type="button" className="btn btn-primary photo-tool"
                aria-expanded={photoTools === 'import'} aria-controls="mission-photo-import"
                onClick={() => setPhotoTools(photoTools === 'import' ? null : 'import')}>
                {uploading ? 'Import en cours' : 'Importer des photos'}
              </button>
            )}
            {photoCount > 0 && (
              <button type="button" className="btn btn-outline photo-tool"
                aria-expanded={photoTools === 'export'} aria-controls="mission-photo-export"
                onClick={() => setPhotoTools(photoTools === 'export' ? null : 'export')}>
                Exporter
              </button>
            )}
          </div>
        </div>
        {canManageAttachments && !mobilePhotoCapture && (
          <div id="mission-photo-import" hidden={photoTools !== 'import'}>
            <form className="upload-form photo-import-form" onSubmit={handleUploadPhotos}>
              <div className="upload-fields photo-upload-grid">
                <label className="form-field">
                  <span>Phase</span>
                  <select value={uploadPhase} onChange={(event) => setUploadPhase(event.target.value)} disabled={uploading}>
                    {PHOTO_PHASES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <label className="form-field">
                  <span>Rechercher un libelle</span>
                  <input
                    type="text"
                    value={labelSearch}
                    onChange={(event) => setLabelSearch(event.target.value)}
                    placeholder="Filtrer les libelles..."
                    disabled={uploading}
                  />
                </label>
                <label className="form-field">
                  <span>Libelle (facultatif)</span>
                  <select
                    name="photoLabel"
                    value={filteredLabels.includes(photoLabel) ? photoLabel : ''}
                    onChange={(event) => setPhotoLabel(event.target.value)}
                    disabled={uploading}
                  >
                    <option value="">{PHOTO_LABEL_PLACEHOLDER}</option>
                    {filteredLabels.length > 0 ? (
                      filteredLabels.map((labelOption) => (
                        <option key={labelOption} value={labelOption}>
                          {labelOption}
                        </option>
                      ))
                    ) : (
                      <option value="" disabled>
                        Aucun libelle disponible
                      </option>
                    )}
                  </select>
                  {filteredLabels.length === 0 && (
                    <small className="muted">Aucun libelle ne correspond a votre recherche.</small>
                  )}
                </label>
                <label className="form-field file-field">
                  <span>Ajouter des photos</span>
                  <input name="photos" type="file" multiple accept="image/*" disabled={uploading}
                    onChange={(event) => {
                      const files = Array.from(event.target.files || []);
                      setSelectedPhotoFiles(files);
                      setPhotoActionError(files.length > 40 ? 'Selectionnez au maximum 40 photos' : '');
                    }} />
                  <small className="muted">40 photos maximum. {selectedPhotoFiles.length} selectionnee(s).</small>
                </label>
                <div className="upload-submit">
                  <button type="submit" className="btn btn-primary" disabled={!canSubmitUpload}>
                    {uploading ? `Envoi ${photoUploadProgress.sent}/${photoUploadProgress.total}...` : 'Importer'}
                  </button>
                </div>
              </div>
              {uploading && <p role="status" className="muted">{photoUploadProgress.sent}/{photoUploadProgress.total} photos envoyees. Gardez cette page ouverte.</p>}
            </form>
          </div>
        )}
        {photoCount > 0 && (
          <div id="mission-photo-export" className="photo-export-panel" hidden={photoTools !== 'export'}>
            <label className="form-field">
              <span>Photos à exporter</span>
              <select value={exportKey} onChange={(event) => setPhotoExportScope(event.target.value)} disabled={photoDownloadBusy}>
                <option value="toutes">Toutes les phases</option>
                {populatedPhotoGroups.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <div className="photo-export-buttons">
              {['PDF', 'ZIP'].map((format) => (
                <PhotoPdfButton key={format} all={!exportGroup} phaseLabel={exportGroup?.label} format={format}
                  count={exportGroup?.photos.length ?? photoCount} busy={exportingPhotoFormat === format}
                  disabled={photoDownloadBusy} onClick={() => handleExportPhotos(format, exportGroup?.value)} />
              ))}
            </div>
          </div>
        )}
        {photoDownloadBusy && (
          <p className="photo-pdf-progress" role="status">Préparation du {exportingPhotoFormat} des photos…</p>
        )}
        {photoActionError && <div className="alert alert-error">{photoActionError}</div>}
        <div className="photo-phase-grid">
          {photoGroups.map(({ value, label, photos: phasePhotos }) => {
            const isOpen = visiblePhotoGroup?.value === value;
            const count = phasePhotos.length;
            const title = (
              <>
                <span className="photo-phase-name">{label}</span>
                <span className="photo-phase-count">{count} photo{count === 1 ? '' : 's'}</span>
              </>
            );
            return (
              <div key={value} className={`photo-phase-card${isOpen ? ' is-open' : ''}`}>
                {count ? (
                  <button type="button" className="photo-phase-toggle" aria-expanded={isOpen}
                    aria-controls="mission-photo-gallery" onClick={() => setOpenPhotoPhase(isOpen ? null : value)}>
                    {title}
                    <svg className="photo-phase-chevron" width="16" height="16" viewBox="0 0 24 24"
                      fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </button>
                ) : <div className="photo-phase-static">{title}</div>}
                {mobilePhotoCapture && canManageAttachments && (
                  <PhotoCameraButton phaseLabel={label} onClick={() => setCameraPhase({ value, label })} />
                )}
              </div>
            );
          })}
        </div>
        <div id="mission-photo-gallery" hidden={!visiblePhotoGroup}>
          {visiblePhotoGroup && (
            <PhotoGallery key={visiblePhotoGroup.value} photos={visiblePhotoGroup.photos}
              labels={availableLabels} canEditLabel={canManageAttachments} onUpdateLabel={handleUpdatePhotoLabel}
              canDelete={canManageAttachments} onDelete={canManageAttachments ? handleDeletePhoto : undefined} />
          )}
        </div>
      </section>

      {cameraPhase && canManageAttachments && (
        <MissionPhotoCamera key={cameraPhase.value} phase={cameraPhase} onUpload={handleCameraUpload} onClose={() => setCameraPhase(null)} />
      )}

      <section className="card">
        <h2>Documents</h2>
        {documentActionError && <div className="alert alert-error">{documentActionError}</div>}
        {canManageAttachments ? (
          <form className="upload-form" onSubmit={handleUploadDocuments}>
            <div className="upload-fields document-upload-grid">
              <label className="form-field file-field">
                <span>Ajouter des documents</span>
                <input name="documents" type="file" multiple accept=".pdf,.doc,.docx,.txt" />
                <small className="muted">Formats acceptes : PDF, DOC, DOCX ou TXT.</small>
              </label>
              <div className="upload-submit">
                <button type="submit" className="btn btn-primary" disabled={documentUploading}>
                  {documentUploading ? 'Envoi...' : 'Importer'}
                </button>
              </div>
            </div>
          </form>
        ) : (
          <p className="muted">
            Seule la personne assignee (agent ou gestionnaire) ou un gestionnaire peut ajouter des documents.
          </p>
        )}
        <DocumentList
          documents={documents}
          canDelete={canManageAttachments}
          onDelete={canManageAttachments ? handleDeleteDocument : undefined}
        />
      </section>
      {honorairesDialogOpen && (
        <div className="photo-modal honoraires-modal" role="dialog" aria-modal="true" aria-labelledby="honoraires-dialog-title">
          <div className="photo-modal-content honoraires-modal-content" onClick={(event) => event.stopPropagation()}>
            <button type="button" className="photo-modal-close" onClick={closeHonorairesDialog} disabled={exportingHonoraires}>
              Fermer
            </button>
            <div className="honoraires-modal-header">
              <h2 id="honoraires-dialog-title">Note d&apos;honoraires</h2>
              <p>Saisissez les montants a injecter dans le PDF. La taxe est calculee automatiquement a 20%.</p>
            </div>
            {honorairesFormError && <div className="alert alert-error">{honorairesFormError}</div>}
            <form className="honoraires-modal-form" onSubmit={handleExportHonoraires}>
              <div className="honoraires-modal-grid">
                <label className="form-field">
                  <span>Honoraires HT</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={honorairesForm.honoraires}
                    onChange={handleHonorairesFieldChange('honoraires')}
                    placeholder="Ex : 600"
                    autoFocus
                  />
                </label>
                <label className="form-field">
                  <span>Photos</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={honorairesForm.photos}
                    onChange={handleHonorairesFieldChange('photos')}
                    placeholder="0"
                  />
                </label>
                <label className="form-field">
                  <span>Deplacement</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={honorairesForm.deplacement}
                    onChange={handleHonorairesFieldChange('deplacement')}
                    placeholder="0"
                  />
                </label>
              </div>
              <div className="damage-totals honoraires-preview-grid">
                <div>
                  <strong>Taxe (20%) :</strong> {honorairesPreview.taxe.toFixed(2)} MAD
                </div>
                <div>
                  <strong>Total :</strong> {honorairesPreview.total.toFixed(2)} MAD
                </div>
              </div>
              <div className="honoraires-modal-actions">
                <button type="button" className="btn btn-secondary" onClick={closeHonorairesDialog} disabled={exportingHonoraires}>
                  Annuler
                </button>
                <button type="submit" className="btn btn-primary" disabled={exportingHonoraires}>
                  {exportingHonoraires ? 'Export...' : 'Generer le PDF'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <div className="floating-action-bar mission-detail-action-bar">
        <button type="button" className="btn btn-outline" onClick={() => navigate('/missions')}>
          Retour
        </button>
        <a href="#mission-photos" className="btn btn-primary">Photos</a>
      </div>
    </div>
  );
};

export default MissionDetailPage;




