import { translate as tr, useT } from '../i18n/runtime'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Icon } from './Icon'
import { useEffect, useRef, useState } from 'react'
import { Button, Tabs, TabList, Tab } from 'react-aria-components'
import type { Category } from '../api/showcase'

export function CategoryTabs({
  categories,
  selected,
  onChange,
}: {
  categories: Category[]
  selected: string
  onChange: (id: string) => void
}) {
  const tr = useT()

  const viewport = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: false, end: false })
  useEffect(() => {
    const element = viewport.current
    if (!element) return
    const update = () =>
      setEdges({
        start: element.scrollLeft > 1,
        end: element.scrollLeft + element.clientWidth < element.scrollWidth - 1,
      })
    const observer = new ResizeObserver(update)
    observer.observe(element)
    if (element.firstElementChild) observer.observe(element.firstElementChild)
    element.addEventListener('scroll', update, { passive: true })
    update()
    return () => {
      observer.disconnect()
      element.removeEventListener('scroll', update)
    }
  }, [categories])
  useEffect(() => {
    const element = viewport.current
    const tab = element?.querySelector('[aria-selected="true"]')
    if (!element || !tab) return
    const bounds = element.getBoundingClientRect()
    const selectedBounds = tab.getBoundingClientRect()
    const offset =
      Math.min(0, selectedBounds.left - bounds.left) +
      Math.max(0, selectedBounds.right - bounds.right)
    if (offset) element.scrollLeft += offset
  }, [categories, selected])
  const scroll = (direction: number) =>
    viewport.current?.scrollBy({
      left: direction * viewport.current.clientWidth * 0.75,
      behavior: 'smooth',
    })
  return (
    <Tabs
      selectedKey={selected || 'all'}
      onSelectionChange={(key) => onChange(key === 'all' ? '' : String(key))}
      className="showcase-category-tabs"
    >
      <nav
        className="showcase-category-bar"
        aria-label={tr('showcase.categories.templateCategories')}
      >
        {edges.start && (
          <Button
            className="showcase-category-arrow"
            aria-label={tr('showcase.categories.previousCategories')}
            onPress={() => scroll(-1)}
          >
            <Icon icon={ChevronLeft} />
          </Button>
        )}
        <div className="showcase-category-viewport" ref={viewport}>
          <TabList
            className="showcase-categories"
            aria-label={tr('showcase.categories.templateCategories')}
          >
            <Tab id="all">
              <span>{tr('showcase.categories.all')}</span>
            </Tab>
            {categories.map(({ id, icon, name }) => (
              <Tab key={id} id={String(id)}>
                {icon && <span aria-hidden="true">{icon}</span>}
                <span>{name}</span>
              </Tab>
            ))}
          </TabList>
        </div>
        {edges.end && (
          <Button
            className="showcase-category-arrow"
            aria-label={tr('showcase.categories.moreCategories')}
            onPress={() => scroll(1)}
          >
            <Icon icon={ChevronRight} />
          </Button>
        )}
      </nav>
    </Tabs>
  )
}
