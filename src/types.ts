export type DispatchStatus = 'Active' | 'Pending' | 'Inactive';

export type AdminTab = 'dashboard' | 'led-board' | 'video-manager';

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

export interface WebsiteVideoItem {
  id: string;
  youtubeId?: string;
  thumbnail?: string;
  type?: 'youtube';
  originalUrl?: string;
  videoUrl: string;
  videoId: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  authorName?: string;
  defaultTitle?: string;
  defaultDescription?: string;
  aiGenerated?: boolean;
  isPublished: boolean;
  timestamp: number;
  createdAt?: number;
  updatedAt?: number;
  publishedAt?: number | null;
}

export type GalleryCategory = 'Results & Pass Lists' | 'Photos' | 'Videos';

export type GalleryMediaType = 'image' | 'pdf' | 'drive';

export interface WebsiteGalleryItem {
  id: string;
  title: string;
  category: GalleryCategory;
  mediaType: GalleryMediaType;
  base64Data?: string;
  driveUrl?: string;
  fileName?: string;
  fileSize?: number;
  date: string;
  timestamp?: number;
  createdAt?: number;
  updatedAt?: number;
}
