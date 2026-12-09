import { describe, expect, it } from 'vitest';
import {
  ClaudeChatUrlSchema,
  ClaudeUrlSchema,
  SavedChatRefSchema,
  extractClaudeChatId,
} from './workspace.js';

describe('ClaudeUrlSchema', () => {
  it('accepts project URLs in both supported shapes', () => {
    expect(
      ClaudeUrlSchema.safeParse(
        'https://claude.ai/project/01a20714-21eb-7078-8093-7edfecdb782d',
      ).success,
    ).toBe(true);
    expect(
      ClaudeUrlSchema.safeParse(
        'https://claude.ai/code/project/chan_01Ah7u3jf9KE53WGJXKZC49w',
      ).success,
    ).toBe(true);
  });

  it('still rejects non-Claude and unrelated paths', () => {
    expect(ClaudeUrlSchema.safeParse('https://claude.ai/projects').success).toBe(false);
    expect(ClaudeUrlSchema.safeParse('https://example.com/project/abc').success).toBe(false);
  });
});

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
