/**
 * Social Store — Manages friends, friend requests, DM threads, official
 * EternalOS Updates announcements, and total unread badge count.
 */

import { create } from 'zustand';
import { getAuthToken, isApiConfigured } from '../services/api';
import {
  acceptFriendRequest,
  blockUser,
  createAnnouncement,
  declineFriendRequest,
  deleteAnnouncement,
  getSocialOverview,
  listDirectMessages,
  markAnnouncementsRead,
  removeFriend,
  sendDirectMessage,
  sendFriendRequest,
  unblockUser,
  type AnnouncementTag,
  type SocialAnnouncement,
  type SocialFriend,
  type SocialMessage,
  type SocialRequest,
} from '../services/social';

interface SocialState {
  loaded: boolean;
  loading: boolean;
  isAdmin: boolean;
  friends: SocialFriend[];
  incomingRequests: SocialRequest[];
  outgoingRequests: SocialRequest[];
  blocked: SocialRequest[];
  announcements: SocialAnnouncement[];
  unreadAnnouncements: number;
  totalUnread: number;
  messagesByFriend: Record<string, SocialMessage[]>;
  loadingThreadUid: string | null;

  refreshOverview: () => Promise<void>;
  loadMessages: (friendUid: string) => Promise<void>;
  sendMessage: (friendUid: string, body: string) => Promise<void>;
  requestFriend: (username: string) => Promise<'pending' | 'accepted'>;
  acceptRequest: (uid: string) => Promise<void>;
  declineRequest: (uid: string) => Promise<void>;
  unfriend: (friendUid: string) => Promise<void>;
  block: (uid: string) => Promise<void>;
  unblock: (uid: string) => Promise<void>;
  markUpdatesRead: () => Promise<void>;
  postAnnouncement: (payload: {
    title: string;
    body: string;
    tag: AnnouncementTag;
    pinned?: boolean;
  }) => Promise<void>;
  removeAnnouncement: (id: string) => Promise<void>;
  reset: () => void;
}

const INITIAL_STATE = {
  loaded: false,
  loading: false,
  isAdmin: false,
  friends: [] as SocialFriend[],
  incomingRequests: [] as SocialRequest[],
  outgoingRequests: [] as SocialRequest[],
  blocked: [] as SocialRequest[],
  announcements: [] as SocialAnnouncement[],
  unreadAnnouncements: 0,
  totalUnread: 0,
  messagesByFriend: {} as Record<string, SocialMessage[]>,
  loadingThreadUid: null as string | null,
};

export const useSocialStore = create<SocialState>((set, get) => ({
  ...INITIAL_STATE,

  refreshOverview: async () => {
    if (!isApiConfigured || !getAuthToken()) return;
    set({ loading: true });
    try {
      const overview = await getSocialOverview();
      set({
        loaded: true,
        loading: false,
        isAdmin: overview.isAdmin,
        friends: overview.friends,
        incomingRequests: overview.incomingRequests,
        outgoingRequests: overview.outgoingRequests,
        blocked: overview.blocked,
        announcements: overview.announcements,
        unreadAnnouncements: overview.unreadAnnouncements,
        totalUnread: overview.totalUnread,
      });
    } catch {
      set({ loading: false });
    }
  },

  loadMessages: async (friendUid: string) => {
    if (!isApiConfigured || !getAuthToken()) return;
    set({ loadingThreadUid: friendUid });
    try {
      const { messages } = await listDirectMessages(friendUid);
      set((state) => {
        const nextFriends = state.friends.map((f) =>
          f.uid === friendUid ? { ...f, unreadCount: 0 } : f
        );
        const totalDmUnread = nextFriends.reduce((sum, f) => sum + f.unreadCount, 0);
        return {
          messagesByFriend: { ...state.messagesByFriend, [friendUid]: messages },
          friends: nextFriends,
          totalUnread: totalDmUnread + state.incomingRequests.length + state.unreadAnnouncements,
          loadingThreadUid: state.loadingThreadUid === friendUid ? null : state.loadingThreadUid,
        };
      });
    } catch {
      set((state) => ({
        loadingThreadUid: state.loadingThreadUid === friendUid ? null : state.loadingThreadUid,
      }));
    }
  },

  sendMessage: async (friendUid: string, body: string) => {
    const { message } = await sendDirectMessage(friendUid, body);
    set((state) => {
      const existing = state.messagesByFriend[friendUid] ?? [];
      const nextFriends = state.friends
        .map((f) =>
          f.uid === friendUid
            ? {
                ...f,
                lastMessage: message.body,
                lastMessageAt: message.createdAt,
                lastSenderUid: message.senderUid,
                unreadCount: 0,
              }
            : f
        )
        .sort((a, b) => (b.lastMessageAt ?? b.since) - (a.lastMessageAt ?? a.since));
      const nextMessages = existing.some((m) => m.id === message.id)
        ? existing
        : [...existing, message];
      return {
        messagesByFriend: {
          ...state.messagesByFriend,
          [friendUid]: nextMessages,
        },
        friends: nextFriends,
      };
    });
  },

  requestFriend: async (username: string) => {
    const res = await sendFriendRequest(username);
    await get().refreshOverview();
    return res.status;
  },

  acceptRequest: async (uid: string) => {
    await acceptFriendRequest(uid);
    await get().refreshOverview();
  },

  declineRequest: async (uid: string) => {
    await declineFriendRequest(uid);
    await get().refreshOverview();
  },

  unfriend: async (friendUid: string) => {
    await removeFriend(friendUid);
    set((state) => {
      const nextThreads = { ...state.messagesByFriend };
      delete nextThreads[friendUid];
      return { messagesByFriend: nextThreads };
    });
    await get().refreshOverview();
  },

  block: async (uid: string) => {
    await blockUser(uid);
    await get().refreshOverview();
  },

  unblock: async (uid: string) => {
    await unblockUser(uid);
    await get().refreshOverview();
  },

  markUpdatesRead: async () => {
    if (!isApiConfigured || !getAuthToken()) return;
    if (get().unreadAnnouncements === 0) return;
    try {
      await markAnnouncementsRead();
      set((state) => {
        const totalDmUnread = state.friends.reduce((sum, f) => sum + f.unreadCount, 0);
        return {
          unreadAnnouncements: 0,
          totalUnread: totalDmUnread + state.incomingRequests.length,
        };
      });
    } catch {
      // Ignore transient errors
    }
  },

  postAnnouncement: async (payload) => {
    await createAnnouncement(payload);
    await get().refreshOverview();
  },

  removeAnnouncement: async (id: string) => {
    await deleteAnnouncement(id);
    await get().refreshOverview();
  },

  reset: () => set({ ...INITIAL_STATE }),
}));
