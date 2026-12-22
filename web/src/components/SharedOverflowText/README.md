# SharedOverflowText

Single-line ellipsis using the shared React Aria Tooltip. Full content appears on hover or keyboard focus only when it is clipped. Resize, text changes and font loading update the measurement. Escape dismisses the tooltip.

```tsx
<SharedOverflowText text={template.title} onAction={() => openEdit(template)} />
<SharedOverflowText as="strong" text={collection.name} />
```

`text` takes precedence over `children`. Optional `description` overrides tooltip content; `width` limits the text width; `forceOverflow` always enables the tooltip; `isDisabled` disables tooltip/action interaction. `tooltipProps` configures the shared Tooltip's placement, arrow, style and other presentation options.

Use `onAction` for text inside clickable table rows. It keeps pointer/touch activation and Enter/Space behavior intact when clipped text becomes keyboard-focusable, without firing the row action twice. Preserve the page's normal busy and editing guards in the callback. Without `onAction`, the component is plain focusable text and leaves click handling to its parent.

The component owns presentation and interaction, `useTextOverflow` owns measurement, and `observeOverflow` owns document-level observer sharing. A single IntersectionObserver enables one shared ResizeObserver only near the viewport. Measurements are batched in requestAnimationFrame; state updates occur only when overflow changes. Range measurement is reserved for interaction-time fractional clipping. Subscriptions, font listeners and scheduled frames are removed when unused. No browser APIs run during server rendering.
