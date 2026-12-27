// 练习页：会话初始化、作答状态机、即时反馈与结算页（同一路由内切换 phase）
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PianoKeyboard, ProgressBar, StaffNote } from '../components'
import type {
  AnswerSource,
  Difficulty,
  IntervalPlayback,
  ModuleId,
  Pitch,
  PracticeState,
  Question,
} from '../core/types'
import { generateCustomRound, generateMistakeRound, generateRound, questionKey } from '../core/generator'
import type { CustomConfig } from '../core/custom'
import { getCustomQuestionDifficulty, parseCustomConfigParam } from '../core/custom'
import {
  checkAnswer,
  getChordFeedback,
  getCorrectAnswerLabel,
  getIntervalFeedback,
  getNoteFeedback,
  getOptionLabel,
  getQuestionPrompt,
  getScaleFeedback,
} from '../core/grading'
import { pitchToMidi } from '../core/notes'
import {
  getEarIntervalSummary,
  getEarOptionLabel,
  getEarOptions,
} from '../core/ear'
import { getMistakes } from '../data/progress'
import { saveLastPracticeConfig } from '../data/lastPractice'
import { playPitch, playPitches, stopAllAudio } from '../audio/player'
import { usePractice } from '../state/PracticeProvider'
import './PracticePage.css'

/** 每轮题目数量 */
const ROUND_SIZE = 10

/** 标准音 A4（440Hz） */
const REFERENCE_TONE_PITCH = { letter: 'A', accidental: 0, octave: 4 } as const

/** 音阶播放参数：每个音稍短一些，避免半音阶等长音阶播放过久 */
const SCALE_PLAYBACK_OPTIONS = { noteDuration: 0.4, gap: 0.02 }

/** 播放音阶（统一上行） */
function playScaleAudio(notes: Pitch[]): void {
  playPitches(notes, 'sequential', SCALE_PLAYBACK_OPTIONS)
}

/** 会话来源模式：常规练习 / 错题重练入口 */
type OriginMode = 'practice' | 'mistakes'

/** 页面阶段：作答中 / 结算 */
type Phase = 'answering' | 'result'

/** 一次练习会话的配置与题目快照 */
interface Session {
  questions: Question[]
  source: AnswerSource
  originMode: OriginMode
  moduleId: ModuleId | 'mixed'
  difficulty: Difficulty | 'mixed'
  /** 听音模式：只根据声音作答，不展示谱面或键盘 */
  earMode: boolean
  /** 自定义难度配置：存在时表示本轮为自定义题型 */
  customConfig?: CustomConfig
  mistakeFilter?: ModuleId | 'all'
}

/** 单题作答结果 */
interface AnswerEntry {
  question: Question
  answer: string
  correct: boolean
  responseMs: number
}

const MODULE_NAMES: Record<ModuleId, string> = {
  'note-reading': '音符认读',
  'interval-id': '音程识别',
  'chord-id': '和弦识别',
  'scale-id': '音阶与调式',
}

const DIFFICULTY_NAMES: Record<Difficulty, string> = {
  basic: '入门',
  intermediate: '进阶',
  advanced: '挑战',
}

/** 解析模块参数：非法或缺失时按默认值处理 */
function parseModuleParam(value: string | null, fallback: ModuleId | 'all'): ModuleId | 'all' {
  if (
    value === 'note-reading' ||
    value === 'interval-id' ||
    value === 'chord-id' ||
    value === 'scale-id'
  ) {
    return value
  }
  return fallback
}

/** 解析难度参数：非法或缺失时回退入门 */
function parseDifficultyParam(value: string | null): Difficulty {
  if (value === 'intermediate' || value === 'advanced') return value
  return 'basic'
}

/** 根据 URL 参数与当前错题数据构建初始会话；错题模式下无错题时返回 null */
function buildInitialSession(
  state: PracticeState,
  moduleParam: string | null,
  difficultyParam: string | null,
  sourceParam: string | null,
  modeParam: string | null,
  customParam: string | null,
): Session | null {
  const earMode = modeParam === 'ear'
  if (sourceParam === 'mistakes') {
    const mistakeFilter = parseModuleParam(moduleParam, 'all')
    const list = getMistakes(state, mistakeFilter)
    if (list.length === 0) return null
    return {
      questions: generateMistakeRound(list, ROUND_SIZE),
      source: 'mistake-review',
      originMode: 'mistakes',
      moduleId: mistakeFilter === 'all' ? 'mixed' : mistakeFilter,
      difficulty: 'mixed',
      earMode,
      mistakeFilter,
    }
  }

  const moduleId = parseModuleParam(moduleParam, 'note-reading') as ModuleId
  if (difficultyParam === 'custom') {
    const customConfig = parseCustomConfigParam(moduleId, customParam, earMode)
    return {
      questions: generateCustomRound(customConfig, ROUND_SIZE),
      source: 'practice',
      originMode: 'practice',
      moduleId,
      difficulty: getCustomQuestionDifficulty(customConfig),
      earMode,
      customConfig,
    }
  }
  const difficulty = parseDifficultyParam(difficultyParam)
  return {
    questions: generateRound(moduleId, difficulty, ROUND_SIZE),
    source: 'practice',
    originMode: 'practice',
    moduleId,
    difficulty,
    earMode,
  }
}

/** 谱号中文名 */
function clefLabel(clef: 'treble' | 'bass'): string {
  return clef === 'treble' ? '高音谱号' : '低音谱号'
}

/** 格式化用时：不足 60 秒显示「x 秒」，否则「m 分 s 秒」 */
function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000))
  if (totalSeconds < 60) return `${totalSeconds} 秒`
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes} 分 ${seconds} 秒`
}

/** 根据正确率给出鼓励语 */
function encouragement(rate: number): string {
  if (rate >= 0.9) return '太棒了，继续保持'
  if (rate >= 0.7) return '不错，再巩固一下'
  return '别灰心，重练错题会更牢'
}

/** 题目预览：用于结算页的错题列表，小尺寸展示谱面或键盘 */
function QuestionPreview({ question }: { question: Question }): ReactElement {
  if (question.module === 'note-reading') {
    return (
      <div className="practice-preview practice-preview--staff">
        <StaffNote clef={question.clef} notes={[question.pitch]} ariaLabel="五线谱音符" />
      </div>
    )
  }
  if (question.module === 'interval-id') {
    if (question.mode === 'staff' && question.clef) {
      return (
        <div className="practice-preview practice-preview--staff">
          <StaffNote clef={question.clef} notes={[question.lower, question.upper]} ariaLabel="五线谱音程" />
        </div>
      )
    }
    return (
      <div className="practice-preview practice-preview--keyboard">
        <PianoKeyboard
          highlightMidis={[pitchToMidi(question.lower), pitchToMidi(question.upper)]}
          ariaLabel="钢琴键盘"
        />
      </div>
    )
  }
  if (question.module === 'scale-id') {
    return (
      <div className="practice-preview practice-preview--staff">
        <StaffNote
          clef={question.clef}
          notes={question.notes}
          sequence
          ariaLabel="五线谱音阶"
        />
      </div>
    )
  }
  if (question.mode === 'staff' && question.clef) {
    return (
      <div className="practice-preview practice-preview--staff">
        <StaffNote clef={question.clef} notes={question.notes} ariaLabel="五线谱和弦" />
      </div>
    )
  }
  return (
    <div className="practice-preview practice-preview--keyboard">
      <PianoKeyboard
        highlightMidis={question.notes.map(pitchToMidi)}
        ariaLabel="钢琴键盘"
      />
    </div>
  )
}

/** 扬声器图标 */
function SpeakerIcon({ size = 18 }: { size?: number }): ReactElement {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4Z" />
      <path d="M15.5 9a4.2 4.2 0 0 1 0 6" />
      <path d="M18 6.5a7.6 7.6 0 0 1 0 11" />
    </svg>
  )
}

/** 播放一道题目的声音：单音题播放单音，音程/和弦题按默认方式播放，音阶题统一上行播放 */
function playQuestionAudio(question: Question, intervalPlayback: IntervalPlayback): void {
  if (question.module === 'note-reading') {
    playPitch(question.pitch)
  } else if (question.module === 'interval-id') {
    playPitches([question.lower, question.upper], intervalPlayback)
  } else if (question.module === 'chord-id') {
    playPitches(question.notes, intervalPlayback)
  } else {
    playScaleAudio(question.notes)
  }
}

/** 听音模式的题目展示区：不显示谱面或键盘，仅提供播放按钮 */
function EarPrompt({
  question,
  soundEnabled,
  intervalPlayback,
}: {
  question: Question
  soundEnabled: boolean
  intervalPlayback: IntervalPlayback
}): ReactElement {
  const isNote = question.module === 'note-reading'
  const isChord = question.module === 'chord-id'
  const isScale = question.module === 'scale-id'
  const playWith = (mode: IntervalPlayback) => {
    if (question.module === 'note-reading') {
      playPitch(question.pitch)
    } else if (question.module === 'interval-id') {
      playPitches([question.lower, question.upper], mode)
    } else if (question.module === 'chord-id') {
      playPitches(question.notes, mode)
    } else {
      playScaleAudio(question.notes)
    }
  }
  const modeLabel = (mode: IntervalPlayback) => {
    if (mode === 'together') return '同时播放'
    return isChord ? '分解播放' : '先后播放'
  }

  return (
    <div className="practice-ear">
      <div className="practice-ear__pulse" aria-hidden="true">
        <span className="practice-ear__icon">
          <SpeakerIcon size={34} />
        </span>
      </div>

      <div className="practice-ear__actions">
        {isNote || isScale ? (
          <button type="button" className="btn btn-primary practice-ear__btn" onClick={() => playWith(intervalPlayback)}>
            <SpeakerIcon size={18} />
            {isScale ? '播放音阶' : '播放音符'}
          </button>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-primary practice-ear__btn"
              onClick={() => playWith(intervalPlayback)}
            >
              <SpeakerIcon size={18} />
              {modeLabel(intervalPlayback)}
            </button>
            <button
              type="button"
              className="btn practice-ear__btn"
              onClick={() => playWith(intervalPlayback === 'sequential' ? 'together' : 'sequential')}
            >
              <SpeakerIcon size={18} />
              {modeLabel(intervalPlayback === 'sequential' ? 'together' : 'sequential')}
            </button>
          </>
        )}
        <button
          type="button"
          className="btn practice-ear__btn practice-ear__btn--reference"
          onClick={() => playPitch(REFERENCE_TONE_PITCH)}
          aria-label="播放标准音 A4"
        >
          <SpeakerIcon size={18} />
          标准音
        </button>
      </div>

      <p className="practice-ear__hint muted">
        {!soundEnabled
          ? '当前已关闭自动音效，点击上方按钮播放声音'
          : isNote
            ? '只凭声音判断，选择对应的音名'
            : isScale
              ? '仔细听音阶的进行，选择对应的音阶或调式'
              : isChord
                ? '仔细听和弦的音响效果，选择对应的和弦类型'
                : '仔细听两个音的高低关系，选择对应的音程'}
      </p>
    </div>
  )
}

export default function PracticePage(): ReactElement {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { state, recordAnswer } = usePractice()

  // 会话与题目：初始化时一次性生成，避免每次渲染重新组卷
  const [session, setSession] = useState<Session | null>(() =>
    buildInitialSession(
      state,
      searchParams.get('module'),
      searchParams.get('difficulty'),
      searchParams.get('source'),
      searchParams.get('mode'),
      searchParams.get('types'),
    ),
  )
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<AnswerEntry[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [answered, setAnswered] = useState(false)
  const [phase, setPhase] = useState<Phase>('answering')
  const [startedAt, setStartedAt] = useState<number>(() => Date.now())
  const [finishedAt, setFinishedAt] = useState<number | null>(null)

  // 每题开始计时（ref 避免触发额外渲染）；answeredRef 防止同一题被重复记录
  const questionStartedAtRef = useRef<number>(Date.now())
  const answeredRef = useRef(false)
  const nextButtonRef = useRef<HTMLButtonElement | null>(null)

  const question = session ? (session.questions[index] ?? null) : null
  const total = session ? session.questions.length : 0
  const displayMode = state.settings.displayMode
  const earMode = session?.earMode ?? false

  // 作答后把焦点移到「下一题」，便于键盘操作
  useEffect(() => {
    if (answered && phase === 'answering') {
      nextButtonRef.current?.focus({ preventScroll: true })
    }
  }, [answered, phase, index])

  // 听音模式：每道题出现时自动播放一次题目声音（受音效设置控制，也可手动点击播放）
  // 开启自动播放标准音时，先播放 A4 标准音，再播放题目声音
  useEffect(() => {
    if (!earMode || phase !== 'answering' || !question) return
    stopAllAudio()
    if (!state.settings.soundEnabled) return
    const timers: number[] = []
    if (state.settings.autoPlayReferenceTone) {
      timers.push(
        window.setTimeout(() => {
          playPitch(REFERENCE_TONE_PITCH, { duration: 0.7 })
        }, 320),
      )
      timers.push(
        window.setTimeout(() => {
          playQuestionAudio(question, state.settings.intervalPlayback)
        }, 1000),
      )
    } else {
      timers.push(
        window.setTimeout(() => {
          playQuestionAudio(question, state.settings.intervalPlayback)
        }, 320),
      )
    }
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [
    earMode,
    phase,
    index,
    question,
    state.settings.soundEnabled,
    state.settings.intervalPlayback,
    state.settings.autoPlayReferenceTone,
  ])

  // 离开练习页时停止仍在播放的声音
  useEffect(() => {
    return () => stopAllAudio()
  }, [])

  // 记录本次练习配置（含自定义配置与听音模式），供统计页「再练一组」沿用
  useEffect(() => {
    if (!session || session.originMode !== 'practice' || session.source !== 'practice') return
    if (session.moduleId === 'mixed' || session.difficulty === 'mixed') return
    saveLastPracticeConfig({
      moduleId: session.moduleId,
      difficulty: session.customConfig ? 'custom' : session.difficulty,
      earMode: session.earMode,
      customConfig: session.customConfig,
    })
  }, [session])

  // 开始新会话：统一重置所有会话状态
  const startSession = useCallback((nextSession: Session) => {
    const now = Date.now()
    setSession(nextSession)
    setIndex(0)
    setAnswers([])
    setSelected(null)
    setAnswered(false)
    answeredRef.current = false
    setPhase('answering')
    setStartedAt(now)
    setFinishedAt(null)
    questionStartedAtRef.current = now
    window.scrollTo(0, 0)
  }, [])

  // 选择选项：判分、记录、即时持久化并触发自动试听
  const handleSelect = (option: string) => {
    if (!session || !question || answered || answeredRef.current) return
    const current = question
    const correct = checkAnswer(current, option)
    const responseMs = Math.max(0, Date.now() - questionStartedAtRef.current)
    const isLast = index >= session.questions.length - 1

    answeredRef.current = true
    setSelected(option)
    setAnswered(true)
    setAnswers((prev) => [...prev, { question: current, answer: option, correct, responseMs }])
    if (isLast) {
      setFinishedAt(Date.now())
    }

    // 即时持久化：每题只调用一次
    recordAnswer({
      question: current,
      answer: option,
      responseMs,
      source: session.source,
    })

    // 作答后先停止题目仍在播放的声音，再按设置播放本题答案声音，避免重叠
    stopAllAudio()
    if (state.settings.soundEnabled) {
      if (current.module === 'note-reading') {
        playPitch(current.pitch)
      } else if (current.module === 'interval-id') {
        playPitches([current.lower, current.upper], state.settings.intervalPlayback)
      } else if (current.module === 'chord-id') {
        playPitches(current.notes, state.settings.intervalPlayback)
      } else {
        playScaleAudio(current.notes)
      }
    }
  }

  // 下一题 / 查看结果
  const handleNext = () => {
    if (!session) return
    if (index < session.questions.length - 1) {
      setIndex((prev) => prev + 1)
      setSelected(null)
      setAnswered(false)
      answeredRef.current = false
      questionStartedAtRef.current = Date.now()
      window.scrollTo(0, 0)
    } else {
      setFinishedAt((prev) => prev ?? Date.now())
      setPhase('result')
      window.scrollTo(0, 0)
    }
  }

  // 退出练习：已作答题目已即时记录，直接返回首页
  const handleExit = () => {
    navigate('/')
  }

  /* ---------- 空状态：错题模式下没有可练习的错题 ---------- */
  if (!session || !question) {
    return (
      <div className="page practice-page">
        <section className="card practice-empty">
          <h1>暂无错题</h1>
          <p className="muted">当前筛选范围内还没有错题，先去练习几组，做错的题会自动收进错题本。</p>
          <div className="practice-empty__actions">
            <Link to="/" className="btn btn-primary btn-block">
              返回首页
            </Link>
            <Link to="/practice?module=note-reading&difficulty=basic" className="btn btn-block">
              去练习
            </Link>
          </div>
        </section>
      </div>
    )
  }

  const sessionIsMistake = session.source === 'mistake-review'
  const titleName = sessionIsMistake ? '错题重练' : MODULE_NAMES[session.moduleId as ModuleId]
  const titleBadge = session.customConfig
    ? session.earMode
      ? '自定义 · 听音'
      : '自定义'
    : session.earMode
      ? '听音'
      : !sessionIsMistake && session.difficulty !== 'mixed'
        ? DIFFICULTY_NAMES[session.difficulty]
        : undefined

  /* ---------- 结算页 ---------- */
  if (phase === 'result') {
    const totalCount = answers.length
    const correctCount = answers.filter((entry) => entry.correct).length
    const wrongEntries = answers.filter((entry) => !entry.correct)
    const rate = totalCount > 0 ? correctCount / totalCount : 0
    const percent = Math.round(rate * 100)
    const elapsedMs = Math.max(0, (finishedAt ?? Date.now()) - startedAt)
    const liveMistakes = getMistakes(state, session.mistakeFilter)
    const replayDisabled = session.originMode === 'mistakes' && liveMistakes.length === 0
    const wrongQuestions = wrongEntries.map((entry) => entry.question)

    // 再练一组：按原会话来源重新组卷
    const handleReplay = () => {
      if (session.originMode === 'mistakes') {
        const remaining = getMistakes(state, session.mistakeFilter)
        if (remaining.length === 0) return
        startSession({
          questions: generateMistakeRound(remaining, ROUND_SIZE),
          source: 'mistake-review',
          originMode: 'mistakes',
          moduleId: session.moduleId,
          difficulty: session.difficulty,
          earMode: session.earMode,
          mistakeFilter: session.mistakeFilter,
        })
        return
      }
      if (session.customConfig) {
        startSession({
          questions: generateCustomRound(session.customConfig, ROUND_SIZE),
          source: 'practice',
          originMode: 'practice',
          moduleId: session.moduleId,
          difficulty: session.difficulty,
          earMode: session.earMode,
          customConfig: session.customConfig,
        })
        return
      }
      if (session.moduleId !== 'mixed' && session.difficulty !== 'mixed') {
        startSession({
          questions: generateRound(session.moduleId, session.difficulty, ROUND_SIZE),
          source: 'practice',
          originMode: 'practice',
          moduleId: session.moduleId,
          difficulty: session.difficulty,
          earMode: session.earMode,
        })
        return
      }
      // 兜底：mixed 会话优先用剩余错题，否则返回首页
      const remaining = getMistakes(state, session.mistakeFilter)
      if (remaining.length > 0) {
        startSession({
          questions: generateMistakeRound(remaining, ROUND_SIZE),
          source: 'mistake-review',
          originMode: session.originMode,
          moduleId: session.moduleId,
          difficulty: session.difficulty,
          earMode: session.earMode,
          mistakeFilter: session.mistakeFilter,
        })
      } else {
        navigate('/')
      }
    }

    // 重练本轮错题：用本轮做错的题组成新一轮错题重练
    const handleRetryWrong = () => {
      if (wrongQuestions.length === 0) return
      startSession({
        questions: wrongQuestions,
        source: 'mistake-review',
        originMode: session.originMode,
        moduleId: session.moduleId,
        difficulty: session.difficulty,
        earMode: session.earMode,
        mistakeFilter: session.mistakeFilter,
      })
    }

    return (
      <div className="page practice-page practice-result practice-page--result">
        <header className="practice-result__head">
          <h1>本轮结果</h1>
          <p className="muted">
            {titleName}
            {session.customConfig ? ' · 自定义' : ''}
            {session.earMode ? ' · 听音' : ''}
          </p>
        </header>

        {/* 统计卡 */}
        <section className="card practice-summary" aria-label="本轮统计">
          <div className="practice-summary__score">
            <span className="practice-summary__percent">{percent}%</span>
            <span className="practice-summary__label muted">正确率</span>
          </div>
          <ProgressBar
            value={correctCount}
            max={totalCount}
            label="本轮正确率"
            tone={rate >= 0.7 ? 'success' : 'primary'}
          />
          <dl className="practice-summary__metrics">
            <div>
              <dt>答对</dt>
              <dd>
                {correctCount} / {totalCount} 题
              </dd>
            </div>
            <div>
              <dt>用时</dt>
              <dd>{formatDuration(elapsedMs)}</dd>
            </div>
          </dl>
          <p className="practice-summary__encourage">{encouragement(rate)}</p>
        </section>

        {/* 本轮错题列表 */}
        <section className="card practice-wrong" aria-label="本轮错题">
          <h2>本轮错题</h2>
          {wrongEntries.length === 0 ? (
            <p className="practice-wrong__allright">全部答对，没有错题，漂亮！</p>
          ) : (
            <ul className="practice-wrong__list">
              {wrongEntries.map((entry, i) => {
                const q = entry.question
                return (
                  <li key={`${questionKey(q)}-${i}`} className="practice-wrong__item">
                    <div className="practice-wrong__preview">
                      <QuestionPreview question={q} />
                    </div>
                    <div className="practice-wrong__body">
                      <p className="practice-wrong__line">
                        <span className="practice-wrong__tag practice-wrong__tag--wrong">你的答案</span>
                        {session.earMode
                          ? getEarOptionLabel(q, entry.answer, displayMode)
                          : getOptionLabel(q, entry.answer, displayMode)}
                      </p>
                      <p className="practice-wrong__line">
                        <span className="practice-wrong__tag practice-wrong__tag--right">正确答案</span>
                        {session.earMode
                          ? getEarOptionLabel(q, q.correctAnswer, displayMode)
                          : getCorrectAnswerLabel(q, displayMode)}
                      </p>
                      <p className="practice-wrong__analysis muted">
                        {q.module === 'note-reading'
                          ? `${getNoteFeedback(q).pitchLabel} · ${getNoteFeedback(q).solfegeLabel}${session.earMode ? '' : `（${clefLabel(q.clef)}）`}`
                          : q.module === 'chord-id'
                            ? getChordFeedback(q).summary
                            : q.module === 'scale-id'
                              ? getScaleFeedback(q).summary
                              : session.earMode
                                ? getEarIntervalSummary(q)
                                : getIntervalFeedback(q).summary}
                      </p>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        {/* 底部固定操作栏：长错题列表下也无需滚动即可操作 */}
        <div className="practice-dock practice-dock--result" role="region" aria-label="本轮操作">
          <div className="practice-dock__inner">
            {replayDisabled && (
              <p className="practice-dock__hint muted">错题已全部掌握，休息一下吧。</p>
            )}
            <div className="practice-dock__row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleReplay}
                disabled={replayDisabled}
              >
                再练一组
              </button>
              {wrongQuestions.length > 0 && (
                <button type="button" className="btn" onClick={handleRetryWrong}>
                  重练本轮错题（{wrongQuestions.length} 题）
                </button>
              )}
            </div>
            <div className="practice-dock__links">
              <button type="button" className="btn btn-ghost practice-dock__link" onClick={() => navigate('/')}>
                返回首页
              </button>
              {session.originMode === 'mistakes' && (
                <button
                  type="button"
                  className="btn btn-ghost practice-dock__link"
                  onClick={() => navigate('/mistakes')}
                >
                  返回错题本
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    )
  }

  /* ---------- 作答界面 ---------- */
  const isNote = question.module === 'note-reading'
  const isChord = question.module === 'chord-id'
  const isScale = question.module === 'scale-id'
  const isKeyboardInterval = question.module === 'interval-id' && question.mode === 'keyboard'
  const isStaffInterval = question.module === 'interval-id' && question.mode === 'staff'
  // 听音模式下合并听感相同的选项（等音、增四度/减五度），避免出现两个相同听感的答案
  const options: readonly string[] = earMode ? getEarOptions(question) : question.options
  const optionLabel = (optionId: string) =>
    earMode
      ? getEarOptionLabel(question, optionId, displayMode)
      : getOptionLabel(question, optionId, displayMode)
  const optionFeedback = answered ? (selected === question.correctAnswer ? 'correct' : 'wrong') : null
  const noteFeedback = isNote ? getNoteFeedback(question) : null
  const intervalFeedback = question.module === 'interval-id' ? getIntervalFeedback(question) : null
  const chordFeedback = isChord ? getChordFeedback(question) : null
  const scaleFeedback = isScale ? getScaleFeedback(question) : null
  // 非单音题的试听音列：音程为两音，和弦为和弦音，音阶为整条音阶
  const audioPitches =
    question.module === 'interval-id'
      ? [question.lower, question.upper]
      : question.module === 'chord-id'
        ? question.notes
        : question.module === 'scale-id'
          ? question.notes
          : []
  const sequentialAudioLabel = isScale ? '播放音阶' : isChord ? '分解播放' : '先后播放'
  const progressValue = index + (answered ? 1 : 0)
  const isLastQuestion = index >= total - 1
  // 按选项数量选择移动端列数：少选项 2 列，中等 3 列，多选项 4 列，尽量一屏放下
  const optionGridClass =
    options.length <= 4 ? 'option-grid--2' : options.length <= 9 ? 'option-grid--3' : 'option-grid--4'

  return (
    <div
      className={`page practice-page practice-page--answering${answered ? ' is-answered' : ''}`}
    >
      {/* 顶部栏 */}
      <header className="practice-topbar">
        <button type="button" className="practice-exit" onClick={handleExit} aria-label="退出练习，返回首页">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 6 9 12l6 6" />
          </svg>
          <span>退出</span>
        </button>
        <div className="practice-topbar__title">
          <span className="practice-topbar__name">{titleName}</span>
          {titleBadge && <span className="badge">{titleBadge}</span>}
        </div>
        <span className="practice-topbar__counter">
          第 {index + 1} / {total} 题
        </span>
      </header>
      <ProgressBar value={progressValue} max={total} label="本轮进度" tone="primary" />

      {/* 题目卡 */}
      <section className="card practice-question" aria-label="题目">
        <div className="practice-question__meta">
          <span className="badge">
            {earMode
              ? `听音 · ${session.customConfig ? '自定义' : DIFFICULTY_NAMES[question.difficulty]}`
              : isNote
                ? clefLabel(question.clef)
                : question.module === 'interval-id'
                  ? isStaffInterval && question.clef
                    ? clefLabel(question.clef)
                    : '钢琴键盘'
                  : isScale
                    ? clefLabel(question.clef)
                    : question.mode === 'staff' && question.clef
                      ? clefLabel(question.clef)
                      : '钢琴键盘'}
          </span>
        </div>
        <p className="practice-question__prompt">
          {earMode
            ? isNote
              ? '听一听，这个音的音名是？'
              : isScale
                ? '听一听，这个音阶属于什么类型？'
                : isChord
                  ? '听一听，这个和弦是什么类型？'
                  : '听一听，这两个音构成什么音程？'
            : getQuestionPrompt(question)}
        </p>

        <div className="practice-question__stage">
          {earMode ? (
            <EarPrompt
              question={question}
              soundEnabled={state.settings.soundEnabled}
              intervalPlayback={state.settings.intervalPlayback}
            />
          ) : isNote ? (
            <StaffNote
              clef={question.clef}
              notes={[question.pitch]}
              highlight={answered}
              ariaLabel="五线谱音符"
            />
          ) : isScale ? (
            <StaffNote
              clef={question.clef}
              notes={question.notes}
              sequence
              highlight={answered}
              ariaLabel="五线谱音阶"
            />
          ) : question.module === 'chord-id' ? (
            question.mode === 'keyboard' ? (
              <PianoKeyboard
                highlightMidis={question.notes.map(pitchToMidi)}
                ariaLabel="钢琴键盘"
              />
            ) : (
              <StaffNote
                clef={question.clef ?? 'treble'}
                notes={question.notes}
                highlight={answered}
                ariaLabel="五线谱和弦"
              />
            )
          ) : isKeyboardInterval ? (
            <PianoKeyboard
              highlightMidis={[pitchToMidi(question.lower), pitchToMidi(question.upper)]}
              ariaLabel="钢琴键盘"
            />
          ) : (
            <StaffNote
              clef={(question as Extract<Question, { module: 'interval-id' }>).clef ?? 'treble'}
              notes={[question.lower, question.upper]}
              highlight={answered}
              ariaLabel="五线谱音程"
            />
          )}
        </div>
      </section>

      {/* 选项区 */}
      <div
        className={`option-grid practice-options ${optionGridClass}${isNote ? ' practice-options--note' : ''}${isScale ? ' practice-options--scale' : ''}`}
        role="group"
        aria-label="选项"
      >
        {options.map((option) => {
          const isCorrectOption = option === question.correctAnswer
          const isSelectedOption = option === selected
          const label = optionLabel(option)
          const parenIndex = earMode ? label.indexOf('（') : -1
          const isLongLabel = label.length > 10
          let stateClass = ''
          let mark: string | null = null
          if (answered) {
            if (isCorrectOption) {
              stateClass = ' is-correct'
              mark = '✓'
            } else if (isSelectedOption) {
              stateClass = ' is-wrong'
              mark = '✕'
            } else {
              stateClass = ' is-dimmed'
            }
          }
          return (
            <button
              key={option}
              type="button"
              className={`practice-option${stateClass}`}
              onClick={() => handleSelect(option)}
              disabled={answered}
            >
              <span className={`practice-option__label${isLongLabel ? ' practice-option__label--long' : ''}`}>
                {parenIndex > 0 ? (
                  <>
                    <span>{label.slice(0, parenIndex)}</span>
                    <span>{label.slice(parenIndex)}</span>
                  </>
                ) : (
                  label
                )}
              </span>
              {mark && (
                <span className="practice-option__mark" aria-hidden="true">
                  {mark}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* 底部固定反馈与操作栏：作答后立即出现，无需向下滚动即可看解析并进入下一题 */}
      {answered && (
        <div className="practice-dock practice-dock--answer" role="region" aria-label="作答反馈与操作">
          <div className="practice-dock__inner">
            <div
              className={`practice-dock__feedback practice-dock__feedback--${optionFeedback}`}
              role="status"
              aria-live="polite"
            >
              <p className="practice-dock__title">
                <span>{optionFeedback === 'correct' ? '回答正确' : '回答错误'}</span>
                {selected !== null && optionFeedback === 'wrong' && (
                  <span className="practice-dock__wrong-answer">
                    你的答案：{optionLabel(selected)}
                  </span>
                )}
              </p>
              {isNote && noteFeedback ? (
                <p className="practice-dock__line">
                  正确答案：{noteFeedback.pitchLabel} · {noteFeedback.solfegeLabel}
                  {earMode ? '' : `（${clefLabel(question.clef)}）`}
                </p>
              ) : chordFeedback ? (
                <p className="practice-dock__line">正确答案：{chordFeedback.summary}</p>
              ) : intervalFeedback ? (
                <p className="practice-dock__line">
                  正确答案：
                  {earMode && question.module === 'interval-id'
                    ? getEarIntervalSummary(question)
                    : intervalFeedback.summary}
                </p>
              ) : scaleFeedback ? (
                <p className="practice-dock__line">正确答案：{scaleFeedback.summary}</p>
              ) : null}
            </div>

            <div className="practice-dock__actions">
              {/* 试听：显式点击始终播放，不受音效设置限制 */}
              <div className="practice-dock__audio">
                {isNote || isScale ? (
                  <button
                    type="button"
                    className="btn btn-ghost practice-audio-btn practice-audio-btn--compact"
                    onClick={() =>
                      isScale ? playScaleAudio(question.notes) : playPitch(question.pitch)
                    }
                    aria-label="再听一次"
                  >
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4Z" />
                      <path d="M15.5 9a4.2 4.2 0 0 1 0 6" />
                      <path d="M18 6.5a7.6 7.6 0 0 1 0 11" />
                    </svg>
                    <span>再听一次</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn btn-ghost practice-audio-btn practice-audio-btn--compact"
                      onClick={() => playPitches(audioPitches, 'sequential')}
                      aria-label={sequentialAudioLabel}
                    >
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4Z" />
                        <path d="M15.5 9a4.2 4.2 0 0 1 0 6" />
                      </svg>
                      <span>{sequentialAudioLabel}</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost practice-audio-btn practice-audio-btn--compact"
                      onClick={() => playPitches(audioPitches, 'together')}
                      aria-label="同时播放"
                    >
                      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M4 9.5v5h3.5L12 18V6L7.5 9.5H4Z" />
                        <path d="M15.5 9a4.2 4.2 0 0 1 0 6" />
                        <path d="M18 6.5a7.6 7.6 0 0 1 0 11" />
                      </svg>
                      <span>同时播放</span>
                    </button>
                  </>
                )}
              </div>

              <button
                ref={nextButtonRef}
                type="button"
                className="btn btn-primary practice-dock__next"
                onClick={handleNext}
              >
                {isLastQuestion ? '查看结果' : '下一题'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
