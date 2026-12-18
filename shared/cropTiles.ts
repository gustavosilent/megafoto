// Wrap by actual image width. The final column may contain only part of a tile.
export function cropColumns(start: number, width: number, imageWidth: number, size: number) {
  const end = start + width
  const columns = []
  for (let wrap = Math.floor(start / imageWidth); wrap * imageWidth < end; wrap++) {
    const offset = wrap * imageWidth
    const first = Math.max(0, Math.floor((start - offset) / size))
    const last = Math.ceil(Math.min(imageWidth, end - offset) / size)
    for (let x = first; x < last; x++) {
      columns.push({ x, offset: offset + x * size, width: Math.min(size, imageWidth - x * size) })
    }
  }
  return columns
}
