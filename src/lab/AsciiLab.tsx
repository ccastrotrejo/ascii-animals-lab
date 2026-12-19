/**
 * Dial-in tool for parametric ASCII animals. Save writes frames + config into
 * src/ascii via the dev-server middleware in scripts/asciiLabPlugin.ts.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ANIMALS, renderFrame, renderFrames, type AnimalControl } from '../ascii/animals.ts'
import {
  DEFAULT_CONFIG,
  FONT_FAMILIES,
  KOI_VARIETIES,
  SPEC_GROUPS,
  SWIM_PATHS,
  THEMES,
  getSpec,
  normalizeConfig,
  sanitizeRamp,
  type AnimalId,
  type AsciiConfig,
  type NumericSpec,
} from '../ascii/config.ts'
import { encodeFrames, styleOf } from '../ascii/format.ts'
import { canvasSize, paintFrame } from '../ascii/paint.ts'
import { isValidName, MAX_PRESET_NAME_LENGTH } from './presetName.ts'

const API = '/__ascii-lab'
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'
const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error))

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, init)
  const body = await res.json()
  if (!res.ok) throw new Error(body.error ?? res.statusText)
  return body as T
}

function NumberControl({ spec, value, onChange }: { spec: NumericSpec; value: number; onChange: (value: number) => void }) {
  const id = `ctl-${spec.key}`
  const [entry, setEntry] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ value: number; text: string } | null>(null)
  const whole = Number.isInteger(spec.step)
  const shownNotice = notice?.value === value ? notice.text : undefined
  const description = `${id}-limits${shownNotice ? ` ${id}-notice` : ''}`

  const commit = (input: HTMLInputElement) => {
    if (entry === null) return
    const number = input.valueAsNumber
    setEntry(null)
    if (!Number.isFinite(number)) {
      input.value = String(value)
      setNotice({ value, text: `Enter a number. Kept ${value}.` })
      return
    }

    const next = Math.min(spec.max, Math.max(spec.min, whole ? Math.round(number) : number))
    if (next !== number) setNotice({ value: next, text: `Adjusted to ${next}.` })
    onChange(next)
  }

  return (
    <div className="lab-control">
      <div className="lab-control-heading">
        <label htmlFor={id}>{spec.label}</label>
        {spec.hint && <span className="lab-hint" id={`${id}-hint`}>{spec.hint}</span>}
      </div>
      <input
        id={id}
        type="range"
        aria-describedby={spec.hint ? `${id}-hint` : undefined}
        min={spec.min}
        max={spec.max}
        step={spec.step}
        value={value}
        onChange={(e) => {
          setEntry(null)
          setNotice(null)
          onChange(e.currentTarget.valueAsNumber)
        }}
      />
      <input
        type="number"
        aria-label={`${spec.label} value`}
        aria-describedby={description}
        min={spec.min}
        max={spec.max}
        step={spec.step}
        inputMode={spec.min < 0 ? undefined : whole ? 'numeric' : 'decimal'}
        value={entry ?? value}
        onChange={(e) => {
          const next = e.currentTarget.valueAsNumber
          setEntry(e.currentTarget.value)
          setNotice(null)
          if (next >= spec.min && next <= spec.max && (!whole || Number.isInteger(next))) onChange(next)
        }}
        onBlur={(e) => commit(e.currentTarget)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing || e.keyCode === 229) return
          e.preventDefault()
          if (!e.repeat) commit(e.currentTarget)
        }}
      />
      <span className="lab-sr-only" id={`${id}-limits`}>
        {spec.min} to {spec.max}{whole ? ', whole numbers' : ''}{spec.hint ? `. ${spec.hint}` : ''}
      </span>
      <div className="lab-warning lab-control-notice" id={`${id}-notice`} role="status">{shownNotice}</div>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="lab-section">
      <legend>{title}</legend>
      {children}
    </fieldset>
  )
}

export function AsciiLab() {
  const [draft, setDraft] = useState<AsciiConfig>(DEFAULT_CONFIG)
  const config = useMemo(() => normalizeConfig(draft), [draft])
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [frame, setFrame] = useState(0)
  const [playing, setPlaying] = useState(() => !window.matchMedia(REDUCED_MOTION).matches)
  const [rampTouched, setRampTouched] = useState(false)
  const [name, setName] = useState('koi')
  const [nameTouched, setNameTouched] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)
  const [saved, setSaved] = useState<string[]>([])
  const [pending, setPending] = useState<'save' | 'load' | null>(null)
  const [status, setStatus] = useState('')
  const [writtenPaths, setWrittenPaths] = useState<string[]>([])
  const [selected, setSelected] = useState('')

  const update = <K extends keyof AsciiConfig>(key: K, value: AsciiConfig[K]) =>
    setDraft((prev) => ({ ...prev, [key]: value }))

  useEffect(() => {
    const query = window.matchMedia(REDUCED_MOTION)
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setPlaying(false)
    }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => setFrame((f) => (f + 1) % config.frameCount), 1000 / config.fps)
    return () => clearInterval(timer)
  }, [playing, config.fps, config.frameCount])

  const refreshSaved = () =>
    request<{ names: string[] }>('/list')
      .then(({ names }) => setSaved(names))
      .catch((error: unknown) => setStatus(`Couldn't list saved configs: ${errorMessage(error)}`))

  useEffect(() => {
    if (import.meta.env.DEV) void refreshSaved()
  }, [])

  const current = frame % config.frameCount
  const style = useMemo(() => styleOf(config), [config])
  const size = canvasSize(style, config.cols, config.rows)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = Math.round(size.width * dpr)
    canvas.height = Math.round(size.height * dpr)
    paintFrame(ctx, renderFrame(config, current), style, dpr)
  }, [config, current, style, size.width, size.height])

  const save = async () => {
    if (pending) return
    if (!isValidName(name)) {
      setNameTouched(true)
      nameRef.current?.focus()
      return
    }
    if (saved.includes(name) && !window.confirm(`Replace the saved files for "${name}"?`)) return

    setPending('save')
    setWrittenPaths([])
    setStatus('Saving…')
    try {
      const frames = renderFrames(config)
      const { paths } = await request<{ paths: string[] }>('/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, data: encodeFrames(name, config, frames), config }),
      })
      setWrittenPaths(paths)
      setStatus(`Saved ${frames.length} frames.`)
      setSelected(name)
      void refreshSaved()
    } catch (error) {
      setStatus(`Save failed: ${errorMessage(error)}`)
    } finally {
      setPending(null)
    }
  }

  const load = async () => {
    if (!selected || pending) return
    setPending('load')
    setStatus(`Loading ${selected}…`)
    try {
      const { config: loaded } = await request<{ config: Partial<AsciiConfig> }>(
        `/load?name=${encodeURIComponent(selected)}`,
      )
      setDraft(normalizeConfig(loaded))
      setName(selected)
      setNameTouched(false)
      setRampTouched(false)
      setFrame(0)
      setWrittenPaths([])
      setStatus(`Loaded ${selected}.`)
    } catch (error) {
      setStatus(`Load failed: ${errorMessage(error)}`)
    } finally {
      setPending(null)
    }
  }

  const numeric = (control: AnimalControl) => {
    const [key, label, hint] = typeof control === 'string' ? [control] : control
    const spec = label ? { ...getSpec(key), label, hint } : getSpec(key)
    return <NumberControl key={key} spec={spec} value={draft[key]} onChange={(value) => update(key, value)} />
  }
  const rampFallback = rampTouched && sanitizeRamp(draft.ramp) !== draft.ramp.replace(/\s/g, '')
  const invalidName = nameTouched && !isValidName(name)
  let nameHint = 'Use a name like midnight-koi.'
  if (invalidName) {
    if (!name) nameHint = 'Enter a preset name.'
    else if (name.length > MAX_PRESET_NAME_LENGTH) nameHint = `Use ${MAX_PRESET_NAME_LENGTH} characters or fewer.`
    else nameHint = 'Use lowercase letters, digits, and single dashes between words.'
  }
  const select = <K extends 'variety' | 'path' | 'theme' | 'fontFamily'>(
    key: K,
    label: string,
    options: readonly string[],
    format: (option: string) => string = (option) => option,
  ) => (
    <div className="lab-control lab-control-wide">
      <label htmlFor={`ctl-${key}`}>{label}</label>
      <select id={`ctl-${key}`} value={config[key]} onChange={(e) => update(key, e.target.value as AsciiConfig[K])}>
        {options.map((option) => (
          <option key={option} value={option}>
            {format(option)}
          </option>
        ))}
      </select>
    </div>
  )

  return (
    <div className="lab">
      <header className="lab-header">
        <h1>ASCII animals lab</h1>
        <p>Tune an animal and preview its loop frame by frame.</p>
      </header>

      <main className="lab-stage">
        <div className="lab-stage-heading">
          <div>
            <h2>{ANIMALS[config.animal].label} preview</h2>
            <p className="lab-readout">{config.cols}×{config.rows} cells <span aria-hidden="true">·</span>{' '}
              {size.width}×{size.height} px <span aria-hidden="true">·</span> {(config.frameCount / config.fps).toFixed(2)}s loop
            </p>
          </div>
          <span className="lab-size-label lab-actual">Actual size</span>
          <span className="lab-size-label lab-fit">Fit to width</span>
        </div>
        <div className="lab-player">
          <div className="lab-viewport" tabIndex={0} role="region" aria-label="Scrollable animal preview">
            <canvas
              ref={canvasRef}
              className="lab-preview"
              aria-hidden="true"
              style={{ width: size.width, aspectRatio: `${size.width} / ${size.height}` }}
            />
          </div>
          <div className="lab-transport">
            <button type="button" onClick={() => setPlaying((p) => !p)}>
              {playing ? 'Pause' : 'Play'}
            </button>
            <input
              type="range"
              aria-label="Frame"
              aria-valuetext={`${current + 1} of ${config.frameCount}`}
              min={1}
              max={config.frameCount}
              value={current + 1}
              onChange={(e) => {
                setPlaying(false)
                setFrame(e.currentTarget.valueAsNumber - 1)
              }}
            />
            <span className="lab-readout lab-frame-count" aria-hidden="true">
              {current + 1} / {config.frameCount}
            </span>
          </div>
        </div>
      </main>

      <aside className="lab-panel" aria-label="Animal controls">
        <fieldset className="lab-tuning" aria-label="Preview settings" disabled={pending === 'load'}>
          <Section title="Animal">
            <div className="lab-control lab-control-wide">
              <label htmlFor="ctl-animal">Animal</label>
              <select
                id="ctl-animal"
                value={config.animal}
                onChange={(e) => {
                  const animal = e.target.value as AnimalId
                  setDraft((prev) => ({ ...prev, ...ANIMALS[animal].defaults, animal }))
                }}
              >
                {Object.entries(ANIMALS).map(([id, model]) => (
                  <option key={id} value={id}>
                    {model.label}
                  </option>
                ))}
              </select>
            </div>
            {config.animal === 'koi' && select('variety', 'Variety', KOI_VARIETIES)}
            {ANIMALS[config.animal].controls.map(numeric)}
          </Section>

          <Section title="Flock">{SPEC_GROUPS.flock.map(({ key }) => numeric(key))}</Section>

          <Section title="Path">
            {select('path', 'Path', SWIM_PATHS)}
            {SPEC_GROUPS.path.map(({ key }) => numeric(key))}
          </Section>

          <Section title="Timing">{SPEC_GROUPS.timing.map(({ key }) => numeric(key))}</Section>

          <Section title="Grid & type">
            {SPEC_GROUPS.layout.map(({ key }) => numeric(key))}
            {select('fontFamily', 'Font', FONT_FAMILIES, (family) => family.split(',')[0].replaceAll('"', ''))}
          </Section>

          <Section title="Look">
            {select('theme', 'Theme', THEMES)}
            {SPEC_GROUPS.look.map(({ key }) => numeric(key))}
            <div className="lab-control lab-control-wide">
              <div className="lab-control-heading">
                <label htmlFor="ctl-ramp">Skin glyphs</label>
                <span className="lab-hint" id="ramp-hint">Bright skin to shadow</span>
              </div>
              <input
                id="ctl-ramp"
                className="lab-ramp"
                type="text"
                value={draft.ramp}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="off"
                aria-invalid={rampFallback || undefined}
                aria-describedby={rampFallback ? 'ramp-hint ramp-warning' : 'ramp-hint'}
                onChange={(e) => update('ramp', e.target.value)}
                onBlur={() => setRampTouched(true)}
              />
              <p className="lab-warning lab-control-notice" id="ramp-warning" role="status">
                {rampFallback && 'Enter at least two distinct glyphs. The preview is using the default ramp.'}
              </p>
            </div>
          </Section>
        </fieldset>

        <Section title="Save & load">
          {!import.meta.env.DEV && (
            <p className="lab-hint">Saving needs the local dev server: clone the repo and run `bun run dev`.</p>
          )}
          {import.meta.env.DEV && (
            <>
              <form
                className="lab-control"
                onSubmit={(e) => {
                  e.preventDefault()
                  void save()
                }}
              >
                <label htmlFor="ctl-name">Preset name</label>
                <input
                  id="ctl-name"
                  ref={nameRef}
                  type="text"
                  value={name}
                  spellCheck={false}
                  autoComplete="off"
                  autoCapitalize="off"
                  aria-required="true"
                  aria-invalid={invalidName || undefined}
                  aria-describedby="name-hint"
                  onBlur={() => setNameTouched(true)}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.repeat || e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault()
                  }}
                />
                <button type="submit" className="lab-primary" disabled={pending !== null}>
                  {pending === 'save' ? 'Saving…' : 'Save'}
                </button>
                <p id="name-hint" className={invalidName ? 'lab-warning' : 'lab-hint'} aria-live="polite">
                  {nameHint}
                </p>
              </form>
              <form
                className="lab-control"
                onSubmit={(e) => {
                  e.preventDefault()
                  void load()
                }}
              >
                <label htmlFor="ctl-load">Saved preset</label>
                <select
                  id="ctl-load"
                  value={selected}
                  disabled={!saved.length || pending === 'load'}
                  onChange={(e) => setSelected(e.target.value)}
                >
                  <option value="">{saved.length ? 'Choose…' : 'Nothing saved yet'}</option>
                  {saved.map((entry) => (
                    <option key={entry} value={entry}>
                      {entry}
                    </option>
                  ))}
                </select>
                <button type="submit" disabled={!selected || pending !== null}>
                  {pending === 'load' ? 'Loading…' : 'Load'}
                </button>
              </form>
            </>
          )}
          <button
            className="lab-reset"
            type="button"
            disabled={draft === DEFAULT_CONFIG || pending === 'load'}
            onClick={() => {
              if (!window.confirm("Reset the preview settings to their defaults? Saved files won't change.")) return
              setDraft(DEFAULT_CONFIG)
              setRampTouched(false)
            }}
          >
            Reset to defaults
          </button>
          <p className="lab-status" role="status">
            {status}
          </p>
          {writtenPaths.length > 0 && (
            <ul className="lab-paths">
              {writtenPaths.map((path) => (
                <li key={path}>
                  <code>{path}</code>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </aside>
    </div>
  )
}
