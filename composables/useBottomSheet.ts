import { computed, ref } from 'vue'

export function useBottomSheet(onClose: () => void) {
  const expanded = ref(false)
  const dragY = ref(0)
  const dragging = ref(false)
  let startY = 0
  let pointerId: number | null = null

  function reset(): void {
    expanded.value = false
    dragY.value = 0
    dragging.value = false
    pointerId = null
  }

  function toggle(): void {
    expanded.value = !expanded.value
  }

  function onPointerDown(event: PointerEvent): void {
    if (event.button && event.button !== 0) return
    startY = event.clientY
    dragY.value = 0
    dragging.value = true
    pointerId = event.pointerId
    try {
      ;(event.currentTarget as HTMLElement | null)?.setPointerCapture?.(event.pointerId)
    } catch {
      // Ignore synthetic events without active pointer capture.
    }
  }

  function onPointerMove(event: PointerEvent): void {
    if (!dragging.value || (pointerId !== null && event.pointerId !== pointerId)) return
    const dy = event.clientY - startY
    dragY.value = dy >= 0 ? dy : Math.max(-44, dy * 0.35)
  }

  function onPointerUp(event: PointerEvent): void {
    if (!dragging.value || (pointerId !== null && event.pointerId !== pointerId)) return
    const dy = event.clientY - startY
    dragging.value = false
    pointerId = null
    dragY.value = 0
    if (dy >= 70) {
      reset()
      onClose()
      return
    }
    if (dy <= -36) {
      expanded.value = true
      return
    }
    if (Math.abs(dy) < 10) {
      toggle()
    }
  }

  function onPointerCancel(): void {
    dragging.value = false
    pointerId = null
    dragY.value = 0
  }

  const panelStyle = computed(() =>
    dragging.value || dragY.value !== 0
      ? { transform: `translateY(${dragY.value}px)`, transition: 'none' }
      : {}
  )

  return {
    expanded,
    dragY,
    dragging,
    panelStyle,
    reset,
    toggle,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel
  }
}
