// 钢琴音色播放模块：使用本地打包的 Salamander Grand Piano 采样（MP3）
// 采样来源：https://tonejs.github.io/audio/salamander/（Alexander Holm，CC BY 3.0）
// 相邻采样间隔 3 个半音，通过 playbackRate 移调，最多偏移 ±1.5 个半音；
// 不依赖运行时网络；所有对外接口均保证不抛错，加载失败时回退到内置合成音
import type { Pitch } from '../core/types'
import { midiToFrequency, pitchToMidi } from '../core/notes'

export interface ToneOptions {
  /** 延音时长（秒），默认 2.0；超过采样自然时长时按采样长度截断 */
  duration?: number
  /** 相对当前时间的延迟（秒），默认 0.02 */
  when?: number
  /** 音量（0..1），默认 0.7 */
  volume?: number
}

/* ---------- 采样配置 ---------- */

interface SampleAnchor {
  /** 该采样对应的 MIDI 音高 */
  midi: number
  /** 采样文件名（位于 public/audio/piano/） */
  file: string
}

/** 覆盖本应用用到的全部音域（E2–C6），相邻锚点间隔 3 个半音 */
const SAMPLE_ANCHORS: readonly SampleAnchor[] = [
  { midi: 33, file: 'A1.mp3' },
  { midi: 36, file: 'C2.mp3' },
  { midi: 39, file: 'Ds2.mp3' },
  { midi: 42, file: 'Fs2.mp3' },
  { midi: 45, file: 'A2.mp3' },
  { midi: 48, file: 'C3.mp3' },
  { midi: 51, file: 'Ds3.mp3' },
  { midi: 54, file: 'Fs3.mp3' },
  { midi: 57, file: 'A3.mp3' },
  { midi: 60, file: 'C4.mp3' },
  { midi: 63, file: 'Ds4.mp3' },
  { midi: 66, file: 'Fs4.mp3' },
  { midi: 69, file: 'A4.mp3' },
  { midi: 72, file: 'C5.mp3' },
  { midi: 75, file: 'Ds5.mp3' },
  { midi: 78, file: 'Fs5.mp3' },
  { midi: 81, file: 'A5.mp3' },
  { midi: 84, file: 'C6.mp3' },
]

/** 采样文件的基础路径（兼容部署在子路径下的情况） */
const SAMPLE_BASE_URL = `${import.meta.env.BASE_URL}audio/piano/`

/* ---------- 默认参数 ---------- */

const DEFAULT_DURATION = 2.0
const DEFAULT_WHEN = 0.02
const DEFAULT_VOLUME = 1.0

/** 序列播放：每个音的延音时长、相邻起音额外间隔（秒） */
const DEFAULT_SEQUENCE_NOTE_DURATION = 1.8
const DEFAULT_SEQUENCE_GAP = 0.08
const DEFAULT_SEQUENCE_VOLUME = 0.95
/** 起音间隔上限基准：延音时长超过该值时按该值计算节奏，避免音符间隔过长 */
const SEQUENCE_STEP_CAP = 0.6
const SEQUENCE_START_DELAY = 0.04

/** 和弦播放默认时长与音量 */
const DEFAULT_CHORD_DURATION = 2.2
const DEFAULT_CHORD_VOLUME = 0.9

/** 包络与时间约束 */
const FADE_OUT_TIME = 0.25
const MIN_GAIN = 0.0001
const MIN_DURATION = 0.08

/** AudioContext 构造函数类型（兼容 webkit 前缀实现） */
type AudioContextCtor = new (contextOptions?: AudioContextOptions) => AudioContext

/** 单例 AudioContext，惰性创建（必须在用户手势后创建/恢复） */
let audioContext: AudioContext | null = null
/** 主输出链：增益 → 压缩器 → 扬声器，避免多个音叠加时削波 */
let masterInput: GainNode | null = null
/** 已调度但尚未结束的音源集合，便于统一停止 */
const activeSources = new Set<AudioBufferSourceNode | OscillatorNode>()
/** 播放代次：每次停止或开始新播放时递增，用于忽略已过期的异步调度 */
let playbackGeneration = 0

/** 原始 MP3 字节缓存（按锚点 MIDI 索引） */
const rawSampleCache = new Map<number, ArrayBuffer>()
/** 解码后的音频缓冲缓存（按锚点 MIDI 索引） */
const sampleBufferCache = new Map<number, AudioBuffer>()
const pendingRaw = new Map<number, Promise<ArrayBuffer | null>>()
const pendingBuffer = new Map<number, Promise<AudioBuffer | null>>()
/** 已提示过加载失败的采样，避免预加载失败时重复刷日志 */
const warnedSamples = new Set<number>()

/** 将数值限制在 [min, max] 区间 */
function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/** 获取可用的 AudioContext 构造函数；环境不支持时返回 null */
function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null
  const win = window as typeof window & { webkitAudioContext?: AudioContextCtor }
  const ctor: AudioContextCtor | undefined = win.AudioContext ?? win.webkitAudioContext
  return ctor ?? null
}

/** 获取（必要时创建并恢复）单例 AudioContext；失败时返回 null */
function getContext(): AudioContext | null {
  try {
    // 上下文已被外部关闭时重置单例，确保后续调用仍能工作
    if (audioContext && audioContext.state === 'closed') {
      audioContext = null
      masterInput = null
    }
    if (!audioContext) {
      const Ctor = getAudioContextCtor()
      if (!Ctor) return null
      audioContext = new Ctor()
      masterInput = null
    }
    if (audioContext.state === 'suspended') {
      // 移动端通常需要用户手势后才能恢复，失败时静默忽略
      void audioContext.resume().catch(() => {})
    }
    return audioContext
  } catch {
    return null
  }
}

/** 获取主输出节点（首次调用时搭建增益 + 压缩器链） */
function getMasterInput(ctx: AudioContext): AudioNode {
  if (!masterInput) {
    const gain = ctx.createGain()
    gain.gain.value = 1.0

    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -4
    compressor.knee.value = 6
    compressor.ratio.value = 6
    compressor.attack.value = 0.003
    compressor.release.value = 0.25

    gain.connect(compressor)
    compressor.connect(ctx.destination)
    masterInput = gain
  }
  return masterInput
}

/* ---------- 采样加载与解码 ---------- */

/** 查找距离目标音高最近的采样锚点 */
function findAnchor(midi: number): SampleAnchor {
  let best = SAMPLE_ANCHORS[0]
  let bestDiff = Math.abs(midi - best.midi)
  for (const anchor of SAMPLE_ANCHORS) {
    const diff = Math.abs(midi - anchor.midi)
    if (diff < bestDiff) {
      best = anchor
      bestDiff = diff
    }
  }
  return best
}

/** 下载单个采样并缓存原始字节；失败时返回 null */
function fetchRawSample(anchor: SampleAnchor): Promise<ArrayBuffer | null> {
  const cached = rawSampleCache.get(anchor.midi)
  if (cached) return Promise.resolve(cached)
  const existing = pendingRaw.get(anchor.midi)
  if (existing) return existing

  let promise: Promise<ArrayBuffer | null>
  if (typeof fetch !== 'function') {
    promise = Promise.resolve(null)
  } else {
    promise = fetch(`${SAMPLE_BASE_URL}${anchor.file}`)
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return response.arrayBuffer()
      })
      .then((buffer) => {
        rawSampleCache.set(anchor.midi, buffer)
        return buffer as ArrayBuffer | null
      })
      .catch((error: unknown) => {
        if (!warnedSamples.has(anchor.midi)) {
          warnedSamples.add(anchor.midi)
          console.warn('钢琴采样加载失败：', anchor.file, error)
        }
        return null
      })
      .finally(() => {
        pendingRaw.delete(anchor.midi)
      })
  }
  pendingRaw.set(anchor.midi, promise)
  return promise
}

/** 用回调形式的 decodeAudioData 解码，兼容较旧浏览器 */
function decodeSample(ctx: AudioContext, raw: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise<AudioBuffer>((resolve, reject) => {
    try {
      // 传入副本，避免 decodeAudioData 分离缓存中的原始 ArrayBuffer
      ctx.decodeAudioData(
        raw.slice(0),
        (buffer) => resolve(buffer),
        (error) => reject(error),
      )
    } catch (error) {
      reject(error)
    }
  })
}

/** 获取（必要时下载并解码）某个采样锚点的 AudioBuffer；失败时返回 null */
function loadSampleBuffer(anchor: SampleAnchor): Promise<AudioBuffer | null> {
  const cached = sampleBufferCache.get(anchor.midi)
  if (cached) return Promise.resolve(cached)
  const existing = pendingBuffer.get(anchor.midi)
  if (existing) return existing

  const ctx = getContext()
  if (!ctx) return Promise.resolve(null)

  const promise = fetchRawSample(anchor)
    .then((raw) => {
      if (!raw) return null
      return decodeSample(ctx, raw).catch((error: unknown) => {
        if (!warnedSamples.has(anchor.midi)) {
          warnedSamples.add(anchor.midi)
          console.warn('钢琴采样解码失败：', anchor.file, error)
        }
        return null
      })
    })
    .then((buffer) => {
      if (buffer) sampleBufferCache.set(anchor.midi, buffer)
      return buffer
    })
    .finally(() => {
      pendingBuffer.delete(anchor.midi)
    })

  pendingBuffer.set(anchor.midi, promise)
  return promise
}

/**
 * 预加载全部钢琴采样（仅下载并缓存字节，不创建 AudioContext）。
 * 可在页面加载时调用，首次播放时再解码，避免浏览器自动播放限制警告。
 */
export function preloadPianoSamples(): void {
  for (const anchor of SAMPLE_ANCHORS) {
    void fetchRawSample(anchor)
  }
}

/* ---------- 声音调度 ---------- */

/** 在指定时间调度一个钢琴采样：按半音差调整 playbackRate，末尾淡出 */
function scheduleSample(
  ctx: AudioContext,
  buffer: AudioBuffer,
  midi: number,
  anchorMidi: number,
  options: { when: number; duration?: number; volume?: number },
): void {
  const rate = 2 ** ((midi - anchorMidi) / 12)
  const naturalDuration = buffer.duration / rate
  const duration = Math.max(
    MIN_DURATION,
    Math.min(options.duration ?? DEFAULT_DURATION, naturalDuration),
  )
  const when = Math.max(options.when, 0)
  const volume = clamp(options.volume ?? DEFAULT_VOLUME, MIN_GAIN, 1)
  const startTime = ctx.currentTime + when
  const endTime = startTime + duration
  const fadeStart = Math.max(startTime, endTime - FADE_OUT_TIME)

  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.playbackRate.value = rate

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(volume, startTime)
  gain.gain.setValueAtTime(volume, fadeStart)
  gain.gain.exponentialRampToValueAtTime(MIN_GAIN, endTime)

  source.connect(gain)
  gain.connect(getMasterInput(ctx))

  source.onended = () => {
    activeSources.delete(source)
    try {
      source.disconnect()
      gain.disconnect()
    } catch {
      // 节点已断开时忽略
    }
  }

  activeSources.add(source)
  source.start(startTime)
  source.stop(endTime + 0.03)
}

/** 采样不可用时的回退合成音，保证仍能听到音高 */
function scheduleFallbackTone(ctx: AudioContext, midi: number, options: ToneOptions = {}): void {
  const frequency = midiToFrequency(midi)
  const duration = Math.max(options.duration ?? 0.7, MIN_DURATION)
  const when = Math.max(options.when ?? DEFAULT_WHEN, 0)
  const volume = clamp((options.volume ?? DEFAULT_VOLUME) * 0.25, MIN_GAIN, 1)
  const startTime = ctx.currentTime + when
  const endTime = startTime + duration
  const attackEnd = startTime + 0.01
  const releaseStart = Math.max(attackEnd, endTime - 0.06)

  const oscillator = ctx.createOscillator()
  oscillator.type = 'triangle'
  oscillator.frequency.setValueAtTime(frequency, startTime)

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(MIN_GAIN, startTime)
  gain.gain.linearRampToValueAtTime(volume, attackEnd)
  gain.gain.setValueAtTime(volume, releaseStart)
  gain.gain.exponentialRampToValueAtTime(MIN_GAIN, endTime)

  oscillator.connect(gain)
  gain.connect(getMasterInput(ctx))

  oscillator.onended = () => {
    activeSources.delete(oscillator)
    try {
      oscillator.disconnect()
      gain.disconnect()
    } catch {
      // 节点已断开时忽略
    }
  }

  activeSources.add(oscillator)
  oscillator.start(startTime)
  oscillator.stop(endTime + 0.02)
}

/* ---------- 对外接口 ---------- */

/** 播放单个 MIDI 音高 */
export function playMidi(midi: number, options: ToneOptions = {}): void {
  try {
    if (!Number.isFinite(midi)) return
    const ctx = getContext()
    if (!ctx) return
    // 新播放先停止旧声音，避免点击选项或连续试听时重叠
    stopAllAudio()
    const generation = playbackGeneration
    const anchor = findAnchor(midi)
    void loadSampleBuffer(anchor).then((buffer) => {
      if (generation !== playbackGeneration) return
      try {
        if (buffer) {
          scheduleSample(ctx, buffer, midi, anchor.midi, {
            when: options.when ?? DEFAULT_WHEN,
            duration: options.duration ?? DEFAULT_DURATION,
            volume: options.volume,
          })
        } else {
          scheduleFallbackTone(ctx, midi, options)
        }
      } catch {
        // 音频播放失败不影响答题流程
      }
    })
  } catch {
    // 音频播放失败不影响答题流程
  }
}

/**
 * 依次播放一组 MIDI 音高
 * @param options.noteDuration 每个音的延音时长（秒），默认 1.8
 * @param options.gap 相邻两音起音之间的额外间隔（秒），默认 0.08
 * @param options.volume 每个音的音量（0..1）
 */
export function playMidiSequence(
  midis: number[],
  options: { noteDuration?: number; gap?: number; volume?: number } = {},
): void {
  try {
    const validMidis = midis.filter((midi) => Number.isFinite(midi))
    if (validMidis.length === 0) return
    const ctx = getContext()
    if (!ctx) return
    // 新播放先停止旧声音，避免点击选项或连续试听时重叠
    stopAllAudio()
    const generation = playbackGeneration

    const noteDuration = Math.max(
      options.noteDuration ?? DEFAULT_SEQUENCE_NOTE_DURATION,
      MIN_DURATION,
    )
    const gap = Math.max(options.gap ?? DEFAULT_SEQUENCE_GAP, 0)
    // 起音节奏：延音较短时按延音推进，延音较长时限制步长，保持听辨节奏适中
    const onsetStep = Math.max(Math.min(noteDuration, SEQUENCE_STEP_CAP) + gap, MIN_DURATION)
    const volume = options.volume ?? DEFAULT_SEQUENCE_VOLUME

    const prepared = validMidis.map((midi) => ({ midi, anchor: findAnchor(midi) }))
    void Promise.all(prepared.map((item) => loadSampleBuffer(item.anchor))).then((buffers) => {
      if (generation !== playbackGeneration) return
      try {
        prepared.forEach((item, index) => {
          const when = SEQUENCE_START_DELAY + index * onsetStep
          const buffer = buffers[index]
          if (buffer) {
            scheduleSample(ctx, buffer, item.midi, item.anchor.midi, {
              when,
              duration: noteDuration,
              volume,
            })
          } else {
            scheduleFallbackTone(ctx, item.midi, {
              when,
              duration: Math.min(noteDuration, 0.6),
              volume,
            })
          }
        })
      } catch {
        // 音频播放失败不影响答题流程
      }
    })
  } catch {
    // 音频播放失败不影响答题流程
  }
}

/** 同时播放一组 MIDI 音高（和弦） */
export function playMidiChord(
  midis: number[],
  options: { duration?: number; volume?: number } = {},
): void {
  try {
    const validMidis = midis.filter((midi) => Number.isFinite(midi))
    if (validMidis.length === 0) return
    const ctx = getContext()
    if (!ctx) return
    // 新播放先停止旧声音，避免点击选项或连续试听时重叠
    stopAllAudio()
    const generation = playbackGeneration

    const duration = Math.max(options.duration ?? DEFAULT_CHORD_DURATION, MIN_DURATION)
    const volume = options.volume ?? DEFAULT_CHORD_VOLUME
    const prepared = validMidis.map((midi) => ({ midi, anchor: findAnchor(midi) }))

    void Promise.all(prepared.map((item) => loadSampleBuffer(item.anchor))).then((buffers) => {
      if (generation !== playbackGeneration) return
      try {
        prepared.forEach((item, index) => {
          const buffer = buffers[index]
          if (buffer) {
            scheduleSample(ctx, buffer, item.midi, item.anchor.midi, {
              when: SEQUENCE_START_DELAY,
              duration,
              volume,
            })
          } else {
            scheduleFallbackTone(ctx, item.midi, {
              when: SEQUENCE_START_DELAY,
              duration: Math.min(duration, 0.7),
              volume,
            })
          }
        })
      } catch {
        // 音频播放失败不影响答题流程
      }
    })
  } catch {
    // 音频播放失败不影响答题流程
  }
}

/** 播放单个具体音高 */
export function playPitch(pitch: Pitch, options?: ToneOptions): void {
  try {
    playMidi(pitchToMidi(pitch), options)
  } catch {
    // 音高转换失败时忽略
  }
}

/** 按顺序或同时播放一组具体音高；顺序播放时可指定每个音的时长与间隔 */
export function playPitches(
  pitches: Pitch[],
  mode: 'sequential' | 'together',
  sequenceOptions?: { noteDuration?: number; gap?: number; volume?: number },
): void {
  try {
    if (pitches.length === 0) return
    const midis = pitches.map((pitch) => pitchToMidi(pitch))
    if (mode === 'together') {
      playMidiChord(midis)
    } else {
      playMidiSequence(midis, sequenceOptions)
    }
  } catch {
    // 音频播放失败不影响答题流程
  }
}

/** 停止所有正在播放或已调度的声音；保留 AudioContext 与已解码采样，之后可立即继续播放 */
export function stopAllAudio(): void {
  // 递增代次，让尚未完成加载的旧播放任务在回调中直接退出
  playbackGeneration += 1
  activeSources.forEach((source) => {
    try {
      source.onended = null
      source.stop()
    } catch {
      // 节点已停止时忽略
    }
    try {
      source.disconnect()
    } catch {
      // 节点已断开时忽略
    }
  })
  activeSources.clear()
}
