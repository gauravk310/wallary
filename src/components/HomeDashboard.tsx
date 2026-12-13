'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bot,
  LogOut,
  MessageSquareCode,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Unplug,
} from 'lucide-react';
import type { SessionUser } from '@/lib/auth';
import type { WhatsAppPublicState } from '@/lib/whatsapp/whatsappManager';

interface HomeDashboardProps {
  user: SessionUser;
  initialState: WhatsAppPublicState;
}

export default function HomeDashboard({ user, initialState }: HomeDashboardProps) {
  const router = useRouter();
  const [waState, setWaState] = useState<WhatsAppPublicState>(initialState);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const eventSource = new EventSource('/api/whatsapp/events');
    eventSource.onmessage = (event) => {
      try {
        const nextState = JSON.parse(event.data) as WhatsAppPublicState;
        setWaState(nextState);
      } catch {
        // ignore malformed frames
      }
    };
    return () => {
      eventSource.close();
    };
  }, []);

  async function handleConnect() {
    setBusy(true);
    try {
      const res = await fetch('/api/whatsapp/connect', { method: 'POST' });
      if (res.ok) {
        setWaState((await res.json()) as WhatsAppPublicState);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnect() {
    setBusy(true);
    try {
      const res = await fetch('/api/whatsapp/disconnect', { method: 'POST' });
      if (res.ok) {
        setWaState((await res.json()) as WhatsAppPublicState);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  const badgeClass =
    waState.status === 'connected'
      ? 'badge badge-connected'
      : waState.status === 'qr' || waState.status === 'connecting'
      ? 'badge badge-qr'
      : 'badge badge-disconnected';

  return (
    <div className="dashboard">
      <header className="topbar">
        <div className="brand">
          <span className="brand-icon">
            <MessageSquareCode size={20} />
          </span>
          <div>
            <div>Wallary Home</div>
            <div className="muted" style={{ fontSize: '0.8rem' }}>
              Signed in as {user.name} ({user.email})
            </div>
          </div>
        </div>

        <button className="btn btn-secondary" onClick={handleLogout}>
          <LogOut size={16} />
          Logout
        </button>
      </header>

      <div className="grid">
        <section className="card">
          <div className="card-header">
            <div className="card-title">
              <QrCode size={20} color="#25d366" />
              <span>WhatsApp Scanner</span>
            </div>
            <span className={badgeClass}>{waState.status}</span>
          </div>

          <p className="muted">
            Link your WhatsApp account by scanning the QR code from{' '}
            <strong>WhatsApp → Linked Devices → Link a Device</strong>.
          </p>

          {waState.status === 'qr' && waState.qrDataUrl && (
            <div className="qr-box">
              <img className="qr-img" src={waState.qrDataUrl} alt="WhatsApp QR Code" />
              <div className="muted">Scan this QR code with your phone</div>
            </div>
          )}

          {waState.status === 'connecting' && !waState.qrDataUrl && (
            <div className="qr-box">
              <RefreshCw size={28} color="#f59e0b" />
              <div className="muted">Generating QR code...</div>
            </div>
          )}

          {waState.status === 'connected' && (
            <div className="qr-box" style={{ borderStyle: 'solid', borderColor: '#25d36655' }}>
              <ShieldCheck size={34} color="#25d366" />
              <div>
                <div style={{ fontWeight: 600 }}>
                  {waState.displayName || 'WhatsApp Connected'}
                </div>
                {waState.phoneNumber && (
                  <div className="muted">+{waState.phoneNumber}</div>
                )}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
            {waState.status === 'disconnected' ? (
              <button
                className="btn btn-primary btn-full"
                onClick={handleConnect}
                disabled={busy}
              >
                <QrCode size={18} />
                {busy ? 'Starting...' : 'Connect WhatsApp'}
              </button>
            ) : (
              <button
                className="btn btn-danger btn-full"
                onClick={handleDisconnect}
                disabled={busy}
              >
                <Unplug size={18} />
                {busy ? 'Disconnecting...' : 'Disconnect WhatsApp'}
              </button>
            )}
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div className="card-title">
              <Bot size={20} color="#38bdf8" />
              <span>Self-Chat Auto-Reply Bot</span>
            </div>
            <span
              className={
                waState.status === 'connected'
                  ? 'badge badge-connected'
                  : 'badge badge-disconnected'
              }
            >
              {waState.status === 'connected' ? 'Active' : 'Idle'}
            </span>
          </div>

          <div className="rule-box">
            <div className="rule-row">
              <span className="muted">Allowed Sender</span>
              <strong>Self Account Only (Message Yourself)</strong>
            </div>
            <div className="rule-row">
              <span className="muted">Trigger</span>
              <code>&quot;Hi&quot;</code>
            </div>
            <div className="rule-row">
              <span className="muted">Response</span>
              <code>&quot;hello&quot;</code>
            </div>
          </div>

          <div style={{ fontSize: '0.88rem', fontWeight: 600, marginBottom: 10 }}>
            Live Bot Activity
          </div>

          <div className="log-list">
            {waState.logs.length === 0 ? (
              <div className="muted">
                No activity yet. Connect WhatsApp and send &quot;Hi&quot; to your own chat.
              </div>
            ) : (
              waState.logs.map((log) => (
                <div
                  key={log.id}
                  className={`log-item ${
                    log.type === 'reply'
                      ? 'log-reply'
                      : log.type === 'incoming'
                      ? 'log-incoming'
                      : log.type === 'error'
                      ? 'log-error'
                      : ''
                  }`}
                >
                  <span>{log.message}</span>
                  <span
                    className="muted"
                    style={{ whiteSpace: 'nowrap', fontSize: '0.75rem' }}
                    suppressHydrationWarning
                  >
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
