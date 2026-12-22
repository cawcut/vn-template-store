import { useEffect, useState, type RefObject } from 'react'

// Some MP4s expose a transient decoder frame at mediaTime=0. Keep the cover
// until playback presents a progressing frame, then retain it during buffering.
export function useVideoFrameReady(
  ref: RefObject<HTMLVideoElement | null>,
  source: string | undefined
) {
  const [presented, setPresented] = useState<string>()
  useEffect(() => {
    const player = ref.current
    if (!player || !source) {
      setPresented(undefined)
      return
    }
    let cancelled = false
    let frame: number | undefined
    let firstPaint: number | undefined
    let secondPaint: number | undefined
    const ready = () => {
      if (!cancelled) setPresented(source)
    }
    const presentedFrame: VideoFrameRequestCallback = (_, metadata) => {
      // Paused autoplay must still expose native controls. During playback the
      // initial zero-time frame can be an encoder/preroll image, not the cover.
      if (player.paused || metadata.mediaTime > 0) ready()
      else frame = player.requestVideoFrameCallback(presentedFrame)
    }
    let timeUpdated = false
    const timeUpdate = () => {
      timeUpdated = player.currentTime > 0
    }
    const checkPaint = () => {
      const frames = player.getVideoPlaybackQuality?.().totalVideoFrames
      if (
        player.paused ||
        (player.currentTime > 0 &&
          (frames === undefined ? timeUpdated : frames > 1))
      )
        ready()
      else secondPaint = requestAnimationFrame(checkPaint)
    }
    const loaded = () => {
      if (firstPaint !== undefined) return
      firstPaint = requestAnimationFrame(() => {
        secondPaint = requestAnimationFrame(checkPaint)
      })
    }
    if (typeof player.requestVideoFrameCallback === 'function') {
      frame = player.requestVideoFrameCallback(presentedFrame)
    } else {
      player.addEventListener('loadeddata', loaded)
      player.addEventListener('timeupdate', timeUpdate)
      if (player.readyState >= player.HAVE_CURRENT_DATA) loaded()
    }
    return () => {
      cancelled = true
      if (frame !== undefined) player.cancelVideoFrameCallback(frame)
      if (firstPaint !== undefined) cancelAnimationFrame(firstPaint)
      if (secondPaint !== undefined) cancelAnimationFrame(secondPaint)
      player.removeEventListener('loadeddata', loaded)
      player.removeEventListener('timeupdate', timeUpdate)
    }
  }, [ref, source])
  return Boolean(source && presented === source)
}
