import { request } from './http';
import { uploadMissionPhotos, updateMissionPhotoLabel } from './missions';

jest.mock('./http', () => ({ request: jest.fn() }));
beforeEach(() => request.mockReset());
const files = (count) => Array.from({ length: count }, (_, index) => new File(['photo'], `${index}.jpg`, { type: 'image/jpeg' }));

test('40 photos upload in batches of five with optional labels and progress', async () => {
  request.mockResolvedValue({ photos: [], mission: { id: 42 } });
  const onProgress = jest.fn();
  const onBatchSaved = jest.fn();
  await uploadMissionPhotos('token', 42, files(40), { phase: 'en_cours', onProgress, onBatchSaved });
  expect(request).toHaveBeenCalledTimes(8);
  request.mock.calls.forEach(([url, options]) => {
    expect(url).toBe('/missions/42/photos');
    expect(options.body.getAll('photos')).toHaveLength(5);
    expect(options.body.get('label')).toBe('');
    expect(options.body.get('phase')).toBe('en_cours');
  });
  expect(onProgress).toHaveBeenLastCalledWith(40, 40);
  expect(onBatchSaved).toHaveBeenCalledTimes(8);
});

test('partial failures report saved files so only remaining photos are retried', async () => {
  request.mockResolvedValueOnce({ photos: [] }).mockRejectedValueOnce(new Error('Network error'));
  await expect(uploadMissionPhotos('token', 42, files(12), { phase: 'avant' })).rejects.toMatchObject({ uploadedCount: 5 });
  expect(request).toHaveBeenCalledTimes(2);
});

test('large images are split to keep combined requests below the proxy limit', async () => {
  request.mockResolvedValue({ photos: [] });
  const selection = files(2);
  selection.forEach((file) => Object.defineProperty(file, 'size', { value: 7 * 1024 * 1024 }));
  await uploadMissionPhotos('token', 42, selection);
  expect(request).toHaveBeenCalledTimes(2);
  request.mock.calls.forEach(([, options]) => expect(options.body.getAll('photos')).toHaveLength(1));
});

test('invalid file counts are refused without an upload request', async () => {
  await expect(uploadMissionPhotos('token', 42, files(41))).rejects.toThrow('40');
  await expect(uploadMissionPhotos('token', 42, [])).rejects.toThrow('40');
  expect(request).not.toHaveBeenCalled();
});

test('per-photo label update sends an empty label without changing other photo fields', async () => {
  request.mockResolvedValue({ id: 7, label: null });
  await updateMissionPhotoLabel('token', 42, 7, '');
  expect(request).toHaveBeenCalledWith('/missions/42/photos/7', { method: 'PATCH', body: { label: '' }, token: 'token' });
});
