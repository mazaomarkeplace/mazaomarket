const websiteAccountUsernamePattern = /^(?:MM|MZ)-\d{4}$/;

export function getWebsiteAccountUsernameCandidates(username: string) {
  const normalized = username.trim().toUpperCase();
  if (!websiteAccountUsernamePattern.test(normalized)) return null;
  const alternatePrefix = normalized.startsWith("MM-") ? "MZ-" : "MM-";
  return [normalized, `${alternatePrefix}${normalized.slice(3)}`];
}

export function generateWebsiteAccountUsername() {
  return `MZ-${Math.floor(1000 + Math.random() * 9000)}`;
}
