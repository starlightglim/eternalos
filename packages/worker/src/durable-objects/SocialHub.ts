/**
 * SocialHub — Global SQLite Durable Object backing EternalOS Messenger:
 *   - Friendships (pending requests, accepted friends, blocks)
 *   - 1-on-1 Direct Messages (friends-only, with per-user unread tracking)
 *   - Official Updates / Announcements channel (broadcast by admin e.g. @meow)
 */

export interface SocialFriendSummary {
  uid: string;
  username: string;
  since: number;
  lastMessage?: string;
  lastMessageAt?: number;
  lastSenderUid?: string;
  unreadCount: number;
}

export interface SocialRequestSummary {
  uid: string;
  username: string;
  createdAt: number;
}

export interface SocialMessage {
  id: string;
  senderUid: string;
  senderUsername: string;
  body: string;
  createdAt: number;
}

export interface SocialAnnouncement {
  id: string;
  title: string;
  body: string;
  tag: 'update' | 'feature' | 'fix' | 'event';
  authorUid: string;
  authorUsername: string;
  pinned: boolean;
  createdAt: number;
}

function makePairKey(uid1: string, uid2: string): [string, string, string] {
  return uid1 < uid2 ? [`${uid1}:${uid2}`, uid1, uid2] : [`${uid2}:${uid1}`, uid2, uid1];
}

export class SocialHub {
  private sql: SqlStorage;

  constructor(state: DurableObjectState) {
    this.sql = state.storage.sql;
    void state.blockConcurrencyWhile(async () => {
      this.createSchema();
    });
  }

  private createSchema(): void {
    this.sql.exec(`CREATE TABLE IF NOT EXISTS friendships (
      pair_key TEXT PRIMARY KEY,
      uid_a TEXT NOT NULL,
      username_a TEXT NOT NULL,
      uid_b TEXT NOT NULL,
      username_b TEXT NOT NULL,
      requester_uid TEXT NOT NULL,
      status TEXT NOT NULL,
      blocked_by TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS idx_friendships_a ON friendships (uid_a, status)`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS idx_friendships_b ON friendships (uid_b, status)`);

    this.sql.exec(`CREATE TABLE IF NOT EXISTS dm_messages (
      id TEXT PRIMARY KEY,
      pair_key TEXT NOT NULL,
      sender_uid TEXT NOT NULL,
      sender_username TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS idx_dm_pair_time ON dm_messages (pair_key, created_at)`);

    this.sql.exec(`CREATE TABLE IF NOT EXISTS dm_reads (
      pair_key TEXT NOT NULL,
      uid TEXT NOT NULL,
      last_read_at INTEGER NOT NULL,
      PRIMARY KEY (pair_key, uid)
    )`);

    this.sql.exec(`CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      tag TEXT NOT NULL,
      author_uid TEXT NOT NULL,
      author_username TEXT NOT NULL,
      pinned INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    )`);
    this.sql.exec(`CREATE INDEX IF NOT EXISTS idx_announcements_time ON announcements (pinned DESC, created_at DESC)`);

    this.sql.exec(`CREATE TABLE IF NOT EXISTS announcement_reads (
      uid TEXT PRIMARY KEY,
      last_read_at INTEGER NOT NULL
    )`);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      if (path === '/overview' && request.method === 'POST') {
        const body = (await request.json()) as { uid: string; username: string };
        return Response.json(this.getOverview(body.uid, body.username));
      }
      if (path === '/friends/request' && request.method === 'POST') {
        const body = (await request.json()) as {
          fromUid: string;
          fromUsername: string;
          toUid: string;
          toUsername: string;
        };
        return this.requestFriend(body.fromUid, body.fromUsername, body.toUid, body.toUsername);
      }
      if (path === '/friends/accept' && request.method === 'POST') {
        const body = (await request.json()) as { uid: string; fromUid: string };
        return this.acceptFriend(body.uid, body.fromUid);
      }
      if (path === '/friends/decline' && request.method === 'POST') {
        const body = (await request.json()) as { uid: string; otherUid: string };
        return this.declineFriend(body.uid, body.otherUid);
      }
      if (path === '/friends/remove' && request.method === 'POST') {
        const body = (await request.json()) as { uid: string; friendUid: string };
        return this.removeFriend(body.uid, body.friendUid);
      }
      if (path === '/friends/block' && request.method === 'POST') {
        const body = (await request.json()) as {
          uid: string;
          username: string;
          targetUid: string;
          targetUsername: string;
        };
        return this.blockUser(body.uid, body.username, body.targetUid, body.targetUsername);
      }
      if (path === '/friends/unblock' && request.method === 'POST') {
        const body = (await request.json()) as { uid: string; targetUid: string };
        return this.unblockUser(body.uid, body.targetUid);
      }
      if (path === '/messages/list' && request.method === 'POST') {
        const body = (await request.json()) as { uid: string; friendUid: string };
        return this.listMessages(body.uid, body.friendUid);
      }
      if (path === '/messages/send' && request.method === 'POST') {
        const body = (await request.json()) as {
          uid: string;
          username: string;
          friendUid: string;
          body: string;
        };
        return this.sendMessage(body.uid, body.username, body.friendUid, body.body);
      }
      if (path === '/announcements/read' && request.method === 'POST') {
        const body = (await request.json()) as { uid: string };
        this.markAnnouncementsRead(body.uid);
        return Response.json({ success: true });
      }
      if (path === '/announcements/create' && request.method === 'POST') {
        const body = (await request.json()) as {
          title: string;
          body: string;
          tag: 'update' | 'feature' | 'fix' | 'event';
          authorUid: string;
          authorUsername: string;
          pinned: boolean;
        };
        return this.createAnnouncement(body);
      }
      if (path === '/announcements/delete' && request.method === 'POST') {
        const body = (await request.json()) as { id: string };
        return this.deleteAnnouncement(body.id);
      }
      if (path === '/purge-user' && request.method === 'POST') {
        const body = (await request.json()) as { uid: string };
        return this.purgeUser(body.uid);
      }

      return Response.json({ error: 'Not found' }, { status: 404 });
    } catch (err) {
      console.error('SocialHub error:', err);
      return Response.json({ error: 'SocialHub internal error' }, { status: 500 });
    }
  }

  private getOverview(uid: string, username: string) {
    // Keep stored username fresh on any existing rows if user renamed
    this.sql.exec(`UPDATE friendships SET username_a = ? WHERE uid_a = ? AND username_a != ?`, username, uid, username);
    this.sql.exec(`UPDATE friendships SET username_b = ? WHERE uid_b = ? AND username_b != ?`, username, uid, username);

    const rows = this.sql
      .exec(
        `SELECT pair_key, uid_a, username_a, uid_b, username_b, requester_uid, status, blocked_by, created_at, updated_at
         FROM friendships
         WHERE uid_a = ? OR uid_b = ?
         ORDER BY updated_at DESC`,
        uid,
        uid
      )
      .toArray();

    const friends: SocialFriendSummary[] = [];
    const incomingRequests: SocialRequestSummary[] = [];
    const outgoingRequests: SocialRequestSummary[] = [];
    const blocked: SocialRequestSummary[] = [];

    for (const row of rows) {
      const pairKey = String(row.pair_key);
      const isA = String(row.uid_a) === uid;
      const otherUid = isA ? String(row.uid_b) : String(row.uid_a);
      const otherUsername = isA ? String(row.username_b) : String(row.username_a);
      const status = String(row.status);
      const requesterUid = String(row.requester_uid);
      const createdAt = Number(row.created_at) || 0;
      const updatedAt = Number(row.updated_at) || createdAt;

      if (status === 'accepted') {
        const lastMsgRow = this.sql
          .exec(
            `SELECT body, created_at, sender_uid FROM dm_messages WHERE pair_key = ? ORDER BY created_at DESC LIMIT 1`,
            pairKey
          )
          .toArray()[0];

        const readRow = this.sql
          .exec(`SELECT last_read_at FROM dm_reads WHERE pair_key = ? AND uid = ?`, pairKey, uid)
          .toArray()[0];
        const lastReadAt = readRow ? Number(readRow.last_read_at) : 0;

        const unreadRow = this.sql
          .exec(
            `SELECT COUNT(*) AS cnt FROM dm_messages WHERE pair_key = ? AND sender_uid != ? AND created_at > ?`,
            pairKey,
            uid,
            lastReadAt
          )
          .toArray()[0];
        const unreadCount = unreadRow ? Number(unreadRow.cnt) : 0;

        friends.push({
          uid: otherUid,
          username: otherUsername,
          since: updatedAt,
          ...(lastMsgRow
            ? {
                lastMessage: String(lastMsgRow.body),
                lastMessageAt: Number(lastMsgRow.created_at),
                lastSenderUid: String(lastMsgRow.sender_uid),
              }
            : {}),
          unreadCount,
        });
      } else if (status === 'pending') {
        if (requesterUid === uid) {
          outgoingRequests.push({ uid: otherUid, username: otherUsername, createdAt });
        } else {
          incomingRequests.push({ uid: otherUid, username: otherUsername, createdAt });
        }
      } else if (status === 'blocked' && String(row.blocked_by) === uid) {
        blocked.push({ uid: otherUid, username: otherUsername, createdAt: updatedAt });
      }
    }

    // Sort friends by most recent message (or friendship timestamp)
    friends.sort((a, b) => (b.lastMessageAt ?? b.since) - (a.lastMessageAt ?? a.since));

    const annRows = this.sql
      .exec(
        `SELECT id, title, body, tag, author_uid, author_username, pinned, created_at
         FROM announcements
         ORDER BY pinned DESC, created_at DESC
         LIMIT 50`
      )
      .toArray();

    const announcements: SocialAnnouncement[] = annRows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      body: String(r.body),
      tag: (String(r.tag) as SocialAnnouncement['tag']) || 'update',
      authorUid: String(r.author_uid),
      authorUsername: String(r.author_username),
      pinned: Number(r.pinned) === 1,
      createdAt: Number(r.created_at) || 0,
    }));

    const annReadRow = this.sql
      .exec(`SELECT last_read_at FROM announcement_reads WHERE uid = ?`, uid)
      .toArray()[0];
    const annLastRead = annReadRow ? Number(annReadRow.last_read_at) : 0;
    const unreadAnnouncements = announcements.filter((a) => a.createdAt > annLastRead).length;

    const totalDmUnread = friends.reduce((acc, f) => acc + f.unreadCount, 0);
    const totalUnread = totalDmUnread + incomingRequests.length + unreadAnnouncements;

    return {
      friends,
      incomingRequests,
      outgoingRequests,
      blocked,
      announcements,
      unreadAnnouncements,
      totalUnread,
    };
  }

  private requestFriend(fromUid: string, fromUsername: string, toUid: string, toUsername: string): Response {
    if (fromUid === toUid) {
      return Response.json({ error: 'You cannot add yourself as a friend.' }, { status: 400 });
    }
    const [pairKey, uidA, uidB] = makePairKey(fromUid, toUid);
    const usernameA = uidA === fromUid ? fromUsername : toUsername;
    const usernameB = uidB === fromUid ? fromUsername : toUsername;
    const now = Date.now();

    const existing = this.sql
      .exec(`SELECT status, requester_uid, blocked_by FROM friendships WHERE pair_key = ?`, pairKey)
      .toArray()[0];

    if (existing) {
      const status = String(existing.status);
      if (status === 'blocked') {
        return Response.json({ error: 'Unable to send friend request to this user.' }, { status: 403 });
      }
      if (status === 'accepted') {
        return Response.json({ error: `You are already friends with @${toUsername}.` }, { status: 400 });
      }
      if (status === 'pending') {
        if (String(existing.requester_uid) === fromUid) {
          return Response.json({ error: `Friend request already sent to @${toUsername}.` }, { status: 400 });
        }
        // Mutual request → auto-accept!
        this.sql.exec(
          `UPDATE friendships SET status = 'accepted', username_a = ?, username_b = ?, updated_at = ? WHERE pair_key = ?`,
          usernameA,
          usernameB,
          now,
          pairKey
        );
        return Response.json({ success: true, status: 'accepted' });
      }
    }

    this.sql.exec(
      `INSERT INTO friendships (pair_key, uid_a, username_a, uid_b, username_b, requester_uid, status, blocked_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', NULL, ?, ?)`,
      pairKey,
      uidA,
      usernameA,
      uidB,
      usernameB,
      fromUid,
      now,
      now
    );
    return Response.json({ success: true, status: 'pending' });
  }

  private acceptFriend(uid: string, fromUid: string): Response {
    const [pairKey] = makePairKey(uid, fromUid);
    const existing = this.sql
      .exec(`SELECT status, requester_uid FROM friendships WHERE pair_key = ?`, pairKey)
      .toArray()[0];

    if (!existing || String(existing.status) !== 'pending') {
      return Response.json({ error: 'No pending friend request found.' }, { status: 404 });
    }
    if (String(existing.requester_uid) === uid) {
      return Response.json({ error: 'Cannot accept your own friend request.' }, { status: 400 });
    }

    this.sql.exec(
      `UPDATE friendships SET status = 'accepted', updated_at = ? WHERE pair_key = ?`,
      Date.now(),
      pairKey
    );
    return Response.json({ success: true });
  }

  private declineFriend(uid: string, otherUid: string): Response {
    const [pairKey] = makePairKey(uid, otherUid);
    const existing = this.sql
      .exec(`SELECT status FROM friendships WHERE pair_key = ?`, pairKey)
      .toArray()[0];
    if (!existing || String(existing.status) !== 'pending') {
      return Response.json({ error: 'No pending friend request found.' }, { status: 404 });
    }
    this.sql.exec(`DELETE FROM friendships WHERE pair_key = ?`, pairKey);
    return Response.json({ success: true });
  }

  private removeFriend(uid: string, friendUid: string): Response {
    const [pairKey] = makePairKey(uid, friendUid);
    this.sql.exec(`DELETE FROM friendships WHERE pair_key = ? AND status = 'accepted'`, pairKey);
    return Response.json({ success: true });
  }

  private blockUser(uid: string, username: string, targetUid: string, targetUsername: string): Response {
    if (uid === targetUid) {
      return Response.json({ error: 'Cannot block yourself.' }, { status: 400 });
    }
    const [pairKey, uidA, uidB] = makePairKey(uid, targetUid);
    const existing = this.sql
      .exec(`SELECT status, blocked_by FROM friendships WHERE pair_key = ?`, pairKey)
      .toArray()[0];
    if (existing && String(existing.status) === 'blocked' && String(existing.blocked_by) !== uid) {
      // Never let a blocked user overwrite `blocked_by` to later unblock themselves.
      return Response.json({ error: 'Unable to modify block status for this user.' }, { status: 403 });
    }
    const usernameA = uidA === uid ? username : targetUsername;
    const usernameB = uidB === uid ? username : targetUsername;
    const now = Date.now();

    this.sql.exec(
      `INSERT INTO friendships (pair_key, uid_a, username_a, uid_b, username_b, requester_uid, status, blocked_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'blocked', ?, ?, ?)
       ON CONFLICT(pair_key) DO UPDATE SET
         status = 'blocked',
         blocked_by = excluded.blocked_by,
         username_a = excluded.username_a,
         username_b = excluded.username_b,
         updated_at = excluded.updated_at`,
      pairKey,
      uidA,
      usernameA,
      uidB,
      usernameB,
      uid,
      uid,
      now,
      now
    );
    return Response.json({ success: true });
  }

  private unblockUser(uid: string, targetUid: string): Response {
    const [pairKey] = makePairKey(uid, targetUid);
    this.sql.exec(
      `DELETE FROM friendships WHERE pair_key = ? AND status = 'blocked' AND blocked_by = ?`,
      pairKey,
      uid
    );
    return Response.json({ success: true });
  }

  private assertAcceptedFriendship(uid: string, friendUid: string): string | null {
    const [pairKey] = makePairKey(uid, friendUid);
    const row = this.sql
      .exec(`SELECT status FROM friendships WHERE pair_key = ?`, pairKey)
      .toArray()[0];
    if (!row || String(row.status) !== 'accepted') return null;
    return pairKey;
  }

  private listMessages(uid: string, friendUid: string): Response {
    const pairKey = this.assertAcceptedFriendship(uid, friendUid);
    if (!pairKey) {
      return Response.json({ error: 'You must be friends to view messages.' }, { status: 403 });
    }

    const rows = this.sql
      .exec(
        `SELECT id, sender_uid, sender_username, body, created_at
         FROM dm_messages
         WHERE pair_key = ?
         ORDER BY created_at DESC
         LIMIT 100`,
        pairKey
      )
      .toArray()
      .reverse();

    const messages: SocialMessage[] = rows.map((r) => ({
      id: String(r.id),
      senderUid: String(r.sender_uid),
      senderUsername: String(r.sender_username),
      body: String(r.body),
      createdAt: Number(r.created_at) || 0,
    }));

    const now = Date.now();
    this.sql.exec(
      `INSERT INTO dm_reads (pair_key, uid, last_read_at) VALUES (?, ?, ?)
       ON CONFLICT(pair_key, uid) DO UPDATE SET last_read_at = excluded.last_read_at`,
      pairKey,
      uid,
      now
    );

    return Response.json({ messages });
  }

  private sendMessage(uid: string, username: string, friendUid: string, body: string): Response {
    const pairKey = this.assertAcceptedFriendship(uid, friendUid);
    if (!pairKey) {
      return Response.json({ error: 'You must be friends to message this user.' }, { status: 403 });
    }

    const trimmed = body.trim().slice(0, 1000);
    if (!trimmed) {
      return Response.json({ error: 'Message cannot be empty.' }, { status: 400 });
    }

    const now = Date.now();
    const id = crypto.randomUUID();

    this.sql.exec(
      `INSERT INTO dm_messages (id, pair_key, sender_uid, sender_username, body, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      id,
      pairKey,
      uid,
      username,
      trimmed,
      now
    );

    // Keep at most 500 messages per thread
    this.sql.exec(
      `DELETE FROM dm_messages
       WHERE pair_key = ? AND id NOT IN (
         SELECT id FROM dm_messages WHERE pair_key = ? ORDER BY created_at DESC LIMIT 500
       )`,
      pairKey,
      pairKey
    );

    this.sql.exec(
      `INSERT INTO dm_reads (pair_key, uid, last_read_at) VALUES (?, ?, ?)
       ON CONFLICT(pair_key, uid) DO UPDATE SET last_read_at = excluded.last_read_at`,
      pairKey,
      uid,
      now
    );

    const message: SocialMessage = {
      id,
      senderUid: uid,
      senderUsername: username,
      body: trimmed,
      createdAt: now,
    };
    return Response.json({ success: true, message });
  }

  private markAnnouncementsRead(uid: string): void {
    const now = Date.now();
    this.sql.exec(
      `INSERT INTO announcement_reads (uid, last_read_at) VALUES (?, ?)
       ON CONFLICT(uid) DO UPDATE SET last_read_at = excluded.last_read_at`,
      uid,
      now
    );
  }

  private createAnnouncement(input: {
    title: string;
    body: string;
    tag: 'update' | 'feature' | 'fix' | 'event';
    authorUid: string;
    authorUsername: string;
    pinned: boolean;
  }): Response {
    const title = input.title.trim().slice(0, 120);
    const body = input.body.trim().slice(0, 2000);
    if (!title || !body) {
      return Response.json({ error: 'Title and message are required.' }, { status: 400 });
    }
    const validTags = ['update', 'feature', 'fix', 'event'] as const;
    const tag = validTags.includes(input.tag) ? input.tag : 'update';
    const id = crypto.randomUUID();
    const now = Date.now();

    this.sql.exec(
      `INSERT INTO announcements (id, title, body, tag, author_uid, author_username, pinned, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      title,
      body,
      tag,
      input.authorUid,
      input.authorUsername,
      input.pinned ? 1 : 0,
      now
    );

    const announcement: SocialAnnouncement = {
      id,
      title,
      body,
      tag,
      authorUid: input.authorUid,
      authorUsername: input.authorUsername,
      pinned: Boolean(input.pinned),
      createdAt: now,
    };
    return Response.json({ success: true, announcement });
  }

  private deleteAnnouncement(id: string): Response {
    this.sql.exec(`DELETE FROM announcements WHERE id = ?`, id);
    return Response.json({ success: true });
  }

  private purgeUser(uid: string): Response {
    if (!uid) return Response.json({ success: true });
    this.sql.exec(`DELETE FROM dm_messages WHERE sender_uid = ?`, uid);
    this.sql.exec(`DELETE FROM dm_reads WHERE uid = ?`, uid);
    this.sql.exec(`DELETE FROM friendships WHERE uid_a = ? OR uid_b = ?`, uid, uid);
    this.sql.exec(`DELETE FROM announcement_reads WHERE uid = ?`, uid);
    return Response.json({ success: true });
  }
}
