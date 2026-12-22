/** Split only at the server's batch limit; a failed transaction retains its IDs for retry. */
export async function runAdminBatches(
  ids: number[],
  limit: number,
  request: (ids: number[]) => Promise<unknown>
): Promise<number[]> {
  const failed: number[] = []
  for (let offset = 0; offset < ids.length; offset += limit) {
    const batch = ids.slice(offset, offset + limit)
    try {
      await request(batch)
    } catch {
      failed.push(...batch)
    }
  }
  return failed
}
