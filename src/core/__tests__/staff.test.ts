import { describe, expect, it } from 'vitest'
import type { Clef, Pitch } from '../types'
import {
  ledgerLinePositions,
  pitchFromStaffPosition,
  staffPosition,
} from '../staff'

// 构造音高的测试辅助函数
function p(letter: Pitch['letter'], accidental: Pitch['accidental'], octave: number): Pitch {
  return { letter, accidental, octave }
}

describe('staffPosition 五线谱位置', () => {
  it('高音谱号：最下线 E4 为 0，五线内位置正确', () => {
    expect(staffPosition('treble', p('E', 0, 4))).toBe(0)
    expect(staffPosition('treble', p('F', 0, 4))).toBe(1)
    expect(staffPosition('treble', p('G', 0, 4))).toBe(2)
    expect(staffPosition('treble', p('A', 0, 4))).toBe(3)
    expect(staffPosition('treble', p('B', 0, 4))).toBe(4)
    expect(staffPosition('treble', p('C', 0, 5))).toBe(5)
    expect(staffPosition('treble', p('D', 0, 5))).toBe(6)
    expect(staffPosition('treble', p('E', 0, 5))).toBe(7)
    expect(staffPosition('treble', p('F', 0, 5))).toBe(8)
  })

  it('高音谱号：上下加线与跨八度位置正确', () => {
    expect(staffPosition('treble', p('C', 0, 4))).toBe(-2)
    expect(staffPosition('treble', p('D', 0, 4))).toBe(-1)
    expect(staffPosition('treble', p('B', 0, 3))).toBe(-3)
    expect(staffPosition('treble', p('G', 0, 5))).toBe(9)
    expect(staffPosition('treble', p('A', 0, 5))).toBe(10)
    expect(staffPosition('treble', p('C', 0, 6))).toBe(12)
    expect(staffPosition('treble', p('A', 0, 3))).toBe(-4)
    expect(staffPosition('treble', p('C', 0, 3))).toBe(-9)
  })

  it('低音谱号：最下线 G2 为 0，五线内位置正确', () => {
    expect(staffPosition('bass', p('G', 0, 2))).toBe(0)
    expect(staffPosition('bass', p('A', 0, 2))).toBe(1)
    expect(staffPosition('bass', p('B', 0, 2))).toBe(2)
    expect(staffPosition('bass', p('C', 0, 3))).toBe(3)
    expect(staffPosition('bass', p('D', 0, 3))).toBe(4)
    expect(staffPosition('bass', p('E', 0, 3))).toBe(5)
    expect(staffPosition('bass', p('F', 0, 3))).toBe(6)
    expect(staffPosition('bass', p('G', 0, 3))).toBe(7)
    expect(staffPosition('bass', p('A', 0, 3))).toBe(8)
  })

  it('低音谱号：加线与跨八度位置正确', () => {
    expect(staffPosition('bass', p('E', 0, 2))).toBe(-2)
    expect(staffPosition('bass', p('C', 0, 2))).toBe(-4)
    expect(staffPosition('bass', p('B', 0, 3))).toBe(9)
    expect(staffPosition('bass', p('C', 0, 4))).toBe(10)
    expect(staffPosition('bass', p('E', 0, 4))).toBe(12)
  })

  it('位置只由自然音级与八度决定，忽略升降号', () => {
    expect(staffPosition('treble', p('C', 1, 4))).toBe(staffPosition('treble', p('C', 0, 4)))
    expect(staffPosition('treble', p('F', -1, 4))).toBe(staffPosition('treble', p('F', 0, 4)))
    expect(staffPosition('bass', p('B', 1, 3))).toBe(staffPosition('bass', p('B', 0, 3)))
  })
})

describe('ledgerLinePositions 加线计算', () => {
  it('五线内音符不需要加线', () => {
    expect(ledgerLinePositions('treble', p('E', 0, 4))).toEqual([])
    expect(ledgerLinePositions('treble', p('F', 0, 5))).toEqual([])
    expect(ledgerLinePositions('treble', p('G', 0, 5))).toEqual([])
    expect(ledgerLinePositions('bass', p('G', 0, 2))).toEqual([])
    expect(ledgerLinePositions('bass', p('A', 0, 3))).toEqual([])
    expect(ledgerLinePositions('bass', p('B', 0, 3))).toEqual([])
  })

  it('高音谱号下方加线', () => {
    expect(ledgerLinePositions('treble', p('C', 0, 4))).toEqual([-2])
    // B3 位于下加一线下方，只需一条加线
    expect(ledgerLinePositions('treble', p('B', 0, 3))).toEqual([-2])
    expect(ledgerLinePositions('treble', p('A', 0, 3))).toEqual([-4, -2])
    expect(ledgerLinePositions('treble', p('G', 0, 3))).toEqual([-4, -2])
    expect(ledgerLinePositions('treble', p('F', 0, 3))).toEqual([-6, -4, -2])
  })

  it('高音谱号上方加线', () => {
    expect(ledgerLinePositions('treble', p('A', 0, 5))).toEqual([10])
    // B5 位于上加一线与上加二线之间，只需一条加线
    expect(ledgerLinePositions('treble', p('B', 0, 5))).toEqual([10])
    expect(ledgerLinePositions('treble', p('C', 0, 6))).toEqual([10, 12])
    expect(ledgerLinePositions('treble', p('E', 0, 6))).toEqual([10, 12, 14])
  })

  it('低音谱号上下加线', () => {
    expect(ledgerLinePositions('bass', p('E', 0, 2))).toEqual([-2])
    expect(ledgerLinePositions('bass', p('C', 0, 2))).toEqual([-4, -2])
    expect(ledgerLinePositions('bass', p('D', 0, 2))).toEqual([-2])
    expect(ledgerLinePositions('bass', p('C', 0, 4))).toEqual([10])
    expect(ledgerLinePositions('bass', p('E', 0, 4))).toEqual([10, 12])
  })
})

describe('pitchFromStaffPosition 位置还原音高', () => {
  it('高音谱号常见位置', () => {
    expect(pitchFromStaffPosition('treble', 0)).toEqual(p('E', 0, 4))
    expect(pitchFromStaffPosition('treble', -2)).toEqual(p('C', 0, 4))
    expect(pitchFromStaffPosition('treble', 8)).toEqual(p('F', 0, 5))
    expect(pitchFromStaffPosition('treble', 10)).toEqual(p('A', 0, 5))
    expect(pitchFromStaffPosition('treble', 12)).toEqual(p('C', 0, 6))
    expect(pitchFromStaffPosition('treble', -4)).toEqual(p('A', 0, 3))
    expect(pitchFromStaffPosition('treble', -9)).toEqual(p('C', 0, 3))
  })

  it('低音谱号常见位置', () => {
    expect(pitchFromStaffPosition('bass', 0)).toEqual(p('G', 0, 2))
    expect(pitchFromStaffPosition('bass', -2)).toEqual(p('E', 0, 2))
    expect(pitchFromStaffPosition('bass', 8)).toEqual(p('A', 0, 3))
    expect(pitchFromStaffPosition('bass', 10)).toEqual(p('C', 0, 4))
    expect(pitchFromStaffPosition('bass', -4)).toEqual(p('C', 0, 2))
  })

  it('支持指定升降号，默认还原音', () => {
    expect(pitchFromStaffPosition('treble', -2, 1)).toEqual(p('C', 1, 4))
    expect(pitchFromStaffPosition('treble', 1, -1)).toEqual(p('F', -1, 4))
    expect(pitchFromStaffPosition('bass', 0, 0)).toEqual(p('G', 0, 2))
  })

  it('staffPosition 与 pitchFromStaffPosition 互为逆运算', () => {
    const clefs: Clef[] = ['treble', 'bass']
    for (const clef of clefs) {
      for (let position = -12; position <= 16; position += 1) {
        const pitch = pitchFromStaffPosition(clef, position)
        expect(staffPosition(clef, pitch)).toBe(position)
      }
    }
  })

  it('任意音高经 staffPosition 后再还原保持一致', () => {
    const pitches: Pitch[] = [
      p('C', 0, 4),
      p('F', 1, 4),
      p('B', -1, 3),
      p('G', 0, 2),
      p('A', 0, 5),
      p('C', 0, 6),
      p('E', 0, 2),
    ]
    const clefs: Clef[] = ['treble', 'bass']
    for (const clef of clefs) {
      for (const pitch of pitches) {
        const restored = pitchFromStaffPosition(clef, staffPosition(clef, pitch), pitch.accidental)
        expect(restored).toEqual(pitch)
      }
    }
  })
})
