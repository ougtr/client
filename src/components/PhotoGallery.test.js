import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import PhotoGallery from './PhotoGallery';

jest.mock('../api/http', () => ({ ASSET_URL: 'http://localhost:4000' }));
const photo = { id: 7, missionId: 42, url: '/uploads/42/photo.jpg', phase: 'avant', label: null };
const labels = ['Face avant', 'Face arriere'];

const openPreview = () => fireEvent.click(screen.getByRole('button', { name: /Ouvrir la photo/ }));
const editLabel = () => fireEvent.click(screen.getByRole('button', { name: 'Modifier le libellé' }));

test('editing controls are available only in the preview', async () => {
  const onUpdateLabel = jest.fn().mockResolvedValue({});
  render(<PhotoGallery photos={[photo]} labels={labels} canEditLabel onUpdateLabel={onUpdateLabel} />);
  expect(screen.queryByRole('button', { name: 'Modifier le libellé' })).not.toBeInTheDocument();
  openPreview();
  editLabel();
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Face avant' } });
  fireEvent.click(screen.getByText('Enregistrer'));
  await waitFor(() => expect(onUpdateLabel).toHaveBeenCalledWith(photo, 'Face avant'));
  await waitFor(() => expect(screen.queryByRole('combobox')).not.toBeInTheDocument());
});

test('an existing label may be cleared', async () => {
  const onUpdateLabel = jest.fn().mockResolvedValue({});
  const labelled = { ...photo, label: 'Face avant' };
  render(<PhotoGallery photos={[labelled]} labels={labels} canEditLabel onUpdateLabel={onUpdateLabel} />);
  openPreview();
  editLabel();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '' } });
  fireEvent.click(screen.getByText('Enregistrer'));
  await waitFor(() => expect(onUpdateLabel).toHaveBeenCalledWith(labelled, ''));
});

test('read-only users cannot edit labels', () => {
  render(<PhotoGallery photos={[photo]} onUpdateLabel={jest.fn()} />);
  expect(screen.getByText('Sans libellé')).toBeInTheDocument();
  openPreview();
  expect(screen.queryByText('Modifier le libellé')).not.toBeInTheDocument();
});

test('errors keep the editor open for correction', async () => {
  render(<PhotoGallery photos={[photo]} labels={labels} canEditLabel onUpdateLabel={jest.fn().mockRejectedValue(new Error('Enregistrement impossible'))} />);
  openPreview();
  editLabel();
  fireEvent.click(screen.getByText('Enregistrer'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Enregistrement impossible');
  expect(screen.getByRole('combobox')).toBeEnabled();
});

test('deletion is available only in the preview and requires confirmation', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
  const onDelete = jest.fn().mockResolvedValue({});
  try {
    render(<PhotoGallery photos={[photo]} canDelete onDelete={onDelete} />);
    expect(screen.queryByRole('button', { name: 'Supprimer' })).not.toBeInTheDocument();
    openPreview();
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    expect(onDelete).toHaveBeenCalledWith(photo);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Supprimer' })).toBeEnabled());
  } finally {
    confirm.mockRestore();
  }
});
