import { isMobileDevice } from './isMobileDevice';

const agent = Object.getOwnPropertyDescriptor(navigator, 'userAgent');
const platform = Object.getOwnPropertyDescriptor(navigator, 'platform');
const touch = Object.getOwnPropertyDescriptor(navigator, 'maxTouchPoints');
afterEach(() => {
  for (const [name, descriptor] of [['userAgent', agent], ['platform', platform], ['maxTouchPoints', touch]]) {
    if (descriptor) Object.defineProperty(navigator, name, descriptor);
    else delete navigator[name];
  }
});

test.each(['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 'Mozilla/5.0 (Linux; Android 14; Pixel)'])('phone uses camera mode: %s', (value) => {
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value });
  expect(isMobileDevice()).toBe(true);
});

test('iPad desktop user agent still uses camera mode', () => {
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: 'Mozilla/5.0 (Macintosh)' });
  Object.defineProperty(navigator, 'platform', { configurable: true, value: 'MacIntel' });
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 5 });
  expect(isMobileDevice()).toBe(true);
});

test('a desktop, including a touchscreen Windows laptop, keeps file upload', () => {
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' });
  Object.defineProperty(navigator, 'platform', { configurable: true, value: 'Win32' });
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 5 });
  expect(isMobileDevice()).toBe(false);
});
