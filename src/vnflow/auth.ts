// Reads the token the way VN does (minus its session cookies, which a store
// never sets), so the VN app can send the Store key exactly the way it sends
// its JWT to VN.
export function extractToken(header: string | undefined, accessToken: string | undefined): string {
  const parts = (header ?? '').split(' ');
  if (parts.length === 2) return parts[1];
  if (parts.length === 1 && parts[0] !== '') return parts[0];
  return accessToken ?? '';
}
