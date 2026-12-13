import { useState } from 'preact/hooks';
import { appUrl, supabase } from '../supabase';
import { continueWithoutAccount, finishRecovery } from '../session';
import { Field } from '../components';

type Mode = 'signin' | 'signup' | 'forgot';

/** Mesajele Supabase, pe românește. */
export function authError(err: unknown): string {
  const e = err as { code?: string; message?: string; name?: string; status?: number };
  const code = e?.code ?? '';
  const msg = e?.message ?? '';
  if (e?.name === 'AuthRetryableFetchError' || /fetch|network|load failed/i.test(msg)) return 'Nu e conexiune la internet. Încearcă din nou.';
  if (code === 'invalid_credentials' || /invalid login/i.test(msg)) return 'Email sau parolă greșită.';
  if (code === 'user_already_exists' || code === 'email_exists' || /already registered/i.test(msg)) return 'Există deja un cont cu acest email. Intră în cont.';
  if (code === 'weak_password' || /password should/i.test(msg)) return 'Parola e prea scurtă. Folosește cel puțin 8 caractere.';
  if (code === 'same_password') return 'Parola nouă trebuie să fie diferită de cea veche.';
  if (code === 'email_not_confirmed') return 'Confirmă întâi adresa, din emailul primit, apoi intră în cont.';
  if (code === 'email_address_invalid' || code === 'validation_failed') return 'Adresa de email nu pare validă.';
  if (code === 'email_address_not_authorized') return 'Aplicația nu poate trimite încă emailuri la această adresă.';
  if (code === 'signup_disabled') return 'Crearea de conturi noi e oprită momentan.';
  if (/rate_limit/.test(code) || e?.status === 429) return 'Prea multe încercări. Mai încearcă peste câteva minute.';
  return msg || 'Ceva n-a mers. Încearcă din nou.';
}

// Parolele noi au cel puțin 8 caractere; la intrare acceptăm și parolele mai vechi, mai scurte.
const NEW_PASSWORD_MIN = 8;

function PasswordInput({ value, onInput, autocomplete, minLength }: { value: string; onInput: (v: string) => void; autocomplete: string; minLength?: number }) {
  const [show, setShow] = useState(false);
  const props = { autocapitalize: 'none', spellcheck: false, required: true, minLength } as const;
  return (
    <div class="password">
      {show ? (
        <input type="text" {...props} autocomplete={autocomplete} value={value} onInput={(e) => onInput((e.target as HTMLInputElement).value)} />
      ) : (
        <input type="password" {...props} autocomplete={autocomplete} value={value} onInput={(e) => onInput((e.target as HTMLInputElement).value)} />
      )}
      <button type="button" class="reveal" onClick={() => setShow(!show)} aria-pressed={show}>
        {show ? 'Ascunde' : 'Arată'}
      </button>
    </div>
  );
}

function Brand() {
  return (
    <div class="auth-brand">
      <img src={`${import.meta.env.BASE_URL}icons/favicon.svg`} alt="" width="56" height="56" />
      <h1>Jurnal de cafea</h1>
    </div>
  );
}

export function Auth({ notice }: { notice: string }) {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState(notice);

  const switchTo = (m: Mode) => {
    setMode(m);
    setError('');
    setInfo('');
  };

  const submit = async (e: Event) => {
    e.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setError('');
    setInfo('');
    const addr = email.trim();
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email: addr, password });
        if (error) throw error;
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email: addr, password, options: { emailRedirectTo: appUrl() } });
        if (error) throw error;
        if (!data.session) {
          setMode('signin');
          setInfo('Ți-am trimis un email de confirmare. Deschide linkul din el, apoi intră în cont.');
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(addr, { redirectTo: appUrl() });
        if (error) throw error;
        setInfo('Dacă există un cont cu această adresă, ai primit un email cu un link pentru parola nouă.');
      }
    } catch (err) {
      setError(authError(err));
    } finally {
      setBusy(false);
    }
  };

  const label = mode === 'signin' ? 'Intră în cont' : mode === 'signup' ? 'Creează contul' : 'Trimite linkul';

  return (
    <main class="auth">
      <Brand />
      <p class="auth-lede">
        {mode === 'forgot'
          ? 'Scrie adresa contului și primești un link pentru o parolă nouă.'
          : 'Fiecare cont are jurnalul lui: cafelele, râșnițele și preparatele tale nu apar la alți utilizatori. Le găsești pe orice telefon intri.'}
      </p>

      {mode !== 'forgot' && (
        <div class="segmented" role="tablist" aria-label="Cont">
          <button type="button" role="tab" aria-selected={mode === 'signin'} class={mode === 'signin' ? 'active' : ''} onClick={() => switchTo('signin')}>
            Intră în cont
          </button>
          <button type="button" role="tab" aria-selected={mode === 'signup'} class={mode === 'signup' ? 'active' : ''} onClick={() => switchTo('signup')}>
            Cont nou
          </button>
        </div>
      )}

      <form class="form auth-form" data-busy onSubmit={submit}>
        <Field label="Email">
          <input
            type="email"
            inputMode="email"
            autocomplete="email"
            autocapitalize="none"
            spellcheck={false}
            required
            value={email}
            onInput={(e) => setEmail((e.target as HTMLInputElement).value)}
          />
        </Field>
        {mode !== 'forgot' && (
          <Field label="Parolă" hint={mode === 'signup' ? `cel puțin ${NEW_PASSWORD_MIN} caractere` : undefined}>
            <PasswordInput value={password} onInput={setPassword} autocomplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={mode === 'signup' ? NEW_PASSWORD_MIN : undefined} />
          </Field>
        )}
        {error && <p class="error" role="alert">{error}</p>}
        {info && <p class="status done" role="status">{info}</p>}
        <button class="btn primary block" type="submit" disabled={busy}>
          {busy ? 'Un moment…' : label}
        </button>
        {mode === 'signin' && (
          <button class="link-btn" type="button" onClick={() => switchTo('forgot')}>Ai uitat parola?</button>
        )}
        {mode === 'forgot' && (
          <button class="link-btn" type="button" onClick={() => switchTo('signin')}>Înapoi la intrarea în cont</button>
        )}
      </form>

      <div class="auth-local">
        <button class="link-btn" type="button" onClick={() => void continueWithoutAccount()}>Folosește fără cont</button>
        <p class="small muted">Jurnalul rămâne doar pe acest telefon. Îl poți muta într-un cont mai târziu.</p>
      </div>
    </main>
  );
}

/** După linkul din emailul de resetare: alege parola nouă. */
export function NewPassword() {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: Event) => {
    e.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setError(authError(error));
    else finishRecovery();
  };

  return (
    <main class="auth">
      <Brand />
      <p class="auth-lede">Alege o parolă nouă pentru cont.</p>
      <form class="form auth-form" data-busy onSubmit={submit}>
        <Field label="Parolă nouă" hint={`cel puțin ${NEW_PASSWORD_MIN} caractere`}>
          <PasswordInput value={password} onInput={setPassword} autocomplete="new-password" minLength={NEW_PASSWORD_MIN} />
        </Field>
        {error && <p class="error" role="alert">{error}</p>}
        <button class="btn primary block" type="submit" disabled={busy}>{busy ? 'Un moment…' : 'Salvează parola'}</button>
        <button class="link-btn" type="button" onClick={finishRecovery}>Mai târziu</button>
      </form>
    </main>
  );
}
