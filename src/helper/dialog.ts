import { ref, shallowReactive } from 'vue'
import type { PanelMotion } from './panel-motion'

export const openDialogCount = ref(0)

export const dimmedOverlayCount = ref(0)

let currentModalZIndex = 1000

export const allocateDialogZIndex = () => {
  if (openDialogCount.value <= 1) {
    currentModalZIndex = 1000
  }
  currentModalZIndex += 1
  return currentModalZIndex
}

export type OverlayDimState = number | { motion: PanelMotion; start: number }

export const animatedOverlayDims = shallowReactive(new Map<symbol, OverlayDimState>())
