import { gunzipSync } from './fflate.js'
export const mobile =
  matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 1 || innerWidth < 620
async function binary(source, progress) {
  if (!ART.web) return Uint8Array.from(atob(source), (c) => c.charCodeAt(0))
  const result = await fetch(source)
  if (!result.ok) throw Error('Download failed for ' + source)
  const total = Number(result.headers.get('content-length'))
  let body = result.body, received = 0
  if (body && total > 0 && globalThis.TransformStream) {
    body = body.pipeThrough(new TransformStream({
      transform(chunk, controller) {
        received += chunk.byteLength
        progress(Math.min(0.99, received / total))
        controller.enqueue(chunk)
      },
    }))
  }
  if (globalThis.DecompressionStream && body) {
    const unzipped = body.pipeThrough(new DecompressionStream('gzip'))
    return new Uint8Array(await new Response(unzipped).arrayBuffer())
  }
  return gunzipSync(new Uint8Array(await (body ? new Response(body) : result).arrayBuffer()))
}
export async function load(progress) {
  const pack = mobile && ART.web ? ART.mobile : ART
  ART.maps = pack.maps
  async function download(key, source) {
    const bytes = await binary(source, ratio => progress(key, ratio))
    progress(key, 1)
    return bytes
  }
  const [mesh, pcm] = await Promise.all([download('mesh', pack.mesh), download('pcm', ART.pcm)])
  ART.mesh = mesh
  ART.pcm = pcm
}
