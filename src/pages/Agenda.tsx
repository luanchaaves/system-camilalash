// ========================================================================
// CAMILA RODRIGUES BEAUTY STUDIO 2.0 — AGENDA OPERACIONAL INTELIGENTE
// Timeline Diária, Grade Semanal, Calendário Mensal, Drawer de Detalhes & Pagamentos
// ========================================================================

import React, { useState, useEffect, useMemo } from 'react';
import {
  format,
  startOfWeek,
  addDays,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameDay,
  isToday,
  parseISO,
  addMinutes,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Plus,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Edit2,
  Trash2,
  DollarSign,
  Phone,
  Sparkles,
  UserCheck,
  PlayCircle,
  X,
  CreditCard,
  RotateCcw,
} from 'lucide-react';
import { appointmentsService } from '../services/appointments.service';
import { clientsService } from '../services/clients.service';
import { servicesService } from '../services/services.service';
import { financeService } from '../services/finance.service';
import { Appointment, Client, Service, AppointmentStatus, AppointmentType, PaymentMethod } from '../types';
import { formatBRL, formatTime } from '../utils/formatters';
import { checkAppointmentConflict } from '../utils/conflictDetector';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { Input } from '../components/common/Input';
import { toast } from 'sonner';

const TIMELINE_HOURS = Array.from({ length: 13 }, (_, i) => i + 8); // 08:00 to 20:00

const STATUS_META: Record<AppointmentStatus, { label: string; badge: string; border: string }> = {
  scheduled: {
    label: 'Agendado',
    badge: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/50',
    border: 'border-l-sky-500',
  },
  confirmed: {
    label: 'Confirmado',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50',
    border: 'border-l-emerald-500',
  },
  in_progress: {
    label: 'Em Atendimento',
    badge: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50',
    border: 'border-l-amber-500',
  },
  completed: {
    label: 'Concluído',
    badge: 'bg-gold-50 text-gold-700 border-gold-300 dark:bg-gold-950/40 dark:text-gold-300 dark:border-gold-700/50',
    border: 'border-l-gold-500',
  },
  cancelled: {
    label: 'Cancelado',
    badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/50',
    border: 'border-l-rose-400',
  },
  no_show: {
    label: 'Não Compareceu',
    badge: 'bg-zinc-100 text-zinc-600 border-zinc-300 dark:bg-zinc-900 dark:text-zinc-400 dark:border-zinc-700',
    border: 'border-l-zinc-400',
  },
  rescheduled: {
    label: 'Reagendado',
    badge: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/50',
    border: 'border-l-purple-400',
  },
};

const PAYMENT_BADGE: Record<string, { label: string; className: string }> = {
  fully_paid: { label: 'Quitado', className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' },
  deposit_paid: { label: 'Sinal Pago', className: 'bg-amber-500/10 text-amber-700 dark:text-amber-300' },
  pending: { label: 'Pendente', className: 'bg-rose-500/10 text-rose-700 dark:text-rose-300' },
  refunded: { label: 'Estornado', className: 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400' },
};

export const Agenda: React.FC = () => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>('week');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending_payment' | 'completed'>('all');

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Drawer state
  const [selectedApp, setSelectedApp] = useState<Appointment | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethodId, setPayMethodId] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [isProcessingPayment, setIsProcessingPayment] = useState(false);

  // Booking / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingApp, setEditingApp] = useState<Appointment | null>(null);
  const [clientId, setClientId] = useState('');
  const [serviceId, setServiceId] = useState('');
  const [appointmentType, setAppointmentType] = useState<AppointmentType>('application');
  const [dateStr, setDateStr] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [timeStr, setTimeStr] = useState('09:00');
  const [totalAmount, setTotalAmount] = useState('0');
  const [depositAmount, setDepositAmount] = useState('0');
  const [bookingPaymentMethodId, setBookingPaymentMethodId] = useState('');
  const [notes, setNotes] = useState('');
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [apps, cls, srvs, pms] = await Promise.all([
        appointmentsService.getAll(),
        clientsService.getAll(),
        servicesService.getAll(),
        financeService.getPaymentMethods(),
      ]);
      setAppointments(apps);
      setClients(cls);
      setServices(srvs);
      setPaymentMethods(pms);
      if (selectedApp) {
        const refreshed = apps.find((a) => a.id === selectedApp.id) || null;
        setSelectedApp(refreshed);
      }
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Erro ao carregar agenda.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const populatedAppointments = useMemo(() => {
    return appointments.map((app) => ({
      ...app,
      client: app.client || clients.find((c) => c.id === app.client_id),
      service: app.service || services.find((s) => s.id === app.service_id),
    }));
  }, [appointments, clients, services]);

  const filteredAppointments = useMemo(() => {
    return populatedAppointments.filter((a) => {
      if (statusFilter === 'active') return !['cancelled', 'no_show', 'rescheduled'].includes(a.status);
      if (statusFilter === 'pending_payment')
        return a.remaining_amount > 0 && !['cancelled', 'no_show'].includes(a.status);
      if (statusFilter === 'completed') return a.status === 'completed';
      return true;
    });
  }, [populatedAppointments, statusFilter]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(currentDate, { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [currentDate]);

  const monthDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(currentDate), { weekStartsOn: 1 });
    const end = addDays(startOfWeek(endOfMonth(currentDate), { weekStartsOn: 1 }), 6);
    return eachDayOfInterval({ start, end });
  }, [currentDate]);

  // Period KPIs
  const periodStats = useMemo(() => {
    const periodApps = populatedAppointments.filter((app) => {
      const d = parseISO(app.start_time);
      if (viewMode === 'day') return isSameDay(d, currentDate);
      if (viewMode === 'week') return weekDays.some((wd) => isSameDay(d, wd));
      return d.getMonth() === currentDate.getMonth() && d.getFullYear() === currentDate.getFullYear();
    });

    const activeApps = periodApps.filter((a) => !['cancelled', 'no_show'].includes(a.status));
    const expectedRevenue = activeApps.reduce((acc, a) => acc + a.total_amount, 0);
    const pendingReceivable = activeApps.reduce((acc, a) => acc + a.remaining_amount, 0);
    const confirmedOrDone = activeApps.filter((a) => a.status === 'confirmed' || a.status === 'completed').length;

    return {
      total: activeApps.length,
      expectedRevenue,
      pendingReceivable,
      confirmedOrDone,
    };
  }, [populatedAppointments, viewMode, currentDate, weekDays]);

  const handleNavigate = (dir: -1 | 1) => {
    if (viewMode === 'month') {
      setCurrentDate(dir === 1 ? addMonths(currentDate, 1) : subMonths(currentDate, 1));
    } else if (viewMode === 'week') {
      setCurrentDate(addDays(currentDate, dir * 7));
    } else {
      setCurrentDate(addDays(currentDate, dir));
    }
  };

  const handleOpenNewModal = (targetDate?: Date, presetHour?: string) => {
    setEditingApp(null);
    setClientId(clients[0]?.id || '');
    const defaultSrv = services.find((s) => s.is_active) || services[0];
    setServiceId(defaultSrv?.id || '');
    setAppointmentType('application');
    setDateStr(format(targetDate || currentDate, 'yyyy-MM-dd'));
    setTimeStr(presetHour || '09:00');
    setTotalAmount(defaultSrv ? String(defaultSrv.price) : '0');
    setDepositAmount('0');
    setBookingPaymentMethodId(paymentMethods[0]?.id || '');
    setNotes('');
    setConflictWarning(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (app: Appointment) => {
    setEditingApp(app);
    setClientId(app.client_id);
    setServiceId(app.service_id);
    setAppointmentType(app.appointment_type);
    const localStart = parseISO(app.start_time);
    setDateStr(format(localStart, 'yyyy-MM-dd'));
    setTimeStr(format(localStart, 'HH:mm'));
    setTotalAmount(String(app.total_amount));
    setDepositAmount(String(app.deposit_amount));
    setBookingPaymentMethodId(app.payment_method_id || paymentMethods[0]?.id || '');
    setNotes(app.notes || '');
    setConflictWarning(null);
    setSelectedApp(null);
    setIsModalOpen(true);
  };

  const handleOpenDrawer = (app: Appointment) => {
    setSelectedApp(app);
    setPayAmount(app.remaining_amount > 0 ? String(app.remaining_amount.toFixed(2)) : '');
    setPayMethodId(app.payment_method_id || paymentMethods[0]?.id || '');
    setPayNotes('');
  };

  const handleServiceChange = (newServiceId: string, type: AppointmentType = appointmentType) => {
    setServiceId(newServiceId);
    const srv = services.find((s) => s.id === newServiceId);
    if (srv) {
      setTotalAmount(String(type === 'maintenance' ? srv.maintenance_price || srv.price : srv.price));
    }
  };

  // Real-time conflict check using populatedAppointments
  useEffect(() => {
    if (!isModalOpen || !dateStr || !timeStr || !serviceId) {
      setConflictWarning(null);
      return;
    }
    const srv = services.find((s) => s.id === serviceId);
    const duration = appointmentType === 'maintenance' ? srv?.maintenance_duration_minutes || 90 : srv?.duration_minutes || 120;
    const startDt = new Date(`${dateStr}T${timeStr}:00`);
    if (Number.isNaN(startDt.getTime())) return;
    const endDt = addMinutes(startDt, duration);
    const res = checkAppointmentConflict(startDt, endDt, populatedAppointments, editingApp?.id);
    setConflictWarning(res.hasConflict ? res.message || 'Conflito de horário detectado.' : null);
  }, [isModalOpen, dateStr, timeStr, serviceId, appointmentType, populatedAppointments, editingApp, services]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    if (!clientId || !serviceId) {
      toast.error('Selecione a cliente e o procedimento.');
      return;
    }
    if (conflictWarning) {
      toast.error(conflictWarning);
      return;
    }

    const srv = services.find((s) => s.id === serviceId);
    const duration = appointmentType === 'maintenance' ? srv?.maintenance_duration_minutes || 90 : srv?.duration_minutes || 120;
    const startDt = new Date(`${dateStr}T${timeStr}:00`);
    const endDt = addMinutes(startDt, duration);

    setIsSaving(true);
    try {
      const dto = {
        client_id: clientId,
        service_id: serviceId,
        appointment_type: appointmentType,
        start_time: startDt.toISOString(),
        end_time: endDt.toISOString(),
        duration_minutes: duration,
        total_amount: Number(totalAmount) || 0,
        deposit_amount: Number(depositAmount) || 0,
        payment_method_id: bookingPaymentMethodId || undefined,
        notes: notes.trim() || undefined,
      };

      if (editingApp) {
        await appointmentsService.update(editingApp.id, dto);
        toast.success('Agendamento atualizado com sucesso!');
      } else {
        await appointmentsService.create(dto);
        toast.success('Agendamento criado com sucesso!');
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Erro ao salvar agendamento.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateStatus = async (app: Appointment, status: AppointmentStatus) => {
    try {
      await appointmentsService.updateStatus(app.id, status);
      const label = STATUS_META[status]?.label || status;
      toast.success(`Status atualizado para "${label}".`);
      await loadData();
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Erro ao atualizar status.');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApp || isProcessingPayment) return;
    const val = Number(payAmount.replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0) {
      toast.error('Informe um valor válido para o pagamento.');
      return;
    }

    setIsProcessingPayment(true);
    try {
      await appointmentsService.recordPayment(selectedApp.id, {
        amount: val,
        payment_method_id: payMethodId || undefined,
        notes: payNotes.trim() || undefined,
      });
      toast.success(`Pagamento de ${formatBRL(val)} registrado no financeiro!`);
      setPayNotes('');
      await loadData();
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Erro ao registrar pagamento.');
    } finally {
      setIsProcessingPayment(false);
    }
  };

  const handleRefund = async (app: Appointment) => {
    if (!window.confirm('Confirmar estorno integral dos pagamentos recebidos deste atendimento?')) return;
    try {
      await appointmentsService.refund(app.id, { reason: 'Estorno solicitado pela agenda' });
      toast.success('Estorno registrado com sucesso.');
      await loadData();
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Erro ao processar estorno.');
    }
  };

  const handleDelete = async (app: Appointment) => {
    if (!window.confirm(`Deseja excluir o agendamento de ${app.client?.full_name || 'cliente'}?`)) return;
    try {
      await appointmentsService.delete(app.id);
      setSelectedApp(null);
      toast.success('Agendamento excluído.');
      await loadData();
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Erro ao excluir agendamento.');
    }
  };

  const nowHour = new Date().getHours();
  const nowMin = new Date().getMinutes();

  return (
    <div className="space-y-5">
      {/* Header & Primary Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-studio-text dark:text-champagne-100 flex items-center gap-2.5">
            <CalendarIcon className="w-6 h-6 text-gold-500" />
            Central de Agenda & Atendimentos
          </h1>
          <p className="text-xs sm:text-sm text-studio-muted dark:text-champagne-400 mt-0.5">
            Controle operacional em tempo real com proteção transacional contra conflitos e gestão financeira independente.
          </p>
        </div>

        <Button variant="primary" leftIcon={<Plus className="w-4 h-4" />} onClick={() => handleOpenNewModal()}>
          Novo Agendamento
        </Button>
      </div>

      {/* Operational KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="card p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-studio-muted">Atendimentos ({viewMode === 'day' ? 'Dia' : viewMode === 'week' ? 'Semana' : 'Mês'})</span>
          <div className="text-2xl font-serif font-bold text-studio-text dark:text-champagne-100 mt-1">{periodStats.total}</div>
        </div>
        <div className="card p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-studio-muted">Confirmados / Concluídos</span>
          <div className="text-2xl font-serif font-bold text-emerald-600 dark:text-emerald-400 mt-1">{periodStats.confirmedOrDone}</div>
        </div>
        <div className="card p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-studio-muted">Receita Prevista</span>
          <div className="text-2xl font-serif font-bold text-gold-600 dark:text-gold-400 mt-1">{formatBRL(periodStats.expectedRevenue)}</div>
        </div>
        <div className="card p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-studio-muted">Saldo a Receber</span>
          <div className="text-2xl font-serif font-bold text-amber-600 dark:text-amber-400 mt-1">{formatBRL(periodStats.pendingReceivable)}</div>
        </div>
      </div>

      {/* Navigation & Filter Toolbar */}
      <div className="card p-3 sm:p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        <div className="flex items-center justify-between sm:justify-start gap-2">
          <div className="flex items-center gap-1">
            <button
              onClick={() => handleNavigate(-1)}
              aria-label="Período anterior"
              className="p-2 rounded-xl border border-champagne-200 dark:border-studio-darkBorder hover:bg-champagne-100 dark:hover:bg-studio-darkBorder transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setCurrentDate(new Date())}
              className="px-3 py-1.5 rounded-xl border border-champagne-200 dark:border-studio-darkBorder text-xs font-semibold hover:bg-champagne-100 dark:hover:bg-studio-darkBorder transition-colors"
            >
              Hoje
            </button>
            <button
              onClick={() => handleNavigate(1)}
              aria-label="Próximo período"
              className="p-2 rounded-xl border border-champagne-200 dark:border-studio-darkBorder hover:bg-champagne-100 dark:hover:bg-studio-darkBorder transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <h2 className="font-serif font-bold text-base sm:text-lg capitalize text-studio-text dark:text-champagne-100 ml-1 truncate">
            {viewMode === 'day'
              ? format(currentDate, "EEEE, dd 'de' MMMM", { locale: ptBR })
              : viewMode === 'week'
              ? `${format(weekDays[0], 'dd MMM', { locale: ptBR })} — ${format(weekDays[6], 'dd MMM yyyy', { locale: ptBR })}`
              : format(currentDate, "MMMM 'de' yyyy", { locale: ptBR })}
          </h2>
        </div>

        <div className="flex flex-wrap items-center justify-between lg:justify-end gap-2">
          {/* Quick Status Filters */}
          <div className="flex items-center gap-1 bg-champagne-100/70 dark:bg-studio-darkBg p-1 rounded-xl text-[11px] font-semibold">
            {[
              { id: 'all', label: 'Todos' },
              { id: 'active', label: 'Ativos' },
              { id: 'pending_payment', label: 'Pgto Pendente' },
              { id: 'completed', label: 'Concluídos' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setStatusFilter(f.id as typeof statusFilter)}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  statusFilter === f.id
                    ? 'bg-white dark:bg-studio-darkCard text-gold-700 dark:text-gold-300 shadow-xs'
                    : 'text-studio-muted hover:text-studio-text'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* View Mode Switcher */}
          <div className="flex items-center gap-1 bg-champagne-100/70 dark:bg-studio-darkBg p-1 rounded-xl text-xs font-semibold">
            {[
              { id: 'day', label: 'Timeline Dia' },
              { id: 'week', label: 'Semana' },
              { id: 'month', label: 'Mês' },
            ].map((v) => (
              <button
                key={v.id}
                onClick={() => setViewMode(v.id as 'day' | 'week' | 'month')}
                className={`px-3 py-1 rounded-lg transition-all ${
                  viewMode === v.id
                    ? 'bg-gradient-to-r from-gold-500 to-gold-600 text-white shadow-xs'
                    : 'text-studio-muted hover:text-studio-text'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Calendar Canvas */}
      {isLoading ? (
        <div className="card p-12 text-center text-sm text-studio-muted">Carregando agenda do estúdio...</div>
      ) : viewMode === 'day' ? (
        /* ==================== DAY TIMELINE VIEW ==================== */
        <div className="card overflow-hidden">
          <div className="divide-y divide-champagne-200/70 dark:divide-studio-darkBorder">
            {TIMELINE_HOURS.map((hour) => {
              const hourLabel = `${String(hour).padStart(2, '0')}:00`;
              const hourApps = filteredAppointments.filter((a) => {
                const d = parseISO(a.start_time);
                return isSameDay(d, currentDate) && d.getHours() === hour;
              });
              const isCurrentHour = isToday(currentDate) && nowHour === hour;

              return (
                <div
                  key={hour}
                  className={`flex items-stretch min-h-[68px] transition-colors ${
                    isCurrentHour ? 'bg-gold-50/40 dark:bg-gold-950/15' : 'hover:bg-champagne-50/40 dark:hover:bg-studio-darkBg/40'
                  }`}
                >
                  <div className="w-20 sm:w-24 shrink-0 p-3 border-r border-champagne-200/70 dark:border-studio-darkBorder flex flex-col justify-between">
                    <span className={`text-xs font-bold ${isCurrentHour ? 'text-gold-600' : 'text-studio-muted'}`}>
                      {hourLabel}
                    </span>
                    {isCurrentHour && (
                      <span className="text-[10px] font-bold text-gold-600 uppercase tracking-wider">
                        Agora ({String(nowHour).padStart(2, '0')}:{String(nowMin).padStart(2, '0')})
                      </span>
                    )}
                  </div>

                  <div className="flex-1 p-2.5 flex flex-col sm:flex-row gap-2 items-stretch">
                    {hourApps.length > 0 ? (
                      hourApps.map((app) => {
                        const meta = STATUS_META[app.status] || STATUS_META.scheduled;
                        const payMeta = PAYMENT_BADGE[app.payment_status] || PAYMENT_BADGE.pending;
                        return (
                          <button
                            key={app.id}
                            onClick={() => handleOpenDrawer(app)}
                            className={`flex-1 text-left p-3 rounded-xl border border-champagne-200 dark:border-studio-darkBorder border-l-4 ${meta.border} bg-white dark:bg-[#231F1B] hover:shadow-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-sm text-studio-text dark:text-champagne-100 truncate">
                                  {app.client?.full_name || 'Cliente'}
                                </span>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta.badge}`}>
                                  {meta.label}
                                </span>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${payMeta.className}`}>
                                  {payMeta.label}
                                </span>
                              </div>
                              <div className="text-xs text-studio-muted mt-1 flex items-center gap-3 flex-wrap">
                                <span className="flex items-center gap-1">
                                  <Sparkles className="w-3 h-3 text-gold-500" />
                                  {app.service?.name || 'Procedimento'}
                                </span>
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3 h-3 text-gold-500" />
                                  {formatTime(app.start_time)} – {formatTime(app.end_time)} ({app.duration_minutes}m)
                                </span>
                              </div>
                            </div>
                            <div className="text-left sm:text-right shrink-0">
                              <div className="text-sm font-bold text-gold-600 dark:text-gold-400">
                                {formatBRL(app.total_amount)}
                              </div>
                              {app.remaining_amount > 0 && (
                                <div className="text-[10px] font-semibold text-amber-600">
                                  Resta {formatBRL(app.remaining_amount)}
                                </div>
                              )}
                            </div>
                          </button>
                        );
                      })
                    ) : (
                      <button
                        onClick={() => handleOpenNewModal(currentDate, hourLabel)}
                        className="flex-1 rounded-xl border border-dashed border-transparent hover:border-gold-300 dark:hover:border-gold-700 text-left px-3 py-2 text-xs text-studio-muted/60 hover:text-gold-600 transition-all flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Horário livre — clique para agendar às {hourLabel}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : viewMode === 'week' ? (
        /* ==================== WEEK OPERATIONAL BOARD ==================== */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3">
          {weekDays.map((day) => {
            const dayApps = filteredAppointments.filter((a) => isSameDay(parseISO(a.start_time), day));
            const todayFlag = isToday(day);
            const dayRevenue = dayApps
              .filter((a) => !['cancelled', 'no_show'].includes(a.status))
              .reduce((acc, a) => acc + a.total_amount, 0);

            return (
              <div
                key={day.toISOString()}
                className={`card flex flex-col overflow-hidden ${
                  todayFlag ? 'ring-2 ring-gold-500/70 border-gold-400' : ''
                }`}
              >
                <div
                  className={`px-3 py-2.5 border-b border-champagne-200 dark:border-studio-darkBorder flex items-center justify-between ${
                    todayFlag ? 'bg-gold-500/10' : 'bg-champagne-50/70 dark:bg-studio-darkBg/60'
                  }`}
                >
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-studio-muted">
                      {format(day, 'EEE', { locale: ptBR })}
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className={`text-lg font-serif font-bold ${todayFlag ? 'text-gold-600' : 'text-studio-text dark:text-champagne-100'}`}>
                        {format(day, 'dd')}
                      </span>
                      <span className="text-[10px] text-studio-muted font-medium">
                        {dayApps.length} atend.
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => handleOpenNewModal(day)}
                    title={`Agendar em ${format(day, 'dd/MM')}`}
                    className="p-1.5 rounded-lg bg-white dark:bg-studio-darkCard border border-champagne-200 dark:border-studio-darkBorder hover:border-gold-500 text-gold-600 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-2.5 space-y-2 flex-1 min-h-[140px]">
                  {dayApps.length > 0 ? (
                    dayApps.map((app) => {
                      const meta = STATUS_META[app.status] || STATUS_META.scheduled;
                      const payMeta = PAYMENT_BADGE[app.payment_status] || PAYMENT_BADGE.pending;
                      return (
                        <button
                          key={app.id}
                          onClick={() => handleOpenDrawer(app)}
                          className={`w-full text-left p-2.5 rounded-xl border border-champagne-200/90 dark:border-studio-darkBorder border-l-4 ${meta.border} bg-white dark:bg-[#231F1B] hover:shadow-md transition-all space-y-1.5`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-bold text-gold-600 dark:text-gold-400">
                              {formatTime(app.start_time)}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold ${payMeta.className}`}>
                              {payMeta.label}
                            </span>
                          </div>
                          <div className="font-bold text-xs text-studio-text dark:text-champagne-100 truncate">
                            {app.client?.full_name || 'Cliente'}
                          </div>
                          <div className="text-[11px] text-studio-muted truncate">
                            {app.service?.name || 'Procedimento'}
                          </div>
                          <div className="flex items-center justify-between pt-1 border-t border-champagne-100 dark:border-studio-darkBorder/60 text-[10px]">
                            <span className={`px-1.5 py-0.5 rounded border font-semibold ${meta.badge}`}>
                              {meta.label}
                            </span>
                            <span className="font-bold text-studio-text dark:text-champagne-200">
                              {formatBRL(app.total_amount)}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center py-6 text-center">
                      <span className="text-[11px] text-studio-muted/70">Agenda livre</span>
                      <button
                        onClick={() => handleOpenNewModal(day)}
                        className="mt-1.5 text-[11px] font-semibold text-gold-600 hover:underline"
                      >
                        + Agendar
                      </button>
                    </div>
                  )}
                </div>

                {dayRevenue > 0 && (
                  <div className="px-3 py-1.5 bg-champagne-50/70 dark:bg-studio-darkBg/50 border-t border-champagne-200/70 dark:border-studio-darkBorder text-[10px] font-bold text-studio-muted flex justify-between">
                    <span>Previsto:</span>
                    <span className="text-gold-700 dark:text-gold-400">{formatBRL(dayRevenue)}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* ==================== MONTH CALENDAR VIEW ==================== */
        <div className="card overflow-hidden">
          <div className="grid grid-cols-7 bg-champagne-50 dark:bg-studio-darkBg border-b border-champagne-200 dark:border-studio-darkBorder text-center text-[11px] font-bold uppercase text-studio-muted py-2.5">
            {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-champagne-200/70 dark:divide-studio-darkBorder">
            {monthDays.map((day) => {
              const dayApps = filteredAppointments.filter((a) => isSameDay(parseISO(a.start_time), day));
              const isCurrentMonth = day.getMonth() === currentDate.getMonth();
              const todayFlag = isToday(day);

              return (
                <div
                  key={day.toISOString()}
                  className={`min-h-[100px] p-2 flex flex-col gap-1 ${
                    !isCurrentMonth ? 'bg-champagne-50/40 dark:bg-studio-darkBg/40 opacity-50' : ''
                  } ${todayFlag ? 'bg-gold-50/50 dark:bg-gold-950/20' : ''}`}
                >
                  <div className="flex items-center justify-between">
                    <button
                      onClick={() => {
                        setCurrentDate(day);
                        setViewMode('day');
                      }}
                      className={`text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center ${
                        todayFlag ? 'bg-gold-500 text-white' : 'text-studio-text dark:text-champagne-100 hover:bg-champagne-200'
                      }`}
                    >
                      {format(day, 'd')}
                    </button>
                    <button
                      onClick={() => handleOpenNewModal(day)}
                      className="text-studio-muted hover:text-gold-600 p-0.5"
                      title="Novo agendamento"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="space-y-1 overflow-y-auto max-h-24">
                    {dayApps.slice(0, 3).map((app) => (
                      <button
                        key={app.id}
                        onClick={() => handleOpenDrawer(app)}
                        className="w-full text-left px-1.5 py-1 rounded-md text-[10px] font-semibold bg-gold-500/10 hover:bg-gold-500/20 text-studio-text dark:text-champagne-100 truncate"
                      >
                        {formatTime(app.start_time)} {app.client?.full_name}
                      </button>
                    ))}
                    {dayApps.length > 3 && (
                      <button
                        onClick={() => {
                          setCurrentDate(day);
                          setViewMode('day');
                        }}
                        className="text-[10px] font-bold text-gold-600 pl-1"
                      >
                        +{dayApps.length - 3} mais
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== APPOINTMENT DETAIL SLIDE-OVER DRAWER ==================== */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={() => setSelectedApp(null)} />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-studio-darkCard h-full shadow-2xl border-l border-champagne-300 dark:border-studio-darkBorder flex flex-col overflow-hidden">
            {/* Drawer Header */}
            <div className="p-5 border-b border-champagne-200 dark:border-studio-darkBorder flex items-start justify-between bg-champagne-50/60 dark:bg-studio-darkBg">
              <div>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${(STATUS_META[selectedApp.status] || STATUS_META.scheduled).badge}`}>
                    {(STATUS_META[selectedApp.status] || STATUS_META.scheduled).label}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${(PAYMENT_BADGE[selectedApp.payment_status] || PAYMENT_BADGE.pending).className}`}>
                    {(PAYMENT_BADGE[selectedApp.payment_status] || PAYMENT_BADGE.pending).label}
                  </span>
                </div>
                <h3 className="text-xl font-serif font-bold text-studio-text dark:text-champagne-100 mt-2">
                  {selectedApp.client?.full_name || 'Cliente'}
                </h3>
                <p className="text-xs text-studio-muted">
                  {selectedApp.service?.name || 'Procedimento'} • {format(parseISO(selectedApp.start_time), "dd/MM/yyyy 'às' HH:mm")}
                </p>
              </div>
              <button
                onClick={() => setSelectedApp(null)}
                className="p-1.5 rounded-lg text-studio-muted hover:bg-champagne-200 dark:hover:bg-studio-darkBorder"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Contact & Notes */}
              <div className="space-y-2 text-xs">
                {selectedApp.client?.whatsapp && (
                  <a
                    href={`https://wa.me/55${selectedApp.client.whatsapp.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-200 dark:border-emerald-800/40"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    WhatsApp: {selectedApp.client.whatsapp}
                  </a>
                )}
                {selectedApp.notes && (
                  <div className="p-3 rounded-xl bg-champagne-50 dark:bg-studio-darkBg text-studio-muted">
                    <strong className="text-studio-text dark:text-champagne-100 block mb-0.5">Observações:</strong>
                    {selectedApp.notes}
                  </div>
                )}
              </div>

              {/* Status Transitions */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-studio-muted">
                  Fluxo do Atendimento (Independente do Financeiro)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => handleUpdateStatus(selectedApp, 'confirmed')}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100 transition-colors"
                  >
                    <UserCheck className="w-3.5 h-3.5" /> Confirmar
                  </button>
                  <button
                    onClick={() => handleUpdateStatus(selectedApp, 'in_progress')}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-amber-200 bg-amber-50/70 text-amber-700 hover:bg-amber-100 transition-colors"
                  >
                    <PlayCircle className="w-3.5 h-3.5" /> Iniciar
                  </button>
                  <button
                    onClick={() => handleUpdateStatus(selectedApp, 'completed')}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-gold-300 bg-gold-50 text-gold-700 hover:bg-gold-100 transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Concluir
                  </button>
                  <button
                    onClick={() => handleUpdateStatus(selectedApp, 'no_show')}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 transition-colors"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" /> Falta (No-Show)
                  </button>
                  <button
                    onClick={() => handleUpdateStatus(selectedApp, 'cancelled')}
                    className="col-span-2 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-rose-200 bg-rose-50/70 text-rose-700 hover:bg-rose-100 transition-colors"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Cancelar Atendimento
                  </button>
                </div>
              </div>

              {/* Financial Panel */}
              <div className="p-4 rounded-2xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-gold-700 dark:text-gold-400 flex items-center gap-1.5">
                    <DollarSign className="w-4 h-4" /> Financeiro do Atendimento
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="p-2 rounded-xl bg-white dark:bg-studio-darkCard">
                    <span className="text-[10px] text-studio-muted block">Total</span>
                    <strong>{formatBRL(selectedApp.total_amount)}</strong>
                  </div>
                  <div className="p-2 rounded-xl bg-white dark:bg-studio-darkCard">
                    <span className="text-[10px] text-studio-muted block">Recebido</span>
                    <strong className="text-emerald-600">
                      {formatBRL(Math.max(0, selectedApp.total_amount - selectedApp.remaining_amount))}
                    </strong>
                  </div>
                  <div className="p-2 rounded-xl bg-white dark:bg-studio-darkCard">
                    <span className="text-[10px] text-studio-muted block">Restante</span>
                    <strong className="text-amber-600">{formatBRL(selectedApp.remaining_amount)}</strong>
                  </div>
                </div>

                {selectedApp.remaining_amount > 0 && !['cancelled', 'no_show'].includes(selectedApp.status) && (
                  <form onSubmit={handleRecordPayment} className="space-y-2.5 pt-2 border-t border-champagne-200 dark:border-studio-darkBorder">
                    <div className="text-xs font-bold text-studio-text dark:text-champagne-100 flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5 text-gold-500" /> Registrar Recebimento
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        max={selectedApp.remaining_amount}
                        value={payAmount}
                        onChange={(e) => setPayAmount(e.target.value)}
                        placeholder="Valor (R$)"
                        className="input-field text-xs"
                        required
                      />
                      <select
                        value={payMethodId}
                        onChange={(e) => setPayMethodId(e.target.value)}
                        className="input-field text-xs"
                      >
                        <option value="">Forma de Pgto...</option>
                        {paymentMethods.map((pm) => (
                          <option key={pm.id} value={pm.id}>
                            {pm.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <input
                      type="text"
                      value={payNotes}
                      onChange={(e) => setPayNotes(e.target.value)}
                      placeholder="Observação do pagamento (opcional)"
                      className="input-field text-xs"
                    />
                    <button
                      type="submit"
                      disabled={isProcessingPayment}
                      className="btn-primary w-full text-xs py-2"
                    >
                      {isProcessingPayment ? 'Registrando...' : 'Confirmar Pagamento'}
                    </button>
                  </form>
                )}

                {selectedApp.total_amount - selectedApp.remaining_amount > 0 && selectedApp.payment_status !== 'refunded' && (
                  <button
                    onClick={() => handleRefund(selectedApp)}
                    className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold text-rose-600 border border-rose-200 hover:bg-rose-50 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Estornar Pagamento Recebido
                  </button>
                )}
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="p-4 border-t border-champagne-200 dark:border-studio-darkBorder flex items-center justify-between gap-2 bg-champagne-50/50 dark:bg-studio-darkBg">
              <button
                onClick={() => handleDelete(selectedApp)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" /> Excluir
              </button>
              <Button variant="outline" size="sm" leftIcon={<Edit2 className="w-3.5 h-3.5" />} onClick={() => handleOpenEditModal(selectedApp)}>
                Editar / Reagendar
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL CREATE / EDIT APPOINTMENT ==================== */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingApp ? 'Editar / Reagendar Atendimento' : 'Novo Agendamento'}
        subtitle="Validação em tempo real contra conflitos de horário"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {conflictWarning && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{conflictWarning}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1">Cliente *</label>
            <select value={clientId} onChange={(e) => setClientId(e.target.value)} required className="input-field">
              <option value="">Selecione a cliente...</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name} ({c.whatsapp || c.phone})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Procedimento *</label>
              <select
                value={serviceId}
                onChange={(e) => handleServiceChange(e.target.value)}
                required
                className="input-field"
              >
                <option value="">Selecione...</option>
                {services
                  .filter((s) => s.is_active)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({formatBRL(s.price)})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Tipo</label>
              <select
                value={appointmentType}
                onChange={(e) => {
                  const t = e.target.value as AppointmentType;
                  setAppointmentType(t);
                  handleServiceChange(serviceId, t);
                }}
                className="input-field"
              >
                <option value="application">Aplicação</option>
                <option value="maintenance">Manutenção</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input label="Data *" type="date" required value={dateStr} onChange={(e) => setDateStr(e.target.value)} />
            <Input label="Horário *" type="time" required value={timeStr} onChange={(e) => setTimeStr(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Valor Total (R$)"
              type="number"
              step="0.01"
              min="0"
              value={totalAmount}
              onChange={(e) => setTotalAmount(e.target.value)}
            />
            {!editingApp && (
              <Input
                label="Sinal Pago (R$)"
                type="number"
                step="0.01"
                min="0"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
              />
            )}
            <div>
              <label className="block text-xs font-semibold mb-1">Forma de Pgto</label>
              <select
                value={bookingPaymentMethodId}
                onChange={(e) => setBookingPaymentMethodId(e.target.value)}
                className="input-field"
              >
                <option value="">Opcional...</option>
                {paymentMethods.map((pm) => (
                  <option key={pm.id} value={pm.id}>
                    {pm.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Observações</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Preferências de curvatura, lembretes..."
              className="input-field resize-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-champagne-200 dark:border-studio-darkBorder">
            <Button variant="outline" size="sm" type="button" onClick={() => setIsModalOpen(false)}>
              Cancelar
            </Button>
            <Button variant="primary" size="sm" type="submit" isLoading={isSaving} disabled={Boolean(conflictWarning)}>
              {editingApp ? 'Salvar Alterações' : 'Confirmar Agendamento'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default Agenda;
