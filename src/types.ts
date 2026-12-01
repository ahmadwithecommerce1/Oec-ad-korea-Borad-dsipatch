export type DispatchStatus = 'Active' | 'Pending' | 'Inactive';

export type AdminTab = 'dashboard' | 'led-board' | 'gallery';

export type MediaCategory = 'Results' | 'Photos' | 'Videos';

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

export interface GalleryMediaItem {
  id: string;
  title: string;
  description: string;
  category: string;
  date: string;
  downloadURL: string;
  url?: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  storagePath: string;
  mediaType: 'image' | 'video' | 'pdf';
  createdAt: number;
  updatedAt?: number;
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
  flipIntervalSeconds: number;
  blinkRateSeconds: number;
  updatedAt?: number;
}
