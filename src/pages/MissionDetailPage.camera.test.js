import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { downloadMissionPdfBlob, downloadMissionPhotosZipBlob, getMission, uploadMissionPhotos } from '../api/missions';
import { useAuth } from '../context/AuthContext';
import { isMobileDevice } from '../utils/isMobileDevice';
import MissionDetailPage from './MissionDetailPage';

jest.mock('../api/missions');
jest.mock('../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../utils/isMobileDevice', () => ({ isMobileDevice: jest.fn() }));
jest.mock('../components/MissionPhotoCamera', () => ({
  __esModule: true,
  default: ({ phase, onUpload }) => <div role="dialog" aria-label={phase.label}>
    <button onClick={() => onUpload([new File(['photo'], 'camera.jpg', { type: 'image/jpeg' })], phase.value, () => {})}>Simuler la prise et envoyer</button>
  </div>,
  PhotoCameraButton: ({ phaseLabel, onClick }) => <button onClick={onClick}>Ajouter des photos - phase {phaseLabel}</button>,
}));

beforeEach(() => {
  jest.clearAllMocks();
  useAuth.mockReturnValue({ token: 'token', isManager: true, isAgent: false, user: { id: 1 } });
  getMission.mockResolvedValue({ mission: { id: 42, missionCode: 'TEST-42', statut: 'cree' } });
  uploadMissionPhotos.mockResolvedValue({ photos: [] });
});
const open = () => render(<MemoryRouter initialEntries={['/missions/42']} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
  <Routes><Route path="/missions/:id" element={<MissionDetailPage />} /></Routes>
</MemoryRouter>);

test('desktop retains its gallery upload and phase selector', async () => {
  isMobileDevice.mockReturnValue(false);
  const { container } = open();
  await screen.findByRole('heading', { name: 'Photos', exact: true });
  expect(screen.queryByRole('combobox', { name: 'Phase' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Importer des photos' }));
  expect(container.querySelector('input[name="photos"][type="file"]')).not.toBeNull();
  expect(screen.getByRole('combobox', { name: 'Phase' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Ajouter des photos - phase/ })).not.toBeInTheDocument();
});

test('mobile has camera buttons in each phase without a photo picker or phase selector', async () => {
  isMobileDevice.mockReturnValue(true);
  const { container } = open();
  await screen.findByRole('heading', { name: 'Photos', exact: true });
  expect(container.querySelector('input[name="photos"]')).toBeNull();
  expect(screen.queryByRole('combobox', { name: 'Phase' })).not.toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /Ajouter des photos - phase/ })).toHaveLength(3);
  expect(screen.getByRole('link', { name: 'Photos' })).toHaveAttribute('href', '#mission-photos');
  fireEvent.click(screen.getByRole('button', { name: 'Ajouter des photos - phase En cours' }));
  expect(screen.getByRole('dialog', { name: 'En cours' })).toBeInTheDocument();
  fireEvent.click(screen.getByText('Simuler la prise et envoyer'));
  await waitFor(() => expect(uploadMissionPhotos).toHaveBeenCalledWith('token', '42', expect.any(Array),
    expect.objectContaining({ phase: 'en_cours', label: '' })));
});

test('mobile keeps the galleries and export formats out of the way until opened', async () => {
  isMobileDevice.mockReturnValue(true);
  getMission.mockResolvedValue({
    mission: { id: 42, missionCode: 'TEST-42', statut: 'cree' },
    photos: [{ id: 1, phase: 'avant', url: '/photo.jpg', label: 'Face avant' }],
  });
  downloadMissionPdfBlob.mockRejectedValue(new Error('Export indisponible'));
  downloadMissionPhotosZipBlob.mockRejectedValue(new Error('Export indisponible'));
  open();
  const phase = await screen.findByRole('button', { name: 'Avant 1 photo' });
  expect(phase).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('button', { name: /Ouvrir la photo|Telecharger.*en (PDF|ZIP)/ })).not.toBeInTheDocument();
  fireEvent.click(phase);
  expect(phase).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByRole('button', { name: /Ouvrir la photo/ })).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /Ajouter des photos - phase/ })).toHaveLength(3);

  fireEvent.click(screen.getByRole('button', { name: 'Exporter' }));
  const scope = screen.getByRole('combobox', { name: 'Photos à exporter' });
  expect(scope).toHaveValue('toutes');
  expect(screen.queryByRole('option', { name: 'En cours' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Telecharger toutes les photos en PDF' }));
  await waitFor(() => expect(scope).toBeEnabled());
  expect(downloadMissionPdfBlob).toHaveBeenCalledWith('token', '42', 'photos-report', { queryParams: null });
  fireEvent.change(scope, { target: { value: 'avant' } });
  fireEvent.click(screen.getByRole('button', { name: 'Telecharger les photos de la phase Avant en ZIP' }));
  await waitFor(() => expect(scope).toBeEnabled());
  expect(downloadMissionPhotosZipBlob).toHaveBeenCalledWith('token', '42', 'avant');
});

test('users without attachment permissions have no mobile camera buttons', async () => {
  isMobileDevice.mockReturnValue(true);
  useAuth.mockReturnValue({ token: 'token', isManager: false, isAgent: true, user: { id: 8 } });
  open();
  await screen.findByRole('heading', { name: 'Photos', exact: true });
  expect(screen.queryByRole('button', { name: /Ajouter des photos - phase/ })).not.toBeInTheDocument();
});
