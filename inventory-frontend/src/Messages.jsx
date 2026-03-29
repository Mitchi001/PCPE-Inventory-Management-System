import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS, getCachedApi, invalidateApiCache } from './api';

const API_URL = LARAVEL_API_URLS.messages;

const areMessageListsEqual = (left = [], right = []) => {
  if (left.length !== right.length) return false;
  return left.every((item, index) => {
    const other = right[index];
    return other
      && Number(item.chat_message_id) === Number(other.chat_message_id)
      && Number(item.sender_user_id) === Number(other.sender_user_id)
      && Number(item.receiver_user_id) === Number(other.receiver_user_id)
      && String(item.message_text || '') === String(other.message_text || '')
      && String(item.created_at || '') === String(other.created_at || '')
      && Number(item.is_read || 0) === Number(other.is_read || 0);
  });
};

const areUserListsEqual = (left = [], right = []) => {
  if (left.length !== right.length) return false;
  return left.every((item, index) => {
    const other = right[index];
    return other
      && Number(item.user_id) === Number(other.user_id)
      && String(item.full_name || '') === String(other.full_name || '')
      && String(item.role || '') === String(other.role || '')
      && Number(item.unread_count || 0) === Number(other.unread_count || 0);
  });
};

const Messages = ({ onUnreadChange }) => {
  const [users, setUsers] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState(0);
  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const selectedUser = useMemo(
    () => users.find((u) => Number(u.user_id) === Number(selectedUserId)) || null,
    [users, selectedUserId]
  );

  const fetchData = useCallback(async ({ keepSelection = true, useCache = false, silent = false, peerId = 0 } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const params = {};
      if (peerId > 0) params.peer_id = peerId;
      const requester = useCache ? getCachedApi : axios.get;
      const res = await requester(API_URL, { withCredentials: true, params });
      const fetchedUsers = Array.isArray(res.data?.users) ? res.data.users : [];
      const fetchedMessages = Array.isArray(res.data?.messages) ? res.data.messages : [];
      setUsers((prev) => (areUserListsEqual(prev, fetchedUsers) ? prev : fetchedUsers));
      setMessages((prev) => (areMessageListsEqual(prev, fetchedMessages) ? prev : fetchedMessages));
      setError('');
      if (onUnreadChange) {
        onUnreadChange(Number(res.data?.unread_total || 0));
      }

      if (!keepSelection && fetchedUsers.length > 0) {
        setSelectedUserId(Number(fetchedUsers[0].user_id));
      } else if (peerId === 0 && fetchedUsers.length > 0) {
        setSelectedUserId(Number(fetchedUsers[0].user_id));
      } else if (peerId > 0 && !fetchedUsers.some((u) => Number(u.user_id) === Number(peerId))) {
        setSelectedUserId(fetchedUsers.length > 0 ? Number(fetchedUsers[0].user_id) : 0);
      }
    } catch (err) {
      if (!silent) {
        setError(err?.response?.data?.message || 'Failed to load messages');
        setUsers([]);
        setMessages([]);
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [onUnreadChange]);

  useEffect(() => {
    void fetchData({ keepSelection: false, useCache: true });
  }, [fetchData]);

  useEffect(() => {
    if (!selectedUserId) return;
    void fetchData({ keepSelection: true, peerId: selectedUserId });
    const intervalId = setInterval(() => {
      void fetchData({ keepSelection: true, silent: true, peerId: selectedUserId });
    }, 4000);
    return () => clearInterval(intervalId);
  }, [fetchData, selectedUserId]);

  const sendMessage = async () => {
    const text = messageText.trim();
    if (!selectedUserId || text === '') return;
    setSending(true);
    try {
      await axios.post(
        API_URL,
        {
          action: 'send',
          receiver_id: Number(selectedUserId),
          message_text: text
        },
        { withCredentials: true }
      );
      invalidateApiCache(API_URL);
      setMessageText('');
      await fetchData({ keepSelection: true, peerId: selectedUserId });
    } catch (err) {
      setError(err?.response?.data?.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="app-container">
      <div className="page-header-row">
        <div>
          <h2 className="page-title"><i className="fas fa-comments"></i> Messages</h2>
          <p className="report-subtitle">Coordinate with offices and custodians through real-time asset communication.</p>
        </div>
      </div>

      {error && (
        <div className="panel" style={{ marginBottom: '12px', borderLeft: '4px solid #c0392b' }}>
          <p style={{ margin: 0, color: '#c0392b' }}>{error}</p>
        </div>
      )}

      <div className="split-view" style={{ minHeight: '560px' }}>
        <div className="panel" style={{ flex: '0 0 300px', maxWidth: '300px' }}>
          <h3>Contacts</h3>
          <div style={{ marginTop: '8px', maxHeight: '470px', overflowY: 'auto' }}>
            {users.length === 0 && <p className="faculty-empty">No users found.</p>}
            {users.map((user) => (
              <button
                key={user.user_id}
                type="button"
                onClick={() => setSelectedUserId(Number(user.user_id))}
                className={`btn-reset-light ${Number(user.user_id) === Number(selectedUserId) ? 'active' : ''}`}
                style={{
                  display: 'block',
                  width: '100%',
                  marginBottom: '8px',
                  textAlign: 'left',
                  borderColor: Number(user.user_id) === Number(selectedUserId) ? '#2563eb' : '#d9e2f2',
                  background: Number(user.user_id) === Number(selectedUserId) ? '#eef4ff' : '#fff'
                }}
              >
                <div style={{ fontWeight: 700 }}>{(user.full_name || '').trim() || 'User'}</div>
                <div style={{ fontSize: '12px', color: '#64748b' }}>{user.role || 'User'}</div>
                {Number(user.unread_count) > 0 && (
                  <div style={{ marginTop: '4px', fontSize: '12px', color: '#dc2626' }}>
                    {user.unread_count} unread
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="panel" style={{ flex: '1 1 auto' }}>
          <h3>{selectedUser ? `Conversation with ${(selectedUser.full_name || '').trim() || 'User'}` : 'Select a contact'}</h3>
          <div style={{ marginTop: '10px', minHeight: '390px', maxHeight: '390px', overflowY: 'auto', padding: '10px', background: '#f8fbff', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
            {loading && <p className="faculty-empty">Loading conversation...</p>}
            {!loading && messages.length === 0 && (
              <p className="faculty-empty">{selectedUserId ? 'No messages yet. Start the conversation.' : 'Choose a contact to start messaging.'}</p>
            )}
            {!loading && messages.map((m) => {
              const mine = Number(m.sender_user_id) !== Number(selectedUserId);
              return (
                <div
                  key={m.chat_message_id}
                  style={{
                    display: 'flex',
                    justifyContent: mine ? 'flex-end' : 'flex-start',
                    marginBottom: '10px'
                  }}
                >
                  <div style={{
                    maxWidth: '70%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: mine ? '#2563eb' : '#e5edff',
                    color: mine ? '#fff' : '#1e293b'
                  }}>
                    <div style={{ whiteSpace: 'pre-wrap' }}>{m.message_text}</div>
                    <div style={{ fontSize: '11px', marginTop: '4px', opacity: 0.8 }}>
                      {m.created_at ? new Date(m.created_at).toLocaleString() : '-'}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
            <input
              type="text"
              className="form-control"
              placeholder={selectedUserId ? 'Type a message...' : 'Select a contact first'}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') sendMessage();
              }}
              disabled={!selectedUserId || sending}
            />
            <button className="btn btn-blue" type="button" onClick={sendMessage} disabled={!selectedUserId || sending || messageText.trim() === ''}>
              {sending ? 'Sending...' : 'Send'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Messages;
