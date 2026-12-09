import { describe, expect, it } from 'vitest';
import {
  ClaudeChatUrlSchema,
  SavedChatRefSchema,
  extractClaudeChatId,
} from './workspace.js';

describe('ClaudeChatUrlSchema', () => {
  it('accepts valid claude.ai chat URLs', () => {
    const url = 'https://claude.ai/chat/550e8400-e29b-41d4-a716-446655440000';
    expect(ClaudeChatUrlSchema.safeParse(url).success).toBe(true);
  });

  it('rejects non-claude URLs or non-chat paths', () => {
    expect(ClaudeChatUrlSchema.safeParse('https://example.com/chat/123').success).toBe(false);
    expect(ClaudeChatUrlSchema.safeParse('https://claude.ai/new').success).toBe(false);
    expect(ClaudeChatUrlSchema.safeParse('http://claude.ai/chat/123').success).toBe(false);
  });
});

describe('extractClaudeChatId', () => {
  it('extracts chat ID from valid claude.ai/chat URLs', () => {
    expect(extractClaudeChatId('https://claude.ai/chat/abc-123_xyz?model=sonnet')).toBe(
      'abc-123_xyz',
    );
  });

  it('returns null for invalid or non-chat URLs', () => {
    expect(extractClaudeChatId('https://claude.ai/projects')).toBeNull();
    expect(extractClaudeChatId('not-a-url')).toBeNull();
  });
});

describe('SavedChatRefSchema', () => {
  it('validates a complete saved chat reference', () => {
    const parsed = SavedChatRefSchema.safeParse({
      id: 'chat-1',
      projectId: 'proj-1',
      title: 'SQL Optimizer — Query analysis',
      url: 'https://claude.ai/chat/550e8400-e29b-41d4-a716-446655440000',
      isPinned: true,
      updatedAt: '2026-12-04T06:00:00.000Z',
    });
    expect(parsed.success).toBe(true);
  });
});
