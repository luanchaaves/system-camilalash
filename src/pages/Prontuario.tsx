// ========================================================================
// BEAUTY STUDIO OS 2.0 — PRONTUÁRIO ESTÉTICO & FICHA TÉCNICA
// Anamnese Digital, Lash Mapping, Curvaturas, Espessuras, Lotes e Termos
// ========================================================================

import React, { useState, useEffect } from 'react';
import {
  FileText,
  Plus,
  CheckCircle2,
  User,
  Sparkles,
  ShieldCheck,
  Search,
  Loader2,
} from 'lucide-react';
import { lashChartService, LashChartRecord } from '../services/lashChart.service';
import { clientsService } from '../services/clients.service';
import { Client } from '../types';
import { toast } from 'sonner';

export const Prontuario: React.FC = () => {
  const [records, setRecords] = useState<LashChartRecord[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<LashChartRecord | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form state
  const [clientId, setClientId] = useState('');
  const [mappingStyle, setMappingStyle] = useState('CAT_EYE');
  const [curve, setCurve] = useState('D');
  const [thickness, setThickness] = useState('0.07');
  const [lengthMin, setLengthMin] = useState(7);
  const [lengthMax, setLengthMax] = useState(13);
  const [glueBrand, setGlueBrand] = useState('Sobelle Master Elite');
  const [glueLot, setGlueLot] = useState('L2026-09');
  const [allergies, setAllergies] = useState('Nenhuma alergia relatada');
  const [notes, setNotes] = useState('');
  const [consentSigned, setConsentSigned] = useState(true);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [chartsData, clientsData] = await Promise.all([
        lashChartService.getAll(),
        clientsService.getAll(),
      ]);
      setRecords(chartsData);
      setClients(clientsData);
    } catch (err: any) {
      toast.error(err.message || 'Erro ao carregar prontuários.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!clientId) {
      toast.error('Por favor, selecione uma cliente cadastrada.');
      return;
    }
    if (Number(lengthMin) > Number(lengthMax)) {
      toast.error('O tamanho mínimo deve ser menor ou igual ao tamanho máximo.');
      return;
    }

    setIsSubmitting(true);
    try {
      const newChart = await lashChartService.create({
        client_id: clientId,
        mapping_style: mappingStyle,
        curve,
        thickness,
        length_min_mm: Number(lengthMin),
        length_max_mm: Number(lengthMax),
        glue_brand: glueBrand,
        glue_lot: glueLot,
        reported_allergies: allergies,
        consent_signed: consentSigned,
        notes,
      });

      toast.success('Prontuário estético salvo com sucesso!');
      setRecords([newChart, ...records]);
      setIsModalOpen(false);
      setClientId('');
      setNotes('');
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Erro ao salvar ficha técnica.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteRecord = async (record: LashChartRecord) => {
    if (!window.confirm('Deseja excluir esta ficha técnica permanentemente?')) return;
    try {
      await lashChartService.delete(record.id);
      setRecords((prev) => prev.filter((r) => r.id !== record.id));
      setSelectedRecord(null);
      toast.success('Prontuário removido.');
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Erro ao excluir prontuário.');
    }
  };

  const filtered = records.filter(
    (r) =>
      r.client?.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.mapping_style?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.curve?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-serif font-bold text-studio-text dark:text-champagne-100 flex items-center gap-2">
            <FileText className="w-6 h-6 text-gold-500" />
            Ficha Técnica & Anamnese Lash
          </h1>
          <p className="text-sm text-studio-muted dark:text-champagne-400">
            Prontuário estético detalhado: mapeamento de visagismo, curvaturas, espessuras e termos de consentimento.
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-gold-500 to-gold-600 hover:from-gold-600 hover:to-gold-700 text-white font-semibold text-sm shadow-lux transition-all"
        >
          <Plus className="w-4 h-4" />
          Nova Ficha Técnica
        </button>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-studio-muted" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Buscar ficha por cliente, efeito de visagismo ou curvatura..."
          className="w-full pl-11 pr-4 py-3 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-white dark:bg-studio-darkCard text-studio-text dark:text-champagne-100 placeholder:text-studio-muted text-sm shadow-xs focus:ring-2 focus:ring-gold-500/40 focus:border-gold-500"
        />
      </div>

      {/* Loading state */}
      {isLoading ? (
        <div className="p-12 text-center text-studio-muted flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-gold-500" />
          <p className="text-sm font-medium">Carregando prontuários estéticos do banco de dados...</p>
        </div>
      ) : (
        /* Grid of Cards */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((record) => (
            <div
              key={record.id}
              className="p-5 rounded-2xl border border-champagne-300 dark:border-studio-darkBorder bg-white dark:bg-studio-darkCard shadow-xs hover:shadow-lux transition-all flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-bold text-base text-studio-text dark:text-champagne-100 flex items-center gap-2">
                      <User className="w-4 h-4 text-gold-600" />
                      {record.client?.full_name || 'Cliente'}
                    </h3>
                    <span className="text-xs text-studio-muted dark:text-champagne-400">
                      Data: {new Date(record.created_at).toLocaleDateString('pt-BR')}
                    </span>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-gold-500/10 text-gold-700 dark:text-gold-300 border border-gold-500/20">
                    {record.mapping_style}
                  </span>
                </div>

                {/* Specs Grid */}
                <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-champagne-50 dark:bg-studio-darkBg border border-champagne-200 dark:border-studio-darkBorder text-center">
                  <div>
                    <span className="text-[10px] text-studio-muted block uppercase">Curvatura</span>
                    <span className="text-xs font-bold text-studio-text dark:text-champagne-100">{record.curve}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-studio-muted block uppercase">Espessura</span>
                    <span className="text-xs font-bold text-studio-text dark:text-champagne-100">{record.thickness}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-studio-muted block uppercase">Tamanhos</span>
                    <span className="text-xs font-bold text-studio-text dark:text-champagne-100">
                      {record.length_min_mm}mm - {record.length_max_mm}mm
                    </span>
                  </div>
                </div>

                <div className="text-xs space-y-1 text-studio-muted dark:text-champagne-300">
                  <p>
                    <strong>Cola / Lote:</strong> {record.glue_brand || 'Sobelle'} — {record.glue_lot || 'L2026-09'}
                  </p>
                  <p>
                    <strong>Alergias:</strong> {record.reported_allergies || 'Nenhuma'}
                  </p>
                  {record.notes && <p className="italic text-studio-text/80 dark:text-champagne-200">"{record.notes}"</p>}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-champagne-200 dark:border-studio-darkBorder flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs text-emerald-600 font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{record.consent_signed ? 'Termo Assinado' : 'Pendente'}</span>
                </div>
                <button
                  onClick={() => setSelectedRecord(record)}
                  className="text-xs font-bold text-gold-600 hover:text-gold-700 hover:underline"
                >
                  Ver Detalhes
                </button>
              </div>
            </div>
          ))}

          {filtered.length === 0 && (
            <div className="col-span-full p-12 text-center rounded-2xl border border-dashed border-champagne-300 dark:border-studio-darkBorder text-studio-muted">
              <Sparkles className="w-8 h-8 mx-auto text-gold-500 mb-2" />
              <p className="font-semibold text-studio-text dark:text-champagne-100">Nenhum prontuário registrado</p>
              <p className="text-xs mt-1">Clique em "Nova Ficha Técnica" para registrar a anamnese de uma cliente.</p>
            </div>
          )}
        </div>
      )}

      {/* Modal Nova Ficha */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-studio-darkCard border border-champagne-300 dark:border-studio-darkBorder p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-serif font-bold text-studio-text dark:text-champagne-100 mb-4 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-gold-500" />
              Nova Ficha Técnica & Anamnese
            </h2>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                  Cliente *
                </label>
                <select
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                >
                  <option value="">Selecione a cliente...</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name} ({c.whatsapp || c.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Estilo de Mapeamento (Mapping)
                  </label>
                  <select
                    value={mappingStyle}
                    onChange={(e) => setMappingStyle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  >
                    <option value="CAT_EYE">Efeito Gatinho (Cat Eye)</option>
                    <option value="DOLL">Efeito Boneca (Doll Eye)</option>
                    <option value="SQUIRREL">Efeito Esquilo (Squirrel)</option>
                    <option value="NATURAL">Efeito Natural (Natural Lash)</option>
                    <option value="FOXY">Efeito Fox Eyes</option>
                    <option value="WISPY">Wispy / Kim Kardashian</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Curvatura
                  </label>
                  <select
                    value={curve}
                    onChange={(e) => setCurve(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  >
                    <option value="C">C (Suave & Natural)</option>
                    <option value="CC">CC (Intermediária)</option>
                    <option value="D">D (Marcante & Curvada)</option>
                    <option value="L">L (Efeito Lifting)</option>
                    <option value="M">M (Fox Eyes Marcante)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Espessura
                  </label>
                  <input
                    type="text"
                    value={thickness}
                    onChange={(e) => setThickness(e.target.value)}
                    placeholder="Ex: 0.05, 0.07"
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Tam. Mínimo (mm)
                  </label>
                  <input
                    type="number"
                    value={lengthMin}
                    onChange={(e) => setLengthMin(Number(e.target.value))}
                    min={5}
                    max={15}
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Tam. Máximo (mm)
                  </label>
                  <input
                    type="number"
                    value={lengthMax}
                    onChange={(e) => setLengthMax(Number(e.target.value))}
                    min={8}
                    max={20}
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Marca da Cola / Adesivo
                  </label>
                  <input
                    type="text"
                    value={glueBrand}
                    onChange={(e) => setGlueBrand(e.target.value)}
                    placeholder="Ex: Sobelle Master Elite"
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Lote
                  </label>
                  <input
                    type="text"
                    value={glueLot}
                    onChange={(e) => setGlueLot(e.target.value)}
                    placeholder="Ex: L2026-09"
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                  Alergias ou Sensibilidades Relatadas
                </label>
                <input
                  type="text"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  placeholder="Ex: Nenhuma alergia / Sensibilidade a luz forte"
                  className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                  Observações Técnicas / Visagismo
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="Observações sobre fios naturais, retenção da última aplicação, etc."
                  className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="consent"
                  checked={consentSigned}
                  onChange={(e) => setConsentSigned(e.target.checked)}
                  className="rounded text-gold-600 focus:ring-gold-500"
                />
                <label htmlFor="consent" className="text-xs font-medium text-studio-text dark:text-champagne-200 flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Termo de consentimento e orientações pós-procedimento assinado digitalmente
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-champagne-200 dark:border-studio-darkBorder">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-champagne-300 text-sm font-semibold text-studio-muted hover:bg-champagne-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-gold-500 to-gold-600 text-white text-sm font-semibold shadow-lux hover:from-gold-600 hover:to-gold-700 disabled:opacity-60"
                >
                  {isSubmitting ? 'Salvando...' : 'Salvar Ficha'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detalhes da Ficha */}
      {selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-studio-darkCard border border-champagne-300 dark:border-studio-darkBorder p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-serif font-bold text-studio-text dark:text-champagne-100">
                  Ficha Técnica — {selectedRecord.client?.full_name || 'Cliente'}
                </h2>
                <p className="text-xs text-studio-muted">
                  Registrada em {new Date(selectedRecord.created_at).toLocaleString('pt-BR')}
                </p>
              </div>
              <button
                onClick={() => setSelectedRecord(null)}
                className="px-2.5 py-1 rounded-lg text-xs font-bold text-studio-muted hover:bg-champagne-100"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-champagne-50 dark:bg-studio-darkBg">
                <span className="text-studio-muted block">Mapeamento</span>
                <strong className="text-studio-text dark:text-champagne-100">{selectedRecord.mapping_style}</strong>
              </div>
              <div className="p-3 rounded-xl bg-champagne-50 dark:bg-studio-darkBg">
                <span className="text-studio-muted block">Curvatura / Espessura</span>
                <strong className="text-studio-text dark:text-champagne-100">
                  {selectedRecord.curve} • {selectedRecord.thickness}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-champagne-50 dark:bg-studio-darkBg">
                <span className="text-studio-muted block">Tamanhos</span>
                <strong className="text-studio-text dark:text-champagne-100">
                  {selectedRecord.length_min_mm}mm até {selectedRecord.length_max_mm}mm
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-champagne-50 dark:bg-studio-darkBg">
                <span className="text-studio-muted block">Adesivo / Lote</span>
                <strong className="text-studio-text dark:text-champagne-100">
                  {selectedRecord.glue_brand || '—'} ({selectedRecord.glue_lot || '—'})
                </strong>
              </div>
            </div>

            <div className="text-xs space-y-2">
              <p><strong>Alergias / Sensibilidades:</strong> {selectedRecord.reported_allergies || 'Nenhuma relatada'}</p>
              <p><strong>Observações:</strong> {selectedRecord.notes || 'Sem observações adicionais.'}</p>
              <p className="text-emerald-600 font-semibold">
                {selectedRecord.consent_signed ? '✓ Termo de consentimento assinado' : 'Termo pendente de assinatura'}
              </p>
            </div>

            <div className="flex justify-between pt-4 border-t border-champagne-200 dark:border-studio-darkBorder">
              <button
                onClick={() => handleDeleteRecord(selectedRecord)}
                className="px-4 py-2 rounded-xl border border-rose-300 text-rose-600 text-xs font-semibold hover:bg-rose-50"
              >
                Excluir Ficha
              </button>
              <button
                onClick={() => setSelectedRecord(null)}
                className="px-4 py-2 rounded-xl bg-gold-500 text-white text-xs font-semibold"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Prontuario;
