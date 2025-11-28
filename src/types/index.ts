export interface User {
  id: string;
  username: string;
  role: 'user' | 'admin';
  channels: string[];
}

export interface JwtPayload {
  userId: string;
  username: string;
  role: 'user' | 'admin';
  iat?: number;
  exp?: number;
}

export interface AuthenticatedSocket {
  user: User;
}

export interface ChannelInfo {
  name: string;
  isPrivate: boolean;
  createdBy: string;
  createdAt: Date;
  members: string[];
}

export interface BroadcastMessage {
  type: 'broadcast' | 'channel' | 'user' | 'private';
  target?: string;
  event: string;
  data: unknown;
  excludeSender?: boolean;
}

export interface AdminBroadcastRequest {
  type: 'broadcast' | 'channel' | 'user';
  target?: string;
  event: string;
  data: unknown;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface ConnectionInfo {
  socketId: string;
  userId: string;
  username: string;
  connectedAt: Date;
  channels: string[];
}

export interface ServerStats {
  totalConnections: number;
  activeUsers: number;
  channels: string[];
  uptime: number;
}
