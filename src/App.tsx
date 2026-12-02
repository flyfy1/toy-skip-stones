// Skipping Stones / 打水漂 (skip.integ.life): a lake at dusk and a pile of flat stones, each labelled with
// something you paid for and never used. Flick one up; the speed sets how many times it skips.
import { useEffect, useRef, useState } from 'react'
import { MoreMenu, pillClass } from './components/MoreMenu'
import { Hint } from './components/Hint'
import { applyMeta, t } from './i18n'
import { startGame } from './game'

const Q = new URLSearchParams(location.search)
const SHOT = Q.get('shot')

export default function App() {
  const host = useRef<HTMLDivElement>(null)
  const [best] = useState(0)
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    applyMeta('skip')
    const g = startGame(host.current!, {
      onReady: () => {
        document.body.dataset.ready = '1'
      },
      onFirst: () => setTouched(true),
    })
    return () => g.dispose()
  }, [])

  const bare = !!SHOT && (Q.has('bare') || SHOT === 'end')
  return (
    <>
      <div ref={host} />
      {!bare && (
        <div className="pointer-events-none fixed inset-x-0 top-3 z-10 flex justify-center select-none">
          <span className={`${pillClass('skip')} tabular-nums`}>{best ? t('skip_best', { n: best }) : t('skip_best0')}</span>
        </div>
      )}
      {!SHOT && <Hint text={t('hint_skip')} hidden={touched} toy="skip" />}
      {!bare && <MoreMenu current="skip" />}
    </>
  )
}
