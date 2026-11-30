import React from 'react';

export default function NotificationDrawer({
  open,
  onClose,
  notifications,
  onMarkRead,
  onMarkAllRead,
  onClearAll,
  onAction,
}) {
  if (!open) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div className="notif-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Notifications">
      <div className="notif-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="notif-handle" />
        <div className="notif-header">
          <div>
            <h2 className="notif-title">
              Notifications {unreadCount > 0 && <span className="notif-pill">{unreadCount} new</span>}
            </h2>
            <p className="notif-sub">Real-time Khata, Promises &amp; Overdue alerts</p>
          </div>
          <div className="notif-header-actions">
            {unreadCount > 0 && (
              <button type="button" className="notif-text-btn" onClick={onMarkAllRead}>
                Mark all read
              </button>
            )}
            {notifications.length > 0 && (
              <button type="button" className="notif-text-btn muted" onClick={onClearAll}>
                Clear
              </button>
            )}
            <button type="button" className="notif-close-btn" onClick={onClose} aria-label="Close">
              ✕
            </button>
          </div>
        </div>

        <div className="notif-list">
          {notifications.length === 0 ? (
            <div className="notif-empty">
              <div style={{ fontSize: '1.5rem', marginBottom: 6 }}>🔔</div>
              <div>You're all caught up!</div>
              <div style={{ fontSize: '0.75rem', opacity: 0.7, marginTop: 2 }}>
                Voice updates and promise alerts will appear here.
              </div>
            </div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`notif-item ${n.read ? 'read' : 'unread'} type-${n.type || 'info'}`}
                onClick={() => onMarkRead(n.id)}
              >
                <div className="notif-icon-dot">{n.icon || '🔔'}</div>
                <div className="notif-body">
                  <div className="notif-item-top">
                    <span className="notif-item-title">{n.title}</span>
                    <span className="notif-item-time">{n.time}</span>
                  </div>
                  <p className="notif-item-msg">{n.message}</p>
                  {n.actionLabel && (
                    <button
                      type="button"
                      className="notif-action-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onAction(n);
                      }}
                    >
                      {n.actionLabel}
                    </button>
                  )}
                </div>
                {!n.read && <span className="notif-unread-dot" />}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
