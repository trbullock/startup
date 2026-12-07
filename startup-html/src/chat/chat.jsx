import React from 'react';
import { Link } from 'react-router-dom';
import './chat.css';

async function readJsonResponse(response) {
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('The chat service returned an unexpected response. Check that the service is running.');
  }

  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.msg || 'The chat request failed.');
  }
  return result;
}

function mergeMessages(currentMessages, incomingMessages) {
  const messagesById = new Map(currentMessages.map((message) => [message.id, message]));
  incomingMessages.forEach((message) => messagesById.set(message.id, message));
  return [...messagesById.values()].sort((first, second) => (
    first.sentAt.localeCompare(second.sentAt)
  ));
}

export function Chat({ currentUser }) {
  const [messages, setMessages] = React.useState([]);
  const [messageText, setMessageText] = React.useState('');
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);
  const [connectionStatus, setConnectionStatus] = React.useState('connecting');
  const socketRef = React.useRef(null);
  const pendingMessageIdRef = React.useRef(null);

  React.useEffect(() => {
    let active = true;
    let reconnectTimeoutId;
    let hasConnected = false;
    let socket;

    async function loadMessages() {
      try {
        const response = await fetch('/api/chat/messages', { credentials: 'include' });
        const result = await readJsonResponse(response);
        if (active) {
          setMessages((currentMessages) => mergeMessages(currentMessages, result));
          setError('');
        }
      } catch (loadError) {
        if (active) {
          setError(loadError.message || 'Could not load chat messages.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    function connect() {
      if (!active) return;

      setConnectionStatus(hasConnected ? 'reconnecting' : 'connecting');
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      socket = new WebSocket(`${protocol}//${window.location.host}/ws`);
      socketRef.current = socket;

      socket.addEventListener('open', () => {
        if (!active) return;
        hasConnected = true;
        setConnectionStatus('connected');
        loadMessages();
      });

      socket.addEventListener('message', (event) => {
        if (!active) return;

        let chatEvent;
        try {
          if (typeof event.data !== 'string') {
            throw new Error('Chat events must be text.');
          }
          chatEvent = JSON.parse(event.data);
        } catch {
          setError('The chat service sent an invalid event.');
          return;
        }

        if (chatEvent.type === 'chat:message' && chatEvent.message?.id) {
          setMessages((currentMessages) => mergeMessages(currentMessages, [chatEvent.message]));
          if (chatEvent.clientMessageId === pendingMessageIdRef.current) {
            pendingMessageIdRef.current = null;
            setMessageText('');
            setSubmitting(false);
          }
          setError('');
        } else if (chatEvent.type === 'chat:error') {
          pendingMessageIdRef.current = null;
          setSubmitting(false);
          setError(chatEvent.msg || 'Your message could not be sent.');
        }
      });

      socket.addEventListener('error', () => {
        if (active) setConnectionStatus('reconnecting');
      });

      socket.addEventListener('close', () => {
        if (!active) return;
        if (socketRef.current === socket) socketRef.current = null;
        pendingMessageIdRef.current = null;
        setSubmitting(false);
        setConnectionStatus('reconnecting');
        reconnectTimeoutId = window.setTimeout(connect, 2000);
      });
    }

    connect();
    loadMessages();

    return () => {
      active = false;
      window.clearTimeout(reconnectTimeoutId);
      const currentSocket = socketRef.current;
      socketRef.current = null;
      if (currentSocket && currentSocket.readyState !== WebSocket.CLOSED) {
        currentSocket.close(1000, 'Leaving chat');
      }
    };
  }, []);

  function handleSubmit(event) {
    event.preventDefault();
    const text = messageText.trim();

    if (!text || !currentUser || submitting) return;

    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      setError('Chat is reconnecting. Your message has not been sent.');
      return;
    }

    const clientMessageId = window.crypto.randomUUID();
    setSubmitting(true);
    try {
      pendingMessageIdRef.current = clientMessageId;
      socket.send(JSON.stringify({ type: 'chat:send', text, clientMessageId }));
      setError('');
    } catch {
      pendingMessageIdRef.current = null;
      setSubmitting(false);
      setError('Your message could not be sent. Please try again.');
    }
  }

  const connectionLabel = {
    connecting: 'Connecting',
    connected: 'Connected',
    reconnecting: 'Reconnecting',
  }[connectionStatus];

  return (
    <main className="container page-main chat-page">
      <section className="content-panel chat-panel" aria-labelledby="chat-heading">
        <header className="chat-room-header">
          <div className="chat-room-avatar" aria-hidden="true">FT</div>
          <div>
            <h2 id="chat-heading">Fishing community</h2>
            <p>Share tips, catches, and local conditions.</p>
          </div>
          <p className={`chat-connection-status chat-connection-status--${connectionStatus}`} role="status">
            <span className="chat-connection-indicator" aria-hidden="true" />
            {connectionLabel}
          </p>
        </header>

        <div id="chat-messages" aria-label="Community chat conversation" aria-live="polite">
          {loading ? (
            <p role="status">Loading messages...</p>
          ) : messages.length === 0 ? (
            <div className="chat-empty-state">
              <p role="status">There are no messages yet. Start the conversation.</p>
            </div>
          ) : (
            <ol className="chat-message-list">
              {messages.map((message) => (
                <li
                  key={message.id}
                  className={`chat-message${message.author === currentUser?.displayName ? ' chat-message--own' : ''}`}
                >
                  <div className="chat-message-avatar" aria-hidden="true">
                    {message.author?.slice(0, 1).toUpperCase() || 'A'}
                  </div>
                  <div className="chat-message-content">
                    <div className="chat-message-meta">
                      <strong>{message.author}</strong>
                      <time dateTime={message.sentAt}>
                        {new Date(message.sentAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                      </time>
                    </div>
                    <p className="chat-message-bubble">{message.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        {error && <p className="chat-error" role="alert">{error}</p>}

        {currentUser ? (
          <>
            <p className="chat-posting-as">
              Posting as <strong id="chat-username">{currentUser.displayName}</strong>
            </p>
            <form className="chat-composer" onSubmit={handleSubmit}>
              <label className="visually-hidden" htmlFor="message">Message</label>
              <input
                className="form-control chat-composer-input"
                id="message"
                name="message"
                type="text"
                placeholder="Write a message..."
                value={messageText}
                onChange={(event) => setMessageText(event.target.value)}
                required
              />
              <button
                className="btn btn-primary chat-send-button"
                type="submit"
                disabled={!messageText.trim() || submitting || connectionStatus !== 'connected'}
              >
                {submitting ? 'Sending...' : connectionStatus === 'connected' ? 'Send' : 'Connecting...'}
              </button>
            </form>
          </>
        ) : (
          <p className="chat-sign-in"><Link to="/login">Sign in</Link> to send a message.</p>
        )}
      </section>
    </main>
  );
}