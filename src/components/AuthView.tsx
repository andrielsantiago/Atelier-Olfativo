import React, { useState } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import flaconObsidianImg from '../assets/images/bancada_obsidian_flacon_1796112675134.jpg';

export const AuthView: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);

  const handleGoogleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('A janela de autenticação foi fechada antes da conclusão.');
      } else if (code === 'auth/popup-blocked') {
        setError(
          'O navegador bloqueou o pop-up de login. Permita pop-ups para este site e tente novamente.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setError(
          `Este domínio (${window.location.hostname}) ainda não está autorizado no Firebase Authentication. Adicione "${window.location.hostname}" em Authentication → Settings → Authorized domains no Console do Firebase.`
        );
      } else {
        setError(err?.message || 'Não foi possível autenticar com o Google.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0d0d0d] text-[#eeeeee] flex flex-col lg:flex-row">
      {/* Dark Luxury Imagery Column */}
      <div className="lg:w-1/2 bg-[#141414] border-b lg:border-b-0 lg:border-r border-[#d4af37]/25 relative flex flex-col justify-between p-8 lg:p-14">
        <div>
          <p className="text-xs tracking-[0.18em] uppercase text-[#c9a227] font-semibold">
            Bancada Olfativa
          </p>
          <h1 className="font-serif text-4xl lg:text-5xl font-bold text-[#f5d97a] mt-4 leading-[1.12] max-w-lg">
            Gestão de Perfumaria Artesanal
          </h1>
          <p className="text-sm lg:text-base text-[#bbbbbb] mt-4 max-w-md leading-relaxed">
            Painel de precisão para perfumistas independentes: acompanhe lotes
            em maceração, registre compras de insumos com custo unitário real e
            simule custos por frasco e lote.
          </p>
        </div>

        <div className="my-8 lg:my-10 overflow-hidden rounded-xl border border-[#d4af37]/30 bg-[#0d0d0d] aspect-[4/3] max-h-[380px] w-full">
          {!imgError ? (
            <img
              src={flaconObsidianImg}
              alt="Frasco minimalista de vidro escuro e tampa dourada sobre pedra obsidiana"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1a1a1a] to-[#0d0d0d] p-8 text-center">
              <div>
                <p className="font-serif text-2xl text-[#f5d97a]">Bancada Olfativa</p>
                <p className="text-xs text-[#888888] mt-1">Alta Perfumaria Artesanal</p>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#999999]">
          <span>Maceração e diário de lotes</span>
          <span aria-hidden="true" className="text-[#c9a227]">·</span>
          <span>Insumos e custo de bases</span>
          <span aria-hidden="true" className="text-[#c9a227]">·</span>
          <span>Simulador de custos</span>
        </div>
      </div>

      {/* Authentication Column */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-10 lg:p-16 bg-[#0d0d0d]">
        <div className="w-full max-w-md space-y-6 bg-[#151515] border border-[#c9a227]/45 rounded-xl p-6 sm:p-8">
          <div>
            <p className="text-xs tracking-[0.16em] uppercase text-[#c9a227] font-semibold">
              Acesso Seguro
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#f5d97a] mt-2">
              Acesse sua bancada
            </h2>
            <p className="text-sm text-[#aaaaaa] mt-2 leading-relaxed">
              Entre com sua conta Google para manter suas macerações, compras de
              insumos, custos de bases e simulações sincronizados com privacidade
              individual.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-lg border border-[#c94a4a] bg-[#c94a4a]/10 text-xs text-[#ff6b6b]">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full py-3.5 px-5 rounded-xl bg-white text-[#222222] text-sm font-bold shadow-[0_6px_18px_rgba(255,255,255,0.08)] hover:bg-[#eeeeee] transition-all duration-150 flex items-center justify-center gap-3 disabled:opacity-60 cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.5 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
              />
            </svg>
            <span>
              {loading ? 'Conectando...' : 'Entrar com Google'}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <div className="p-4 rounded-xl border border-[#2c2c2c] bg-[#111111] flex items-start gap-3">
            <ShieldCheck className="w-4 h-4 text-[#c9a227] shrink-0 mt-0.5" />
            <p className="text-xs text-[#aaaaaa] leading-relaxed">
              Cada conta Google possui um ambiente isolado na nuvem para seus
              lotes, compras e simulações.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
