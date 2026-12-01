export type DispatchStatus = 'Active' | 'Pending' | 'Inactive';

export type AdminTab = 'dashboard' | 'led-board';

export type BoardAngle =
  | 'Straight'
  | 'Tilted Left'
  | 'Tilted Right'
  | 'Curved perspective';

export type BoardAnimationEffect =
  | 'None'
  | 'Fade In/Out'
  | 'Slide Left'
  | 'Slide Right'
  | 'Flip'
  | 'Blink';

export type LedSpeedMode = 'Slow' | 'Normal' | 'Fast';

export interface SignalColors {
  active: string;
  pending: string;
  inactive: string;
}

export interface OECRecord {
  id: string;
  dataInfo: string;
  boardInfo: string;
  progress: string;
  status: DispatchStatus;
  oecNumber?: string;
  countryInfo?: string;
  updatedAt?: number;
  createdAt?: number;
  [key: string]: any;
}

export interface OECFormData {
  dataInfo: string;
  boardInfo: string;
  progress: string;
  status: DispatchStatus;
  oecNumber?: string;
  countryInfo?: string;
}

export interface LEDTheme {
  id: string;
  key: string;
  name: string;
  category: string;
  primaryColor: string;
  glowColor: string;
  dotColor: string;
  borderColor: string;
  badgeBg: string;
  textColor: string;
}

export interface BoardTheme {
  id: string;
  name: string;
  category: string;
  primaryColor: string;
  glowColor: string;
  dotColor: string;
  borderColor: string;
  badgeBg: string;
  textColor: string;
  headerAccent: string;
}

export interface BoardSettings {
  themeId: string;
  animationSpeed: number;
  animationSpeedMode?: LedSpeedMode;
  boardAngle?: BoardAngle;
  animationEffect?: BoardAnimationEffect;
  signalColors?: SignalColors;
  flipIntervalSeconds: number;
  blinkRateSeconds: number;
  updatedAt?: number;
}
