/** Shared by the admin form and server; keep one rule for email input. */
export function isStoreEmail(value: string): boolean {
  const email = value.replace(/^mailto:/i, "");
  return /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/.test(
    email,
  );
}
