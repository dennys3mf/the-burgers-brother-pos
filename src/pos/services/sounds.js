import { createPosSounds } from '../../../public/pos-sounds.js';

export const SOUND_PREF_KEY = 'pos-sound-enabled';

const posSounds = createPosSounds({
  fetchAudio: fileUrl => {
    const fileName = String(fileUrl).split('/').pop();
    return fetch(`/sounds/${fileName}`);
  },
});

export function readSoundPreference() {
  try {
    return localStorage.getItem(SOUND_PREF_KEY) !== '0';
  } catch {
    return true;
  }
}

export function writeSoundPreference(enabled) {
  try {
    localStorage.setItem(SOUND_PREF_KEY, enabled ? '1' : '0');
  } catch {}
}

export async function enablePosSound({ wait = true } = {}) {
  return posSounds.enable({ wait });
}

export function mutePosSound() {
  posSounds.mute();
}

export function isSoundEngineRunning() {
  return posSounds.isRunning();
}

export function playPosCue(cue, volume = 1, enabled = true) {
  if (!enabled) return false;
  return posSounds.play(cue, volume);
}

export function readyPosSound() {
  return posSounds.ready();
}
