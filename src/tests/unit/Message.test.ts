import {
  MessageType,
  incomingMessageSchema,
  createOutgoingMessage,
} from '../../domain/value-objects/Message';

describe('Message', () => {
  describe('incomingMessageSchema', () => {
    it('should validate join channel message', () => {
      const message = {
        type: MessageType.JOIN_CHANNEL,
        channel: 'test-channel',
      };

      const result = incomingMessageSchema.safeParse(message);
      expect(result.success).toBe(true);
    });

    it('should validate leave channel message', () => {
      const message = {
        type: MessageType.LEAVE_CHANNEL,
        channel: 'test-channel',
      };

      const result = incomingMessageSchema.safeParse(message);
      expect(result.success).toBe(true);
    });

    it('should validate send message', () => {
      const message = {
        type: MessageType.SEND_MESSAGE,
        channel: 'test-channel',
        content: { text: 'Hello, World!' },
      };

      const result = incomingMessageSchema.safeParse(message);
      expect(result.success).toBe(true);
    });

    it('should validate ping message', () => {
      const message = {
        type: MessageType.PING,
      };

      const result = incomingMessageSchema.safeParse(message);
      expect(result.success).toBe(true);
    });

    it('should reject invalid message type', () => {
      const message = {
        type: 'invalid_type',
      };

      const result = incomingMessageSchema.safeParse(message);
      expect(result.success).toBe(false);
    });

    it('should reject join channel without channel name', () => {
      const message = {
        type: MessageType.JOIN_CHANNEL,
      };

      const result = incomingMessageSchema.safeParse(message);
      expect(result.success).toBe(false);
    });

    it('should reject channel name that is too long', () => {
      const message = {
        type: MessageType.JOIN_CHANNEL,
        channel: 'a'.repeat(101),
      };

      const result = incomingMessageSchema.safeParse(message);
      expect(result.success).toBe(false);
    });
  });

  describe('createOutgoingMessage', () => {
    it('should create message with timestamp', () => {
      const message = createOutgoingMessage({
        type: MessageType.MESSAGE,
        data: { text: 'Hello' },
      });

      expect(message.type).toBe(MessageType.MESSAGE);
      expect(message.data).toEqual({ text: 'Hello' });
      expect(message.timestamp).toBeDefined();
      expect(new Date(message.timestamp).getTime()).not.toBeNaN();
    });

    it('should create error message', () => {
      const message = createOutgoingMessage({
        type: MessageType.ERROR,
        error: 'Something went wrong',
      });

      expect(message.type).toBe(MessageType.ERROR);
      expect(message.error).toBe('Something went wrong');
    });

    it('should create message with channel', () => {
      const message = createOutgoingMessage({
        type: MessageType.MESSAGE,
        channel: 'test-channel',
        data: { text: 'Hello' },
      });

      expect(message.channel).toBe('test-channel');
    });
  });
});
