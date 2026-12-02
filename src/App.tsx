// Skipping Stones / 打水漂 (skip.integ.life): a lake at dusk and a pile of flat stones, each labelled with
// something you paid for and never used. Flick one up; the speed sets how many times it skips.
import { useEffect, useRef, useState } from 'react'
import { MoreMenu, pillClass } from './components/MoreMenu'
import { Hint } from './components/Hint'
import { Tag } from './components/Tag'
import { applyMeta, t, tx, type Key } from './i18n'
import { act, startAnalytics, track } from './analytics'
import { landing, live, offer, parseWords, sharePeak, stats, syncWordsToUrl, trackLanding } from './share'
import { type EndInfo, type GameApi, type Label, startGame } from './game'
import { PILE, layout } from './view'

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')
const OG = SHOT === 'og'
/** shots that show the interface */
const UI = !SHOT || SHOT === 'calm' || SHOT === 'ui'

const isCJK = (s: string) => /[　-鿿＀-￯]/.test(s)
/** at most 8 Chinese (or Japanese) characters or 18 Latin letters per label */
const clip = (w: string) => (isCJK(w) ? [...w].slice(0, 8).join('') : w.slice(0, 18))
const ownWords = (raw: string | null) => parseWords(raw, 18).map(clip).filter(Boolean)

const num = (k: string) => {
  try {
    return Number(localStorage.getItem(k)) || 0
  } catch {
    return 0
  }
}
const save = (k: string, v: number) => {
  try {
    localStorage.setItem(k, String(v))
  } catch {
    /* storage blocked: the counts live for this visit only */
  }
}

/** A challenge link (?j=<label id, 2 digits><skips, 2 digits>): read here so the main bundle need not load cards.ts. */
function rivalOf(): { label: number; n: number } | null {
  if (!landing.recipient) return null
  const m = /^(\d{2})(\d{2})$/.exec(Q.get('j') || '')
  return m ? { label: Number(m[1]), n: Number(m[2]) } : null
}

/** the label toast for a finished throw */
function toastFor(n: number, far: boolean, label: string) {
  const times = n === 1 ? t('skip_once') : n === 2 ? t('skip_twice') : t('skip_times', { n })
  const key: Key = far ? 'skip_tf' : n >= 5 ? 'skip_t5' : n >= 1 ? 'skip_t1' : 'skip_t0'
  return t(key, { label, times, n })
}

type Line = { text: string; id: number; ms: number }

/** the hint sits over the near water, just above the pile (the shared bottom position is on the pile) */
const hintTop = () => {
  const L = layout(innerWidth, innerHeight, 1)
  return Math.round(L.oy + (PILE.y - 92) * L.k)
}

export default function App() {
  const host = useRef<HTMLDivElement>(null)
  const api = useRef<GameApi | null>(null)
  const urlTimer = useRef<number | undefined>(undefined)
  const gaTimer = useRef<number | undefined>(undefined)
  const [initial] = useState(() => ownWords(Q.get('w')))
  const [rival] = useState(rivalOf)
  const [text, setText] = useState(() => initial.join(', '))
  const [best, setBest] = useState(() => num('skip.best'))
  const [touched, setTouched] = useState(false)
  const [line, setLine] = useState<Line | null>(null)
  const [card, setCard] = useState('')
  const builtIn = useRef(tx('skip_labels').split('|'))

  // the rival's label: one of the built-in twelve, or their own (it rides as ?w=)
  const rivalLabel: Label | null = rival ? (rival.label >= 1 && rival.label <= 12 ? { text: builtIn.current[rival.label - 1], id: rival.label } : rival.label === 0 && initial[0] ? { text: initial[0], id: 0 } : null) : null

  useEffect(() => {
    applyMeta('skip')
    if (!SHOT) {
      startAnalytics('skip')
      trackLanding({ words: initial.length })
    }
    stats.words = initial
    let throws = 0
    let farThrows = 0
    let visitBest = 0
    let bestLabel: Label = { text: builtIn.current[0], id: 1 }
    let peakDue: EndInfo['th'] | null = null
    // lines: the label toast first; the once-a-visit lines wait their turn
    const queue: Line[] = []
    let busyUntil = 0
    let timer = 0
    const show = (text: string, ms = 3400) => {
      queue.push({ text, id: performance.now() + Math.random(), ms })
      pump()
    }
    const pump = () => {
      const now = performance.now()
      if (now < busyUntil || !queue.length) return
      const l = queue.shift()!
      busyUntil = now + l.ms
      setLine(l)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        setLine(null)
        busyUntil = 0
        pump()
      }, l.ms)
    }
    const once = new Set<string>()
    const oneLine = (key: Key) => {
      if (once.has(key)) return
      once.add(key)
      show(t(key), 3000)
    }
    const data = () => ({ n: visitBest, s: bestLabel.id, t: throws, f: farThrows })

    const g = startGame(
      host.current!,
      {
        onReady: () => {
          if (SHOT === 'card') {
            stats.last = builtIn.current[0]
            void import('./card').then(async (m) => {
              const cd = await m.makeCard('skip', { snap: g.snapshot(), data: { n: 12, s: 1, t: 7, f: 0 } })
              setCard(cd.url)
              document.body.dataset.ready = '1'
            })
            return
          }
          document.body.dataset.ready = '1'
        },
        onFirst() {
          setTouched(true)
          if (!SHOT) track('play_start')
        },
        onRelease() {
          throws++
          save('skip.n', num('skip.n') + 1)
          act('fling')
        },
        onEnd(e) {
          const { th, label } = e
          const n = th.skips
          window.clearTimeout(timer)
          busyUntil = 0
          show(toastFor(n, th.far, label.text))
          if (SHOT) return
          track('throw_done', { n, v: Math.round(th.v0 * 10), label: label.id, far: th.far ? 1 : 0 })
          if (n >= 8) act('rings')
          if (th.far) {
            farThrows++
            act('far')
            oneLine('skip_far')
          }
          if (n > num('skip.best')) {
            save('skip.best', n)
            setBest(n)
          }
          if (n > visitBest) {
            visitBest = n
            bestLabel = label
            stats.last = label.text
            if (n >= 5) {
              track('best', { n })
              peakDue = th
            }
          }
          // a lob: bubbles keep rising where it sank; the fish under them links to charge
          if (th.kind === 'lob') offer('skip', 'plop', e.at, 2600)
        },
        onSettled(e) {
          if (peakDue !== e.th) return
          peakDue = null
          sharePeak('skip', { snap: g.snapshot(), data: data() })
        },
        onMoon() {
          oneLine('skip_moon')
          if (!SHOT) track('moon')
        },
        onDuck(n) {
          oneLine('skip_duck')
          if (!SHOT) track('duck', { n })
        },
        onPileTap(at) {
          offer('skip', 'pile', at)
        },
      },
      builtIn.current,
    )
    api.current = g
    g.setLabels(initial, rivalLabel)
    live.data = data
    live.snap = () => g.snapshot()
    return () => {
      window.clearTimeout(timer)
      g.dispose()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onText = (value: string) => {
    setText(value)
    const words = ownWords(value)
    stats.words = words
    api.current?.setLabels(words)
    window.clearTimeout(urlTimer.current)
    urlTimer.current = window.setTimeout(() => syncWordsToUrl(words), 300)
    window.clearTimeout(gaTimer.current)
    if (words.length) gaTimer.current = window.setTimeout(() => track('labels_set', { count: words.length }), 2000)
  }

  return (
    <>
      <div ref={host} />
      {UI && (
        <>
          <input
            value={text}
            maxLength={120}
            placeholder={t('skip_input')}
            enterKeyHint="done"
            aria-label={t('skip_input')}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => onText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            className="fixed left-1/2 top-3 z-20 w-80 max-w-[86vw] -translate-x-1/2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-center text-base text-white placeholder-white/50 placeholder:text-sm outline-none backdrop-blur-md focus:border-white/40 focus:bg-white/20"
          />
          <div className="pointer-events-none fixed inset-x-0 top-[54px] z-10 flex justify-center select-none">
            <span className={`${pillClass('skip')} min-h-[34px] tabular-nums`}>{best ? t('skip_best', { n: best }) : t('skip_best0')}</span>
          </div>
        </>
      )}
      {line && (
        <div key={line.id} style={{ animationDuration: `${line.ms}ms` }} className="skip-line pointer-events-none fixed inset-x-0 top-[100px] z-10 flex justify-center px-6 select-none">
          <span className="max-w-[340px] text-balance rounded-2xl bg-[#10162C]/78 px-3.5 py-1.5 text-center text-[16px] font-medium leading-snug tracking-wide text-[#FFE2BE] shadow-[0_4px_14px_rgba(0,0,0,.35)] backdrop-blur-sm">
            {line.text}
          </span>
        </div>
      )}
      {!SHOT && rival && rivalLabel && <Tag text={t('skip_rival', { label: rivalLabel.text, n: rival.n })} className="top-[100px]" paper="bg-[#F7F4EC] text-[#1B2233]" />}
      {(!SHOT || Q.has('hint')) && <Hint text={t('hint_skip')} hidden={touched} toy="skip" top={hintTop()} />}
      {OG && (
        <div className="pointer-events-none fixed inset-y-0 left-0 flex w-[44%] flex-col justify-center gap-3 pl-[5%] text-[#FFF3E2]">
          <div className="text-[68px] font-extrabold leading-none tracking-tight">{t('name_skip')}</div>
          <div className="max-w-[17ch] text-[26px] leading-snug text-[#FFF3E2]/80">{t('hint_skip')}</div>
          <div className="mt-2 font-mono text-[18px] text-[#F2A65A]">skip.integ.life</div>
        </div>
      )}
      {card && <img src={card} alt="" className="fixed inset-0 z-30 m-auto max-h-full max-w-full bg-[#141B34] object-contain" />}
      {UI && <MoreMenu current="skip" />}
    </>
  )
}
