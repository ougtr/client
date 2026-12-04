import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import MissionPhotoCamera from './MissionPhotoCamera';

let getUserMedia;
let stop;
let stream;
let play;
let nextUrl;
const phase = { value: 'en_cours', label: 'En cours' };
beforeEach(() => {
  stop = jest.fn();
  stream = { getTracks: () => [{ stop }] };
  getUserMedia = jest.fn().mockResolvedValue(stream);
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  play = jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: jest.fn() });
  jest.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(new Blob(['photo'], { type: 'image/jpeg' })));
  nextUrl = 0;
  URL.createObjectURL = jest.fn(() => `blob:photo-${++nextUrl}`);
  URL.revokeObjectURL = jest.fn();
});
afterEach(() => jest.restoreAllMocks());

const openCamera = async (onUpload = jest.fn().mockResolvedValue({})) => {
  const result = render(<MissionPhotoCamera phase={phase} onUpload={onUpload} onClose={jest.fn()} />);
  await waitFor(() => expect(play).toHaveBeenCalled());
  const video = screen.getByLabelText('Apercu de la camera');
  Object.defineProperties(video, { videoWidth: { value: 1920 }, videoHeight: { value: 1440 } });
  fireEvent.loadedMetadata(video);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Prendre une photo' })).toBeEnabled());
  return { ...result, onUpload };
};
const capture = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Prendre une photo' })); });

test('opening a phase requests only the rear camera, with no gallery picker', async () => {
  const { container } = await openCamera();
  expect(getUserMedia).toHaveBeenCalledWith(expect.objectContaining({ audio: false, video: expect.objectContaining({ facingMode: { ideal: 'environment' } }) }));
  expect(screen.getByRole('dialog')).toHaveAccessibleName('Photos : En cours');
  expect(container.querySelector('input[type="file"]')).toBeNull();
});

test('capture is limited to ten images, sends the phase and allows another batch', async () => {
  const { onUpload } = await openCamera();
  for (let i = 0; i < 10; i++) await capture();
  expect(screen.getByRole('button', { name: 'Prendre une photo' })).toBeDisabled();
  expect(screen.getAllByRole('img')).toHaveLength(10);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Envoyer (10)' })); });
  const [files, selectedPhase, progress] = onUpload.mock.calls[0];
  expect(files).toHaveLength(10);
  expect(files.every((file) => file instanceof File && file.type === 'image/jpeg')).toBe(true);
  expect(selectedPhase).toBe('en_cours');
  expect(progress).toEqual(expect.any(Function));
  expect(screen.queryAllByRole('img')).toHaveLength(0);
  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(10);
  await capture();
  expect(screen.getByRole('button', { name: 'Envoyer (1)' })).toBeEnabled();
});

test('a photo can be removed and camera resources are released on close', async () => {
  const { unmount } = await openCamera();
  await capture();
  fireEvent.click(screen.getByRole('button', { name: 'Retirer la photo 1' }));
  expect(screen.queryAllByRole('img')).toHaveLength(0);
  await capture();
  unmount();
  expect(stop).toHaveBeenCalled();
  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
});

test('partial upload failures keep only the images that remain to be sent', async () => {
  const onUpload = jest.fn().mockRejectedValue(Object.assign(new Error('Network error'), { uploadedCount: 1 }));
  await openCamera(onUpload);
  await capture();
  await capture();
  const second = screen.getByAltText('Prise 2').getAttribute('src');
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Envoyer (2)' })); });
  expect(screen.getByRole('alert')).toHaveTextContent('1/2 photos envoyees');
  expect(screen.getAllByRole('img')).toHaveLength(1);
  expect(screen.getByRole('img')).toHaveAttribute('src', second);
});

test('camera permission failures show an explanation without a gallery fallback', async () => {
  getUserMedia.mockRejectedValue(Object.assign(new Error('Denied'), { name: 'NotAllowedError' }));
  const { container } = render(<MissionPhotoCamera phase={phase} onUpload={jest.fn()} onClose={jest.fn()} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Acces a la camera refuse');
  expect(container.querySelector('input[type="file"]')).toBeNull();
});

test('a camera permission request resolved after unmount does not leave a running camera', async () => {
  let resolvePermission;
  getUserMedia.mockImplementation(() => new Promise((resolve) => { resolvePermission = resolve; }));
  const { unmount } = render(<MissionPhotoCamera phase={phase} onUpload={jest.fn()} onClose={jest.fn()} />);
  unmount();
  await act(async () => { resolvePermission(stream); });
  expect(stop).toHaveBeenCalledTimes(1);
  expect(play).not.toHaveBeenCalled();
});

test('an insecure connection cannot start the camera', async () => {
  Object.defineProperty(window, 'isSecureContext', { configurable: true, value: false });
  render(<MissionPhotoCamera phase={phase} onUpload={jest.fn()} onClose={jest.fn()} />);
  expect(screen.getByRole('alert')).toHaveTextContent('HTTPS');
  expect(getUserMedia).not.toHaveBeenCalled();
});
