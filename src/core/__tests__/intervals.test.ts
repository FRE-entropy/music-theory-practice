import { describe, expect, it } from 'vitest'
import type { IntervalId, Pitch } from '../types'
import {
  INTERVALS,
  INTERVAL_IDS,
  INTERVAL_POOLS,
  buildIntervalPitch,
  identifyInterval,
  intervalSemitones,
  isValidIntervalForDifficulty,
} from '../intervals'

// 构造音高的测试辅助函数
function p(letter: Pitch['letter'], accidental: Pitch['accidental'], octave: number): Pitch {
  return { letter, accidental, octave }
}

describe('音程定义表', () => {
  it('包含 13 种音程且顺序固定', () => {
    expect(INTERVAL_IDS).toEqual([
      'm2',
      'M2',
      'm3',
      'M3',
      'P4',
      'A4',
      'd5',
      'P5',
      'm6',
      'M6',
      'm7',
      'M7',
      'P8',
    ])
    expect(Object.keys(INTERVALS)).toHaveLength(13)
  })

  it('半音数、度数与名称符合规格', () => {
    const expected: Array<[IntervalId, string, number, number]> = [
      ['m2', '小二度', 1, 2],
      ['M2', '大二度', 2, 2],
      ['m3', '小三度', 3, 3],
      ['M3', '大三度', 4, 3],
      ['P4', '纯四度', 5, 4],
      ['A4', '增四度', 6, 4],
      ['d5', '减五度', 6, 5],
      ['P5', '纯五度', 7, 5],
      ['m6', '小六度', 8, 6],
      ['M6', '大六度', 9, 6],
      ['m7', '小七度', 10, 7],
      ['M7', '大七度', 11, 7],
      ['P8', '纯八度', 12, 8],
    ]
    for (const [id, name, semitones, degree] of expected) {
      expect(INTERVALS[id]).toEqual({ id, name, semitones, degree })
    }
  })

  it('增四度与减五度半音数相同但度数不同', () => {
    expect(INTERVALS.A4.semitones).toBe(6)
    expect(INTERVALS.d5.semitones).toBe(6)
    expect(INTERVALS.A4.degree).toBe(4)
    expect(INTERVALS.d5.degree).toBe(5)
  })
})

describe('难度音程池', () => {
  it('入门池包含 7 种音程', () => {
    expect(INTERVAL_POOLS.basic).toEqual(['m2', 'M2', 'm3', 'M3', 'P4', 'P5', 'P8'])
  })

  it('进阶池在入门基础上增加六度与七度', () => {
    expect(INTERVAL_POOLS.intermediate).toEqual([
      'm2',
      'M2',
      'm3',
      'M3',
      'P4',
      'P5',
      'P8',
      'm6',
      'M6',
      'm7',
      'M7',
    ])
  })

  it('挑战池包含全部 13 种音程', () => {
    expect(INTERVAL_POOLS.advanced).toEqual(INTERVAL_IDS)
    expect(INTERVAL_POOLS.advanced).toHaveLength(13)
  })

  it('isValidIntervalForDifficulty 判断正确', () => {
    expect(isValidIntervalForDifficulty('P8', 'basic')).toBe(true)
    expect(isValidIntervalForDifficulty('M7', 'basic')).toBe(false)
    expect(isValidIntervalForDifficulty('M7', 'intermediate')).toBe(true)
    expect(isValidIntervalForDifficulty('A4', 'intermediate')).toBe(false)
    expect(isValidIntervalForDifficulty('d5', 'intermediate')).toBe(false)
    expect(isValidIntervalForDifficulty('A4', 'advanced')).toBe(true)
    expect(isValidIntervalForDifficulty('d5', 'advanced')).toBe(true)
  })
})

describe('buildIntervalPitch 音程构造与拼写', () => {
  it('以 C4 为根音构造 13 种音程', () => {
    const expected: Record<IntervalId, Pitch> = {
      m2: p('D', -1, 4),
      M2: p('D', 0, 4),
      m3: p('E', -1, 4),
      M3: p('E', 0, 4),
      P4: p('F', 0, 4),
      A4: p('F', 1, 4),
      d5: p('G', -1, 4),
      P5: p('G', 0, 4),
      m6: p('A', -1, 4),
      M6: p('A', 0, 4),
      m7: p('B', -1, 4),
      M7: p('B', 0, 4),
      P8: p('C', 0, 5),
    }
    for (const id of INTERVAL_IDS) {
      expect(buildIntervalPitch(p('C', 0, 4), id)).toEqual(expected[id])
    }
  })

  it('规格列出的拼写与跨八度案例', () => {
    expect(buildIntervalPitch(p('C', 0, 4), 'm3')).toEqual(p('E', -1, 4))
    expect(buildIntervalPitch(p('C', 0, 4), 'M3')).toEqual(p('E', 0, 4))
    expect(buildIntervalPitch(p('C', 0, 4), 'A4')).toEqual(p('F', 1, 4))
    expect(buildIntervalPitch(p('C', 0, 4), 'd5')).toEqual(p('G', -1, 4))
    expect(buildIntervalPitch(p('B', 0, 3), 'd5')).toEqual(p('F', 0, 4))
    expect(buildIntervalPitch(p('F', 1, 4), 'P5')).toEqual(p('C', 1, 5))
    expect(buildIntervalPitch(p('B', 0, 3), 'P8')).toEqual(p('B', 0, 4))
    expect(buildIntervalPitch(p('C', 0, 4), 'P8')).toEqual(p('C', 0, 5))
  })

  it('跨八度时的字母与八度进位正确', () => {
    // B3 向上二度应拼写为 C4 而非 B3 的等音
    expect(buildIntervalPitch(p('B', 0, 3), 'm2')).toEqual(p('C', 0, 4))
    expect(buildIntervalPitch(p('B', 0, 3), 'M2')).toEqual(p('C', 1, 4))
    expect(buildIntervalPitch(p('A', 0, 4), 'm3')).toEqual(p('C', 0, 5))
    expect(buildIntervalPitch(p('B', 0, 4), 'M7')).toEqual(p('A', 1, 5))
    // 带升降号的根音
    expect(buildIntervalPitch(p('F', 1, 4), 'M3')).toEqual(p('A', 1, 4))
    expect(buildIntervalPitch(p('B', -1, 3), 'M3')).toEqual(p('D', 0, 4))
    expect(buildIntervalPitch(p('D', -1, 4), 'm3')).toEqual(p('F', -1, 4))
  })

  it('所需升降号超出 -1..1 时抛出错误', () => {
    // B#4 向上大三度需要 D##5
    expect(() => buildIntervalPitch(p('B', 1, 4), 'M3')).toThrow()
    // Fb4 向上小三度需要 Abb4
    expect(() => buildIntervalPitch(p('F', -1, 4), 'm3')).toThrow()
  })
})

describe('intervalSemitones 半音距离', () => {
  it('计算上方音相对下方音的半音数', () => {
    expect(intervalSemitones(p('C', 0, 4), p('E', 0, 4))).toBe(4)
    expect(intervalSemitones(p('C', 0, 4), p('C', 1, 4))).toBe(1)
    expect(intervalSemitones(p('C', 0, 4), p('C', 0, 5))).toBe(12)
    expect(intervalSemitones(p('B', 0, 3), p('F', 0, 4))).toBe(6)
    expect(intervalSemitones(p('C', 1, 4), p('D', -1, 4))).toBe(0)
  })

  it('上方音低于下方音时返回负值', () => {
    expect(intervalSemitones(p('E', 0, 4), p('C', 0, 4))).toBe(-4)
    expect(intervalSemitones(p('C', 0, 5), p('C', 0, 4))).toBe(-12)
  })
})

describe('identifyInterval 音程识别', () => {
  it('由两音拼写识别音程，往返一致', () => {
    const roots: Pitch[] = [p('C', 0, 4), p('D', 0, 4), p('B', 0, 3), p('F', 0, 4)]
    for (const root of roots) {
      for (const id of INTERVAL_IDS) {
        const upper = buildIntervalPitch(root, id)
        expect(identifyInterval(root, upper)).toBe(id)
      }
    }
  })

  it('根据拼写区分增四度与减五度', () => {
    expect(identifyInterval(p('C', 0, 4), p('F', 1, 4))).toBe('A4')
    expect(identifyInterval(p('C', 0, 4), p('G', -1, 4))).toBe('d5')
    expect(identifyInterval(p('B', 0, 3), p('F', 0, 4))).toBe('d5')
    expect(identifyInterval(p('B', 0, 3), p('E', 1, 4))).toBe('A4')
  })

  it('识别常见自然音与变化音音程', () => {
    expect(identifyInterval(p('C', 0, 4), p('E', -1, 4))).toBe('m3')
    expect(identifyInterval(p('F', 1, 4), p('C', 1, 5))).toBe('P5')
    expect(identifyInterval(p('B', 0, 3), p('B', 0, 4))).toBe('P8')
    expect(identifyInterval(p('C', 0, 4), p('C', 0, 5))).toBe('P8')
    expect(identifyInterval(p('E', 0, 4), p('C', 0, 5))).toBe('m6')
  })

  it('无法匹配或方向错误时抛出错误', () => {
    // 同音与半音（度数为 1）不属于音程池
    expect(() => identifyInterval(p('C', 0, 4), p('C', 0, 4))).toThrow()
    expect(() => identifyInterval(p('C', 0, 4), p('C', 1, 4))).toThrow()
    // 上方音低于下方音
    expect(() => identifyInterval(p('E', 0, 4), p('C', 0, 4))).toThrow()
    // 拼写与半音数不匹配：C4-G#4 为五度字母跨度却只有 8 个半音
    expect(() => identifyInterval(p('C', 0, 4), p('G', 1, 4))).toThrow()
    // 超过八度的复合音程不在定义范围内
    expect(() => identifyInterval(p('C', 0, 4), p('E', 0, 5))).toThrow()
  })
})
