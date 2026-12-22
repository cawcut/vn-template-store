import { Component, createRef, type ReactNode } from 'react'

interface Props {
  category: string | null
  order: string[]
  children: ReactNode
}
type Snapshot = { node: HTMLElement; direction: number } | null

// Capture the outgoing DOM before React updates it. Only two panels are painted
// during a transition; the virtual list, media state and focus stay in the live one.
export class CategoryTransition extends Component<Props> {
  private content = createRef<HTMLDivElement>()
  private outgoing = createRef<HTMLDivElement>()
  private timer?: ReturnType<typeof setTimeout>

  getSnapshotBeforeUpdate(previous: Props): Snapshot {
    if (
      previous.category === null ||
      this.props.category === null ||
      previous.category === this.props.category ||
      !this.content.current ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return null
    return {
      node: this.content.current.cloneNode(true) as HTMLElement,
      direction:
        this.props.order.indexOf(this.props.category) >=
        this.props.order.indexOf(previous.category)
          ? 1
          : -1,
    }
  }
  componentDidUpdate(_previous: Props, _state: unknown, snapshot: Snapshot) {
    if (!snapshot || !this.content.current || !this.outgoing.current) return
    this.clear()
    const { node, direction } = snapshot
    node.classList.remove('is-entering')
    node.classList.add('showcase-category-outgoing')
    node.inert = true
    node.setAttribute('aria-hidden', 'true')
    node.removeAttribute('id')
    node
      .querySelectorAll('[id]')
      .forEach((element) => element.removeAttribute('id'))
    node.querySelectorAll('video').forEach((video) => {
      video.removeAttribute('autoplay')
      video.pause()
    })
    this.outgoing.current.append(node)
    this.content.current.style.setProperty(
      '--category-slide-direction',
      String(direction)
    )
    node.style.setProperty('--category-slide-direction', String(direction))
    // Reset the CSS animation when another tab is chosen mid-transition.
    void this.content.current.offsetWidth
    this.content.current.classList.add('is-entering')
    this.timer = setTimeout(() => this.clear(), 280)
  }
  componentWillUnmount() {
    this.clear()
  }
  private clear() {
    clearTimeout(this.timer)
    this.content.current?.classList.remove('is-entering')
    this.outgoing.current?.replaceChildren()
  }
  render() {
    return (
      <div className="showcase-category-transition">
        <div className="showcase-category-content" ref={this.content}>
          {this.props.children}
        </div>
        <div
          className="showcase-category-overlay"
          ref={this.outgoing}
          aria-hidden="true"
        />
      </div>
    )
  }
}
