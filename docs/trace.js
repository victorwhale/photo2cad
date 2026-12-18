// Sample the image on the rectified plane so outside edges never enter the export.
function samplePlane(image, map, width, height) {
  const { width: w, height: h, data } = image
  const gray = new Uint8Array(width * height)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const [u, v] = map.inverse([(x + 0.5) / width, (y + 0.5) / height])
      const offset =
        4 * (Math.min(w - 1, Math.max(0, Math.floor(u))) + w * Math.min(h - 1, Math.max(0, Math.floor(v))))
      gray[y * width + x] = (data[offset] * 77 + data[offset + 1] * 150 + data[offset + 2] * 29) >> 8
    }
  return gray
}

// Blur and thin Sobel gradient peaks. Hysteresis preserves faint extensions.
function edges(gray, w, h, threshold) {
  const blur = new Uint8Array(w * h),
    strength = new Float32Array(w * h),
    axis = new Int32Array(w * h)
  const peaks = new Uint8Array(w * h)
  for (let i = w + 1; i < w * (h - 1) - 1; i++) {
    blur[i] =
      (4 * gray[i] +
        2 * (gray[i - w] + gray[i + w] + gray[i - 1] + gray[i + 1]) +
        gray[i - w - 1] +
        gray[i - w + 1] +
        gray[i + w - 1] +
        gray[i + w + 1]) >>
      4
  }
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x
      const a = blur[i + w + 1] - blur[i - w - 1],
        b = blur[i - w + 1] - blur[i + w - 1]
      const dx = a + b + 2 * (blur[i + 1] - blur[i - 1])
      const dy = a - b + 2 * (blur[i + w] - blur[i - w])
      strength[i] = Math.sqrt(dx * dx + dy * dy)
      const ax = Math.abs(dx),
        ay = Math.abs(dy)
      axis[i] = ay < ax * 0.414 ? 1 : ax < ay * 0.414 ? w : dx * dy > 0 ? w + 1 : w - 1
    }
  for (let i = 0; i < peaks.length; i++) {
    const n = strength[i],
      d = axis[i]
    if (n >= threshold * 0.42 && n > strength[i - d] && n >= strength[i + d])
      peaks[i] = n >= threshold ? 2 : 1
  }
  return peaks
}

// Iterative Ramer-Douglas-Peucker simplification. Keep sharp turns and endpoints.
function simplify(line, epsilon) {
  const last = line.length - 1,
    stack = [[0, last]],
    keep = new Uint8Array(line.length)
  keep[0] = keep[last] = 1
  while (stack.length) {
    const [start, end] = stack.pop()
    const [x, y] = line[start],
      dx = line[end][0] - x,
      dy = line[end][1] - y
    const len = dx * dx + dy * dy
    let best = epsilon * epsilon,
      index = -1
    for (let i = start + 1; i < end; i++) {
      const u = line[i][0] - x,
        v = line[i][1] - y
      const t = len ? Math.max(0, Math.min(1, (u * dx + v * dy) / len)) : 0
      const distance = (u - t * dx) ** 2 + (v - t * dy) ** 2
      if (distance > best) {
        best = distance
        index = i
      }
    }
    if (index >= 0) {
      keep[index] = 1
      stack.push([start, index], [index, end])
    }
  }
  return line.filter((_, i) => keep[i])
}

function tracePlane(image, map, aspect, level) {
  const long = 900
  const w = Math.min(long, Math.max(12, Math.round(long * aspect)))
  const h = Math.min(long, Math.max(12, Math.round(long / aspect)))
  const [threshold, minimum, tolerance, limit] = [
    [170, 36, 2, 170],
    [104, 17, 1.35, 420],
    [53, 9, 0.95, 900],
  ][level]
  const peaks = edges(samplePlane(image, map, w, h), w, h, threshold)
  const directions = [1, w + 1, w, w - 1, -1, -w - 1, -w, 1 - w]
  const result = []
  const point = (i) => [(i % w) + 0.5, Math.floor(i / w) + 0.5]
  function follow(start) {
    const line = []
    let i = start,
      heading = 0
    while (true) {
      let next = -1
      for (const delta of [0, 1, -1, 2, -2, 3, -3, 4]) {
        const direction = (heading + delta + 8) % 8
        if (peaks[i + directions[direction]]) {
          next = direction
          break
        }
      }
      if (next < 0) return line
      heading = next
      i += directions[heading]
      peaks[i] = 0
      line.push(point(i))
    }
  }
  for (let i = 0; i < peaks.length; i++) {
    if (peaks[i] !== 2) continue
    peaks[i] = 0
    const line = follow(i)
      .reverse()
      .concat([point(i)], follow(i))
    if (line.length < minimum) continue
    result.push(line)
  }
  return result
    .sort((a, b) => b.length - a.length)
    .slice(0, limit)
    .map((line) => simplify(line, tolerance).map(([x, y]) => [x / w, y / h]))
}
if (typeof module !== 'undefined') module.exports = { tracePlane, simplify }
