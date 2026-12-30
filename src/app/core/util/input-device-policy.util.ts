import type { InputDeviceRuntimeProfile, InputFormPolicy } from '../model/input-device.model';

/**
 * Resolve the keyboard-wedge profile only from a source actually enabled by the
 * effective form policy. The API can expose profiles for multiple devices, while
 * the policy allowlist may contain either the generic KEYBOARD_WEDGE source or
 * a specific DEVICE:<id> source.
 */
export function keyboardWedgeProfileFor(
  policy: InputFormPolicy | null | undefined,
): InputDeviceRuntimeProfile | null {
  if (!policy) return null;

  const allowedSources = new Set(policy.allowedSources ?? []);
  const genericAllowed = allowedSources.has('KEYBOARD_WEDGE');

  return policy.deviceProfiles?.find(profile =>
    profile.typeKey === 'KEYBOARD_WEDGE'
    && (genericAllowed || allowedSources.has(`DEVICE:${profile.deviceId}`)),
  ) ?? null;
}

/**
 * When no policy could be loaded, retain the legacy scanner path so manual and
 * HID workflows still function during a temporary policy-service outage. When
 * a policy is present, never infer permission from the mere existence of a
 * device profile: that profile must match the allowlist.
 */
export function isKeyboardWedgeAllowed(
  policy: InputFormPolicy | null | undefined,
): boolean {
  if (!policy) return true;
  return policy.allowedSources.includes('KEYBOARD_WEDGE')
    || keyboardWedgeProfileFor(policy) !== null;
}
