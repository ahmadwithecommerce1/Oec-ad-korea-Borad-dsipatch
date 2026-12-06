import React, { useState, useRef } from 'react';
import { ref, push, set, update, remove } from 'firebase/database';
import {
  UploadCloud,
  FileText,
  Cloud,
  Image as ImageIcon,
  Trash2,
  Pencil,
  Search,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  X,
  Save,
} from 'lucide-react';
import { db } from '../firebase';
import { GalleryCategory, GalleryMediaType, WebsiteGalleryItem } from '../types';

interface WebsiteGallerySectionProps {
  items: WebsiteGalleryItem[];
  isLoading: boolean;
  showToast: (text: string, type?: 'success' | 'error') => void;
}

const MAX_BASE64_BYTES = 1024 * 1024; // 1MB strict cap for RTDB Base64 conversion
const DRIVE_ID_REGEX = /^[a-zA-Z0-9_-]{10,}$/;

const GALLERY_CATEGORIES: { value: GalleryCategory; label: string }[] = [
  { value: 'Results & Pass Lists', label: 'Results & Pass Lists (for PDFs)' },
  { value: 'Photos', label: 'Photos (for images)' },
  { value: 'Videos', label: 'Videos' },
];

function getTodayDateString(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function extractGoogleDriveFileId(rawUrl: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'drive.google.com' && host !== 'docs.google.com') {
    return null;
  }

  // Folder URLs cannot be converted to a direct file uc?export=view URL
  if (parsed.pathname.includes('/folders/')) {
    return null;
  }

  // Matches /file/d/<FILE_ID>/... or /document/d/<FILE_ID>/... etc.
  const dMatch = parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
  if (dMatch?.[1] && DRIVE_ID_REGEX.test(dMatch[1])) {
    return dMatch[1];
  }

  // Matches ?id=<FILE_ID> (open?id=..., uc?id=..., uc?export=view&id=...)
  const idParam = parsed.searchParams.get('id');
  if (idParam && DRIVE_ID_REGEX.test(idParam)) {
    return idParam;
  }

  return null;
}

export function convertToDirectDriveUrl(rawUrl: string): string | null {
  const fileId = extractGoogleDriveFileId(rawUrl);
  return fileId ? `https://drive.google.com/uc?export=view&id=${fileId}` : null;
}

function isSafeImageDataUrl(val?: string): boolean {
  return typeof val === 'string' && /^data:image\/(png|jpeg|jpg|webp|gif|avif|bmp);base64,/i.test(val);
}

function isSafePdfDataUrl(val?: string): boolean {
  return typeof val === 'string' && /^data:application\/pdf;base64,/i.test(val);
}

function isSafeDriveUrl(val?: string): boolean {
  if (typeof val !== 'string') return false;
  try {
    const parsed = new URL(val);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname.toLowerCase() === 'drive.google.com' ||
        parsed.hostname.toLowerCase() === 'docs.google.com')
    );
  } catch {
    return false;
  }
}

export const WebsiteGallerySection: React.FC<WebsiteGallerySectionProps> = ({
  items,
  isLoading,
  showToast,
}) => {
  // Form fields
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<GalleryCategory>('Photos');
  const [date, setDate] = useState(getTodayDateString());
  const [driveInput, setDriveInput] = useState('');
  const [convertedDriveUrl, setConvertedDriveUrl] = useState('');

  // File drop / Base64 states
  const [isDragging, setIsDragging] = useState(false);
  const [mediaType, setMediaType] = useState<GalleryMediaType | null>(null);
  const [base64Data, setBase64Data] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState<number>(0);
  const [largeFileWarning, setLargeFileWarning] = useState<string | null>(null);

  // Save, Edit, Delete, Filter states
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [editingItem, setEditingItem] = useState<WebsiteGalleryItem | null>(null);
  const [itemToDelete, setItemToDelete] = useState<WebsiteGalleryItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | GalleryCategory>('ALL');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const driveInputRef = useRef<HTMLInputElement | null>(null);

  const resetForm = () => {
    setEditingItem(null);
    setTitle('');
    setCategory('Photos');
    setDate(getTodayDateString());
    setDriveInput('');
    setConvertedDriveUrl('');
    setMediaType(null);
    setBase64Data('');
    setFileName('');
    setFileSize(0);
    setLargeFileWarning(null);
    setFormError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSelectedFile = (file: File) => {
    setFormError(null);
    setSuccessBanner(null);
    setLargeFileWarning(null);

    const isImage = file.type.startsWith('image/');
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

    if (!isImage && !isPdf) {
      setFormError('Unsupported file type. Please drop an image (image/*) or PDF (application/pdf).');
      return;
    }

    // Clear Google Drive selection if user drops a new file
    setDriveInput('');
    setConvertedDriveUrl('');
    setFileName(file.name);
    setFileSize(file.size);

    if (!title.trim()) {
      const stripped = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
      setTitle(stripped);
    }

    if (isPdf) {
      setCategory('Results & Pass Lists');
    } else if (isImage) {
      setCategory('Photos');
    }

    // Enforce < 1MB limit for Base64 conversion
    if (file.size >= MAX_BASE64_BYTES) {
      setMediaType(isPdf ? 'pdf' : 'image');
      setBase64Data('');
      setLargeFileWarning(
        `"${file.name}" is ${formatBytes(file.size)} (1MB or larger). Base64 conversion is limited to small files under 1MB — please upload it to Google Drive and paste the Google Drive link below.`
      );
      return;
    }

    if (isPdf) {
      setLargeFileWarning(
        `PDF selected (${formatBytes(file.size)}). For larger PDFs or faster website loading, using a Google Drive link is strongly recommended.`
      );
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        setFormError('Could not read file contents. Try another file or paste a Google Drive link.');
        return;
      }
      setMediaType(isPdf ? 'pdf' : 'image');
      setBase64Data(result);
    };
    reader.onerror = () => {
      setFormError('Failed to read the selected file.');
    };
    reader.readAsDataURL(file);
  };

  const handleDriveLinkChange = (rawVal: string) => {
    setDriveInput(rawVal);
    setFormError(null);
    setSuccessBanner(null);

    const trimmed = rawVal.trim();
    if (!trimmed) {
      setConvertedDriveUrl('');
      if (mediaType === 'drive') {
        setMediaType(null);
      }
      return;
    }

    const directUrl = convertToDirectDriveUrl(trimmed);
    if (directUrl) {
      setConvertedDriveUrl(directUrl);
      setMediaType('drive');
      setBase64Data('');
      setLargeFileWarning(null);
    } else {
      setConvertedDriveUrl('');
    }
  };

  const handleSaveToGallery = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSuccessBanner(null);

    if (!title.trim()) {
      setFormError('Please enter a Title for this gallery item.');
      return;
    }

    const trimmedDrive = driveInput.trim();
    const resolvedDriveUrl = trimmedDrive ? convertToDirectDriveUrl(trimmedDrive) : null;

    if (trimmedDrive && !resolvedDriveUrl) {
      setFormError(
        'Invalid Google Drive file link. Paste a standard Google Drive file URL (e.g., https://drive.google.com/file/d/FILE_ID/view).'
      );
      return;
    }

    let finalMediaType: GalleryMediaType | null = null;
    if (resolvedDriveUrl) {
      finalMediaType = 'drive';
    } else if (mediaType === 'image' && base64Data) {
      finalMediaType = 'image';
    } else if (mediaType === 'pdf' && base64Data) {
      finalMediaType = 'pdf';
    } else if (editingItem && editingItem.mediaType !== 'drive' && editingItem.base64Data) {
      finalMediaType = editingItem.mediaType;
    }

    if (!finalMediaType) {
      setFormError(
        largeFileWarning
          ? 'Files 1MB or larger cannot be stored as Base64. Paste a Google Drive link to save this item.'
          : 'Please drag and drop an image/PDF (under 1MB) or paste a Google Drive link.'
      );
      return;
    }

    setIsSaving(true);
    const now = Date.now();
    const payload: Record<string, any> = {
      title: title.trim(),
      category,
      mediaType: finalMediaType,
      date: date || getTodayDateString(),
      timestamp: now,
      updatedAt: now,
    };

    if (finalMediaType === 'drive') {
      payload.driveUrl = resolvedDriveUrl;
      payload.base64Data = null;
    } else {
      payload.base64Data = base64Data;
      payload.driveUrl = null;
      if (fileName) payload.fileName = fileName;
      if (fileSize) payload.fileSize = fileSize;
    }

    try {
      if (editingItem) {
        await update(ref(db, `website_gallery/${editingItem.id}`), payload);
        const msg = `Updated "${payload.title}" in /website_gallery.`;
        setSuccessBanner(msg);
        showToast(msg);
      } else {
        const newRef = push(ref(db, 'website_gallery'));
        await set(newRef, {
          ...payload,
          createdAt: now,
        });
        const msg = `Saved "${payload.title}" (${finalMediaType.toUpperCase()}) to /website_gallery.`;
        setSuccessBanner(msg);
        showToast(msg);
      }
      resetForm();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save item to Firebase RTDB.';
      setFormError(msg);
      showToast(msg, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartEdit = (item: WebsiteGalleryItem) => {
    setEditingItem(item);
    setTitle(item.title || '');
    setCategory(item.category || 'Photos');
    setDate(item.date || getTodayDateString());
    setMediaType(item.mediaType);
    setFileName(item.fileName || '');
    setFileSize(item.fileSize || 0);
    setLargeFileWarning(null);
    setFormError(null);
    setSuccessBanner(null);

    if (item.mediaType === 'drive' && item.driveUrl) {
      setDriveInput(item.driveUrl);
      setConvertedDriveUrl(item.driveUrl);
      setBase64Data('');
    } else {
      setDriveInput('');
      setConvertedDriveUrl('');
      setBase64Data(item.base64Data || '');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmDelete = async () => {
    if (!itemToDelete) return;
    setIsDeleting(true);
    try {
      await remove(ref(db, `website_gallery/${itemToDelete.id}`));
      showToast(`Deleted "${itemToDelete.title}" from /website_gallery.`);
      if (editingItem?.id === itemToDelete.id) {
        resetForm();
      }
      setItemToDelete(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete gallery item.';
      showToast(msg, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredItems = items.filter((item) => {
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (item.title || '').toLowerCase().includes(q) ||
      (item.fileName || '').toLowerCase().includes(q) ||
      (item.category || '').toLowerCase().includes(q);
    const matchesCat = categoryFilter === 'ALL' || item.category === categoryFilter;
    return matchesSearch && matchesCat;
  });

  const imageCount = items.filter((i) => i.mediaType === 'image').length;
  const pdfCount = items.filter((i) => i.mediaType === 'pdf').length;
  const driveCount = items.filter((i) => i.mediaType === 'drive').length;

  return (
    <div className="space-y-6">
      {/* Upload Card */}
      <section className="bg-[#13161b] border border-zinc-800/90 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-800/80">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <UploadCloud className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white font-display tracking-tight">
                {editingItem ? `Edit Gallery Item: ${editingItem.title}` : 'Website Gallery Upload'}
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Drag &amp; drop Images/PDFs (under 1MB) or link Google Drive files directly to{' '}
                <span className="font-mono text-emerald-400">/website_gallery</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums text-zinc-400">
            <span className="text-emerald-400">{imageCount} Images</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-400">{pdfCount} PDFs</span>
            <span aria-hidden="true">·</span>
            <span className="text-zinc-300">{driveCount} Drive Links</span>
            {editingItem && (
              <button
                type="button"
                onClick={resetForm}
                className="px-3 py-1.5 text-xs font-sans font-medium text-zinc-300 hover:text-white bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>
        </div>

        {successBanner && (
          <div
            role="status"
            className="px-4 py-3 rounded-lg bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 text-xs flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{successBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessBanner(null)}
              className="text-emerald-400 hover:text-white cursor-pointer"
              aria-label="Dismiss success notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="px-4 py-3 rounded-lg bg-red-950/50 border border-red-500/40 text-red-300 text-xs flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSaveToGallery} className="space-y-5">
          {/* Metadata Row: Title, Category Dropdown, Date */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-5 space-y-1.5">
              <label htmlFor="gallery-title" className="block text-xs font-medium text-zinc-300">
                Title <span className="text-emerald-400">*</span>
              </label>
              <input
                id="gallery-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., EPS-TOPIK 2026 Pass List or Batch 14 Orientation"
                className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none transition-colors"
              />
            </div>

            <div className="md:col-span-4 space-y-1.5">
              <label htmlFor="gallery-category" className="block text-xs font-medium text-zinc-300">
                Category <span className="text-emerald-400">*</span>
              </label>
              <select
                id="gallery-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as GalleryCategory)}
                className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg px-3.5 py-2.5 text-sm text-white outline-none cursor-pointer transition-colors"
              >
                {GALLERY_CATEGORIES.map((cat) => (
                  <option key={cat.value} value={cat.value}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3 space-y-1.5">
              <label htmlFor="gallery-date" className="block text-xs font-medium text-zinc-300">
                Date <span className="text-emerald-400">*</span>
              </label>
              <input
                id="gallery-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg px-3.5 py-2.5 text-sm text-white font-mono tabular-nums outline-none transition-colors"
              />
            </div>
          </div>

          {/* 1. Large Drag and Drop UI */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-300">Upload File (Images or PDFs)</span>
              <span className="text-zinc-500 font-mono">
                Accepts image/* &amp; application/pdf · Base64 limit &lt; 1MB
              </span>
            </div>

            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setIsDragging(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) {
                  handleSelectedFile(dropped);
                }
              }}
              className={`min-h-[168px] rounded-xl border-2 border-dashed p-6 flex flex-col items-center justify-center text-center transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                isDragging
                  ? 'border-emerald-400 bg-emerald-500/10'
                  : 'border-zinc-700 hover:border-emerald-500/60 bg-[#0c0e11]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => {
                  const selected = e.target.files?.[0];
                  if (selected) {
                    handleSelectedFile(selected);
                  }
                }}
                className="hidden"
              />

              <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mb-3">
                <UploadCloud className="w-5 h-5" />
              </div>

              <p className="text-sm font-semibold text-white">
                Drag and drop images or PDFs here, or click to browse
              </p>
              <p className="text-xs text-zinc-400 mt-1">
                Small images under 1MB are encoded directly · For large PDFs or videos, use a Google Drive link below
              </p>
            </div>
          </div>

          {/* 2. Google Drive Link Support */}
          <div className="space-y-1.5">
            <label htmlFor="gallery-drive-url" className="block text-xs font-medium text-zinc-300">
              Paste Google Drive Link (for large files)
            </label>
            <div className="relative">
              <Cloud className="w-4 h-4 text-emerald-400 absolute left-3.5 top-3 pointer-events-none" />
              <input
                id="gallery-drive-url"
                ref={driveInputRef}
                type="url"
                value={driveInput}
                onChange={(e) => handleDriveLinkChange(e.target.value)}
                onPaste={(e) => {
                  const pasted = e.clipboardData.getData('text');
                  if (pasted) {
                    setTimeout(() => handleDriveLinkChange(pasted), 20);
                  }
                }}
                placeholder="Paste Google Drive Link (for large files)"
                className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg pl-10 pr-24 py-2.5 text-sm text-white font-mono placeholder-zinc-500 outline-none transition-colors"
              />
              {driveInput && (
                <button
                  type="button"
                  onClick={() => handleDriveLinkChange('')}
                  className="absolute right-3 top-2 px-2 py-1 text-xs text-zinc-400 hover:text-white bg-zinc-800 rounded cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            {driveInput.trim() && !convertedDriveUrl && (
              <p className="text-xs text-red-400">
                Unrecognized Google Drive file URL. Use a file share link like{' '}
                <span className="font-mono">https://drive.google.com/file/d/FILE_ID/view</span>.
              </p>
            )}
          </div>

          {/* Warning for large files (>= 1MB) or PDF recommendation */}
          {largeFileWarning && (
            <div
              role="status"
              className="px-4 py-3 rounded-lg bg-amber-950/40 border border-amber-500/40 text-amber-300 text-xs flex items-start gap-2.5"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1 flex-1">
                <p>{largeFileWarning}</p>
                <button
                  type="button"
                  onClick={() => driveInputRef.current?.focus()}
                  className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 hover:underline cursor-pointer"
                >
                  Focus Google Drive Link Input
                </button>
              </div>
            </div>
          )}

          {/* 3. Live File / Drive Preview */}
          {(mediaType === 'image' && base64Data && isSafeImageDataUrl(base64Data)) ||
          (mediaType === 'pdf' && fileName) ||
          (mediaType === 'drive' && convertedDriveUrl) ? (
            <div className="bg-[#0c0e11] border border-zinc-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {mediaType === 'image' && isSafeImageDataUrl(base64Data) && (
                  <>
                    <div className="w-16 h-16 rounded-lg border border-zinc-700 overflow-hidden bg-black shrink-0 flex items-center justify-center">
                      <img
                        src={base64Data}
                        alt={title || fileName || 'Image preview'}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>Image Thumbnail Ready (Base64)</span>
                      </div>
                      <p className="text-sm font-medium text-white truncate mt-0.5">
                        {fileName || title}
                      </p>
                      {fileSize > 0 && (
                        <p className="text-xs font-mono tabular-nums text-zinc-400">
                          {formatBytes(fileSize)}
                        </p>
                      )}
                    </div>
                  </>
                )}

                {mediaType === 'pdf' && (
                  <>
                    <div className="w-14 h-14 rounded-lg border border-red-500/40 bg-red-500/15 shrink-0 flex items-center justify-center text-red-400">
                      <FileText className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-amber-400">
                        PDF Document Selected
                      </div>
                      <p className="text-sm font-medium text-white truncate mt-0.5">{fileName}</p>
                      <p className="text-xs font-mono tabular-nums text-zinc-400">
                        {formatBytes(fileSize)} · {base64Data ? 'Ready to save' : 'Needs Google Drive link (>1MB)'}
                      </p>
                    </div>
                  </>
                )}

                {mediaType === 'drive' && convertedDriveUrl && (
                  <>
                    <div className="w-14 h-14 rounded-lg border border-emerald-500/40 bg-emerald-500/15 shrink-0 flex items-center justify-center text-emerald-400">
                      <Cloud className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-emerald-400">
                        Google Drive Direct View Link Ready
                      </div>
                      <p className="text-xs font-mono text-zinc-200 break-all mt-0.5">
                        {convertedDriveUrl}
                      </p>
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setMediaType(null);
                  setBase64Data('');
                  setFileName('');
                  setFileSize(0);
                  setDriveInput('');
                  setConvertedDriveUrl('');
                  setLargeFileWarning(null);
                  if (fileInputRef.current) fileInputRef.current.value = '';
                }}
                className="px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-800 hover:bg-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Clear Media
              </button>
            </div>
          ) : null}

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isSaving}
              className="w-full sm:w-auto px-6 py-2.5 bg-emerald-500 hover:bg-emerald-400 active:bg-emerald-600 text-zinc-950 font-bold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{editingItem ? 'Update Gallery Item' : 'Save to Website Gallery'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Saved Gallery Items List (/website_gallery) */}
      <section className="bg-[#13161b] border border-zinc-800/90 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-zinc-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white font-display tracking-tight">
              Website Gallery Items ({items.length})
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Synced live with <span className="font-mono text-emerald-400">/website_gallery</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search title, category..."
                className="w-full bg-[#0c0e11] border border-zinc-800 focus:border-emerald-500 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center p-1 bg-[#0c0e11] border border-zinc-800 rounded-lg">
              {(['ALL', 'Results & Pass Lists', 'Photos', 'Videos'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {cat === 'ALL' ? 'All' : cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="divide-y divide-zinc-800/60">
          {isLoading && items.length === 0 ? (
            Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="p-5 flex items-center gap-4 animate-pulse">
                <div className="w-16 h-16 bg-zinc-800 rounded-lg shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-1/2 bg-zinc-800 rounded" />
                  <div className="h-3 w-1/3 bg-zinc-800 rounded" />
                </div>
              </div>
            ))
          ) : filteredItems.length === 0 ? (
            <div className="py-14 px-5 text-center">
              <p className="text-sm font-medium text-zinc-300">
                {items.length === 0 ? 'No media saved in /website_gallery yet' : 'No matching gallery items'}
              </p>
              <p className="text-xs text-zinc-500 mt-1">
                {items.length === 0
                  ? 'Drag and drop an image or PDF above, or paste a Google Drive link to publish.'
                  : 'Try adjusting your search or category filter.'}
              </p>
            </div>
          ) : (
            filteredItems.map((item) => {
              const hasValidImage = item.mediaType === 'image' && isSafeImageDataUrl(item.base64Data);
              const hasValidPdf = item.mediaType === 'pdf' && isSafePdfDataUrl(item.base64Data);
              const hasValidDrive = item.mediaType === 'drive' && isSafeDriveUrl(item.driveUrl);

              return (
                <div
                  key={item.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-zinc-800/25 transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-4 min-w-0 flex-1">
                    {hasValidImage ? (
                      <div className="w-16 h-16 rounded-lg bg-[#0c0e11] border border-zinc-800 overflow-hidden shrink-0">
                        <img
                          src={item.base64Data}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : item.mediaType === 'pdf' ? (
                      <div className="w-16 h-16 rounded-lg bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0">
                        <FileText className="w-6 h-6" />
                      </div>
                    ) : (
                      <div className="w-16 h-16 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                        <Cloud className="w-6 h-6" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className="font-semibold"
                          style={{
                            color:
                              item.mediaType === 'pdf'
                                ? '#f59e0b'
                                : '#10b981',
                          }}
                        >
                          {item.category}
                        </span>
                        <span className="text-zinc-600" aria-hidden="true">·</span>
                        <span className="font-mono uppercase text-zinc-400">{item.mediaType}</span>
                        <span className="text-zinc-600" aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-zinc-500">{item.date || '—'}</span>
                      </div>

                      <h3 className="text-sm sm:text-base font-bold text-white truncate">
                        {item.title}
                      </h3>

                      {item.fileName && (
                        <p className="text-xs font-mono text-zinc-400 truncate">{item.fileName}</p>
                      )}

                      {hasValidDrive && item.driveUrl && (
                        <a
                          href={item.driveUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-mono text-emerald-400 hover:text-emerald-300 hover:underline truncate max-w-md"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span className="truncate">{item.driveUrl}</span>
                        </a>
                      )}

                      {hasValidPdf && item.base64Data && (
                        <a
                          href={item.base64Data}
                          download={item.fileName || `${item.title}.pdf`}
                          className="inline-flex items-center gap-1 text-xs font-mono text-amber-400 hover:text-amber-300 hover:underline"
                        >
                          <FileText className="w-3 h-3 shrink-0" />
                          <span>Download PDF</span>
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStartEdit(item)}
                      className="p-2 text-zinc-400 hover:text-emerald-400 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                      title="Edit item"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setItemToDelete(item)}
                      className="p-2 text-zinc-400 hover:text-red-400 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
                      title="Delete item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Delete Confirmation Modal */}
      {itemToDelete && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#13161b] border border-zinc-800 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Delete Gallery Item?</h3>
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-zinc-400">
              Remove <strong className="text-white">{itemToDelete.title}</strong> from{' '}
              <span className="font-mono text-emerald-400">/website_gallery</span>?
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setItemToDelete(null)}
                className="px-4 py-2 text-xs font-medium text-zinc-300 hover:text-white bg-zinc-800 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-500 rounded-lg cursor-pointer"
              >
                {isDeleting ? 'Deleting...' : 'Delete Item'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WebsiteGallerySection;
