export const isMobileDevice = () => {
  if (typeof navigator === 'undefined') return false;
  return Boolean(navigator.userAgentData?.mobile ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
};
