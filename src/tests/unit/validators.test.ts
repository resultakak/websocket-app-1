import {
  broadcastMessageSchema,
  channelNameSchema,
  eventNameSchema,
  joinChannelSchema,
  leaveChannelSchema,
  sendMessageSchema,
  loginSchema,
} from '../../utils/validators';

describe('Validators', () => {
  describe('eventNameSchema', () => {
    it('should accept valid event names', () => {
      const validNames = ['message', 'user:joined', 'channel-update', 'event_name', 'Test123'];
      validNames.forEach((name) => {
        const result = eventNameSchema.safeParse(name);
        expect(result.success).toBe(true);
      });
    });

    it('should reject invalid event names', () => {
      const invalidNames = ['', 'event with space', 'event@special', 'a'.repeat(101)];
      invalidNames.forEach((name) => {
        const result = eventNameSchema.safeParse(name);
        expect(result.success).toBe(false);
      });
    });
  });

  describe('broadcastMessageSchema', () => {
    it('should validate correct broadcast message', () => {
      const result = broadcastMessageSchema.safeParse({
        type: 'broadcast',
        event: 'notification',
        data: { message: 'Hello' },
      });
      expect(result.success).toBe(true);
    });

    it('should validate channel broadcast', () => {
      const result = broadcastMessageSchema.safeParse({
        type: 'channel',
        target: 'general',
        event: 'message',
        data: { text: 'Hello channel' },
      });
      expect(result.success).toBe(true);
    });

    it('should reject invalid type', () => {
      const result = broadcastMessageSchema.safeParse({
        type: 'invalid',
        event: 'test',
        data: {},
      });
      expect(result.success).toBe(false);
    });

    it('should reject empty event', () => {
      const result = broadcastMessageSchema.safeParse({
        type: 'broadcast',
        event: '',
        data: {},
      });
      expect(result.success).toBe(false);
    });
  });

  describe('channelNameSchema', () => {
    it('should accept valid channel names', () => {
      const validNames = ['general', 'channel-1', 'my_channel', 'Channel123'];
      validNames.forEach((name) => {
        const result = channelNameSchema.safeParse(name);
        expect(result.success).toBe(true);
      });
    });

    it('should reject invalid channel names', () => {
      const invalidNames = ['', 'channel with space', 'channel@special', 'a'.repeat(51)];
      invalidNames.forEach((name) => {
        const result = channelNameSchema.safeParse(name);
        expect(result.success).toBe(false);
      });
    });
  });

  describe('joinChannelSchema', () => {
    it('should validate join channel request', () => {
      const result = joinChannelSchema.safeParse({
        channel: 'general',
        isPrivate: false,
      });
      expect(result.success).toBe(true);
    });

    it('should default isPrivate to false', () => {
      const result = joinChannelSchema.safeParse({
        channel: 'general',
      });
      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.isPrivate).toBe(false);
      }
    });
  });

  describe('leaveChannelSchema', () => {
    it('should validate leave channel request', () => {
      const result = leaveChannelSchema.safeParse({
        channel: 'general',
      });
      expect(result.success).toBe(true);
    });
  });

  describe('sendMessageSchema', () => {
    it('should validate message to channel', () => {
      const result = sendMessageSchema.safeParse({
        channel: 'general',
        event: 'chat',
        data: { text: 'Hello' },
      });
      expect(result.success).toBe(true);
    });

    it('should validate message to user', () => {
      const result = sendMessageSchema.safeParse({
        toUser: 'user-123',
        event: 'private-message',
        data: { text: 'Hello' },
      });
      expect(result.success).toBe(true);
    });
  });

  describe('loginSchema', () => {
    it('should validate valid login credentials', () => {
      const result = loginSchema.safeParse({
        username: 'testuser',
        password: 'password123',
      });
      expect(result.success).toBe(true);
    });

    it('should reject short username', () => {
      const result = loginSchema.safeParse({
        username: 'ab',
        password: 'password123',
      });
      expect(result.success).toBe(false);
    });

    it('should reject short password', () => {
      const result = loginSchema.safeParse({
        username: 'testuser',
        password: '12345',
      });
      expect(result.success).toBe(false);
    });
  });
});
