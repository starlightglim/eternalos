/**
 * MessengerWindow — EternalOS Friends, 1-on-1 DMs (friends-only),
 * and the official EternalOS Updates broadcast channel (@meow).
 */

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useSocialStore } from '../../stores/socialStore';
import type { AnnouncementTag } from '../../services/social';
import { RichTextWithEmbeds } from '../ui/RichTextWithEmbeds';
import styles from './MessengerWindow.module.css';

type ActiveChannel = { kind: 'updates' } | { kind: 'dm'; friendUid: string };

const TAG_LABELS: Record<AnnouncementTag, string> = {
  update: 'Update',
  feature: 'New Feature',
  fix: 'Fix',
  event: 'Event',
};

function formatShortTime(ts: number): string {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function initialsOf(username: string): string {
  return (username.replace(/^@/, '').slice(0, 2) || '?').toUpperCase();
}

/** Decode legacy HTML entities stored by earlier sanitizeText writes. */
function decodeLegacyEntities(text: string): string {
  if (!text.includes('&')) return text;
  return text
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

export function MessengerWindow() {
  const user = useAuthStore((s) => s.user);
  const {
    loaded,
    isAdmin,
    friends,
    incomingRequests,
    outgoingRequests,
    blocked,
    announcements,
    unreadAnnouncements,
    messagesByFriend,
    loadingThreadUid,
    refreshOverview,
    loadMessages,
    sendMessage,
    requestFriend,
    acceptRequest,
    declineRequest,
    unfriend,
    block,
    unblock,
    markUpdatesRead,
    postAnnouncement,
    removeAnnouncement,
  } = useSocialStore();

  const [active, setActive] = useState<ActiveChannel>({ kind: 'updates' });
  const [mobileView, setMobileView] = useState<'list' | 'thread'>('list');
  const [addUsername, setAddUsername] = useState('');
  const [addStatus, setAddStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [adding, setAdding] = useState(false);

  // DM composer state
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [dmError, setDmError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Admin announcement composer state
  const [showComposer, setShowComposer] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annTag, setAnnTag] = useState<AnnouncementTag>('update');
  const [annPinned, setAnnPinned] = useState(false);
  const [postingAnn, setPostingAnn] = useState(false);
  const [annError, setAnnError] = useState<string | null>(null);

  const activeFriendUid = active.kind === 'dm' ? active.friendUid : null;
  const activeFriend = activeFriendUid ? friends.find((f) => f.uid === activeFriendUid) ?? null : null;
  const threadMessages = activeFriendUid ? messagesByFriend[activeFriendUid] ?? [] : [];

  // Initial load + live polling while Messenger window is open
  useEffect(() => {
    void refreshOverview();
    const timer = window.setInterval(() => {
      void refreshOverview();
    }, 6000);
    return () => window.clearInterval(timer);
  }, [refreshOverview]);

  // Mark official updates read whenever viewing the Updates channel
  useEffect(() => {
    if (active.kind === 'updates' && unreadAnnouncements > 0) {
      void markUpdatesRead();
    }
  }, [active.kind, unreadAnnouncements, markUpdatesRead]);

  // Load & poll active DM thread every 4s
  useEffect(() => {
    if (!activeFriendUid) return;
    void loadMessages(activeFriendUid);
    const timer = window.setInterval(() => {
      void loadMessages(activeFriendUid);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [activeFriendUid, loadMessages]);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [threadMessages.length, activeFriendUid]);

  const handleAddFriend = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = addUsername.trim().replace(/^@/, '');
    if (!cleaned || adding) return;
    setAdding(true);
    setAddStatus(null);
    try {
      const status = await requestFriend(cleaned);
      setAddUsername('');
      setAddStatus({
        kind: 'ok',
        text:
          status === 'accepted'
            ? `You and @${cleaned} are now friends!`
            : `Friend request sent to @${cleaned}.`,
      });
    } catch (err) {
      setAddStatus({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Could not send request.',
      });
    } finally {
      setAdding(false);
    }
  };

  const handleSendDm = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeFriendUid || !draft.trim() || sending) return;
    setSending(true);
    setDmError(null);
    try {
      await sendMessage(activeFriendUid, draft.trim());
      setDraft('');
    } catch (err) {
      setDmError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handlePostAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annBody.trim() || postingAnn) return;
    setPostingAnn(true);
    setAnnError(null);
    try {
      await postAnnouncement({
        title: annTitle.trim(),
        body: annBody.trim(),
        tag: annTag,
        pinned: annPinned,
      });
      setAnnTitle('');
      setAnnBody('');
      setAnnPinned(false);
      setShowComposer(false);
    } catch (err) {
      setAnnError(err instanceof Error ? err.message : 'Failed to post update.');
    } finally {
      setPostingAnn(false);
    }
  };

  return (
    <div
      className={styles.shell}
      data-no-drag="true"
      data-theme-immune="true"
      data-mobile-view={mobileView}
    >
      {/* Left Buddy List / Channels Sidebar */}
      <aside className={styles.sidebar}>
        <div className={styles.sidebarSection}>
          <button
            type="button"
            className={`${styles.channelBtn} ${active.kind === 'updates' ? styles.channelBtnActive : ''}`}
            onClick={() => {
              setActive({ kind: 'updates' });
              setMobileView('thread');
            }}
          >
            <span className={styles.updatesIcon}>★</span>
            <span className={styles.channelMeta}>
              <span className={styles.channelName}>EternalOS Updates</span>
              <span className={styles.channelSub}>Official announcements</span>
            </span>
            {unreadAnnouncements > 0 && (
              <span className={styles.unreadBadge}>{unreadAnnouncements}</span>
            )}
          </button>
        </div>

        {/* Add Friend Form */}
        <form className={styles.addFriendForm} onSubmit={handleAddFriend}>
          <input
            type="text"
            className={styles.addFriendInput}
            placeholder="Add @username..."
            value={addUsername}
            onChange={(e) => setAddUsername(e.target.value)}
            maxLength={24}
            aria-label="Add friend by username"
          />
          <button
            type="submit"
            className={styles.addFriendBtn}
            disabled={adding || !addUsername.trim()}
            title="Send friend request"
          >
            {adding ? '…' : '+'}
          </button>
        </form>
        {addStatus && (
          <div
            className={addStatus.kind === 'err' ? styles.statusErr : styles.statusOk}
            role={addStatus.kind === 'err' ? 'alert' : 'status'}
          >
            {addStatus.text}
          </div>
        )}

        {/* Incoming & Outgoing Friend Requests */}
        {(incomingRequests.length > 0 || outgoingRequests.length > 0) && (
          <div className={styles.listGroup}>
            <div className={styles.groupHeading}>
              Requests ({incomingRequests.length + outgoingRequests.length})
            </div>
            {incomingRequests.map((req) => (
              <div key={`in-${req.uid}`} className={styles.requestRow}>
                <span className={styles.requestName}>@{req.username}</span>
                <div className={styles.requestActions}>
                  <button
                    type="button"
                    className={styles.acceptBtn}
                    onClick={() => void acceptRequest(req.uid)}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className={styles.declineBtn}
                    onClick={() => void declineRequest(req.uid)}
                    title="Decline"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
            {outgoingRequests.map((req) => (
              <div key={`out-${req.uid}`} className={styles.requestRow}>
                <span className={styles.requestName}>
                  @{req.username} <em className={styles.pendingTag}>sent</em>
                </span>
                <button
                  type="button"
                  className={styles.declineBtn}
                  onClick={() => void declineRequest(req.uid)}
                  title="Cancel request"
                >
                  Cancel
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Friends List */}
        <div className={`${styles.listGroup} ${styles.friendsScroll}`}>
          <div className={styles.groupHeading}>Friends ({friends.length})</div>
          {friends.length === 0 ? (
            <div className={styles.emptyFriends}>
              {loaded
                ? 'No friends yet. Enter a @username above to send a friend request!'
                : 'Loading…'}
            </div>
          ) : (
            friends.map((friend) => {
              const isSelected = active.kind === 'dm' && active.friendUid === friend.uid;
              return (
                <button
                  key={friend.uid}
                  type="button"
                  className={`${styles.friendBtn} ${isSelected ? styles.channelBtnActive : ''}`}
                  onClick={() => {
                    setActive({ kind: 'dm', friendUid: friend.uid });
                    setMobileView('thread');
                  }}
                >
                  <span className={styles.avatar}>{initialsOf(friend.username)}</span>
                  <span className={styles.channelMeta}>
                    <span className={styles.friendTopRow}>
                      <span className={styles.channelName}>@{friend.username}</span>
                      {friend.lastMessageAt && (
                        <span className={styles.timeMini}>{formatShortTime(friend.lastMessageAt)}</span>
                      )}
                    </span>
                    <span className={styles.channelSub}>
                      {friend.lastMessage
                        ? `${friend.lastSenderUid === user?.uid ? 'You: ' : ''}${decodeLegacyEntities(friend.lastMessage)}`
                        : 'Say hello!'}
                    </span>
                  </span>
                  {friend.unreadCount > 0 && (
                    <span className={styles.unreadBadge}>{friend.unreadCount}</span>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Blocked users */}
        {blocked.length > 0 && (
          <div className={styles.blockedFooter}>
            <div className={styles.groupHeading}>Blocked ({blocked.length})</div>
            {blocked.map((b) => (
              <div key={`blk-${b.uid}`} className={styles.requestRow}>
                <span className={styles.requestName}>@{b.username}</span>
                <button
                  type="button"
                  className={styles.declineBtn}
                  onClick={() => void unblock(b.uid)}
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        )}
      </aside>

      {/* Right Main Pane */}
      <main className={styles.mainPane}>
        {active.kind === 'updates' ? (
          <>
            <header className={styles.paneHeader}>
              <div className={styles.friendHeaderInfo}>
                <button
                  type="button"
                  className={styles.mobileBackBtn}
                  onClick={() => setMobileView('list')}
                  aria-label="Back to chats"
                >
                  ←
                </button>
                <div>
                  <div className={styles.paneTitle}>★ EternalOS Updates</div>
                  <div className={styles.paneSubtitle}>News, drops & patch notes from @meow</div>
                </div>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => setShowComposer((v) => !v)}
                >
                  {showComposer ? 'Close' : '+ Post Update'}
                </button>
              )}
            </header>

            {isAdmin && showComposer && (
              <form className={styles.annComposer} onSubmit={handlePostAnnouncement}>
                <div className={styles.annComposerRow}>
                  <input
                    type="text"
                    className={styles.annInput}
                    placeholder="Update title..."
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    maxLength={120}
                    required
                  />
                  <select
                    className={styles.annSelect}
                    value={annTag}
                    onChange={(e) => setAnnTag(e.target.value as AnnouncementTag)}
                    aria-label="Update tag"
                  >
                    <option value="update">Update</option>
                    <option value="feature">New Feature</option>
                    <option value="fix">Fix</option>
                    <option value="event">Event</option>
                  </select>
                </div>
                <textarea
                  className={styles.annTextarea}
                  placeholder="Write your update for all EternalOS users..."
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  maxLength={2000}
                  rows={3}
                  required
                />
                {annError && <div className={styles.statusErr} role="alert">{annError}</div>}
                <div className={styles.annComposerFooter}>
                  <label className={styles.pinCheckbox}>
                    <input
                      type="checkbox"
                      checked={annPinned}
                      onChange={(e) => setAnnPinned(e.target.checked)}
                    />
                    Pin to top
                  </label>
                  <button
                    type="submit"
                    className={styles.primaryBtn}
                    disabled={postingAnn || !annTitle.trim() || !annBody.trim()}
                  >
                    {postingAnn ? 'Posting…' : 'Broadcast Update'}
                  </button>
                </div>
              </form>
            )}

            <div className={styles.feedScroll}>
              {announcements.length === 0 ? (
                <div className={styles.emptyMain}>
                  <div className={styles.emptyIcon}>★</div>
                  <div className={styles.emptyTitle}>No updates yet</div>
                  <div className={styles.emptyHint}>
                    {isAdmin
                      ? 'Click "+ Post Update" above to broadcast an announcement to all EternalOS users.'
                      : 'Official announcements and new feature drops will appear right here.'}
                  </div>
                </div>
              ) : (
                announcements.map((ann) => (
                  <article key={ann.id} className={styles.annCard}>
                    <div className={styles.annCardTop}>
                      <span className={`${styles.tagPill} ${styles[`tag_${ann.tag}`] || ''}`}>
                        {ann.pinned ? '📌 ' : ''}
                        {TAG_LABELS[ann.tag] || 'Update'}
                      </span>
                      <span className={styles.annMeta}>
                        @{ann.authorUsername} · {formatShortTime(ann.createdAt)}
                      </span>
                      {isAdmin && (
                        <button
                          type="button"
                          className={styles.deleteAnnBtn}
                          onClick={() => void removeAnnouncement(ann.id)}
                          title="Delete update"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                    <h3 className={styles.annTitle}>{decodeLegacyEntities(ann.title)}</h3>
                    <div className={styles.annBody}>
                      <RichTextWithEmbeds text={decodeLegacyEntities(ann.body)} />
                    </div>
                  </article>
                ))
              )}
            </div>
          </>
        ) : activeFriend ? (
          <>
            <header className={styles.paneHeader}>
              <div className={styles.friendHeaderInfo}>
                <button
                  type="button"
                  className={styles.mobileBackBtn}
                  onClick={() => setMobileView('list')}
                  aria-label="Back to chats"
                >
                  ←
                </button>
                <span className={styles.avatarLg}>{initialsOf(activeFriend.username)}</span>
                <div>
                  <div className={styles.paneTitle}>@{activeFriend.username}</div>
                  <div className={styles.paneSubtitle}>Direct Message</div>
                </div>
              </div>
              <div className={styles.headerActions}>
                <a
                  href={`/@${encodeURIComponent(activeFriend.username)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.ghostBtn}
                >
                  Visit Desktop
                </a>
                <button
                  type="button"
                  className={styles.ghostBtn}
                  onClick={() => {
                    void unfriend(activeFriend.uid);
                    setActive({ kind: 'updates' });
                  }}
                >
                  Unfriend
                </button>
                <button
                  type="button"
                  className={styles.dangerBtn}
                  onClick={() => {
                    void block(activeFriend.uid);
                    setActive({ kind: 'updates' });
                  }}
                >
                  Block
                </button>
              </div>
            </header>

            <div className={styles.messagesScroll}>
              {loadingThreadUid === activeFriend.uid && threadMessages.length === 0 ? (
                <div className={styles.emptyMain}>Loading messages…</div>
              ) : threadMessages.length === 0 ? (
                <div className={styles.emptyMain}>
                  <div className={styles.emptyIcon}>💬</div>
                  <div className={styles.emptyTitle}>Start chatting with @{activeFriend.username}</div>
                  <div className={styles.emptyHint}>Send a message below to say hi!</div>
                </div>
              ) : (
                threadMessages.map((msg) => {
                  const mine = msg.senderUid === user?.uid;
                  return (
                    <div
                      key={msg.id}
                      className={`${styles.msgRow} ${mine ? styles.msgRowMine : styles.msgRowTheirs}`}
                    >
                      <div className={`${styles.msgBubble} ${mine ? styles.msgMine : styles.msgTheirs}`}>
                        <div className={styles.msgBody}>
                          <RichTextWithEmbeds
                            text={decodeLegacyEntities(msg.body)}
                            tone={mine ? 'inverted' : 'default'}
                          />
                        </div>
                        <div className={styles.msgTime}>{formatShortTime(msg.createdAt)}</div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {dmError && <div className={styles.dmErrorBar}>{dmError}</div>}

            <form className={styles.dmComposer} onSubmit={handleSendDm}>
              <input
                type="text"
                className={styles.dmInput}
                placeholder={`Message @${activeFriend.username}...`}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                maxLength={1000}
              />
              <button
                type="submit"
                className={styles.primaryBtn}
                disabled={sending || !draft.trim()}
              >
                {sending ? '…' : 'Send'}
              </button>
            </form>
          </>
        ) : (
          <div className={styles.emptyMain}>
            <button
              type="button"
              className={styles.mobileBackBtn}
              onClick={() => setMobileView('list')}
              aria-label="Back to chats"
            >
              ←
            </button>
            <div className={styles.emptyTitle}>Select a friend or EternalOS Updates</div>
          </div>
        )}
      </main>
    </div>
  );
}
