import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { 
  Download, 
  Smartphone, 
  CheckCircle2, 
  X, 
  Share, 
  PlusSquare, 
  Clock, 
  FileText 
} from 'lucide-react';
import { usePwaInstall } from '../hooks/usePwaInstall';

export function PwaInstallPrompt() {
  const { 
    shouldShowModal, 
    isIos, 
    canPrompt, 
    promptInstall, 
    dismissPrompt 
  } = usePwaInstall();

  const [isOpen, setIsOpen] = useState(true);
  const [installing, setInstalling] = useState(false);

  if (!shouldShowModal || !isOpen) return null;

  const handleInstallClick = async () => {
    setInstalling(true);
    const success = await promptInstall();
    setInstalling(false);
    if (success) {
      setIsOpen(false);
    }
  };

  const handleClose = () => {
    setIsOpen(false);
    dismissPrompt(5); // Lembrar em 5 dias
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-md bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-100 overflow-hidden animate-fade-up">
        {/* Banner Topo */}
        <div className="bg-gradient-to-r from-primary-600 via-primary-700 to-indigo-800 p-5 text-white relative">
          <button
            onClick={handleClose}
            className="absolute top-4 right-4 text-white/80 hover:text-white bg-black/10 hover:bg-black/20 rounded-full p-1.5 transition-colors cursor-pointer"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
          
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-white text-primary-600 flex items-center justify-center shadow-md font-extrabold text-xl font-display">
              cR
            </div>
            <div>
              <h3 className="font-extrabold text-base font-display">App do Colaborador</h3>
              <p className="text-xs text-primary-100">CoupleRH Mobile Experience</p>
            </div>
          </div>
        </div>

        {/* Corpo do Modal */}
        <div className="p-5 sm:p-6 space-y-4">
          <div>
            <h4 className="text-base font-bold text-slate-900 leading-snug">
              Instale o aplicativo no seu celular
            </h4>
            <p className="text-xs text-slate-500 mt-1">
              Acesse suas rotas de trabalho direto da tela inicial, com maior velocidade e economia de dados.
            </p>
          </div>

          {/* Vantagens */}
          <div className="space-y-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-100 text-xs">
            <div className="flex items-center gap-2.5 text-slate-700 font-medium">
              <Clock size={16} className="text-primary-600 shrink-0" />
              <span>Registro de ponto rápido e geolocalizado</span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-700 font-medium">
              <FileText size={16} className="text-emerald-600 shrink-0" />
              <span>Acesso imediato a holerites e comprovantes</span>
            </div>
            <div className="flex items-center gap-2.5 text-slate-700 font-medium">
              <Smartphone size={16} className="text-indigo-600 shrink-0" />
              <span>Funciona sem precisar digitar senha a todo momento</span>
            </div>
          </div>

          {/* Instruções para iOS */}
          {isIos ? (
            <div className="bg-amber-50/70 border border-amber-200/60 rounded-xl p-3.5 text-xs text-amber-900 space-y-2">
              <p className="font-bold flex items-center gap-1.5 text-amber-800">
                <Share size={15} /> Como instalar no iPhone (Safari):
              </p>
              <ol className="list-decimal pl-4 space-y-1 text-amber-800/90 text-[11px] leading-relaxed">
                <li>Toque no botão <strong>Compartilhar</strong> na barra inferior do Safari.</li>
                <li>Role para baixo e toque em <strong>"Adicionar à Tela de Início"</strong> <PlusSquare size={13} className="inline mx-0.5" />.</li>
                <li>Confirme clicando em <strong>Adicionar</strong> no canto superior direito.</li>
              </ol>
            </div>
          ) : null}

          {/* Ações */}
          <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
            {canPrompt && (
              <button
                onClick={handleInstallClick}
                disabled={installing}
                className="flex-1 flex items-center justify-center gap-2 py-3 px-4 bg-primary-600 hover:bg-primary-700 text-white font-bold text-sm rounded-xl shadow-md shadow-primary-600/20 transition-all cursor-pointer disabled:opacity-50"
              >
                <Download size={16} />
                {installing ? 'Instalando...' : 'Instalar Agora'}
              </button>
            )}

            <button
              onClick={handleClose}
              className={`py-3 px-4 text-xs font-semibold rounded-xl transition-colors cursor-pointer text-center ${
                canPrompt 
                  ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-700' 
                  : 'w-full bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              {canPrompt ? 'Lembrar mais tarde' : 'Entendido'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
