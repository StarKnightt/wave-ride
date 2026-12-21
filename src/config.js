// URL options and quality tiers.
//   ?hud=0      no interface at all (recordings, checks)
//   ?q=low|high|film   force a quality tier
//   ?t=12.5     open frozen on that time
//   ?cam=dolphins with ?hud=0, hold on one moment of the film (names in film/film.js)
const params = new URLSearchParams(location.search);

const TIERS = {
  low: { fftSize: 128, oceanRings: 200, oceanSegments: 224, sheet: 0.6, march: 9, mirror: 8, spray: 0.45, cloudSize: [2048, 512], cloudSteps: 48, cloudTakes: 2, aniso: 4, maxPixels: 1280 * 720, maxDpr: 1.5, msaa: 4 },
  high: { fftSize: 256, oceanRings: 300, oceanSegments: 360, sheet: 1, march: 13, mirror: 12, spray: 1, cloudSize: [4096, 1024], cloudSteps: 80, cloudTakes: 4, aniso: 8, maxPixels: 1920 * 1080, maxDpr: 2, msaa: 4 },
  // the film is drawn frame by frame, so it can afford what real time cannot
  film: { fftSize: 512, oceanRings: 560, oceanSegments: 640, sheet: 1.4, march: 24, mirror: 20, spray: 1, cloudSize: [8192, 2048], cloudSteps: 128, cloudTakes: 4, aniso: 16, maxPixels: 3840 * 2160, maxDpr: 1, msaa: 4 },
};
const tierName = TIERS[params.get('q')] ? params.get('q') : 'high';

export const config = {
  params,
  tier: tierName,
  ...TIERS[tierName],
  hud: params.get('hud') !== '0',
  startTime: params.has('t') ? Number(params.get('t')) : null,
  cam: params.get('cam'),
};
