import React from 'react';
import { LogOut, ShieldAlert } from 'lucide-react';

interface BannedViewProps {
  userName: string;
  userEmail: string;
  reason: string;
  onLogout: () => void;
}

export const BannedView: React.FC<BannedViewProps> = ({
  userName,
  userEmail,
  reason,
  onLogout,
}) => {
  return (
    <div className="min-h-screen bg-[#0d0d0d] text-[#eeeeee] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rounded-2xl border border-[#c94a4a]/60 bg-[#151515] p-6 sm:p-8 shadow-[0_24px_64px_rgba(0,0,0,0.7)] space-y-5 text-center">
        <div className="w-14 h-14 rounded-2xl border border-[#c94a4a]/50 bg-[#c94a4a]/15 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-7 h-7 text-[#ff6b6b]" />
        </div>

        <div className="space-y-2">
          <p className="text-[11px] uppercase tracking-[0.18em] text-[#ff6b6b] font-bold">
            Bancada Olfativa
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#f5d97a]">
            Acesso Suspenso
          </h1>
          <p className="text-xs sm:text-sm text-[#aaaaaa] leading-relaxed">
            Sua conta (<span className="text-[#eeeeee] font-semibold">{userEmail || userName}</span>) foi banida por um administrador e o acesso ao sistema está bloqueado no momento.
          </p>
        </div>

        {reason.trim() && (
          <div className="rounded-xl border border-[#c94a4a]/40 bg-[#111111] p-3.5 text-left space-y-1">
            <span className="text-[10px] uppercase tracking-wider text-[#ff6b6b] font-bold block">
              Motivo informado
            </span>
            <p className="text-xs text-[#dddddd] leading-relaxed break-words">
              {reason}
            </p>
          </div>
        )}

        <div className="pt-2">
          <button
            type="button"
            onClick={onLogout}
            className="w-full px-5 py-3 rounded-xl bg-[#c94a4a] text-white text-xs sm:text-sm font-bold hover:brightness-110 transition-all duration-150 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sair da conta
          </button>
        </div>
      </div>
    </div>
  );
};
