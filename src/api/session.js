export const getSessionToken = (token) => {
  if (!token) return token;
  return localStorage.getItem('gm_token') || token;
};
