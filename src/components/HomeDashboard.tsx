'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowUpDown,
  Code2,
  Columns2,
  CreditCard,
  Download,
  FileArchive,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderPlus,
  HelpCircle,
  Home,
  Info,
  LayoutGrid,
  List,
  LogOut,
  MoreHorizontal,
  MoreVertical,
  Play,
  Plus,
  Rows3,
  Search,
  Settings,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { SessionUser } from '@/lib/auth';

interface HomeDashboardProps {
  user: SessionUser;
}

type NavKey = 'home' | 'subscription' | 'settings' | 'help';

type QuickActionKey = 'create' | 'upload' | 'folder';
type FilterTab = 'Recents' | 'Starred' | 'Important' | 'Oldest';
type SortField = 'name' | 'modified' | 'size' | 'owner';

interface FileRow {
  id: string;
  name: string;
  modified: string;
  size: string;
  owner: string;
  ownerColor: string;
  badgeTone: 'purple' | 'green' | 'blue' | 'amber';
  kind: 'pdf' | 'doc' | 'image' | 'code';
  starred?: boolean;
  important?: boolean;
}

const INITIAL_FILES: FileRow[] = [];

const SUGGESTED_FILES = [
  { id: 's1', name: 'document.docx', icon: 'doc' as const },
  { id: 's2', name: 'video_player_installer_set...', icon: 'video' as const },
  { id: 's3', name: 'cheat_codez.txt', icon: 'archive' as const },
  { id: 's4', name: 'REACT COMPONENT.tsx', icon: 'code' as const },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function renderSuggestedIcon(kind: 'doc' | 'video' | 'archive' | 'code') {
  switch (kind) {
    case 'doc':
      return <FileText size={32} strokeWidth={1.8} />;
    case 'video':
      return <Play size={32} fill="currentColor" strokeWidth={1.5} />;
    case 'archive':
      return <FileArchive size={32} strokeWidth={1.8} />;
    case 'code':
      return <FileCode2 size={32} strokeWidth={1.8} />;
  }
}

function renderFileKindIcon(kind: FileRow['kind']) {
  switch (kind) {
    case 'pdf':
      return <Folder size={16} />;
    case 'doc':
      return <FileSpreadsheet size={16} />;
    case 'image':
      return <Folder size={16} />;
    case 'code':
      return <Code2 size={16} />;
  }
}

export default function HomeDashboard({ user }: HomeDashboardProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeNav, setActiveNav] = useState<NavKey>('home');
  const [sidebarQuery, setSidebarQuery] = useState('');
  const [topQuery, setTopQuery] = useState('');
  const [showPromo, setShowPromo] = useState(true);
  const [activeAction, setActiveAction] = useState<QuickActionKey>('create');
  const [activeFilter, setActiveFilter] = useState<FilterTab>('Recents');
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'columns' | 'compact'>('grid');
  const [files, setFiles] = useState<FileRow[]>(INITIAL_FILES);
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortAsc, setSortAsc] = useState(true);

  const userInitials = useMemo(() => getInitials(user.name), [user.name]);

  const navItems: {
    key: NavKey;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }[] = [
    { key: 'home', label: 'Home', icon: <Home size={18} className="w-nav-icon" />, badge: 10 },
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
  }, [sidebarQuery]);

  const visibleFiles = useMemo(() => {
    const q = topQuery.trim().toLowerCase();
    let list = files.filter((f) => {
      if (activeFilter === 'Starred' && !f.starred) return false;
      if (activeFilter === 'Important' && !f.important) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) || f.owner.toLowerCase().includes(q)
      );
    });

    if (activeFilter === 'Oldest') {
      list = [...list].reverse();
    }

    list = [...list].sort((a, b) => {
      const av = a[sortField].toLowerCase();
      const bv = b[sortField].toLowerCase();
      if (av < bv) return sortAsc ? -1 : 1;
      if (av > bv) return sortAsc ? 1 : -1;
      return 0;
    });

    return list;
  }, [files, activeFilter, topQuery, sortField, sortAsc]);

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  }

  function handleDeleteFile(id: string) {
    setFiles((prev) => prev.filter((item) => item.id !== id));
  }

  function handleQuickAction(key: QuickActionKey) {
    setActiveAction(key);
    if (key === 'upload') {
      fileInputRef.current?.click();
      return;
    }
    if (key === 'folder') {
      const nextNum = files.length + 1;
      setFiles((prev) => [
        {
          id: `${Date.now()}`,
          name: `New Folder ${nextNum}`,
          modified: '2025/18/16',
          size: '2025/18/16',
          owner: user.name,
          ownerColor: '#4f46e5',
          badgeTone: 'purple',
          kind: 'pdf',
        },
        ...prev,
      ]);
    }
  }

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFiles((prev) => [
      {
        id: `${Date.now()}`,
        name: selected.name,
        modified: '2025/18/16',
        size: `${Math.max(1, Math.round(selected.size / 1024))} KB`,
        owner: user.name,
        ownerColor: '#4f46e5',
        badgeTone: 'blue',
        kind: 'doc',
      },
      ...prev,
    ]);
    e.target.value = '';
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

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
              placeholder="Search files and folders..."
              value={topQuery}
              onChange={(e) => setTopQuery(e.target.value)}
              aria-label="Search files and folders"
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

        <input
          ref={fileInputRef}
          type="file"
          hidden
          onChange={handleFileSelected}
        />

        {/* Workspace Body */}
        <main className="w-content">
          {/* Quick Action Cards */}
          <section className="w-actions-row" aria-label="Quick actions">
            <button
              type="button"
              className={`w-action-card ${activeAction === 'create' ? 'active' : ''}`}
              onClick={() => handleQuickAction('create')}
            >
              <Plus size={20} className="w-action-icon" />
              <span className="w-action-label">Create</span>
            </button>

            <button
              type="button"
              className={`w-action-card ${activeAction === 'upload' ? 'active' : ''}`}
              onClick={() => handleQuickAction('upload')}
            >
              <Upload size={20} className="w-action-icon" />
              <span className="w-action-label">Upload</span>
            </button>

            <button
              type="button"
              className={`w-action-card ${activeAction === 'folder' ? 'active' : ''}`}
              onClick={() => handleQuickAction('folder')}
            >
              <FolderPlus size={20} className="w-action-icon" />
              <span className="w-action-label">New Folder</span>
            </button>
          </section>

          {/* Suggested Files */}
          <section aria-label="Suggested Files">
            <div className="w-section-title-row">
              <span className="w-section-subtitle">Suggested Files</span>
              <Info size={14} color="#94a3b8" />
            </div>

            <div className="w-suggested-grid">
              {SUGGESTED_FILES.map((item) => (
                <div key={item.id} className="w-suggested-card">
                  <div className="w-suggested-preview">
                    {renderSuggestedIcon(item.icon)}
                  </div>
                  <div className="w-suggested-footer">
                    <span className="w-suggested-name">{item.name}</span>
                    <button
                      type="button"
                      className="w-dots-btn"
                      aria-label={`Options for ${item.name}`}
                    >
                      <MoreHorizontal size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* All Files */}
          <section aria-label="All Files">
            <div className="w-all-header">
              <h1 className="w-all-title">
                <span>All Files</span>
                <Settings size={18} className="w-all-title-icon" />
              </h1>
              <span className="w-all-privacy">
                Only you have access to these files.
              </span>
            </div>

            <div className="w-toolbar">
              <div className="w-filter-pills" role="tablist" aria-label="File filters">
                {(['Recents', 'Starred', 'Important', 'Oldest'] as FilterTab[]).map(
                  (tab) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={activeFilter === tab}
                      className={`w-pill ${activeFilter === tab ? 'active' : ''}`}
                      onClick={() => setActiveFilter(tab)}
                    >
                      {tab}
                    </button>
                  )
                )}
              </div>

              <div className="w-view-toggles">
                <button
                  type="button"
                  className={`w-view-btn ${viewMode === 'grid' ? 'active' : ''}`}
                  onClick={() => setViewMode('grid')}
                  aria-label="Table view"
                >
                  <LayoutGrid size={15} />
                </button>
                <button
                  type="button"
                  className={`w-view-btn ${viewMode === 'list' ? 'active' : ''}`}
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                >
                  <List size={15} />
                </button>
                <button
                  type="button"
                  className={`w-view-btn ${viewMode === 'columns' ? 'active' : ''}`}
                  onClick={() => setViewMode('columns')}
                  aria-label="Columns view"
                >
                  <Columns2 size={15} />
                </button>
                <button
                  type="button"
                  className={`w-view-btn ${viewMode === 'compact' ? 'active' : ''}`}
                  onClick={() => setViewMode('compact')}
                  aria-label="Compact view"
                >
                  <Rows3 size={15} />
                </button>
              </div>
            </div>

            {viewMode === 'columns' ? (
              visibleFiles.length === 0 ? (
                <div className="w-empty">No files yet.</div>
              ) : (
              <div className="w-files-grid">
                {visibleFiles.map((file) => (
                  <div key={file.id} className="w-grid-card">
                    <div className="w-file-cell">
                      <span className={`w-file-badge ${file.badgeTone}`}>
                        {renderFileKindIcon(file.kind)}
                      </span>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {file.name}
                      </span>
                    </div>
                    <div className="w-owner-cell" style={{ justifyContent: 'space-between' }}>
                      <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                        {file.owner}
                      </span>
                      <button
                        type="button"
                        className="w-row-action-btn danger"
                        onClick={() => handleDeleteFile(file.id)}
                        aria-label={`Delete ${file.name}`}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
                </div>
              )
            ) : (
              <div className="w-table-wrap">
                <table className="w-table">
                  <thead>
                    <tr>
                      <th onClick={() => handleSort('name')}>
                        <span className="w-th-inner">
                          File Name <ArrowUpDown size={13} />
                        </span>
                      </th>
                      <th onClick={() => handleSort('modified')}>
                        <span className="w-th-inner">
                          Modified <ArrowUpDown size={13} />
                        </span>
                      </th>
                      <th onClick={() => handleSort('size')}>
                        <span className="w-th-inner">
                          File Size <ArrowUpDown size={13} />
                        </span>
                      </th>
                      <th onClick={() => handleSort('owner')}>
                        <span className="w-th-inner">
                          Owner <ArrowUpDown size={13} />
                        </span>
                      </th>
                      <th aria-label="Actions" />
                    </tr>
                  </thead>
                  <tbody>
                    {visibleFiles.map((file) => (
                      <tr key={file.id}>
                        <td>
                          <div className="w-file-cell">
                            <span className={`w-file-badge ${file.badgeTone}`}>
                              {renderFileKindIcon(file.kind)}
                            </span>
                            <span>{file.name}</span>
                          </div>
                        </td>
                        <td>{file.modified}</td>
                        <td>{file.size}</td>
                        <td>
                          <div className="w-owner-cell">
                            <span
                              className="w-owner-avatar"
                              style={{ background: file.ownerColor }}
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
                              className="w-row-action-btn danger"
                              onClick={() => handleDeleteFile(file.id)}
                              title="Delete"
                              aria-label={`Delete ${file.name}`}
                            >
                              <Trash2 size={16} />
                            </button>
                            <button
                              type="button"
                              className="w-row-action-btn"
                              title="Download"
                              aria-label={`Download ${file.name}`}
                            >
                              <Download size={16} />
                            </button>
                            <button
                              type="button"
                              className="w-row-action-btn"
                              title="More"
                              aria-label={`More actions for ${file.name}`}
                            >
                              <MoreVertical size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
