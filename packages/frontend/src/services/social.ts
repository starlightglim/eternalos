/**
 * Social / Messenger API client — Friends, 1-on-1 DMs (friends-only),
 * and official EternalOS Updates broadcast channel.
 */

import { apiRequest } from './transport';

export interface SocialFriend {
  uid: string;
  username: string;
  since: number;
  lastMessage?: string;
  lastMessageAt?: number;
  lastSenderUid?: string;
  unreadCount: number;
}

export interface SocialRequest {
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

export type AnnouncementTag = 'update' | 'feature' | 'fix' | 'event';

export interface SocialAnnouncement {
  id: string;
  title: string;
  body: string;
  tag: AnnouncementTag;
  authorUid: string;
  authorUsername: string;
  pinned: boolean;
  createdAt: number;
}

export interface SocialOverview {
  isAdmin: boolean;
  friends: SocialFriend[];
  incomingRequests: SocialRequest[];
  outgoingRequests: SocialRequest[];
  blocked: SocialRequest[];
  announcements: SocialAnnouncement[];
  unreadAnnouncements: number;
  totalUnread: number;
}

export function getSocialOverview(): Promise<SocialOverview> {
  return apiRequest<SocialOverview>('/api/social/overview');
}

export function sendFriendRequest(
  username: string
): Promise<{ success: boolean; status: 'pending' | 'accepted' }> {
  return apiRequest('/api/social/friends/request', {
    method: 'POST',
    body: JSON.stringify({ username }),
  });
}

export function acceptFriendRequest(uid: string): Promise<{ success: boolean }> {
  return apiRequest('/api/social/friends/accept', {
    method: 'POST',
    body: JSON.stringify({ uid }),
  });
}

export function declineFriendRequest(uid: string): Promise<{ success: boolean }> {
  return apiRequest('/api/social/friends/decline', {
    method: 'POST',
    body: JSON.stringify({ uid }),
  });
}

export function removeFriend(friendUid: string): Promise<{ success: boolean }> {
  return apiRequest(`/api/social/friends/${encodeURIComponent(friendUid)}`, {
    method: 'DELETE',
  });
}

export function blockUser(uid: string): Promise<{ success: boolean }> {
  return apiRequest('/api/social/friends/block', {
    method: 'POST',
    body: JSON.stringify({ uid }),
  });
}

export function unblockUser(uid: string): Promise<{ success: boolean }> {
  return apiRequest('/api/social/friends/unblock', {
    method: 'POST',
    body: JSON.stringify({ uid }),
  });
}

export function listDirectMessages(friendUid: string): Promise<{ messages: SocialMessage[] }> {
  return apiRequest(`/api/social/messages/${encodeURIComponent(friendUid)}`);
}

export function sendDirectMessage(
  friendUid: string,
  body: string
): Promise<{ success: boolean; message: SocialMessage }> {
  return apiRequest(`/api/social/messages/${encodeURIComponent(friendUid)}`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
}

export function markAnnouncementsRead(): Promise<{ success: boolean }> {
  return apiRequest('/api/social/announcements/read', { method: 'POST' });
}

export function createAnnouncement(payload: {
  title: string;
  body: string;
  tag: AnnouncementTag;
  pinned?: boolean;
}): Promise<{ success: boolean; announcement: SocialAnnouncement }> {
  return apiRequest('/api/social/announcements', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteAnnouncement(id: string): Promise<{ success: boolean }> {
  return apiRequest(`/api/social/announcements/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export interface LinkPreview {
  url: string;
  domain: string;
  title: string;
  description: string | null;
  image: string | null;
  siteName: string | null;
}

export async function fetchLinkPreview(url: string): Promise<LinkPreview | null> {
  try {
    return await apiRequest<LinkPreview>(
      `/api/social/link-preview?url=${encodeURIComponent(url)}`
    );
  } catch {
    return null;
  }
}
