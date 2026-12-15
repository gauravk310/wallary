'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Swal from 'sweetalert2';
import {
  ArrowUpDown,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  File as FileIcon,
  FileImage,
  FileSpreadsheet,
  FileText,
  HardDrive,
  HelpCircle,
  Home,
  Loader2,
  LogOut,
  MessageCircle,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { SessionUser } from '@/lib/auth';
import type { UserFileDTO } from '@/lib/files';

interface HomeDashboardProps {
  user: SessionUser;
}

type NavKey = 'home' | 'google-drive' | 'whatsapp' | 'subscription' | 'settings' | 'help';
type SortField = 'fileName' | 'category' | 'subCategory' | 'uploadedAt' | 'owner';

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
  logs: WhatsAppBotLog[];
}

const DOC_NAME_SUGGESTIONS = [
  'pancard',
  'aadhaarcard',
  'birthcertificate',
  'passport',
  'drivinglicense',
];
const CATEGORY_SUGGESTIONS = ['Personal', 'Finance', 'Education', 'Medical'];

interface GoogleDriveStatus {
  configured: boolean;
  connected: boolean;
  email?: string;
  name?: string;
  folderId?: string;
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

function renderMimeIcon(mimeType: string) {
  if (mimeType.startsWith('image/')) return <FileImage size={16} />;
  if (mimeType.includes('spreadsheet') || mimeType.includes('excel') || mimeType.includes('csv')) {
    return <FileSpreadsheet size={16} />;
  }
  if (mimeType.includes('pdf') || mimeType.includes('text') || mimeType.includes('word')) {
    return <FileText size={16} />;
  }
  return <FileIcon size={16} />;
}

function getPreviewFileName(desired: string, selectedFile: File | null): string {
  const cleanDesired = desired.trim().replace(/[\\/]+/g, '-');
  if (!selectedFile) return cleanDesired || 'file';
  if (!cleanDesired) return selectedFile.name;
  if (/\.[a-zA-Z0-9]{1,10}$/.test(cleanDesired)) return cleanDesired;
  const extMatch = selectedFile.name.match(/(\.[a-zA-Z0-9]{1,10})$/);
  return extMatch ? `${cleanDesired}${extMatch[1]}` : cleanDesired;
}

export default function HomeDashboard({ user }: HomeDashboardProps) {
  const router = useRouter();
  const modalFileInputRef = useRef<HTMLInputElement>(null);

  const [activeNav, setActiveNav] = useState<NavKey>('home');
  const [sidebarQuery, setSidebarQuery] = useState('');
  const [topQuery, setTopQuery] = useState('');
  const [showPromo, setShowPromo] = useState(true);

  const [files, setFiles] = useState<UserFileDTO[]>([]);
  const [filesLoading, setFilesLoading] = useState(true);
  const [sortField, setSortField] = useState<SortField>('uploadedAt');
  const [sortAsc, setSortAsc] = useState(false);

  const [driveStatus, setDriveStatus] = useState<GoogleDriveStatus>({
    configured: true,
    connected: false,
  });
  const [driveLoading, setDriveLoading] = useState(true);
  const [driveNotice, setDriveNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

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
      setDriveNotice({
        type: 'success',
        text: 'Google Drive connected! Uploaded files will now be saved to your Drive.',
      });
    } else if (driveError) {
      const errorText =
        driveError === 'not_configured'
          ? 'Google Drive OAuth is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env.'
          : `Could not connect Google Drive: ${driveError}`;
      setDriveNotice({ type: 'error', text: errorText });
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

  const navItems: {
    key: NavKey;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    dot?: boolean;
  }[] = [
    {
      key: 'home',
      label: 'Home',
      icon: <Home size={18} className="w-nav-icon" />,
      badge: files.length,
    },
    {
      key: 'google-drive',
      label: 'Google Drive',
      icon: <HardDrive size={18} className="w-nav-icon" />,
      dot: driveStatus.connected,
    },
    {
      key: 'whatsapp',
      label: 'WhatsApp Bot',
      icon: <MessageCircle size={18} className="w-nav-icon" />,
      dot: waState.status === 'connected',
    },
    {
      key: 'subscription',
      label: 'Subscription',
      icon: <CreditCard size={18} className="w-nav-icon" />,
    },
    { key: 'settings', label: 'Settings', icon: <Settings size={18} className="w-nav-icon" /> },
    {
      key: 'help',
      label: 'Help & Support',
      icon: <HelpCircle size={18} className="w-nav-icon" />,
    },
  ];

  const filteredNavItems = useMemo(() => {
    const q = sidebarQuery.trim().toLowerCase();
    if (!q) return navItems;
    return navItems.filter((item) => item.label.toLowerCase().includes(q));
  }, [sidebarQuery, files.length, driveStatus.connected, waState.status]);

  const visibleFiles = useMemo(() => {
    const q = topQuery.trim().toLowerCase();
    const list = files.filter((f) => {
      if (!q) return true;
      return (
        f.fileName.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        f.subCategory.toLowerCase().includes(q) ||
        f.owner.toLowerCase().includes(q) ||
        f.drivePath.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const av = String(a[sortField] ?? '').toLowerCase();
      const bv = String(b[sortField] ?? '').toLowerCase();
      if (av < bv) return sortAsc ? -1 : 1;
      if (av > bv) return sortAsc ? 1 : -1;
      return 0;
    });
  }, [files, topQuery, sortField, sortAsc]);

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  }

  function openAddModal() {
    setFileNameInput('');
    setCategoryInput('');
    setSubCategoryInput('');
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
      setDriveNotice({
        type: 'success',
        text: `Saved "${savedFile.fileName}" to ${savedFile.drivePath}`,
      });
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setIsUploading(false);
    }
  }

  async function handleDeleteFile(file: UserFileDTO) {
    const result = await Swal.fire({
      title: 'Delete file?',
      text: `"${file.fileName}" will be permanently deleted from your Google Drive (${file.drivePath}).`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      confirmButtonText: 'Yes, delete it',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
    });

    if (!result.isConfirmed) return;

    setDeletingId(file.id);
    setDriveNotice(null);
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
    setDriveLoading(true);
    setDriveNotice(null);
    try {
      const res = await fetch('/api/google-drive/disconnect', { method: 'POST' });
      if (!res.ok) {
        throw new Error('Failed to disconnect Google Drive.');
      }
      setDriveStatus((prev) => ({ ...prev, connected: false, email: undefined, name: undefined }));
      setDriveNotice({ type: 'success', text: 'Google Drive disconnected.' });
    } catch (err) {
      setDriveNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to disconnect Google Drive.',
      });
    } finally {
      setDriveLoading(false);
    }
  }

  async function handleLogout() {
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
    setWaActionLoading(true);
    setWaError(null);
    try {
      const res = await fetch('/api/whatsapp/disconnect', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to disconnect WhatsApp.');
      }
      setWaState(data);
    } catch (err) {
      setWaError(err instanceof Error ? err.message : 'Failed to disconnect WhatsApp.');
    } finally {
      setWaActionLoading(false);
    }
  }

  const previewPath = [
    'Wallary',
    categoryInput.trim() || 'Category',
    subCategoryInput.trim() || 'Sub-Category',
    getPreviewFileName(fileNameInput, selectedFile),
  ].join(' / ');

  return (
    <div className="w-app">
      {/* Left Sidebar */}
      <aside className="w-sidebar">
        <div className="w-brand">
          <div className="w-brand-logo">W</div>
          <span className="w-brand-name">Wallary</span>
        </div>

        <div className="w-sidebar-search">
          <Search size={15} className="w-sidebar-search-icon" />
          <input
            type="text"
            placeholder="Search..."
            value={sidebarQuery}
            onChange={(e) => setSidebarQuery(e.target.value)}
            aria-label="Search sidebar"
          />
        </div>

        <nav className="w-nav" aria-label="Primary navigation">
          {filteredNavItems.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`w-nav-item ${activeNav === item.key ? 'active' : ''}`}
              onClick={() => setActiveNav(item.key)}
            >
              <span className="w-nav-left">
                {item.icon}
                <span>{item.label}</span>
              </span>
              {typeof item.badge === 'number' && (
                <span className="w-nav-badge">{item.badge}</span>
              )}
              {item.dot && <span className="w-nav-dot" title="Connected" />}
            </button>
          ))}
        </nav>

        {showPromo && (
          <div className="w-promo-card">
            <div className="w-promo-head">
              <span className="w-promo-title">Space Almost Expired</span>
              <button
                type="button"
                className="w-promo-close"
                onClick={() => setShowPromo(false)}
                aria-label="Dismiss space warning"
              >
                <X size={14} />
              </button>
            </div>
            <p className="w-promo-desc">
              You&apos;re running out of space. Please upgrade or go pro today.
            </p>
            <div className="w-progress-track">
              <div className="w-progress-fill" />
            </div>
            <div className="w-promo-actions">
              <button
                type="button"
                className="w-promo-dismiss"
                onClick={() => setShowPromo(false)}
              >
                Dismiss
              </button>
              <button
                type="button"
                className="w-promo-upgrade"
                onClick={() => setActiveNav('subscription')}
              >
                Go Pro
              </button>
            </div>
          </div>
        )}

        <div className="w-user-footer">
          <div className="w-user-info">
            <div className="w-avatar">{userInitials}</div>
            <div className="w-user-meta">
              <div className="w-user-name">{user.name}</div>
              <div className="w-user-role">Basic Member</div>
            </div>
          </div>
          <button
            type="button"
            className="w-logout-btn"
            onClick={handleLogout}
            title="Logout"
            aria-label="Logout"
          >
            <LogOut size={17} />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="w-main">
        {/* Top Header */}
        <header className="w-topbar">
          <div className="w-top-search">
            <Search size={15} className="w-top-search-icon" />
            <input
              type="text"
              placeholder="Search files, categories, or owners..."
              value={topQuery}
              onChange={(e) => setTopQuery(e.target.value)}
              aria-label="Search files"
            />
            <button
              type="button"
              className="w-top-filter-btn"
              aria-label="Filter search"
            >
              <SlidersHorizontal size={14} />
            </button>
          </div>

          <div className="w-topbar-actions">
            <div className="w-top-avatar-wrap" title={user.email}>
              <div className="w-avatar">{userInitials}</div>
              <span className="w-online-dot" />
            </div>
          </div>
        </header>

        {/* Workspace Body */}
        <main className="w-content">
          {driveNotice && (
            <div className={`w-drive-banner ${driveNotice.type}`}>
              <span>{driveNotice.text}</span>
              <div className="w-drive-banner-actions">
                {driveNotice.type === 'error' && !driveStatus.connected && driveStatus.configured && (
                  <button
                    type="button"
                    className="w-drive-banner-link"
                    onClick={() => setActiveNav('google-drive')}
                  >
                    Connect Drive
                  </button>
                )}
                <button
                  type="button"
                  className="w-promo-close"
                  onClick={() => setDriveNotice(null)}
                  aria-label="Dismiss notice"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
          )}

          {activeNav === 'google-drive' ? (
            <section className="w-drive-panel" aria-label="Google Drive Connection">
              <div className="w-drive-card">
                <div className="w-drive-card-head">
                  <div className="w-drive-icon-wrap">
                    <HardDrive size={26} />
                  </div>
                  <div>
                    <h1 className="w-drive-title">Google Drive</h1>
                    <p className="w-drive-subtitle">
                      Connect your Google Drive account so every file you add in Wallary is
                      automatically organized under{' '}
                      <strong>Wallary / Category / Sub-Category / File</strong>.
                    </p>
                  </div>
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
                    <div className="w-drive-connected-info">
                      <span className="w-drive-badge-ok">
                        <CheckCircle2 size={14} /> Connected
                      </span>
                      <div className="w-drive-account">
                        <strong>{driveStatus.name || 'Google Account'}</strong>
                        <span>{driveStatus.email}</span>
                      </div>
                    </div>

                    <div className="w-drive-actions">
                      <button
                        type="button"
                        className="w-drive-primary-btn"
                        onClick={() => {
                          setActiveNav('home');
                          openAddModal();
                        }}
                      >
                        <Plus size={16} /> Add File
                      </button>
                      <button
                        type="button"
                        className="w-drive-secondary-btn"
                        onClick={handleDisconnectDrive}
                      >
                        Disconnect
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="w-drive-actions">
                    <button
                      type="button"
                      className="w-drive-primary-btn"
                      onClick={handleConnectDrive}
                    >
                      <HardDrive size={16} /> Connect Google Drive
                    </button>
                    <button
                      type="button"
                      className="w-drive-secondary-btn"
                      onClick={() => setActiveNav('home')}
                    >
                      Back to Home
                    </button>
                  </div>
                )}
              </div>
            </section>
          ) : activeNav === 'whatsapp' ? (
            <section className="w-drive-panel" aria-label="WhatsApp Bot Connection">
              <div className="w-drive-card">
                <div className="w-drive-card-head">
                  <div className="w-drive-icon-wrap w-wa-icon-wrap">
                    <MessageCircle size={26} />
                  </div>
                  <div>
                    <h1 className="w-drive-title">WhatsApp Document Bot</h1>
                    <p className="w-drive-subtitle">
                      Link your WhatsApp once, then open <strong>Message Yourself</strong> and type
                      a document name like <code>pancard</code> or <code>send my aadhar</code> to
                      instantly get your private Google Drive link.
                    </p>
                  </div>
                </div>

                {waError && <div className="w-modal-error">{waError}</div>}

                {waState.status === 'connected' ? (
                  <div className="w-drive-connected-box">
                    <div className="w-drive-connected-info">
                      <span className="w-drive-badge-ok">
                        <CheckCircle2 size={14} /> Connected
                      </span>
                      <div className="w-drive-account">
                        <strong>{waState.displayName || 'WhatsApp Account'}</strong>
                        <span>
                          {waState.phoneNumber ? `+${waState.phoneNumber}` : 'Self-chat active'}
                        </span>
                      </div>
                    </div>

                    <div className="w-drive-actions">
                      <button
                        type="button"
                        className="w-drive-secondary-btn"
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
                        className="w-drive-secondary-btn"
                        onClick={handleDisconnectWhatsApp}
                        disabled={waActionLoading}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="w-drive-actions">
                    <button
                      type="button"
                      className="w-drive-primary-btn"
                      onClick={handleConnectWhatsApp}
                      disabled={waActionLoading || waState.status === 'connecting'}
                    >
                      {waActionLoading || waState.status === 'connecting' ? (
                        <>
                          <Loader2 size={16} className="w-spin" /> Generating QR...
                        </>
                      ) : (
                        <>
                          <MessageCircle size={16} /> Connect WhatsApp
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      className="w-drive-secondary-btn"
                      onClick={() => setActiveNav('home')}
                    >
                      Back to Home
                    </button>
                  </div>
                )}

                <div className="w-wa-tips">
                  <strong>Try sending in Message Yourself:</strong>
                  <div className="w-chip-row">
                    <code>pancard</code>
                    <code>send my pan card</code>
                    <code>aadhar</code>
                    <code>birth certificate</code>
                    <code>list</code>
                  </div>
                </div>

                {waState.logs.length > 0 && (
                  <div className="w-wa-logs">
                    <h3>Recent Activity</h3>
                    <ul>
                      {waState.logs.slice(0, 8).map((log) => (
                        <li key={log.id} className={`w-wa-log-item ${log.type}`}>
                          <span className="w-wa-log-msg">{log.message}</span>
                          <span className="w-wa-log-time">
                            {formatUploadedAt(log.timestamp)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>
          ) : (
            <section aria-label="My Files">
              <div className="w-home-header">
                <div>
                  <h1 className="w-all-title">
                    <span>My Files</span>
                  </h1>
                  <p className="w-home-subtitle">
                    {driveStatus.connected
                      ? `Connected to ${driveStatus.email} • Saved under Wallary / Category / Sub-Category`
                      : 'Connect your Google Drive on the Drive tab to start uploading organized files.'}
                  </p>
                </div>

                <div className="w-home-header-actions">
                  {!driveLoading && !driveStatus.connected && (
                    <button
                      type="button"
                      className="w-drive-secondary-btn"
                      onClick={() => setActiveNav('google-drive')}
                    >
                      <HardDrive size={16} /> Connect Google Drive
                    </button>
                  )}
                  <button
                    type="button"
                    className="w-add-file-btn"
                    onClick={openAddModal}
                  >
                    <Plus size={17} /> Add File
                  </button>
                </div>
              </div>

              <div className="w-table-wrap">
                <table className="w-table">
                  <thead>
                    <tr>
                      <th onClick={() => handleSort('fileName')}>
                        <span className="w-th-inner">
                          File Name <ArrowUpDown size={13} />
                        </span>
                      </th>
                      <th onClick={() => handleSort('category')}>
                        <span className="w-th-inner">
                          Category <ArrowUpDown size={13} />
                        </span>
                      </th>
                      <th onClick={() => handleSort('subCategory')}>
                        <span className="w-th-inner">
                          Sub-Category <ArrowUpDown size={13} />
                        </span>
                      </th>
                      <th onClick={() => handleSort('uploadedAt')}>
                        <span className="w-th-inner">
                          Uploaded At <ArrowUpDown size={13} />
                        </span>
                      </th>
                      <th onClick={() => handleSort('owner')}>
                        <span className="w-th-inner">
                          Owner <ArrowUpDown size={13} />
                        </span>
                      </th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filesLoading ? (
                      <tr>
                        <td colSpan={6} className="w-table-empty">
                          <span className="w-table-loading">
                            <Loader2 size={16} className="w-spin" /> Loading files...
                          </span>
                        </td>
                      </tr>
                    ) : visibleFiles.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="w-table-empty">
                          No files added yet. Click <strong>Add File</strong> to upload your first
                          document to Google Drive.
                        </td>
                      </tr>
                    ) : (
                      visibleFiles.map((file) => (
                        <tr key={file.id}>
                          <td>
                            <div className="w-file-cell">
                              <span className="w-file-badge green">
                                {renderMimeIcon(file.mimeType)}
                              </span>
                              <div className="w-file-name-stack">
                                <span className="w-file-name-text">{file.fileName}</span>
                                <span className="w-file-path-text">{file.drivePath}</span>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="w-cat-pill">{file.category}</span>
                          </td>
                          <td>
                            <span className="w-subcat-pill">{file.subCategory}</span>
                          </td>
                          <td>{formatUploadedAt(file.uploadedAt)}</td>
                          <td>
                            <div className="w-owner-cell">
                              <span
                                className="w-owner-avatar"
                                style={{ background: '#16a34a' }}
                              >
                                {getInitials(file.owner)}
                              </span>
                              <span>{file.owner}</span>
                            </div>
                          </td>
                          <td>
                            <div className="w-row-actions">
                              <button
                                type="button"
                                className="w-action-pill open"
                                onClick={() =>
                                  window.open(file.driveUrl, '_blank', 'noopener,noreferrer')
                                }
                                title="Open in Google Drive"
                              >
                                <ExternalLink size={14} />
                                <span>Open</span>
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
                      ))
                    )}
                  </tbody>
                </table>
              </div>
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
              <div className="w-field">
                <label htmlFor="w-file-name">Document Name</label>
                <input
                  id="w-file-name"
                  type="text"
                  placeholder="e.g. pancard, aadhaarcard, birthcertificate"
                  value={fileNameInput}
                  onChange={(e) => setFileNameInput(e.target.value)}
                  disabled={isUploading}
                  required
                />
                <div className="w-chip-row">
                  {DOC_NAME_SUGGESTIONS.map((name) => (
                    <button
                      key={name}
                      type="button"
                      className={`w-suggest-chip ${fileNameInput === name ? 'active' : ''}`}
                      onClick={() => setFileNameInput(name)}
                      disabled={isUploading}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="w-field-row">
                <div className="w-field">
                  <label htmlFor="w-category">Category</label>
                  <input
                    id="w-category"
                    type="text"
                    placeholder="e.g. Personal"
                    value={categoryInput}
                    onChange={(e) => setCategoryInput(e.target.value)}
                    disabled={isUploading}
                    required
                  />
                  <div className="w-chip-row">
                    {CATEGORY_SUGGESTIONS.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        className={`w-suggest-chip ${categoryInput === cat ? 'active' : ''}`}
                        onClick={() => setCategoryInput(cat)}
                        disabled={isUploading}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="w-field">
                  <label htmlFor="w-subcategory">Sub-Category</label>
                  <input
                    id="w-subcategory"
                    type="text"
                    placeholder="e.g. Doc"
                    value={subCategoryInput}
                    onChange={(e) => setSubCategoryInput(e.target.value)}
                    disabled={isUploading}
                    required
                  />
                </div>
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

              <div className="w-path-preview">
                <span className="w-path-preview-label">Drive Path:</span>
                <code>{previewPath}</code>
              </div>

              <div className="w-modal-actions">
                <button
                  type="button"
                  className="w-drive-secondary-btn"
                  onClick={closeAddModal}
                  disabled={isUploading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="w-add-file-btn"
                  disabled={isUploading || !driveStatus.connected}
                >
                  {isUploading ? (
                    <>
                      <Loader2 size={16} className="w-spin" /> Saving to Drive...
                    </>
                  ) : (
                    <>
                      <Upload size={16} /> Save to Drive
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
