'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Swal from 'sweetalert2';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  File as FileIcon,
  FileImage,
  FilePlus,
  FileSpreadsheet,
  FileText,
  Folder,
  HardDrive,
  Home,
  LayoutGrid,
  Loader2,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Search,
  Settings,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { SessionUser } from '@/lib/auth';
import type { UserFileDTO } from '@/lib/files';
import LabelInput from './LabelInput';

interface HomeDashboardProps {
  user: SessionUser;
}

type NavKey = 'home' | 'whatsapp' | 'google-drive' | 'settings';

interface WhatsAppBotLog {
  id: string;
  timestamp: string;
  type: 'info' | 'incoming' | 'reply' | 'ignored' | 'error';
  message: string;
}

interface WhatsAppState {
  status: 'disconnected' | 'connecting' | 'qr' | 'connected';
  qrDataUrl: string | null;
  phoneNumber: string | null;
  displayName: string | null;
  profilePicUrl: string | null;
  logs: WhatsAppBotLog[];
}

interface GoogleDriveStatus {
  configured: boolean;
  connected: boolean;
  email?: string;
  name?: string;
  folderId?: string;
}

function showToast(icon: 'success' | 'error', title: string) {
  void Swal.fire({
    toast: true,
    position: 'top-end',
    icon,
    title,
    showConfirmButton: false,
    timer: 3200,
    timerProgressBar: true,
  });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatUploadedAt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderMimeIcon(mimeType: string, size = 16) {
  if (mimeType.startsWith('image/')) return <FileImage size={size} />;
  if (mimeType.includes('spreadsheet') || mimeType.includes('excel') || mimeType.includes('csv')) {
    return <FileSpreadsheet size={size} />;
  }
  if (mimeType.includes('pdf') || mimeType.includes('text') || mimeType.includes('word')) {
    return <FileText size={size} />;
  }
  return <FileIcon size={size} />;
}

function getFileTypeLabel(mimeType: string, fileName: string): string {
  const extMatch = fileName.match(/\.([a-zA-Z0-9]{1,8})$/);
  if (extMatch) return extMatch[1].toUpperCase();
  if (mimeType.startsWith('image/')) return 'IMG';
  if (mimeType.includes('pdf')) return 'PDF';
  if (mimeType.includes('spreadsheet') || mimeType.includes('excel')) return 'SHEET';
  if (mimeType.includes('csv')) return 'CSV';
  if (mimeType.includes('word') || mimeType.includes('text')) return 'DOC';
  return 'FILE';
}

function getFileBadgeTone(mimeType: string): 'green' | 'blue' | 'purple' | 'amber' {
  if (mimeType.includes('spreadsheet') || mimeType.includes('excel') || mimeType.includes('csv')) {
    return 'green';
  }
  if (mimeType.startsWith('image/')) return 'purple';
  if (mimeType.includes('pdf')) return 'amber';
  return 'blue';
}

export default function HomeDashboard({ user }: HomeDashboardProps) {
  const router = useRouter();
  const modalFileInputRef = useRef<HTMLInputElement>(null);

  const [activeNav, setActiveNav] = useState<NavKey>('home');
  const [categoryQuery, setCategoryQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedSubCategory, setSelectedSubCategory] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains('dark'));
  }, []);

  function toggleTheme() {
    setIsDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      try {
        localStorage.setItem('wallary-theme', next ? 'dark' : 'light');
      } catch {
        // Ignore storage errors in restricted environments.
      }
      return next;
    });
  }

  const [files, setFiles] = useState<UserFileDTO[]>([]);
  const [filesLoading, setFilesLoading] = useState(true);

  const [driveStatus, setDriveStatus] = useState<GoogleDriveStatus>({
    configured: true,
    connected: false,
  });
  const [driveLoading, setDriveLoading] = useState(true);

  // Add File Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [fileNameInput, setFileNameInput] = useState('');
  const [categoryInput, setCategoryInput] = useState('');
  const [subCategoryInput, setSubCategoryInput] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [waState, setWaState] = useState<WhatsAppState>({
    status: 'disconnected',
    qrDataUrl: null,
    phoneNumber: null,
    displayName: null,
    profilePicUrl: null,
    logs: [],
  });
  const [waActionLoading, setWaActionLoading] = useState(false);
  const [waError, setWaError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const navParam = params.get('nav');
    const driveParam = params.get('drive');
    const driveError = params.get('drive_error');

    if (navParam === 'google-drive') {
      setActiveNav('google-drive');
    }
    if (driveParam === 'connected') {
      showToast('success', 'Google Drive connected!');
    } else if (driveError) {
      const errorText =
        driveError === 'not_configured'
          ? 'Google Drive Connection Error.'
          : `Could not connect Google Drive: ${driveError}`;
      showToast('error', errorText);
    }

    if (navParam || driveParam || driveError) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    fetch('/api/google-drive/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setDriveStatus(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setDriveLoading(false);
      });

    fetch('/api/files')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.files) {
          setFiles(data.files);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setFilesLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/whatsapp/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setWaState(data);
        }
      })
      .catch(() => {});

    const eventSource = new EventSource('/api/whatsapp/events');
    eventSource.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as WhatsAppState;
        if (active) {
          setWaState(parsed);
        }
      } catch {
        // Ignore malformed SSE payload
      }
    };

    return () => {
      active = false;
      eventSource.close();
    };
  }, []);

  const userInitials = useMemo(() => getInitials(user.name), [user.name]);

  // Group real uploaded files into dynamic categories (no static data)
  const categories = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        subCategorySet: Set<string>;
        fileCount: number;
        latestAt: string;
      }
    >();

    for (const file of files) {
      const catName = file.category.trim() || 'Uncategorized';
      const subName = file.subCategory.trim() || 'General';
      const existing = map.get(catName);
      if (!existing) {
        map.set(catName, {
          name: catName,
          subCategorySet: new Set([subName]),
          fileCount: 1,
          latestAt: file.uploadedAt,
        });
      } else {
        existing.subCategorySet.add(subName);
        existing.fileCount += 1;
        if (new Date(file.uploadedAt).getTime() > new Date(existing.latestAt).getTime()) {
          existing.latestAt = file.uploadedAt;
        }
      }
    }

    const q = categoryQuery.trim().toLowerCase();
    const list = Array.from(map.values()).map((entry) => ({
      name: entry.name,
      subCategoryCount: entry.subCategorySet.size,
      fileCount: entry.fileCount,
      latestAt: entry.latestAt,
    }));

    const filtered = q
      ? list.filter((cat) => {
          if (cat.name.toLowerCase().includes(q)) return true;
          return files.some(
            (f) =>
              (f.category.trim() || 'Uncategorized') === cat.name &&
              (f.subCategory.toLowerCase().includes(q) || f.fileName.toLowerCase().includes(q))
          );
        })
      : list;

    return filtered.sort((a, b) => a.name.localeCompare(b.name));
  }, [files, categoryQuery]);

  const subCategories = useMemo(() => {
    if (!selectedCategory) return [];
    const map = new Map<string, { name: string; fileCount: number; latestAt: string }>();

    for (const file of files) {
      const catName = file.category.trim() || 'Uncategorized';
      if (catName !== selectedCategory) continue;
      const subName = file.subCategory.trim() || 'General';
      const existing = map.get(subName);
      if (!existing) {
        map.set(subName, { name: subName, fileCount: 1, latestAt: file.uploadedAt });
      } else {
        existing.fileCount += 1;
        if (new Date(file.uploadedAt).getTime() > new Date(existing.latestAt).getTime()) {
          existing.latestAt = file.uploadedAt;
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [files, selectedCategory]);

  const subCategoryFiles = useMemo(() => {
    if (!selectedCategory || !selectedSubCategory) return [];
    return files
      .filter((f) => {
        const catName = f.category.trim() || 'Uncategorized';
        const subName = f.subCategory.trim() || 'General';
        return catName === selectedCategory && subName === selectedSubCategory;
      })
      .sort((a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime());
  }, [files, selectedCategory, selectedSubCategory]);

  const existingCategories = useMemo(() => {
    const set = new Set<string>();
    for (const file of files) {
      const cat = file.category.trim();
      if (cat) set.add(cat);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [files]);

  const existingSubCategories = useMemo(() => {
    const catFilter = categoryInput.trim().toLowerCase();
    const set = new Set<string>();
    for (const file of files) {
      const sub = file.subCategory.trim();
      if (!sub) continue;
      if (!catFilter || file.category.trim().toLowerCase() === catFilter) {
        set.add(sub);
      }
    }
    if (set.size === 0 && catFilter) {
      for (const file of files) {
        const sub = file.subCategory.trim();
        if (sub) set.add(sub);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [files, categoryInput]);

  // Keep selection valid if files are deleted
  useEffect(() => {
    if (selectedCategory && !files.some((f) => (f.category.trim() || 'Uncategorized') === selectedCategory)) {
      setSelectedCategory(null);
      setSelectedSubCategory(null);
      return;
    }
    if (
      selectedCategory &&
      selectedSubCategory &&
      !files.some(
        (f) =>
          (f.category.trim() || 'Uncategorized') === selectedCategory &&
          (f.subCategory.trim() || 'General') === selectedSubCategory
      )
    ) {
      setSelectedSubCategory(null);
    }
  }, [files, selectedCategory, selectedSubCategory]);

  function openAddModal(presetCategory?: string | null, presetSubCategory?: string | null) {
    setFileNameInput('');
    setCategoryInput(presetCategory ?? selectedCategory ?? '');
    setSubCategoryInput(presetSubCategory ?? selectedSubCategory ?? '');
    setSelectedFile(null);
    setModalError(null);
    setIsAddModalOpen(true);
  }

  function closeAddModal() {
    if (isUploading) return;
    setIsAddModalOpen(false);
    setModalError(null);
  }

  async function handleAddFileSubmit(e: React.FormEvent) {
    e.preventDefault();
    setModalError(null);

    if (!driveStatus.connected) {
      setModalError('Please connect your Google Drive on the Google Drive tab first.');
      return;
    }
    if (!fileNameInput.trim()) {
      setModalError('Please enter a file name.');
      return;
    }
    if (!categoryInput.trim()) {
      setModalError('Please enter a category.');
      return;
    }
    if (!subCategoryInput.trim()) {
      setModalError('Please enter a sub-category.');
      return;
    }
    if (!selectedFile) {
      setModalError('Please choose a file to upload.');
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('fileName', fileNameInput.trim());
      formData.append('category', categoryInput.trim());
      formData.append('subCategory', subCategoryInput.trim());
      formData.append('file', selectedFile);

      const res = await fetch('/api/google-drive/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to upload file to Google Drive.');
      }

      const savedFile: UserFileDTO = data.file;
      setFiles((prev) => [savedFile, ...prev]);
      setIsAddModalOpen(false);
      showToast('success', `Saved "${savedFile.fileName}" to Google Drive.`);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setIsUploading(false);
    }
  }

  async function handleDeleteFile(file: UserFileDTO) {
    const result = await Swal.fire({
      title: 'Delete file?',
      text: `"${file.fileName}" will be permanently deleted from your Google Drive.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#dc2626',
      confirmButtonText: 'Yes, delete it',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
    });

    if (!result.isConfirmed) return;

    setDeletingId(file.id);
    try {
      const res = await fetch(`/api/files/${encodeURIComponent(file.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete file.');
      }

      setFiles((prev) => prev.filter((item) => item.id !== file.id));
      await Swal.fire({
        title: 'Deleted!',
        text: `"${file.fileName}" was deleted from your Google Drive.`,
        icon: 'success',
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete file.';
      await Swal.fire({
        title: 'Delete failed',
        text: msg,
        icon: 'error',
      });
    } finally {
      setDeletingId(null);
    }
  }

  function handleConnectDrive() {
    window.location.href = '/api/google-drive/connect';
  }

  async function handleDisconnectDrive() {
    const result = await Swal.fire({
      title: 'Disconnect Google Drive?',
      text: 'You will need to reconnect Google Drive to upload or manage files.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#dc2626',
      confirmButtonText: 'Yes, disconnect',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
    });

    if (!result.isConfirmed) return;

    setDriveLoading(true);
    try {
      const res = await fetch('/api/google-drive/disconnect', { method: 'POST' });
      if (!res.ok) {
        throw new Error('Failed to disconnect Google Drive.');
      }
      setDriveStatus((prev) => ({ ...prev, connected: false, email: undefined, name: undefined }));
      showToast('success', 'Google Drive disconnected.');
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to disconnect Google Drive.');
    } finally {
      setDriveLoading(false);
    }
  }

  async function handleLogout() {
    const result = await Swal.fire({
      title: 'Log out?',
      text: 'Are you sure you want to log out of your account?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#dc2626',
      confirmButtonText: 'Yes, log out',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
    });

    if (!result.isConfirmed) return;

    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  async function handleConnectWhatsApp() {
    setWaActionLoading(true);
    setWaError(null);
    try {
      const res = await fetch('/api/whatsapp/connect', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to start WhatsApp connection.');
      }
      setWaState(data);
    } catch (err) {
      setWaError(err instanceof Error ? err.message : 'Failed to connect WhatsApp.');
    } finally {
      setWaActionLoading(false);
    }
  }

  async function handleDisconnectWhatsApp() {
    if (waState.status === 'connected') {
      const result = await Swal.fire({
        title: 'Disconnect WhatsApp?',
        text: 'Your WhatsApp connection will stop replying until you scan the QR code again.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#dc2626',
        cancelButtonColor: '#dc2626',
        confirmButtonText: 'Yes, disconnect',
        cancelButtonText: 'Cancel',
        reverseButtons: true,
      });

      if (!result.isConfirmed) return;
    }

    setWaActionLoading(true);
    setWaError(null);
    try {
      const res = await fetch('/api/whatsapp/disconnect', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to disconnect WhatsApp.');
      }
      setWaState(data);
      if (waState.status === 'connected') {
        showToast('success', 'WhatsApp disconnected.');
      }
    } catch (err) {
      setWaError(err instanceof Error ? err.message : 'Failed to disconnect WhatsApp.');
    } finally {
      setWaActionLoading(false);
    }
  }

  return (
    <div className="w-app">
      {/* Far-Left Icon Rail */}
      <aside className="w-rail" aria-label="Primary navigation">
        <div className="w-rail-top">
          <button
            type="button"
            className="w-rail-brand"
            onClick={() => setActiveNav('home')}
            title="Wallary"
            aria-label="Wallary Home"
          >
            <img src="/logo.png" alt="Wallary" className="w-rail-logo" />
          </button>

          <button
            type="button"
            className={`w-rail-btn ${activeNav === 'home' ? 'active' : ''}`}
            onClick={() => setActiveNav('home')}
            title="Home"
            aria-label="Home"
          >
            <Home size={20} />
          </button>

          <button
            type="button"
            className={`w-rail-btn ${activeNav === 'whatsapp' ? 'active' : ''}`}
            onClick={() => setActiveNav('whatsapp')}
            title="WhatsApp"
            aria-label="WhatsApp"
          >
            <img src="/whatsapp-icon.png" alt="WhatsApp" className="w-rail-icon-img" />
            {waState.status === 'connected' && <span className="w-rail-dot" />}
          </button>

          <button
            type="button"
            className={`w-rail-btn ${activeNav === 'google-drive' ? 'active' : ''}`}
            onClick={() => setActiveNav('google-drive')}
            title="Google Drive"
            aria-label="Google Drive"
          >
            <img src="/drive-icon.png" alt="Google Drive" className="w-rail-icon-img" />
            {driveStatus.connected && <span className="w-rail-dot" />}
          </button>
        </div>

        <div className="w-rail-bottom">
          <button
            type="button"
            className={`w-rail-btn ${activeNav === 'settings' ? 'active' : ''}`}
            onClick={() => setActiveNav('settings')}
            title="Settings"
            aria-label="Settings"
          >
            <Settings size={20} />
          </button>

          <button
            type="button"
            className="w-rail-btn"
            onClick={handleLogout}
            title="Logout"
            aria-label="Logout"
          >
            <LogOut size={20} />
          </button>
        </div>
      </aside>

      {/* Categories List Pane (WhatsApp-style) */}
      {activeNav === 'home' && (
        <aside className="w-list-pane" aria-label="Categories">
          <div className="w-list-header">
            <h2 className="w-list-title">Categories</h2>
            <button
              type="button"
              className="w-create-btn"
              onClick={() => openAddModal()}
              title="Add new document"
              aria-label="Add new document"
            >
              <FilePlus size={18} />
            </button>
          </div>

          <div className="w-list-search">
            <Search size={15} className="w-list-search-icon" />
            <input
              type="text"
              placeholder="Search categories or docs..."
              value={categoryQuery}
              onChange={(e) => setCategoryQuery(e.target.value)}
              aria-label="Search categories"
            />
          </div>

          <div className="w-chat-list">
            {filesLoading ? (
              <div className="w-chat-empty">
                <Loader2 size={18} className="w-spin" />
                <span>Loading categories...</span>
              </div>
            ) : categories.length === 0 ? (
              <div className="w-chat-empty">
                <span>
                  {categoryQuery.trim()
                    ? 'No matching categories found.'
                    : 'No categories yet. Click + above to upload your first document.'}
                </span>
              </div>
            ) : (
              categories.map((cat) => {
                const isActive = selectedCategory === cat.name;
                return (
                  <button
                    key={cat.name}
                    type="button"
                    className={`w-chat-item ${isActive ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedCategory(cat.name);
                      setSelectedSubCategory(null);
                    }}
                  >
                    <div className="w-chat-avatar">{getInitials(cat.name)}</div>
                    <div className="w-chat-meta">
                      <div className="w-chat-row-top">
                        <span className="w-chat-name">{cat.name}</span>
                        <span className="w-chat-count">{cat.fileCount}</span>
                      </div>
                      <div className="w-chat-sub">
                        {cat.subCategoryCount}{' '}
                        {cat.subCategoryCount === 1 ? 'folder' : 'folders'} · {cat.fileCount}{' '}
                        {cat.fileCount === 1 ? 'doc' : 'docs'}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>
      )}

      {/* Right Main Workspace */}
      <div className="w-main">
        {/* Top Header */}
        <header className="w-topbar">
          <div className="w-topbar-left">
            {activeNav === 'home' ? (
              <div className="w-breadcrumb">
                <button
                  type="button"
                  className={`w-crumb-btn ${!selectedCategory ? 'current' : ''}`}
                  onClick={() => {
                    setSelectedCategory(null);
                    setSelectedSubCategory(null);
                  }}
                >
                  Wallary
                </button>
                {selectedCategory && (
                  <>
                    <ChevronRight size={15} className="w-crumb-sep" />
                    <button
                      type="button"
                      className={`w-crumb-btn ${!selectedSubCategory ? 'current' : ''}`}
                      onClick={() => setSelectedSubCategory(null)}
                    >
                      {selectedCategory}
                    </button>
                  </>
                )}
                {selectedSubCategory && (
                  <>
                    <ChevronRight size={15} className="w-crumb-sep" />
                    <span className="w-crumb-current">{selectedSubCategory}</span>
                  </>
                )}
              </div>
            ) : (
              <div className="w-breadcrumb">
                <span className="w-crumb-current">
                  {activeNav === 'whatsapp'
                    ? 'WhatsApp'
                    : activeNav === 'google-drive'
                      ? 'Google Drive'
                      : 'Settings'}
                </span>
              </div>
            )}
          </div>

          <div className="w-topbar-actions">
            <button
              type="button"
              className="w-icon-circle w-theme-toggle"
              onClick={toggleTheme}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {isDark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <div className="w-top-avatar-wrap" title={user.email}>
              <div className="w-avatar">{userInitials}</div>
              <span className="w-online-dot" />
            </div>
          </div>
        </header>

        {/* Workspace Body */}
        <main className="w-content">
          {activeNav === 'google-drive' ? (
            <section className="w-drive-panel" aria-label="Google Drive Connection">
              <div className="w-drive-card">
                <div className="w-wa-card-head-center">
                  <div className="w-drive-icon-wrap">
                    <img src="/drive-icon.png" alt="Google Drive" className="w-card-head-icon" />
                  </div>
                  <h1 className="w-drive-title">Google Drive</h1>
                </div>

                {driveLoading ? (
                  <div className="w-drive-status-row">
                    <Loader2 size={16} className="w-spin" />
                    <span>Checking Google Drive connection...</span>
                  </div>
                ) : !driveStatus.configured ? (
                  <div className="w-drive-alert">
                    Google Drive OAuth is not configured on the server yet. Add{' '}
                    <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> to your{' '}
                    <code>.env</code> file and restart the dev server.
                  </div>
                ) : driveStatus.connected ? (
                  <div className="w-drive-connected-box">
                    <div className="w-wa-form-list">
                      <div className="w-wa-form-row">
                        <span className="w-wa-form-label">Name :</span>
                        <span className="w-wa-form-value">
                          {driveStatus.name || 'Google Account'}
                        </span>
                      </div>
                      <div className="w-wa-form-row">
                        <span className="w-wa-form-label">Email :</span>
                        <span className="w-wa-form-value">{driveStatus.email || '—'}</span>
                      </div>
                      <div className="w-wa-form-row">
                        <span className="w-wa-form-label">Status :</span>
                        <span className="w-drive-badge-ok">
                          <CheckCircle2 size={14} /> Connected
                        </span>
                      </div>
                    </div>

                    <div className="w-drive-actions">
                      <button
                        type="button"
                        className="w-danger-btn"
                        onClick={handleDisconnectDrive}
                        disabled={driveLoading}
                      >
                        {driveLoading ? 'Disconnecting...' : 'Disconnect'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="w-drive-actions w-drive-actions-center">
                    <button
                      type="button"
                      className="w-connect-green-btn"
                      onClick={handleConnectDrive}
                    >
                      <img src="/drive-icon.png" alt="" className="w-btn-icon-img" />
                      Connect Google Drive
                    </button>
                  </div>
                )}
              </div>
            </section>
          ) : activeNav === 'whatsapp' ? (
            <section className="w-drive-panel" aria-label="WhatsApp Connection">
              <div className="w-drive-card">
                <div className="w-wa-card-head-center">
                  <div className="w-drive-icon-wrap w-wa-icon-wrap">
                    <img src="/whatsapp-icon.png" alt="WhatsApp" className="w-card-head-icon" />
                  </div>
                  <h1 className="w-drive-title">WhatsApp</h1>
                </div>

                {waError && <div className="w-modal-error">{waError}</div>}

                {waState.status === 'connected' ? (
                  <div className="w-drive-connected-box">
                    <div className="w-wa-profile-header">
                      {waState.profilePicUrl ? (
                        <img
                          src={waState.profilePicUrl}
                          alt={waState.displayName || 'WhatsApp Profile'}
                          className="w-wa-pfp"
                        />
                      ) : (
                        <div className="w-wa-pfp-fallback">
                          {getInitials(waState.displayName || 'WA')}
                        </div>
                      )}
                      <div className="w-wa-form-list">
                        <div className="w-wa-form-row">
                          <span className="w-wa-form-label">Name :</span>
                          <span className="w-wa-form-value">
                            {waState.displayName || 'WhatsApp Account'}
                          </span>
                        </div>
                        <div className="w-wa-form-row">
                          <span className="w-wa-form-label">Phone Number :</span>
                          <span className="w-wa-form-value">
                            {waState.phoneNumber ? `+${waState.phoneNumber}` : 'Self-chat active'}
                          </span>
                        </div>
                        <div className="w-wa-form-row">
                          <span className="w-wa-form-label">Status :</span>
                          <span className="w-drive-badge-ok">
                            <CheckCircle2 size={14} /> Connected
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="w-drive-actions">
                      <button
                        type="button"
                        className="w-danger-btn"
                        onClick={handleDisconnectWhatsApp}
                        disabled={waActionLoading}
                      >
                        {waActionLoading ? 'Disconnecting...' : 'Disconnect'}
                      </button>
                    </div>
                  </div>
                ) : waState.status === 'qr' && waState.qrDataUrl ? (
                  <div className="w-wa-qr-box">
                    <img
                      src={waState.qrDataUrl}
                      alt="WhatsApp Linked Devices QR Code"
                      className="w-wa-qr-img"
                    />
                    <div className="w-wa-qr-steps">
                      <h3>Scan with WhatsApp</h3>
                      <ol>
                        <li>Open WhatsApp on your phone</li>
                        <li>
                          Go to <strong>Settings → Linked Devices → Link a Device</strong>
                        </li>
                        <li>Point your phone at this QR code</li>
                      </ol>
                      <button
                        type="button"
                        className="w-danger-btn"
                        onClick={handleDisconnectWhatsApp}
                        disabled={waActionLoading}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="w-drive-actions w-drive-actions-center">
                    <button
                      type="button"
                      className="w-connect-green-btn"
                      onClick={handleConnectWhatsApp}
                      disabled={waActionLoading || waState.status === 'connecting'}
                    >
                      {waActionLoading || waState.status === 'connecting' ? (
                        <>
                          <Loader2 size={16} className="w-spin" /> Generating QR...
                        </>
                      ) : (
                        <>
                          <img src="/whatsapp-icon.png" alt="" className="w-btn-icon-img" />
                          Connect WhatsApp
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </section>
          ) : activeNav === 'settings' ? (
            <section className="w-drive-panel" aria-label="Settings">
              <div className="w-drive-card">
                <div className="w-drive-card-head">
                  <div className="w-drive-icon-wrap">
                    <Settings size={26} />
                  </div>
                  <div>
                    <h1 className="w-drive-title">Settings</h1>
                    <p className="w-drive-subtitle">
                      Manage your Wallary profile, appearance, and connected services.
                    </p>
                  </div>
                </div>

                <div className="w-drive-connected-box">
                  <div className="w-drive-connected-info">
                    <div className="w-drive-account">
                      <strong>{user.name}</strong>
                      <span>{user.email}</span>
                    </div>
                    <button
                      type="button"
                      className="w-drive-secondary-btn"
                      onClick={toggleTheme}
                    >
                      {isDark ? <Sun size={16} /> : <Moon size={16} />}
                      {isDark ? 'Light Mode' : 'Dark Mode'}
                    </button>
                  </div>

                  <div className="w-drive-actions">
                    <button
                      type="button"
                      className="w-drive-secondary-btn"
                      onClick={() => setActiveNav('google-drive')}
                    >
                      <HardDrive size={16} />
                      {driveStatus.connected ? 'Drive Connected' : 'Connect Google Drive'}
                    </button>
                    <button
                      type="button"
                      className="w-drive-secondary-btn"
                      onClick={() => setActiveNav('whatsapp')}
                    >
                      <MessageCircle size={16} />
                      {waState.status === 'connected' ? 'WhatsApp Connected' : 'Connect WhatsApp'}
                    </button>
                    <button
                      type="button"
                      className="w-action-pill delete"
                      onClick={handleLogout}
                    >
                      <LogOut size={15} />
                      <span>Log out</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>
          ) : !selectedCategory ? (
            <section className="w-empty-stage" aria-label="Workspace Home">
              <div className="w-stage-actions">
                <button
                  type="button"
                  className="w-stage-action"
                  onClick={() => openAddModal()}
                >
                  <span className="w-stage-circle">
                    <FilePlus size={22} />
                  </span>
                  <span className="w-stage-label">Add document</span>
                </button>

                <button
                  type="button"
                  className="w-stage-action"
                  onClick={() => setActiveNav('google-drive')}
                >
                  <span className="w-stage-circle">
                    <img src="/drive-icon.png" alt="Google Drive" className="w-stage-icon-img" />
                  </span>
                  <span className="w-stage-label">
                    {driveStatus.connected ? 'Google Drive' : 'Connect Drive'}
                  </span>
                </button>

                <button
                  type="button"
                  className="w-stage-action"
                  onClick={() => setActiveNav('whatsapp')}
                >
                  <span className="w-stage-circle">
                    <img src="/whatsapp-icon.png" alt="WhatsApp" className="w-stage-icon-img" />
                  </span>
                  <span className="w-stage-label">WhatsApp</span>
                </button>
              </div>
              <p className="w-stage-hint">
                {files.length > 0
                  ? 'Select a category on the left to view its sub-category folders.'
                  : 'No documents uploaded yet. Click Add document to organize your files.'}
              </p>
            </section>
          ) : !selectedSubCategory ? (
            <section aria-label="Sub-categories">
              <div className="w-folder-header">
                <div>
                  <h1 className="w-all-title">{selectedCategory}</h1>
                  <p className="w-home-subtitle">
                    {subCategories.length}{' '}
                    {subCategories.length === 1 ? 'sub-category' : 'sub-categories'}
                  </p>
                </div>

                <div className="w-segmented-toggle" role="group" aria-label="View mode">
                  <button
                    type="button"
                    className={`w-seg-btn ${viewMode === 'table' ? 'active' : ''}`}
                    onClick={() => setViewMode('table')}
                    title="Table view"
                    aria-label="Table view"
                    aria-pressed={viewMode === 'table'}
                  >
                    {viewMode === 'table' && <Check size={14} />}
                    <Menu size={15} />
                  </button>
                  <button
                    type="button"
                    className={`w-seg-btn ${viewMode === 'grid' ? 'active' : ''}`}
                    onClick={() => setViewMode('grid')}
                    title="Folder view"
                    aria-label="Folder view"
                    aria-pressed={viewMode === 'grid'}
                  >
                    {viewMode === 'grid' && <Check size={14} />}
                    <LayoutGrid size={15} />
                  </button>
                </div>
              </div>

              {viewMode === 'grid' ? (
                <div className="w-drive-folders-grid">
                  {subCategories.map((sub) => (
                    <button
                      key={sub.name}
                      type="button"
                      className="w-drive-folder-card"
                      onClick={() => setSelectedSubCategory(sub.name)}
                    >
                      <span className="w-drive-folder-left">
                        <Folder size={20} className="w-drive-folder-icon" />
                        <span className="w-drive-folder-name">{sub.name}</span>
                      </span>
                      <span className="w-drive-folder-count">{sub.fileCount}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="w-table-wrap">
                  <table className="w-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Documents</th>
                        <th>Last Modified</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subCategories.map((sub) => (
                        <tr
                          key={sub.name}
                          className="w-table-row-clickable"
                          onClick={() => setSelectedSubCategory(sub.name)}
                        >
                          <td>
                            <div className="w-file-cell">
                              <Folder size={18} className="w-drive-folder-icon" />
                              <span className="w-file-name-text">{sub.name}</span>
                            </div>
                          </td>
                          <td>
                            {sub.fileCount} {sub.fileCount === 1 ? 'file' : 'files'}
                          </td>
                          <td>{formatUploadedAt(sub.latestAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : (
            <section aria-label="Documents">
              <div className="w-folder-header">
                <div className="w-folder-title-wrap">
                  <button
                    type="button"
                    className="w-back-btn"
                    onClick={() => setSelectedSubCategory(null)}
                    title={`Back to ${selectedCategory}`}
                    aria-label={`Back to ${selectedCategory}`}
                  >
                    <ArrowLeft size={17} />
                  </button>
                  <div>
                    <h1 className="w-all-title">{selectedSubCategory}</h1>
                    <p className="w-home-subtitle">
                      {selectedCategory} · {subCategoryFiles.length}{' '}
                      {subCategoryFiles.length === 1 ? 'document' : 'documents'}
                    </p>
                  </div>
                </div>

                <div className="w-segmented-toggle" role="group" aria-label="View mode">
                  <button
                    type="button"
                    className={`w-seg-btn ${viewMode === 'table' ? 'active' : ''}`}
                    onClick={() => setViewMode('table')}
                    title="Table view"
                    aria-label="Table view"
                    aria-pressed={viewMode === 'table'}
                  >
                    {viewMode === 'table' && <Check size={14} />}
                    <Menu size={15} />
                  </button>
                  <button
                    type="button"
                    className={`w-seg-btn ${viewMode === 'grid' ? 'active' : ''}`}
                    onClick={() => setViewMode('grid')}
                    title="Grid view"
                    aria-label="Grid view"
                    aria-pressed={viewMode === 'grid'}
                  >
                    {viewMode === 'grid' && <Check size={14} />}
                    <LayoutGrid size={15} />
                  </button>
                </div>
              </div>

              {viewMode === 'grid' ? (
                <div className="w-drive-docs-grid">
                {subCategoryFiles.map((file) => {
                  const tone = getFileBadgeTone(file.mimeType);
                  const typeLabel = getFileTypeLabel(file.mimeType, file.fileName);
                  return (
                    <div key={file.id} className="w-drive-doc-card">
                      <div className="w-drive-doc-head">
                        <div className="w-drive-doc-title-wrap">
                          <span className={`w-drive-doc-mini ${tone}`}>
                            {renderMimeIcon(file.mimeType, 14)}
                          </span>
                          <span className="w-drive-doc-name" title={file.fileName}>
                            {file.fileName}
                          </span>
                        </div>
                        <div className="w-drive-doc-actions">
                          <button
                            type="button"
                            className="w-row-action-btn danger"
                            onClick={() => handleDeleteFile(file)}
                            disabled={deletingId === file.id}
                            title="Delete from Google Drive"
                            aria-label={`Delete ${file.fileName}`}
                          >
                            {deletingId === file.id ? (
                              <Loader2 size={14} className="w-spin" />
                            ) : (
                              <Trash2 size={14} />
                            )}
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="w-drive-doc-preview"
                        onClick={() =>
                          window.open(file.driveUrl, '_blank', 'noopener,noreferrer')
                        }
                        title="Open in Google Drive"
                      >
                        <span className={`w-drive-doc-badge ${tone}`}>
                          {renderMimeIcon(file.mimeType, 34)}
                          <span>{typeLabel}</span>
                        </span>
                      </button>

                      <div className="w-drive-doc-foot">
                        <span>{file.owner}</span>
                        <span>{formatUploadedAt(file.uploadedAt)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              ) : (
                <div className="w-table-wrap">
                  <table className="w-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Owner</th>
                        <th>Uploaded At</th>
                        <th className="w-th-actions">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subCategoryFiles.map((file) => {
                        const tone = getFileBadgeTone(file.mimeType);
                        return (
                          <tr key={file.id}>
                            <td>
                              <div className="w-file-cell">
                                <span className={`w-drive-doc-mini ${tone}`}>
                                  {renderMimeIcon(file.mimeType, 14)}
                                </span>
                                <span className="w-file-name-text">{file.fileName}</span>
                              </div>
                            </td>
                            <td>{file.owner}</td>
                            <td>{formatUploadedAt(file.uploadedAt)}</td>
                            <td>
                              <div className="w-row-actions">
                                <button
                                  type="button"
                                  className="w-action-pill view"
                                  onClick={() =>
                                    window.open(file.driveUrl, '_blank', 'noopener,noreferrer')
                                  }
                                  title="View in Google Drive"
                                >
                                  <span>View</span>
                                </button>
                                <button
                                  type="button"
                                  className="w-action-pill delete"
                                  onClick={() => handleDeleteFile(file)}
                                  disabled={deletingId === file.id}
                                  title="Delete from Google Drive"
                                >
                                  {deletingId === file.id ? (
                                    <Loader2 size={14} className="w-spin" />
                                  ) : (
                                    <Trash2 size={14} />
                                  )}
                                  <span>Delete</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </main>
      </div>

      {/* Add File Modal */}
      {isAddModalOpen && (
        <div
          className="w-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-file-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAddModal();
          }}
        >
          <div className="w-modal">
            <div className="w-modal-head">
              <div>
                <h2 id="add-file-modal-title" className="w-modal-title">
                  Add File to Google Drive
                </h2>
                <p className="w-modal-subtitle">
                  Your file will be saved in a structured folder inside your Drive.
                </p>
              </div>
              <button
                type="button"
                className="w-modal-close"
                onClick={closeAddModal}
                disabled={isUploading}
                aria-label="Close modal"
              >
                <X size={18} />
              </button>
            </div>

            {!driveStatus.connected && (
              <div className="w-modal-alert">
                <span>Google Drive is not connected yet.</span>
                <button
                  type="button"
                  className="w-drive-banner-link"
                  onClick={() => {
                    closeAddModal();
                    setActiveNav('google-drive');
                  }}
                >
                  Connect now
                </button>
              </div>
            )}

            {modalError && <div className="w-modal-error">{modalError}</div>}

            <form className="w-modal-form" onSubmit={handleAddFileSubmit}>
              <LabelInput
                id="w-file-name"
                kind="text"
                textLabel="Document Name"
                value={fileNameInput}
                onChange={setFileNameInput}
                disabled={isUploading}
                required
              />

              <div className="w-field-row">
                <LabelInput
                  id="w-category"
                  kind="text"
                  textLabel="Category"
                  value={categoryInput}
                  onChange={setCategoryInput}
                  suggestions={existingCategories}
                  disabled={isUploading}
                  required
                />

                <LabelInput
                  id="w-subcategory"
                  kind="text"
                  textLabel="Sub-Category"
                  value={subCategoryInput}
                  onChange={setSubCategoryInput}
                  suggestions={existingSubCategories}
                  disabled={isUploading}
                  required
                />
              </div>

              <div className="w-field">
                <label>File Upload</label>
                <input
                  ref={modalFileInputRef}
                  type="file"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    setSelectedFile(f);
                  }}
                />
                <button
                  type="button"
                  className={`w-upload-dropzone ${selectedFile ? 'has-file' : ''}`}
                  onClick={() => modalFileInputRef.current?.click()}
                  disabled={isUploading}
                >
                  <Upload size={20} />
                  {selectedFile ? (
                    <span className="w-upload-selected">
                      <strong>{selectedFile.name}</strong>
                      <span>{Math.max(1, Math.round(selectedFile.size / 1024))} KB</span>
                    </span>
                  ) : (
                    <span className="w-upload-placeholder">
                      Click to choose a file (image, PDF, document...)
                    </span>
                  )}
                </button>
              </div>

              <div className="w-modal-actions">
                <button
                  type="button"
                  className="w-danger-btn"
                  onClick={closeAddModal}
                  disabled={isUploading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-save-blue-btn"
                  disabled={
                    isUploading ||
                    !driveStatus.connected ||
                    !fileNameInput.trim() ||
                    !categoryInput.trim() ||
                    !subCategoryInput.trim() ||
                    !selectedFile
                  }
                >
                  {isUploading ? (
                    <>
                      <Loader2 size={16} className="w-spin" /> Saving...
                    </>
                  ) : (
                    <>
                      <img src="/drive-icon.png" alt="" className="w-btn-icon-img" /> Save
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
