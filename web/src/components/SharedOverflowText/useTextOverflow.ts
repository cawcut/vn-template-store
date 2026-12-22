import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { observeOverflow } from './observeOverflow'

export function useTextOverflow({
  content,
  className,
  style,
  width,
  tag: Tag,
  forceOverflow,
  isDisabled,
}: {
  content: ReactNode
  className?: string
  style?: CSSProperties
  width?: CSSProperties['maxWidth']
  tag: 'span' | 'strong'
  forceOverflow: boolean
  isDisabled: boolean
}) {
  const element = useRef<HTMLElement>(null)
  const [overflow, setOverflow] = useState(false)
  const measured = useRef(false)
  const observation = useRef<ReturnType<typeof observeOverflow> | undefined>(
    undefined
  )
  const measure = useCallback((precise = false) => {
    const node = element.current
    if (!node) return false
    let clipped = node.clientWidth > 0 && node.scrollWidth > node.clientWidth
    // Fractional clipping needs a Range only for the currently interacted text.
    if (!clipped && precise && node.clientWidth > 0) {
      const range = node.ownerDocument.createRange()
      range.selectNodeContents(node)
      clipped =
        range.getBoundingClientRect().width >
        node.getBoundingClientRect().width + 0.5
    }
    if (clipped !== measured.current) {
      measured.current = clipped
      setOverflow(clipped)
    }
    return clipped
  }, [])
  useLayoutEffect(() => {
    if (!element.current || forceOverflow || isDisabled) return
    const subscription = observeOverflow(element.current, measure)
    observation.current = subscription
    return () => {
      observation.current = undefined
      subscription.dispose()
    }
  }, [measure, forceOverflow, isDisabled, Tag])
  useLayoutEffect(() => {
    observation.current?.schedule()
  }, [content, className, style, width])
  return { element, overflow, measure }
}
