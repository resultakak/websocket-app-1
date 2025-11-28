import { ConnectionManager } from '../../domain/services/ConnectionManager';
import { getUserChannelName } from '../../domain/entities/Channel';

describe('ConnectionManager', () => {
  let connectionManager: ConnectionManager;

  beforeEach(() => {
    connectionManager = new ConnectionManager();
  });

  afterEach(() => {
    connectionManager.clear();
  });

  describe('addConnection', () => {
    it('should add a new connection', () => {
      const connection = connectionManager.addConnection({
        connectionId: 'conn-1',
        userId: 'user-1',
        roles: ['ROLE_USER'],
      });

      expect(connection.id).toBe('conn-1');
      expect(connection.userId).toBe('user-1');
      expect(connection.roles).toEqual(['ROLE_USER']);
    });

    it('should auto-join user private channel', () => {
      connectionManager.addConnection({
        connectionId: 'conn-1',
        userId: 'user-1',
        roles: ['ROLE_USER'],
      });

      const connection = connectionManager.getConnection('conn-1');
      const userChannel = getUserChannelName('user-1');

      expect(connection?.channels.has(userChannel)).toBe(true);
    });

    it('should track multiple connections for the same user', () => {
      connectionManager.addConnection({
        connectionId: 'conn-1',
        userId: 'user-1',
        roles: ['ROLE_USER'],
      });

      connectionManager.addConnection({
        connectionId: 'conn-2',
        userId: 'user-1',
        roles: ['ROLE_USER'],
      });

      const userConnections = connectionManager.getUserConnectionIds('user-1');
      expect(userConnections).toHaveLength(2);
      expect(userConnections).toContain('conn-1');
      expect(userConnections).toContain('conn-2');
    });
  });

  describe('removeConnection', () => {
    it('should remove a connection', () => {
      connectionManager.addConnection({
        connectionId: 'conn-1',
        userId: 'user-1',
        roles: ['ROLE_USER'],
      });

      connectionManager.removeConnection('conn-1');

      expect(connectionManager.getConnection('conn-1')).toBeUndefined();
    });

    it('should leave all channels on disconnect', () => {
      connectionManager.addConnection({
        connectionId: 'conn-1',
        userId: 'user-1',
        roles: ['ROLE_USER'],
      });

      connectionManager.joinChannel('conn-1', 'test-channel');
      connectionManager.removeConnection('conn-1');

      const channelConnections = connectionManager.getChannelConnectionIds('test-channel');
      expect(channelConnections).toHaveLength(0);
    });
  });

  describe('joinChannel', () => {
    it('should join a channel', () => {
      connectionManager.addConnection({
        connectionId: 'conn-1',
        userId: 'user-1',
        roles: ['ROLE_USER'],
      });

      const result = connectionManager.joinChannel('conn-1', 'test-channel');

      expect(result).toBe(true);

      const connection = connectionManager.getConnection('conn-1');
      expect(connection?.channels.has('test-channel')).toBe(true);

      const channelConnections = connectionManager.getChannelConnectionIds('test-channel');
      expect(channelConnections).toContain('conn-1');
    });

    it('should return false for non-existent connection', () => {
      const result = connectionManager.joinChannel('non-existent', 'test-channel');
      expect(result).toBe(false);
    });
  });

  describe('leaveChannel', () => {
    it('should leave a channel', () => {
      connectionManager.addConnection({
        connectionId: 'conn-1',
        userId: 'user-1',
        roles: ['ROLE_USER'],
      });

      connectionManager.joinChannel('conn-1', 'test-channel');
      const result = connectionManager.leaveChannel('conn-1', 'test-channel');

      expect(result).toBe(true);

      const connection = connectionManager.getConnection('conn-1');
      expect(connection?.channels.has('test-channel')).toBe(false);
    });
  });

  describe('getStats', () => {
    it('should return correct statistics', () => {
      connectionManager.addConnection({
        connectionId: 'conn-1',
        userId: 'user-1',
        roles: ['ROLE_USER'],
      });

      connectionManager.addConnection({
        connectionId: 'conn-2',
        userId: 'user-2',
        roles: ['ROLE_USER'],
      });

      connectionManager.joinChannel('conn-1', 'test-channel');
      connectionManager.joinChannel('conn-2', 'test-channel');

      const stats = connectionManager.getStats();

      expect(stats.totalConnections).toBe(2);
      expect(stats.totalUsers).toBe(2);
      // 2 user channels + 1 test channel
      expect(stats.totalChannels).toBe(3);
    });
  });
});
