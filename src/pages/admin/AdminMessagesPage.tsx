import { useEffect, useState } from 'react';
import { AdminLayout } from '../../components/layouts/AdminLayout';
import { useAppState } from '../../context/AppStateContext';

export function AdminMessagesPage() {
  const {
    messages,
    messagesLoading,
    hasMoreMessages,
    loadingMoreMessages,
    loadMoreMessages,
    ensureCollectionLoaded,
    updateMessageStatus,
    showToast,
  } = useAppState();

  useEffect(() => {
    void ensureCollectionLoaded('messages');
  }, [ensureCollectionLoaded]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [replyText, setReplyText] = useState('');
  const [updating, setUpdating] = useState(false);

  const activeMessage = messages.find((m) => m.id === selectedId) ?? messages[0];

  const handleUpdateStatus = async (id: string, status: 'Unread' | 'Read' | 'Replied') => {
    setUpdating(true);
    try {
      await updateMessageStatus(id, status);
      if (status === 'Replied') {
        setReplyText('');
        showToast('Message marked as replied in Firestore', 'success');
      }
    } catch {
      showToast('Failed to update message status', 'error');
    } finally {
      setUpdating(false);
    }
  };

  return (
    <AdminLayout
      title="Contact Messages Inbox"
      subtitle="Respond to club onboarding requests, faculty circular notes, and student inquiries."
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        <div className="lg:col-span-5 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md divide-y divide-light-outline-variant dark:divide-dark-outline-variant overflow-hidden">
          {messagesLoading && messages.length === 0 ? (
            <div className="p-gutter-lg font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Loading contact messages...
            </div>
          ) : messages.length === 0 ? (
            <div className="p-gutter-lg font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              No contact messages in inbox.
            </div>
          ) : (
            messages.map((msg) => {
              const active = activeMessage?.id === msg.id;
              return (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(msg.id);
                    if (msg.status === 'Unread') void handleUpdateStatus(msg.id, 'Read');
                  }}
                  className={`w-full text-left p-gutter-md flex flex-col gap-1 transition-colors duration-state-change ${
                    active
                      ? 'bg-light-primary-container/50 dark:bg-dark-primary-container/40'
                      : 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">
                      {msg.category}
                    </span>
                    <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {msg.status}
                    </span>
                  </div>
                  <p className="font-title text-title-md line-clamp-1">{msg.subject}</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {msg.senderName} · {msg.receivedAt}
                  </p>
                </button>
              );
            })
          )}
          {hasMoreMessages && (
            <div className="p-gutter-sm flex justify-center">
              <button
                type="button"
                disabled={loadingMoreMessages}
                onClick={() => void loadMoreMessages()}
                className="w-full py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-primary dark:text-dark-primary disabled:opacity-50"
              >
                {loadingMoreMessages ? 'Loading more...' : 'Load More Messages'}
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          {activeMessage ? (
            <>
              <div className="flex flex-col gap-1 pb-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant">
                <span className="font-mono text-mono-sm text-light-primary dark:text-dark-primary">
                  {activeMessage.id} · {activeMessage.category}
                </span>
                <h2 className="font-headline text-headline-md">{activeMessage.subject}</h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  From <strong>{activeMessage.senderName}</strong> ({activeMessage.senderEmail}) ·{' '}
                  {activeMessage.receivedAt}
                </p>
              </div>

              <p className="font-body text-body-lg text-light-on-surface dark:text-dark-on-surface leading-relaxed">
                {activeMessage.message}
              </p>

              <div className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
                <textarea
                  rows={3}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply to ${activeMessage.senderEmail}...`}
                  className="rounded bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant text-body-md"
                />
                <div className="flex justify-end gap-gutter-sm">
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() => void handleUpdateStatus(activeMessage.id, 'Read')}
                    className="px-gutter-md py-1.5 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md disabled:opacity-50"
                  >
                    Mark as Read
                  </button>
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() => void handleUpdateStatus(activeMessage.id, 'Replied')}
                    className="px-gutter-md py-1.5 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md disabled:opacity-50"
                  >
                    Mark as Replied
                  </button>
                </div>
              </div>
            </>
          ) : (
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Select a message to inspect.
            </p>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
