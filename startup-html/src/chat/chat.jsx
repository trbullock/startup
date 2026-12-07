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

export function Chat({ currentUser }) {
  const [messages, setMessages] = React.useState([]);
  const [messageText, setMessageText] = React.useState('');
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    let timeoutId;

    async function loadMessages() {
      try {
        const response = await fetch('/api/chat/messages', { credentials: 'include' });
        const result = await readJsonResponse(response);
        if (active) {
          setMessages((currentMessages) => {
            const messagesById = new Map(currentMessages.map((message) => [message.id, message]));
            result.forEach((message) => messagesById.set(message.id, message));
            return [...messagesById.values()].sort((first, second) => (
              first.sentAt.localeCompare(second.sentAt)
            ));
          });
          setError('');
        }
      } catch (loadError) {
        if (active) {
          setError(loadError.message || 'Could not load chat messages.');
        }
      } finally {
        if (active) {
          setLoading(false);
          timeoutId = setTimeout(loadMessages, 5000);
        }
      }
    }

    loadMessages();
    return () => {
      active = false;
      clearTimeout(timeoutId);
    };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    const text = messageText.trim();

    if (!text || !currentUser || submitting) return;

    setSubmitting(true);
    try {
      const response = await fetch('/api/chat/messages', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const newMessage = await readJsonResponse(response);
      setMessages((previousMessages) => [...previousMessages, newMessage]);
      setMessageText('');
      setError('');
    } catch (submitError) {
      setError(submitError.message || 'Your message could not be sent.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="container page-main chat-page">
      <section className="content-panel chat-panel" aria-labelledby="chat-heading">
        <header className="chat-room-header">
          <div className="chat-room-avatar" aria-hidden="true">FT</div>
          <div>
            <h2 id="chat-heading">Fishing community</h2>
            <p>Share tips, catches, and local conditions.</p>
          </div>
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
              <button className="btn btn-primary chat-send-button" type="submit" disabled={!messageText.trim() || submitting}>
                {submitting ? 'Sending...' : 'Send'}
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