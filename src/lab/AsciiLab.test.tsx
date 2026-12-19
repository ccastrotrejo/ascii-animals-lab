import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AsciiLab } from './AsciiLab.tsx'

describe('AsciiLab controls', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
    fetchMock.mockReset().mockImplementation(async () => Response.json({ names: [] }))
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('lets a multi-digit value be typed without clamping the first digit', async () => {
    const user = userEvent.setup()
    render(<AsciiLab />)
    const field = screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Columns value' })
    const slider = screen.getByRole<HTMLInputElement>('slider', { name: 'Columns' })

    await user.clear(field)
    await user.type(field, '1')
    expect(field.value).toBe('1')
    expect(slider.value).toBe('64')

    await user.type(field, '28')
    expect(field.value).toBe('128')
    expect(slider.value).toBe('128')

    await user.clear(field)
    await user.type(field, '200{Enter}')
    expect(field.value).toBe('160')
    expect(slider.value).toBe('160')
    expect(screen.getByText('Adjusted to 160.')).toBeTruthy()

    await user.clear(field)
    await user.tab()
    expect(field.value).toBe('160')
    expect(screen.getByText('Enter a number. Kept 160.')).toBeTruthy()
  })

  it('shows the glyph fallback after leaving the field and clears it when corrected', async () => {
    const user = userEvent.setup()
    render(<AsciiLab />)
    const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Skin glyphs' })

    await user.clear(field)
    await user.type(field, '.')
    expect(field.getAttribute('aria-invalid')).toBeNull()
    await user.tab()
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText(/preview is using the default ramp/)).toBeTruthy()

    await user.type(field, '#')
    expect(field.getAttribute('aria-invalid')).toBeNull()
    expect(screen.queryByText(/preview is using the default ramp/)).toBeNull()
  })

  it('validates the preset name on submit and sends only one save while pending', async () => {
    const user = userEvent.setup()
    let finishSave!: (response: Response) => void
    const saveResponse = new Promise<Response>((resolve) => { finishSave = resolve })
    fetchMock.mockImplementation(async (_url, init) =>
      init?.method === 'POST' ? saveResponse : Response.json({ names: ['calm-koi'] }),
    )
    render(<AsciiLab />)
    const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Preset name' })
    const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')

    await user.clear(field)
    await user.type(field, `${'a'.repeat(49)}{Enter}`)
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('Use 48 characters or fewer.')).toBeTruthy()
    expect(document.activeElement).toBe(field)
    expect(posts()).toHaveLength(0)

    await user.clear(field)
    await user.type(field, 'new-koi{Enter}')
    expect(field.getAttribute('aria-invalid')).toBeNull()
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Saving…' }).disabled).toBe(true)
    await user.keyboard('{Enter}')
    expect(posts()).toHaveLength(1)

    finishSave(Response.json({ paths: ['src/ascii/new-koi.json'] }))
    await screen.findByText('Saved 24 frames.')
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Save' }).disabled).toBe(false)
  })

  it('loads a saved preset and lets the user cancel replacing its files', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    fetchMock.mockImplementation(async (url) =>
      url === '/__ascii-lab/load?name=swift' ? Response.json({ config: { animal: 'bird' } }) : Response.json({ names: ['swift'] }),
    )
    render(<AsciiLab />)

    await screen.findByRole('option', { name: 'swift' })
    await user.selectOptions(screen.getByRole('combobox', { name: 'Saved preset' }), 'swift')
    await user.click(screen.getByRole('button', { name: 'Load' }))
    await screen.findByRole('heading', { name: 'Swallow preview' })
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Preset name' }).value).toBe('swift')

    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(confirm).toHaveBeenCalledWith('Replace the saved files for "swift"?')
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false)
  })

  it('starts paused under reduced motion and pauses playback when scrubbing', async () => {
    const user = userEvent.setup()
    render(<AsciiLab />)
    const slider = screen.getByRole('slider', { name: 'Frame' })
    expect(slider.getAttribute('aria-valuetext')).toBe('1 of 24')

    await user.click(screen.getByRole('button', { name: 'Play' }))
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()

    fireEvent.change(slider, { target: { value: '12' } })
    expect(slider.getAttribute('aria-valuetext')).toBe('12 of 24')
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
  })
})
