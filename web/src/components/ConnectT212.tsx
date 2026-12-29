import { type FormEvent, useState } from 'react'
import { type ApiError, removeT212Key, saveT212Key } from '../api'
import { IS_STATIC } from '../demo'
import { asApiError } from '../useApi'
import { PANEL, PANEL_TITLE } from './Block'

const STEPS = [
  'Open Trading 212 on the web (the iPhone app can hide the secret) and go to Settings, then API (Beta).',
  'Press Generate API key and give it a name, like Clearsift.',
  'Turn on only the read permissions: Account data, Portfolio, History and Metadata. Leave anything that places orders or changes pies off.',
  'Copy the key and the secret. Trading 212 only shows the secret once.',
]

/** The steps to make a read-only key, and on your own computer a form to paste it into. */
export function ConnectT212({
  onConnected,
  problem,
}: {
  onConnected: () => void
  // why a key is needed again, e.g. Trading 212 stopped accepting the saved one
  problem?: string
}) {
  const [env, setEnv] = useState<'live' | 'demo'>('live')
  const [key, setKey] = useState('')
  const [secret, setSecret] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await saveT212Key({ key: key.trim(), secret: secret.trim(), env })
      // never keep them in the page once they're saved
      setKey('')
      setSecret('')
      onConnected()
    } catch (failure) {
      setError(asApiError(failure))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
      <section className={`${PANEL} p-5 sm:p-6`} aria-labelledby="make-key">
        <h2 id="make-key" className={PANEL_TITLE}>
          Make a read-only key
        </h2>
        <ol className="mt-4 space-y-4">
          {STEPS.map((step, index) => (
            <li key={step} className="flex gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-track text-sm font-extrabold text-ink">
                {index + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <p className="mt-5 text-sm text-muted">
          Works with Invest and Stocks ISA accounts. Even if a key could place orders, Clearsift has
          no code that does, it only ever reads.
        </p>
        <a
          href="https://helpcentre.trading212.com/hc/en-us/articles/14584770928157-Trading-212-API-key"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-block font-bold text-lapis underline underline-offset-4"
        >
          Trading 212's own guide
        </a>
      </section>

      {IS_STATIC ? (
        <section className={`${PANEL} p-5 sm:p-6`} aria-labelledby="paste-key">
          <h2 id="paste-key" className={PANEL_TITLE}>
            Then paste it into Clearsift on your computer
          </h2>
          <p className="mt-2">
            This website never asks for a key, so your account stays private. Run Clearsift on your
            own computer, open the Portfolio page there and paste the key and secret in. They're
            checked with Trading 212, then kept in a file on your computer only.
          </p>
        </section>
      ) : (
        <form
          onSubmit={submit}
          className={`${PANEL} p-5 sm:p-6`}
          aria-labelledby="paste-key"
          autoComplete="off"
        >
          <h2 id="paste-key" className={PANEL_TITLE}>
            Paste it here
          </h2>
          {problem && <p className="mt-2 font-medium text-fail">{problem}</p>}
          <fieldset className="mt-4">
            <legend className="text-sm font-bold text-muted">Which account</legend>
            <div className="mt-2 inline-flex rounded-full bg-track p-1">
              {(
                [
                  ['live', 'Real money'],
                  ['demo', 'Practice'],
                ] as const
              ).map(([value, label]) => (
                <label
                  key={value}
                  className={`flex h-10 cursor-pointer items-center rounded-full px-4 font-bold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-lapis ${
                    env === value ? 'bg-surface text-ink' : 'text-muted'
                  }`}
                >
                  <input
                    type="radio"
                    name="env"
                    value={value}
                    checked={env === value}
                    onChange={() => setEnv(value)}
                    className="sr-only"
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="mt-5 block">
            <span className="text-sm font-bold text-muted">API key</span>
            <input
              type="password"
              value={key}
              onChange={(event) => setKey(event.target.value)}
              required
              spellCheck={false}
              autoComplete="off"
              className="mt-1 h-12 w-full rounded-xl border border-line bg-paper px-4 text-ink focus:outline-2 focus:outline-lapis"
            />
          </label>
          <label className="mt-4 block">
            <span className="text-sm font-bold text-muted">API secret</span>
            <input
              type="password"
              value={secret}
              onChange={(event) => setSecret(event.target.value)}
              required
              spellCheck={false}
              autoComplete="off"
              className="mt-1 h-12 w-full rounded-xl border border-line bg-paper px-4 text-ink focus:outline-2 focus:outline-lapis"
            />
          </label>
          {error !== null && (
            <p role="alert" className="mt-4 rounded-xl bg-failbg px-4 py-3 text-fail">
              {error.message}
            </p>
          )}
          <button
            type="submit"
            disabled={saving || key.trim() === '' || secret.trim() === ''}
            className="mt-5 min-h-12 w-full rounded-full bg-action px-6 font-bold text-white hover:brightness-110 disabled:opacity-60"
          >
            {saving ? 'Checking with Trading 212' : 'Check and connect'}
          </button>
          <p className="mt-3 text-sm text-muted">
            Clearsift checks the key with Trading 212, then saves it in the .env file in its own
            folder on this computer. It never goes anywhere else.
          </p>
        </form>
      )}
    </div>
  )
}

/** Forget the saved key, after asking. */
export function DisconnectButton({ onDone }: { onDone: () => void }) {
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="min-h-11 font-bold text-muted underline underline-offset-4 hover:text-ink"
      >
        Disconnect
      </button>
    )
  }
  return (
    <span className="flex flex-wrap items-center gap-3 text-sm">
      <span>Remove the key from this computer?</span>
      <button
        type="button"
        onClick={async () => {
          try {
            await removeT212Key()
            onDone()
          } catch (failure) {
            setError(asApiError(failure).message)
          }
        }}
        className="min-h-11 rounded-full border border-line px-4 font-bold text-fail hover:border-line3"
      >
        Remove it
      </button>
      <button
        type="button"
        onClick={() => setAsking(false)}
        className="min-h-11 font-bold text-muted hover:text-ink"
      >
        Keep it
      </button>
      {error !== null && <span className="text-fail">{error}</span>}
    </span>
  )
}
