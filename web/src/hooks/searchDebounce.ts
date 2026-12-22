/** One cancellable task per search field; cancellation also invalidates queued callbacks. */
export function createSearchDebounce(delay = 300) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let generation = 0
  function cancel() {
    generation++
    clearTimeout(timer)
  }
  return {
    cancel,
    schedule(value: string, commit: (value: string) => void) {
      cancel()
      const current = generation
      timer = setTimeout(() => {
        if (current === generation) commit(value.trim())
      }, delay)
    },
  }
}
