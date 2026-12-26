// 错题本页面：按模块筛选错题、查看题目与解析、移除错题并进入错题重练
import { useState } from 'react'
import type { ReactElement } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PianoKeyboard, StaffNote } from '../components'
import type {
  Difficulty,
  DisplayMode,
  MistakeItem,
  ModuleId,
  Question,
} from '../core/types'
import {
  getChordFeedback,
  getCorrectAnswerLabel,
  getIntervalFeedback,
  getNoteFeedback,
  getQuestionPrompt,
  getScaleFeedback,
} from '../core/grading'
import { pitchToMidi } from '../core/notes'
import { getMistakes } from '../data/progress'
import { usePractice } from '../state/PracticeProvider'
import './MistakesPage.css'

/** 错题筛选值：全部或单个模块 */
type MistakeFilter = ModuleId | 'all'

/** 模块中文名 */
const MODULE_NAMES: Record<ModuleId, string> = {
  'note-reading': '音符认读',
  'interval-id': '音程识别',
  'chord-id': '和弦识别',
  'scale-id': '音阶与调式',
}

/** 难度中文名 */
const DIFFICULTY_NAMES: Record<Difficulty, string> = {
  basic: '入门',
  intermediate: '进阶',
  advanced: '挑战',
}

/** 筛选标签配置 */
const FILTER_OPTIONS: readonly { value: MistakeFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'note-reading', label: '音符认读' },
  { value: 'interval-id', label: '音程识别' },
  { value: 'chord-id', label: '和弦识别' },
  { value: 'scale-id', label: '音阶调式' },
]

/** 谱号中文名 */
function clefLabel(clef: 'treble' | 'bass'): string {
  return clef === 'treble' ? '高音谱号' : '低音谱号'
}

/** 将时间戳格式化为本地时间 YYYY-MM-DD HH:mm */
function formatMistakeTime(timestamp: number): string {
  const date = new Date(timestamp)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`
}

/** 判断题目预览是否使用钢琴键盘（键盘类音程题与和弦题） */
function isKeyboardQuestion(question: Question): boolean {
  if (question.module === 'note-reading' || question.module === 'scale-id') return false
  return !(question.mode === 'staff' && question.clef)
}

/** 生成题目的正确答案解析文案 */
function getMistakeAnalysis(question: Question): string {
  if (question.module === 'note-reading') {
    const feedback = getNoteFeedback(question)
    return `${feedback.pitchLabel} · ${feedback.solfegeLabel}（${clefLabel(question.clef)}）`
  }
  if (question.module === 'interval-id') {
    return getIntervalFeedback(question).summary
  }
  if (question.module === 'scale-id') {
    return getScaleFeedback(question).summary
  }
  return getChordFeedback(question).summary
}

/** 移除图标（线性垃圾桶） */
function TrashIcon(): ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7h16" />
      <path d="M9 7V4.5h6V7" />
      <path d="M6.5 7l.9 12.5h9.2L17.5 7" />
      <path d="M10 11v5M14 11v5" />
    </svg>
  )
}

/** 重练图标（线性播放三角） */
function PlayIcon(): ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8 5.5v13l10-6.5-10-6.5Z" />
    </svg>
  )
}

/** 空状态图标（线性音符） */
function EmptyIcon(): ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      width="30"
      height="30"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 18V5l10-2v13" />
      <ellipse cx="6.5" cy="18" rx="2.5" ry="2" />
      <ellipse cx="16.5" cy="16" rx="2.5" ry="2" />
    </svg>
  )
}

/** 题目预览：音符题与谱面题用五线谱，键盘题用钢琴键盘 */
function MistakePreview({ question }: { question: Question }): ReactElement {
  if (question.module === 'note-reading') {
    return (
      <div className="mistakes-preview mistakes-preview--staff">
        <StaffNote clef={question.clef} notes={[question.pitch]} ariaLabel="五线谱音符" />
      </div>
    )
  }
  if (question.module === 'interval-id') {
    if (question.mode === 'staff' && question.clef) {
      return (
        <div className="mistakes-preview mistakes-preview--staff">
          <StaffNote
            clef={question.clef}
            notes={[question.lower, question.upper]}
            ariaLabel="五线谱音程"
          />
        </div>
      )
    }
    return (
      <div className="mistakes-preview mistakes-preview--keyboard">
        <PianoKeyboard
          highlightMidis={[pitchToMidi(question.lower), pitchToMidi(question.upper)]}
          ariaLabel="钢琴键盘"
        />
      </div>
    )
  }
  if (question.module === 'scale-id') {
    return (
      <div className="mistakes-preview mistakes-preview--staff">
        <StaffNote clef={question.clef} notes={question.notes} sequence ariaLabel="五线谱音阶" />
      </div>
    )
  }
  if (question.mode === 'staff' && question.clef) {
    return (
      <div className="mistakes-preview mistakes-preview--staff">
        <StaffNote clef={question.clef} notes={question.notes} ariaLabel="五线谱和弦" />
      </div>
    )
  }
  return (
    <div className="mistakes-preview mistakes-preview--keyboard">
      <PianoKeyboard
        highlightMidis={question.notes.map(pitchToMidi)}
        ariaLabel="钢琴键盘"
      />
    </div>
  )
}

interface MistakeCardProps {
  item: MistakeItem
  displayMode: DisplayMode
  onRemove: (questionKey: string) => void
}

/** 单条错题卡片 */
function MistakeCard({ item, displayMode, onRemove }: MistakeCardProps): ReactElement {
  const question = item.question
  const keyboard = isKeyboardQuestion(question)

  return (
    <article className="card mistakes-card">
      {/* 顶部标签：模块、难度、错误次数与最近错误时间 */}
      <header className="mistakes-card__meta">
        <div className="mistakes-card__tags">
          <span className={`mistakes-tag mistakes-tag--module-${item.moduleId}`}>
            {MODULE_NAMES[item.moduleId]}
          </span>
          <span className={`mistakes-tag mistakes-tag--difficulty-${item.difficulty}`}>
            {DIFFICULTY_NAMES[item.difficulty]}
          </span>
          <span className="mistakes-tag mistakes-tag--wrong">错 {item.wrongCount} 次</span>
        </div>
        <time
          className="mistakes-card__time muted"
          dateTime={new Date(item.lastWrongAt).toISOString()}
        >
          {formatMistakeTime(item.lastWrongAt)}
        </time>
      </header>

      {/* 题目预览与解析 */}
      <div className={`mistakes-card__main${keyboard ? ' mistakes-card__main--keyboard' : ''}`}>
        <MistakePreview question={question} />
        <div className="mistakes-card__body">
          <p className="mistakes-card__prompt">{getQuestionPrompt(question)}</p>
          <p className="mistakes-card__answer">
            正确答案：<strong>{getCorrectAnswerLabel(question, displayMode)}</strong>
          </p>
          <p className="mistakes-card__analysis muted">{getMistakeAnalysis(question)}</p>
        </div>
      </div>

      {/* 操作：直接移除，无需二次确认 */}
      <footer className="mistakes-card__footer">
        <button
          type="button"
          className="btn btn-ghost mistakes-remove"
          aria-label="移除这道错题"
          onClick={() => onRemove(item.questionKey)}
        >
          <TrashIcon />
          移除
        </button>
      </footer>
    </article>
  )
}

export default function MistakesPage(): ReactElement {
  const navigate = useNavigate()
  const { state, removeMistake } = usePractice()
  const [filter, setFilter] = useState<MistakeFilter>('all')

  const displayMode = state.settings.displayMode
  const totalMistakes = state.mistakes.length
  const counts: Record<MistakeFilter, number> = {
    all: totalMistakes,
    'note-reading': 0,
    'interval-id': 0,
    'chord-id': 0,
    'scale-id': 0,
  }
  for (const item of state.mistakes) {
    counts[item.moduleId] += 1
  }
  const filteredMistakes = getMistakes(state, filter)

  // 重练当前筛选下的错题；筛选具体模块时带上 module 参数
  const handleReview = (): void => {
    if (filteredMistakes.length === 0) return
    if (filter === 'all') {
      navigate('/practice?source=mistakes')
    } else {
      navigate(`/practice?source=mistakes&module=${filter}`)
    }
  }

  const header = (
    <header className="mistakes-head">
      <div className="mistakes-head__main">
        <h1>错题本</h1>
        <p className="muted">做错的题会自动收进来，重练答对即可移出</p>
      </div>
      <span className={`mistakes-head__count${totalMistakes === 0 ? ' is-empty' : ''}`}>
        共 {totalMistakes} 道待复习
      </span>
    </header>
  )

  /* ---------- 全局空状态：还没有任何错题 ---------- */
  if (totalMistakes === 0) {
    return (
      <div className="page mistakes-page">
        {header}
        <section className="card mistakes-empty" aria-label="错题本空状态">
          <span className="mistakes-empty__icon" aria-hidden="true">
            <EmptyIcon />
          </span>
          <h2>还没有错题</h2>
          <p className="muted">练习中答错的题目会自动收进这里，重练答对后就会移出。</p>
          <div className="mistakes-empty__actions">
            <Link
              to="/practice?module=note-reading&difficulty=basic"
              className="btn btn-primary btn-block"
            >
              去练习
            </Link>
            <Link to="/" className="btn btn-ghost btn-block">
              返回首页
            </Link>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="page mistakes-page">
      {header}

      {/* 筛选与重练操作 */}
      <div className="mistakes-toolbar">
        <div className="mistakes-tabs" role="group" aria-label="按模块筛选错题">
          {FILTER_OPTIONS.map((option) => {
            const active = filter === option.value
            return (
              <button
                key={option.value}
                type="button"
                className={`mistakes-tab${active ? ' is-active' : ''}`}
                aria-pressed={active}
                aria-label={`${option.label}，${counts[option.value]} 道错题`}
                onClick={() => setFilter(option.value)}
              >
                <span className="mistakes-tab__label">{option.label}</span>
                <span className="mistakes-tab__count">{counts[option.value]}</span>
              </button>
            )
          })}
        </div>

        {filteredMistakes.length > 0 && (
          <button
            type="button"
            className="btn btn-primary btn-block mistakes-review"
            onClick={handleReview}
            disabled={filteredMistakes.length === 0}
          >
            <PlayIcon />
            重练错题（{filteredMistakes.length} 题）
          </button>
        )}
      </div>

      {/* 当前筛选下没有错题：引导切回全部 */}
      {filteredMistakes.length === 0 ? (
        <section className="card mistakes-empty" aria-label="该模块暂无错题">
          <span className="mistakes-empty__icon" aria-hidden="true">
            <EmptyIcon />
          </span>
          <h2>该模块暂无错题</h2>
          <p className="muted">其他模块还有 {totalMistakes} 道错题等待复习。</p>
          <div className="mistakes-empty__actions">
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={() => setFilter('all')}
            >
              查看全部错题
            </button>
          </div>
        </section>
      ) : (
        <ul className="mistakes-list" aria-label="错题列表">
          {filteredMistakes.map((item) => (
            <li key={item.questionKey}>
              <MistakeCard item={item} displayMode={displayMode} onRemove={removeMistake} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
