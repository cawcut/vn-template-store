type Callback = () => void

/** One observer pair and one animation frame for all overflow text in a document. */
class OverflowObserver {
  private callbacks = new Map<HTMLElement, Callback>()
  private visible = new Set<HTMLElement>()
  private dirty = new Set<HTMLElement>()
  private frame = 0
  private resize: ResizeObserver | undefined
  private intersection: IntersectionObserver | undefined

  constructor(private document: Document) {
    if (typeof ResizeObserver !== 'undefined') {
      this.resize = new ResizeObserver((entries) => {
        for (const entry of entries) this.schedule(entry.target as HTMLElement)
      })
    }
    if (typeof IntersectionObserver !== 'undefined') {
      this.intersection = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            const element = entry.target as HTMLElement
            if (!this.callbacks.has(element)) continue
            if (entry.isIntersecting) {
              this.visible.add(element)
              this.resize?.observe(element)
              this.schedule(element)
            } else {
              this.visible.delete(element)
              this.resize?.unobserve(element)
            }
          }
        },
        { rootMargin: '100px' }
      )
    }
    document.fonts?.addEventListener('loadingdone', this.fontsChanged)
    // Older browsers without ResizeObserver share a single resize listener.
    if (!this.resize)
      document.defaultView?.addEventListener('resize', this.fontsChanged)
  }

  private fontsChanged = () => {
    for (const element of this.visible) this.schedule(element)
  }

  schedule(element: HTMLElement) {
    if (!this.callbacks.has(element)) return
    this.dirty.add(element)
    if (this.frame) return
    this.frame = this.document.defaultView!.requestAnimationFrame(() => {
      this.frame = 0
      const elements = [...this.dirty]
      this.dirty.clear()
      for (const element of elements) {
        if (this.visible.has(element)) this.callbacks.get(element)?.()
      }
    })
  }

  observe(element: HTMLElement, callback: Callback) {
    this.callbacks.set(element, callback)
    if (this.intersection) this.intersection.observe(element)
    else {
      this.visible.add(element)
      this.resize?.observe(element)
      this.schedule(element)
    }
    return () => {
      this.intersection?.unobserve(element)
      this.resize?.unobserve(element)
      this.callbacks.delete(element)
      this.visible.delete(element)
      this.dirty.delete(element)
      if (!this.callbacks.size) {
        this.intersection?.disconnect()
        this.resize?.disconnect()
        this.document.defaultView?.cancelAnimationFrame(this.frame)
        this.document.fonts?.removeEventListener(
          'loadingdone',
          this.fontsChanged
        )
        this.document.defaultView?.removeEventListener(
          'resize',
          this.fontsChanged
        )
        observers.delete(this.document)
      }
    }
  }
}

const observers = new WeakMap<Document, OverflowObserver>()
export function observeOverflow(element: HTMLElement, callback: Callback) {
  const document = element.ownerDocument
  let observer = observers.get(document)
  if (!observer) {
    observer = new OverflowObserver(document)
    observers.set(document, observer)
  }
  return {
    schedule: () => observer.schedule(element),
    dispose: observer.observe(element, callback),
  }
}
