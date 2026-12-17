// ========================================================================
// BEAUTY STUDIO OS 2.0 — PORTAL PÚBLICO DE AGENDAMENTO ONLINE
// Page: PublicBooking.tsx (/agendar)
// ========================================================================

import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  Sparkles,
  CheckCircle2,
  ShieldCheck,
  Phone,
  User,
  AlertCircle,
  MapPin,
  Loader2
} from 'lucide-react';
import { toast } from 'sonner';
import { publicBookingService, PublicService, PublicSlot, PublicStudioInfo } from '../services/publicBooking.service';

export const PublicBooking: React.FC = () => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [services, setServices] = useState<PublicService[]>([]);
  const [studioInfo, setStudioInfo] = useState<PublicStudioInfo | null>(null);
  const [isLoadingServices, setIsLoadingServices] = useState(true);

  const [selectedService, setSelectedService] = useState<PublicService | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  const [availableSlots, setAvailableSlots] = useState<PublicSlot[]>([]);
  const [isLoadingSlots, setIsLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<PublicSlot | null>(null);

  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientNotes, setClientNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Carregar dados públicos do Studio e Serviços
  useEffect(() => {
    async function loadInitialData() {
      setIsLoadingServices(true);
      try {
        const [servicesData, studioData] = await Promise.all([
          publicBookingService.getPublicServices(),
          publicBookingService.getStudioInfo().catch(() => null)
        ]);
        setServices(servicesData || []);
        if (studioData) setStudioInfo(studioData);
      } catch (err: any) {
        toast.error('Erro ao carregar catálogo de procedimentos.');
      } finally {
        setIsLoadingServices(false);
      }
    }
    loadInitialData();
  }, []);

  // Carregar horários disponíveis ao mudar de data ou serviço
  useEffect(() => {
    if (step === 2 && selectedService && selectedDate) {
      async function loadSlots() {
        setIsLoadingSlots(true);
        try {
          const res = await publicBookingService.getAvailableSlots(selectedDate, selectedService?.id);
          setAvailableSlots(res.slots || []);
        } catch (err: any) {
          toast.error('Não foi possível verificar horários livres para esta data.');
          setAvailableSlots([]);
        } finally {
          setIsLoadingSlots(false);
        }
      }
      loadSlots();
    }
  }, [step, selectedDate, selectedService]);

  const handleSelectService = (srv: PublicService) => {
    setSelectedService(srv);
    setStep(2);
  };

  const handleSelectSlot = (slot: PublicSlot) => {
    setSelectedSlot(slot);
    setStep(3);
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !clientPhone.trim() || !selectedService || !selectedSlot) {
      toast.error('Por favor, preencha todos os campos obrigatórios.');
      return;
    }

    setIsSubmitting(true);
    try {
      await publicBookingService.bookAppointment({
        client_name: clientName.trim(),
        client_phone: clientPhone.trim(),
        service_id: selectedService.id,
        start_time: selectedSlot.start_time,
        notes: clientNotes.trim() || undefined,
      });
      toast.success('Agendamento solicitado com sucesso!');
      setStep(4);
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Falha ao confirmar agendamento. Tente outro horário.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const formattedWhatsapp = studioInfo?.whatsapp || studioInfo?.phone || '';

  return (
    <div className="min-h-screen bg-studio-bg dark:bg-studio-darkBg text-studio-text dark:text-champagne-100 flex flex-col justify-between">
      {/* Header do Studio */}
      <header className="border-b border-champagne-300 dark:border-studio-darkBorder bg-white/70 dark:bg-studio-darkCard/70 backdrop-blur sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-gold-400 via-gold-500 to-gold-700 flex items-center justify-center shadow-lux shrink-0 p-1.5">
              <img src="/monograma_cr.svg" alt="CR Logo" className="w-full h-full object-contain filter brightness-0 invert" />
            </div>
            <div>
              <div className="font-serif font-bold text-sm tracking-tight uppercase">
                {studioInfo?.name || 'Camila Rodrigues'}
              </div>
              <div className="text-[10px] tracking-widest text-gold-600 dark:text-gold-400 font-semibold uppercase">
                Beauty Studio • Agendamento
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-studio-muted dark:text-champagne-400">
            <MapPin className="w-3.5 h-3.5 text-gold-500" />
            <span>{studioInfo?.address || 'São Paulo, SP'}</span>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-2xl mx-auto px-4 py-8 w-full flex-1 space-y-6">
        
        {/* Progress Bar */}
        <div className="flex items-center justify-between px-2">
          {[
            { num: 1, label: 'Serviço' },
            { num: 2, label: 'Data & Hora' },
            { num: 3, label: 'Seus Dados' },
            { num: 4, label: 'Confirmado' }
          ].map(s => (
            <div key={s.num} className="flex items-center gap-2">
              <div
                className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center transition-all ${
                  step >= s.num
                    ? 'bg-gradient-to-r from-gold-500 to-gold-600 text-white shadow-lux'
                    : 'bg-champagne-200 dark:bg-studio-darkBorder text-studio-muted'
                }`}
              >
                {s.num}
              </div>
              <span className={`text-xs font-semibold hidden sm:inline ${
                step >= s.num ? 'text-gold-600 dark:text-gold-400' : 'text-studio-muted'
              }`}>
                {s.label}
              </span>
            </div>
          ))}
        </div>

        {/* Step 1: Escolha de Serviço */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="text-center space-y-1">
              <h1 className="text-xl font-serif font-bold text-studio-text dark:text-champagne-100">
                Escolha seu Procedimento
              </h1>
              <p className="text-xs text-studio-muted dark:text-champagne-400">
                Selecione o procedimento de Lash Design ideal para realçar seu olhar.
              </p>
            </div>

            {isLoadingServices ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3 text-studio-muted text-xs">
                <Loader2 className="w-6 h-6 animate-spin text-gold-500" />
                <span>Carregando procedimentos disponíveis...</span>
              </div>
            ) : services.length === 0 ? (
              <div className="card p-8 text-center text-xs text-studio-muted">
                Nenhum procedimento disponível para agendamento online no momento.
              </div>
            ) : (
              <div className="space-y-3 pt-2">
                {services.map(srv => (
                  <div
                    key={srv.id}
                    onClick={() => handleSelectService(srv)}
                    className="card p-4 hover:border-gold-500 cursor-pointer transition-all hover:shadow-lux flex items-center justify-between gap-4 group"
                  >
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-gold-500" />
                        <h3 className="font-serif font-bold text-sm text-studio-text dark:text-champagne-100 group-hover:text-gold-600 transition-colors">
                          {srv.name}
                        </h3>
                      </div>
                      {srv.description && (
                        <p className="text-xs text-studio-muted dark:text-champagne-400 leading-snug">
                          {srv.description}
                        </p>
                      )}
                      <div className="flex items-center gap-3 text-[11px] text-studio-muted pt-1">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-gold-500" />
                          {srv.duration_minutes} minutos
                        </span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-base font-bold text-gold-600 dark:text-gold-400">
                        R$ {(srv.price_cents / 100).toFixed(2).replace('.', ',')}
                      </div>
                      <span className="text-[10px] text-studio-muted block">Agendar →</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Step 2: Escolha de Data e Horário */}
        {step === 2 && selectedService && (
          <div className="space-y-5">
            <button
              onClick={() => setStep(1)}
              className="text-xs text-gold-600 dark:text-gold-400 font-semibold hover:underline flex items-center gap-1"
            >
              ← Voltar e alterar serviço ({selectedService.name})
            </button>

            <div className="text-center space-y-1">
              <h1 className="text-xl font-serif font-bold text-studio-text dark:text-champagne-100">
                Escolha a Data e Horário
              </h1>
              <p className="text-xs text-studio-muted dark:text-champagne-400">
                Horários livres sincronizados em tempo real com a agenda do Studio.
              </p>
            </div>

            {/* Input Data */}
            <div className="card p-4 space-y-3">
              <label className="text-xs font-bold text-studio-text dark:text-champagne-200 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-gold-500" />
                Data Desejada:
              </label>
              <input
                type="date"
                value={selectedDate}
                min={new Date().toISOString().split('T')[0]}
                onChange={e => setSelectedDate(e.target.value)}
                className="input-field text-sm"
              />
            </div>

            {/* Grid de Horários Livres */}
            <div className="card p-5 space-y-3">
              <h3 className="text-xs font-bold text-studio-text dark:text-champagne-200 flex items-center gap-2">
                <Clock className="w-4 h-4 text-gold-500" />
                Horários Disponíveis no Dia:
              </h3>
              
              {isLoadingSlots ? (
                <div className="py-8 flex flex-col items-center justify-center gap-2 text-studio-muted text-xs">
                  <Loader2 className="w-5 h-5 animate-spin text-gold-500" />
                  <span>Buscando horários disponíveis...</span>
                </div>
              ) : availableSlots.length === 0 ? (
                <div className="py-6 text-center text-xs text-studio-muted">
                  Nenhum horário disponível para esta data. Por favor, escolha outro dia.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {availableSlots.map((slot) => (
                    <button
                      key={slot.start_time}
                      type="button"
                      onClick={() => handleSelectSlot(slot)}
                      className="p-3 rounded-xl border border-champagne-300 dark:border-studio-darkBorder hover:border-gold-500 hover:bg-gold-50 dark:hover:bg-gold-950/30 text-xs font-bold text-studio-text dark:text-champagne-200 transition-all text-center"
                    >
                      {slot.time_label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Step 3: Dados da Cliente */}
        {step === 3 && selectedService && selectedSlot && (
          <div className="space-y-5">
            <button
              onClick={() => setStep(2)}
              className="text-xs text-gold-600 dark:text-gold-400 font-semibold hover:underline flex items-center gap-1"
            >
              ← Voltar e alterar horário ({selectedDate} às {selectedSlot.time_label})
            </button>

            <div className="text-center space-y-1">
              <h1 className="text-xl font-serif font-bold text-studio-text dark:text-champagne-100">
                Seus Dados para Confirmação
              </h1>
              <p className="text-xs text-studio-muted dark:text-champagne-400">
                Enviaremos a confirmação e lembretes diretamente pelo WhatsApp.
              </p>
            </div>

            <form onSubmit={handleSubmitBooking} className="card p-6 space-y-4">
              <div>
                <label className="text-xs font-semibold text-studio-text dark:text-champagne-200 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-gold-500" />
                  Nome Completo *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Gabriela Ribeiro"
                  value={clientName}
                  onChange={e => setClientName(e.target.value)}
                  className="input-field mt-1 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-studio-text dark:text-champagne-200 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-gold-500" />
                  WhatsApp com DDD *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="(11) 99999-9999"
                  value={clientPhone}
                  onChange={e => setClientPhone(e.target.value)}
                  className="input-field mt-1 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-studio-text dark:text-champagne-200">
                  Observações ou Alergias (Opcional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Já fez extensão antes? Possui sensibilidade ocular?"
                  value={clientNotes}
                  onChange={e => setClientNotes(e.target.value)}
                  className="input-field mt-1 text-xs resize-none"
                />
              </div>

              {/* Resumo do Agendamento */}
              <div className="p-3.5 rounded-xl bg-champagne-100/60 dark:bg-studio-darkBg border border-champagne-300 dark:border-studio-darkBorder space-y-1 text-xs">
                <div className="font-bold text-studio-text dark:text-champagne-100">
                  Resumo do Agendamento:
                </div>
                <div className="text-studio-muted dark:text-champagne-400">
                  • <strong>{selectedService.name}</strong> (R$ {(selectedService.price_cents / 100).toFixed(2)})
                </div>
                <div className="text-studio-muted dark:text-champagne-400">
                  • Data: <strong>{new Date(selectedDate + 'T12:00:00').toLocaleDateString('pt-BR')}</strong> às <strong>{selectedSlot.time_label}</strong>
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-primary w-full justify-center text-sm py-3 font-bold shadow-lux"
              >
                {isSubmitting ? 'Confirmando Agendamento...' : 'Concluir Agendamento Online'}
              </button>
            </form>
          </div>
        )}

        {/* Step 4: Confirmação Final e Orientações */}
        {step === 4 && (
          <div className="card p-8 text-center space-y-5 border-gold-400 shadow-lux">
            <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 flex items-center justify-center mx-auto shadow-md">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-serif font-bold text-studio-text dark:text-champagne-100">
                Agendamento Solicitado com Sucesso!
              </h2>
              <p className="text-xs text-studio-muted dark:text-champagne-400 max-w-md mx-auto">
                Olá, <strong>{clientName}</strong>! Seu agendamento para <strong>{selectedService?.name}</strong> no dia <strong>{new Date(selectedDate + 'T12:00:00').toLocaleDateString('pt-BR')}</strong> às <strong>{selectedSlot?.time_label}</strong> foi registrado no sistema.
              </p>
            </div>

            {/* Recomendações Pré-Atendimento */}
            <div className="p-4 rounded-2xl bg-champagne-50 dark:bg-studio-darkBg border border-champagne-300 dark:border-studio-darkBorder text-left space-y-2 max-w-md mx-auto">
              <div className="flex items-center gap-1.5 text-xs font-bold text-gold-700 dark:text-gold-300">
                <AlertCircle className="w-4 h-4 text-gold-500" />
                <span>Instruções Importantes para seu Atendimento:</span>
              </div>
              <ul className="text-[11px] text-studio-muted dark:text-champagne-400 space-y-1 list-disc list-inside">
                <li>Venha <strong>sem rímel, máscara ou maquiagem</strong> na região dos olhos.</li>
                <li>Evite consumir café ou energéticos antes da aplicação para evitar tremores oculares.</li>
                <li>Se usa lentes de contato, traga seu estojo para retirá-las durante o procedimento.</li>
              </ul>
            </div>

            {formattedWhatsapp && (
              <div className="pt-2">
                <a
                  href={`https://wa.me/${formattedWhatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(`Olá! Acabei de fazer meu agendamento pelo site para ${selectedService?.name} no dia ${selectedDate} às ${selectedSlot?.time_label}.`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-primary inline-flex items-center gap-2 text-xs py-2.5 px-6 font-bold"
                >
                  <Phone className="w-4 h-4" />
                  Confirmar pelo WhatsApp
                </a>
              </div>
            )}
          </div>
        )}

      </main>

      {/* Footer */}
      <footer className="border-t border-champagne-300 dark:border-studio-darkBorder py-6 text-center text-[11px] text-studio-muted dark:text-champagne-400 bg-white/40 dark:bg-studio-darkCard/40">
        <p>© 2026 {studioInfo?.name || 'Camila Rodrigues Beauty Studio'} • Beauty Studio OS 2.0</p>
        <p className="mt-1 flex items-center justify-center gap-1 text-[10px]">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
          Ambiente Seguro com Criptografia de Ponta a Ponta
        </p>
      </footer>
    </div>
  );
};
