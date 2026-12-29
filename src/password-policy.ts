/** Shared by the admin password form and its API. */
export function passwordPolicyError(password: string) {
  if (password.length < 8) return 'lengthError';
  // Preserve the authentication provider's existing input limit.
  if (password.length > 128) return 'maxLengthError';
  if (!/[A-Z]/.test(password)) return 'uppercaseError';
  if (!/[a-z]/.test(password)) return 'lowercaseError';
  if (!/[0-9]/.test(password)) return 'numberError';
  if (!/[^\p{L}\p{N}\s]/u.test(password)) return 'symbolError';
  return null;
}

export const passwordPolicyMessages = {
  lengthError: 'Use at least 8 characters.',
  maxLengthError: 'Use no more than 128 characters.',
  uppercaseError: 'Include at least one uppercase letter.',
  lowercaseError: 'Include at least one lowercase letter.',
  numberError: 'Include at least one number.',
  symbolError: 'Include at least one symbol.',
} as const;
