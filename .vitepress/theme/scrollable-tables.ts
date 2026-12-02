/** 包裹层或表格尺寸变化时，仅为可滚动的具名区域添加 Tab 停靠点。 */
export function observeScrollableTables(regions: readonly HTMLElement[]) {
  function sync(region: HTMLElement) {
    if (region.scrollWidth > region.clientWidth + 1 || region.scrollHeight > region.clientHeight + 1) {
      region.setAttribute('tabindex', '0')
    } else {
      region.removeAttribute('tabindex')
    }
  }

  function refresh() {
    for (const region of regions) sync(region)
  }

  refresh()
  if (typeof ResizeObserver === 'undefined') {
    window.addEventListener('resize', refresh)
    return { refresh, disconnect: () => window.removeEventListener('resize', refresh) }
  }

  const regionsByTarget = new Map<Element, HTMLElement>()
  const observer = new ResizeObserver((entries) => {
    for (const { target } of entries) sync(regionsByTarget.get(target)!)
  })
  for (const region of regions) {
    regionsByTarget.set(region, region)
    observer.observe(region)
    const table = region.firstElementChild
    if (table) {
      regionsByTarget.set(table, region)
      observer.observe(table)
    }
  }
  return { refresh, disconnect: () => observer.disconnect() }
}
