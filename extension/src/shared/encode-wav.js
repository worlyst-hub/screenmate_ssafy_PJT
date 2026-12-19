function toWav(samples) {
  const length = Math.min(samples.length, 16 * 16000)
  const view = new DataView(new ArrayBuffer(44 + length * 2))
  for (const [offset, label] of [[0, 'RIFF'], [8, 'WAVE'], [12, 'fmt '], [36, 'data']]) {
    for (let i = 0; i < label.length; i++) view.setUint8(offset + i, label.charCodeAt(i))
  }
  view.setUint32(4, view.byteLength - 8, true)
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, 16000, true)
  view.setUint32(28, 32000, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  view.setUint32(40, length * 2, true)
  for (let i = 0; i < length; i++) {
    const value = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(44 + i * 2, value * (value < 0 ? 32768 : 32767), true)
  }
  return new Uint8Array(view.buffer)
}

export async function encodeWav(chunks, mimeType) {
  const decoder = new OfflineAudioContext(1, 1, 16000)
  const bytes = await new Blob(chunks, { type: mimeType }).arrayBuffer()
  const source = await decoder.decodeAudioData(bytes)
  const samples = new Float32Array(source.length)
  for (let channel = 0; channel < source.numberOfChannels; channel++) {
    const mono = source.getChannelData(channel)
    for (let i = 0; i < samples.length; i++) samples[i] += mono[i] / source.numberOfChannels
  }
  if (samples.length < 1600 || !samples.some(value => Math.abs(value) > 0.003)) {
    throw new Error('음성이 들리지 않았어요. 마이크 가까이에서 다시 말해 주세요.')
  }
  return toWav(samples)
}
