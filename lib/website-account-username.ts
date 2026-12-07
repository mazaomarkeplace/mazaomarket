const websiteAccountUsernamePattern = /^MZ-\d{4}$/;

export function normalizeWebsiteAccountUsername(username: string) {
  const normalized = username.trim().toUpperCase();
  return websiteAccountUsernamePattern.test(normalized) ? normalized : null;
}

export function generateWebsiteAccountUsername() {
  return `MZ-${Math.floor(1000 + Math.random() * 9000)}`;
}
