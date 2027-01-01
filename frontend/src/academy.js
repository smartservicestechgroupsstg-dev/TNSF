export const ACADEMY_NAME = 'Dr. Anu Keerthana Academy';
export const ACADEMY_PATH = '/academy';

// Profiles have no slug. Ignore punctuation in "Dr." and extra spaces, but
// never substitute a different academy when this profile is unpublished.
export function isAnuAcademy(profile) {
  const normalize = name => name.trim().replace(/^dr\.\s*/i, 'Dr ').replace(/\s+/g, ' ').toLowerCase();
  return normalize(profile.name || '') === normalize(ACADEMY_NAME);
}
