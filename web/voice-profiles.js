'use strict';
// Browser-native voice selection. No external TTS credentials or services are required by the app.
const VoiceProfiles = (() => {
  const profiles = {
    jarvis: { lang: 'en-GB', pitch: 0.85, rate: 1.0, names: [
      /microsoft.*ryan.*natural/i, /\bryan\b/i, /google uk english male/i,
      /\b(george|daniel|oliver|james|arthur)\b/i, /\bmale\b/i
    ] },
    ultron: { lang: 'en-US', pitch: 0.65, rate: 0.90, names: [
      /microsoft.*guy.*natural/i, /\b(christopher|davis|eric)\b.*natural/i,
      /\bguy\b/i, /\b(david|mark|alex|christopher|davis|eric|fred)\b/i, /\bmale\b/i
    ] }
  };
  const profile = mode => profiles[mode] || profiles.jarvis;
  const normalize = lang => String(lang || '').toLowerCase().replace(/_/g, '-');
  const base = lang => normalize(lang).split('-')[0];
  const language = (text, mode) => {
    const bn = (text.match(/[\u0980-\u09ff]/g) || []).length;
    const hi = (text.match(/[\u0900-\u097f]/g) || []).length;
    if (bn || hi) return bn >= hi ? 'bn-BD' : 'hi-IN';
    return profile(mode).lang;
  };
  function choose(voices, mode, lang, override = '') {
    const p = profile(mode), list = Array.from(voices || []);
    const matching = list.filter(v => base(v.lang) === base(lang));
    const manual = matching.find(v => v.name === override);
    if (manual) return manual;
    if (!matching.length) return null;
    const exact = matching.filter(v => normalize(v.lang) === normalize(lang));
    if (base(lang) === 'en') {
      for (const pool of [exact, matching]) {
        for (const pattern of p.names) {
          const v = pool.find(voice => pattern.test(voice.name));
          if (v) return v;
        }
      }
    }
    return exact.find(v => /natural|neural/i.test(v.name))
      || exact[0] || matching.find(v => /natural|neural/i.test(v.name)) || matching[0];
  }
  return { profile, language, choose };
})();
