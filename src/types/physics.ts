export type Language = 'bn' | 'en';

export type LabModule = 'inertia' | 'forces' | 'momentum';

export type InertiaExperiment = 'coin' | 'bus' | 'carpet';

export type CarpetSubMode = 'carpet' | 'umbrella';

export type InertiaType = 'rest' | 'motion' | 'equilibrium';

export type ForceId = 'all' | 'strong' | 'electromagnetic' | 'weak' | 'gravitational';

export interface FundamentalForceInfo {
  id: Exclude<ForceId, 'all'>;
  nameBn: string;
  nameEn: string;
  shortBn: string;
  shortEn: string;
  nicknameBn: string;
  nicknameEn: string;
  simpleIdeaBn: string;
  simpleIdeaEn: string;
  everydayBn: string;
  everydayEn: string;
  rankLabelBn: string;
  rankLabelEn: string;
  relativeStrengthLabel: string;
  logStrength: number; // 0 for 10^0, -2 for 10^-2, -13 for 10^-13, -39 for 10^-39
  rangeBn: string;
  rangeEn: string;
  targetLogScale: number; // slider exponent from -18 to +11
  particlesBn: string;
  particlesEn: string;
  carrierBn: string;
  carrierEn: string;
  roleBn: string;
  roleEn: string;
  accentHex: string;
  bgTintClass: string;
  borderClass: string;
  textClass: string;
}
