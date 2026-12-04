import { API_URL, request } from './http';
import { getSessionToken } from './session';

const buildQueryString = (filters = {}) => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value || value === 0) {
      params.append(key, value);
    }
  });
  const query = params.toString();
  return query ? `?${query}` : '';
};

export const listMissions = (token, filters) =>
  request(`/missions${buildQueryString(filters)}`, { token });

export const downloadMissionsExport = async (token) => {
  const response = await fetch(`${API_URL}/missions/export`, {
    headers: {
      Authorization: `Bearer ${getSessionToken(token)}`,
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    let message = "Impossible de generer l'export des missions";
    try {
      const parsed = JSON.parse(errorText);
      message = parsed.message || message;
    } catch (error) {
      if (errorText) {
        message = errorText;
      }
    }
    throw new Error(message);
  }

  return response.blob();
};

export const getMission = (token, id) =>
  request(`/missions/${id}`, { token });

export const createMission = (token, data) =>
  request('/missions', { method: 'POST', body: data, token });

export const updateMission = (token, id, data) =>
  request(`/missions/${id}`, { method: 'PUT', body: data, token });

export const updateMissionStatus = (token, id, statut) =>
  request(`/missions/${id}/status`, { method: 'PATCH', body: { statut }, token });

export const updateMissionReglement = (token, id, regle) =>
  request(`/missions/${id}/reglement`, { method: 'PATCH', body: { regle }, token });

export const uploadMissionPhotos = async (token, id, files, { phase, label, onProgress, onBatchSaved } = {}) => {
  if (!files.length || files.length > 40) throw new Error('Selectionnez entre 1 et 40 photos');
  let uploadedCount = 0;
  let response;
  try {
    for (let offset = 0; offset < files.length;) {
      const batch = [];
      let batchBytes = 0;
      while (offset < files.length && batch.length < 5) {
        const file = files[offset];
        if (batch.length && batchBytes + file.size > 12 * 1024 * 1024) break;
        batch.push(file);
        batchBytes += file.size;
        offset += 1;
      }
      const formData = new FormData();
      batch.forEach((file) => formData.append('photos', file));
      formData.append('phase', phase || 'avant');
      formData.append('label', label || '');
      response = await request(`/missions/${id}/photos`, {
        method: 'POST', body: formData, token, isFormData: true,
      });
      uploadedCount += batch.length;
      if (onBatchSaved) onBatchSaved(response);
      if (onProgress) onProgress(uploadedCount, files.length);
    }
    return response;
  } catch (error) {
    if (error.status === 413) error.message = 'Photos trop volumineuses pour le serveur. Choisissez des images moins lourdes.';
    error.uploadedCount = uploadedCount;
    throw error;
  }
};

export const updateMissionPhotoLabel = (token, missionId, photoId, label) =>
  request(`/missions/${missionId}/photos/${photoId}`, { method: 'PATCH', body: { label }, token });

export const deleteMissionPhoto = (token, missionId, photoId) =>
  request(`/missions/${missionId}/photos/${photoId}`, {
    method: 'DELETE',
    token,
  });

export const uploadMissionDocuments = (token, id, files) => {
  const formData = new FormData();
  files.forEach((file) => formData.append('documents', file));

  return request(`/missions/${id}/documents`, {
    method: 'POST',
    body: formData,
    token,
    isFormData: true,
  });
};

export const deleteMissionDocument = (token, missionId, documentId) =>
  request(`/missions/${missionId}/documents/${documentId}`, {
    method: 'DELETE',
    token,
  });

export const deleteMission = (token, id) =>
  request(`/missions/${id}`, { method: 'DELETE', token });

const downloadMissionFileBlob = async (
  token,
  id,
  endpoint,
  { method = 'GET', body = null, queryParams = null } = {}
) => {
  const queryString = queryParams ? `?${new URLSearchParams(queryParams).toString()}` : '';
  const response = await fetch(`${API_URL}/missions/${id}/${endpoint}${queryString}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${getSessionToken(token)}`,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  if (!response.ok) {
    const errorText = await response.text();
    let message = 'Erreur serveur';

    try {
      const parsed = JSON.parse(errorText);
      message = parsed.message || message;
    } catch (error) {
      if (errorText) {
        message = errorText;
      }
    }

    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  return response.blob();
};

export const downloadMissionPdfBlob = downloadMissionFileBlob;

export const downloadMissionPhotosZipBlob = (token, id, phase = null) =>
  downloadMissionFileBlob(token, id, 'photos-archive', { queryParams: phase ? { phase } : null });
