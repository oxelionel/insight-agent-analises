import { useState, type FormEvent } from 'react';
import { LuBuilding2, LuLogIn, LuRadar, LuUserPlus } from 'react-icons/lu';
import { useApp } from '../store/AppContext';
import { DEMO_CREDENTIALS } from '../services/api';
import { Button } from '../components/ui/primitives';
import { Field, Input } from '../components/ui/fields';

/**
 * Tela de entrada quando o servidor está no ar: login, cadastro de
 * empresa, conta de demonstração e a opção de seguir só na
 * demonstração pública (dados fictícios, neste navegador).
 */
export default function AuthPage() {
  const { login, register, enterPublicDemo } = useApp();
  const [tab, setTab] = useState<'login' | 'cadastro'>('login');
  const [companyName, setCompanyName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (tab === 'login') await login(email.trim(), password);
      else await register(companyName.trim(), name.trim(), email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não consegui entrar. Tente de novo.');
    } finally {
      setBusy(false);
    }
  };

  const useDemo = async () => {
    setError('');
    setBusy(true);
    try {
      await login(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conta de demonstração indisponível agora.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl md:p-8">
        <div className="mb-1 flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white">
            <LuRadar className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Insight Agent</h1>
            <p className="text-xs text-slate-500">Do feedback à estratégia. Da crítica à oportunidade.</p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Entrar ou cadastrar">
          <button
            type="button" role="tab" aria-selected={tab === 'login'}
            onClick={() => setTab('login')}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${tab === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
          >
            Entrar
          </button>
          <button
            type="button" role="tab" aria-selected={tab === 'cadastro'}
            onClick={() => setTab('cadastro')}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${tab === 'cadastro' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
          >
            Cadastrar empresa
          </button>
        </div>

        <form onSubmit={submit} className="mt-5 space-y-4">
          {tab === 'cadastro' && (
            <>
              <Field label="Nome da empresa">
                <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} required autoComplete="organization" placeholder="Ex.: Minha Empresa LTDA" />
              </Field>
              <Field label="Seu nome">
                <Input value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" placeholder="Quem vai usar o sistema" />
              </Field>
            </>
          )}
          <Field label="E-mail">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" placeholder="voce@empresa.com.br" />
          </Field>
          <Field label="Senha" hint={tab === 'cadastro' ? 'Pelo menos 8 caracteres.' : undefined}>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete={tab === 'login' ? 'current-password' : 'new-password'} placeholder="Sua senha" />
          </Field>
          {error && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>
          )}
          <Button type="submit" className="w-full justify-center" icon={tab === 'login' ? LuLogIn : LuUserPlus} disabled={busy}>
            {busy ? 'Aguarde…' : tab === 'login' ? 'Entrar' : 'Criar conta da empresa'}
          </Button>
        </form>

        <div className="mt-6 space-y-2.5 border-t border-slate-100 pt-5">
          <Button variant="secondary" className="w-full justify-center" icon={LuBuilding2} onClick={useDemo} disabled={busy}>
            Testar com a conta de demonstração
          </Button>
          <p className="text-center text-[11px] leading-relaxed text-slate-400">
            Conta demo: {DEMO_CREDENTIALS.email} · senha {DEMO_CREDENTIALS.password} — dados fictícios, separados das empresas reais.
          </p>
          <button type="button" onClick={enterPublicDemo} className="w-full text-center text-sm font-medium text-blue-700 hover:underline">
            Continuar na demonstração pública (sem login)
          </button>
          <p className="text-center text-[11px] text-slate-400">
            Na demonstração pública os dados são fictícios e ficam só neste navegador.
          </p>
        </div>
      </div>
    </div>
  );
}
