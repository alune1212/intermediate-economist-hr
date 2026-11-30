// 原生 <dialog> 顶层关闭过渡、Safari light-dismiss 降级与全站考试日期弹窗信号
import { reactive } from 'vue'

export const examDateDialogBus = reactive<{
  openTick: number
  opener: HTMLElement | null
}>({
  openTick: 0,
  opener: null
})

/** 在任意页面（顶栏、移动菜单、首页）打开目标考试日期设置弹窗 */
export function openExamDateDialog(opener?: HTMLElement | null) {
  examDateDialogBus.opener =
    opener ?? (typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null)
  examDateDialogBus.openTick++
}

/** 特性探测：浏览器是否支持离散 display/overlay 顶层退出过渡 */
export function supportsTopLayerExit(): boolean {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') return false
  return CSS.supports('(transition-behavior: allow-discrete)') && CSS.supports('(overlay: auto)')
}

/** 特性探测：浏览器是否原生支持 <dialog closedby="any"> */
export function supportsNativeClosedBy(): boolean {
  if (typeof HTMLDialogElement === 'undefined') return false
  return 'closedBy' in HTMLDialogElement.prototype
}

/** 特性探测：判断用户是否偏好减少动态效果 */
function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * 关闭模态 <dialog> 并兼容不支持离散退出过渡的浏览器。
 * - 支持 allow-discrete + overlay 时直接调用原生 close()，由 CSS 播放退出过渡；
 * - 否则在未开启减少动效时先标记 data-closing 等待过渡结束再 close()，并设超时兜底。
 */
export function closeModalDialog(dialog: HTMLDialogElement | null, returnValue = '') {
  if (!dialog || !dialog.open) return
  if (supportsTopLayerExit() || prefersReducedMotion()) {
    dialog.close(returnValue)
    return
  }
  dialog.setAttribute('data-closing', '')
  let finished = false
  const finish = () => {
    if (finished) return
    finished = true
    dialog.removeAttribute('data-closing')
    if (dialog.open) dialog.close(returnValue)
  }
  dialog.addEventListener('transitionend', finish, { once: true })
  window.setTimeout(finish, 260)
}

/**
 * 仅在不支持原生 closedby="any" 的浏览器（如旧版 Safari）上绑定点击遮罩外区域关闭降级。
 * 通过记录 pointerdown 与 pointerup 均落在 dialog 边界外，避免框选文本拖出时误关。
 */
export function attachLightDismissFallback(
  dialog: HTMLDialogElement,
  onDismiss: () => void,
  forceFallback = false
): () => void {
  if (!forceFallback && supportsNativeClosedBy()) {
    return () => {}
  }

  let startedOutside = false

  const isOutside = (e: PointerEvent): boolean => {
    const rect = dialog.getBoundingClientRect()
    return e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom
  }

  const onPointerDown = (e: PointerEvent) => {
    if (e.target !== dialog) {
      startedOutside = false
      return
    }
    startedOutside = isOutside(e)
  }

  const onPointerUp = (e: PointerEvent) => {
    if (!startedOutside) return
    startedOutside = false
    if (e.target === dialog && isOutside(e)) {
      onDismiss()
    }
  }

  dialog.addEventListener('pointerdown', onPointerDown)
  dialog.addEventListener('pointerup', onPointerUp)

  return () => {
    dialog.removeEventListener('pointerdown', onPointerDown)
    dialog.removeEventListener('pointerup', onPointerUp)
  }
}

/** 在弹窗 close 后，确保焦点可靠返回触发器（兼容 macOS Safari 点击按钮不自动聚焦的行为） */
export function restoreOpenerFocus(opener: HTMLElement | null) {
  if (!opener || !opener.isConnected || typeof document === 'undefined') return
  if (document.activeElement !== opener) {
    opener.focus()
  }
}
