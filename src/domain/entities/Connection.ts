/**
 * Represents a connected WebSocket client
 */
export interface Connection {
  id: string;
  userId: string;
  roles: string[];
  channels: Set<string>;
  connectedAt: Date;
  metadata?: Record<string, unknown>;
}

/**
 * Create a new connection entity
 */
export function createConnection(params: {
  id: string;
  userId: string;
  roles: string[];
  metadata?: Record<string, unknown>;
}): Connection {
  return {
    id: params.id,
    userId: params.userId,
    roles: params.roles,
    channels: new Set<string>(),
    connectedAt: new Date(),
    metadata: params.metadata,
  };
}
