/** All learner-facing speech uses one Live model. No implicit downgrade. */
export const LIVE_MODEL = 'gpt-live-1.2';
/** The browser and Live must agree on this SCTP channel before exchanging SDP. */
export const LIVE_DATA_CHANNEL_ID = 4;

/** Built-in Live voices. Keys are API identifiers, labels keep their original spelling. */
export const voiceNames = {
  yomna: 'Yomna',
  nader: 'Nader',
  pearl: 'Pearl',
  quartz: 'Quartz',
  ripple: 'Ripple',
  halo: 'Halo',
  vesper: 'Vesper',
  aabha: 'Aabha',
  willow: 'Willow',
  stone: 'Stone',
  gleam: 'Gleam',
  meridian: 'Meridian',
  bossa: 'Bossa',
  tempo: 'Tempo',
  beacon: 'Beacon',
  delta: 'Delta',
  cinder: 'Cinder',
  calandria: 'Calandria',
  compas: 'Compás',
  hornero: 'Hornero',
  luciernaga: 'Luciérnaga',
  destello: 'Destello',
  senda: 'Senda',
  lino: 'Lino',
  nuri: 'Nuri',
  juni: 'Juni',
  flitz: 'Flitz',
  brise: 'Brise',
  sillage: 'Sillage',
  nira: 'Nira',
  harema: 'Harema',
  shida: 'Shida',
  noeul: 'Noeul',
  sandeul: 'Sandeul',
  bailin: 'Bailin',
  tanyang: 'Tanyang',
  yaz: 'Yaz',
  orkun: 'Orkun',
} as const;
export type TutorVoice = keyof typeof voiceNames;
export const TUTOR_VOICES = Object.keys(voiceNames) as TutorVoice[];
export function isTutorVoice(value: unknown): value is TutorVoice {
  return typeof value === 'string' && Object.hasOwn(voiceNames, value);
}
