import { describe, expect, it } from 'vitest';
import {
  AppSettingsSchema,
  UpdateAppSettingsRequestSchema,
} from './session.js';

describe('app settings schema', () => {
  it('requires both settings flags in a full response', () => {
    const parsed = AppSettingsSchema.parse({
      allowEmployeeLogout: false,
      authEmailAlertsEnabled: true,
    });
    expect(parsed).toEqual({
      allowEmployeeLogout: false,
      authEmailAlertsEnabled: true,
    });

    expect(() => AppSettingsSchema.parse({ allowEmployeeLogout: false })).toThrow();
  });

  it('accepts a partial update so a single toggle can be flipped', () => {
    expect(
      UpdateAppSettingsRequestSchema.parse({ authEmailAlertsEnabled: false }),
    ).toEqual({ authEmailAlertsEnabled: false });

    expect(
      UpdateAppSettingsRequestSchema.parse({ allowEmployeeLogout: true }),
    ).toEqual({ allowEmployeeLogout: true });
  });

  it('rejects an update that changes nothing', () => {
    expect(UpdateAppSettingsRequestSchema.safeParse({}).success).toBe(false);
  });
});
