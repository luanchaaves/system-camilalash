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
} from 'lucide-react';
import { storage } from '../lib/storageAdapter';

interface LashRecord {
  id: string;
  client_id: string;
  client_name: string;
  mapping_style: string;
  curve: string;
  thickness: string;
  length_range: string;
  glue_lot: string;
  allergies: string;
  consent_signed: boolean;
  date: string;
  notes: string;
}

export const Prontuario: React.FC = () => {
  const [records, setRecords] = useState<LashRecord[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [, setSelectedRecord] = useState<LashRecord | null>(null);

  // Form state
  const [clientId, setClientId] = useState('');
  const [mappingStyle, setMappingStyle] = useState('Efeito Gatinho (Cat Eye)');
  const [curve, setCurve] = useState('D');
  const [thickness, setThickness] = useState('0.07');
  const [lengthRange, setLengthRange] = useState('8mm a 13mm');
  const [glueLot, setGlueLot] = useState('Sobelle Master Elite — L2026-09');
  const [allergies, setAllergies] = useState('Nenhuma alergia relatada');
  const [notes, setNotes] = useState('');
  const [consentSigned, setConsentSigned] = useState(true);

  const clients = storage.getClients();

  useEffect(() => {
    // Carregar registros do storage/API
    const initialRecords: LashRecord[] = [
      {
        id: 'rec_01',
        client_id: 'cl_demo_01',
        client_name: 'Camila Rodrigues (Exemplo)',
        mapping_style: 'Efeito Boneca (Doll Eye)',
        curve: 'D',
        thickness: '0.07',
        length_range: '8mm a 12mm',
        glue_lot: 'Sobelle Elite L2026-08',
        allergies: 'Sensibilidade leve a vapores fortes',
        consent_signed: true,
        date: new Date().toLocaleDateString('pt-BR'),
        notes: 'Cliente prefere cantos internos bem suaves.',
      },
    ];

    const saved = localStorage.getItem('camilalash_lash_charts');
    if (saved) {
      try {
        setRecords(JSON.parse(saved));
      } catch {
        setRecords(initialRecords);
      }
    } else {
      setRecords(initialRecords);
    }
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const client = clients.find((c) => c.id === clientId);
    if (!client) {
      alert('Por favor, selecione uma cliente cadastrada.');
      return;
    }

    const newRecord: LashRecord = {
      id: 'rec_' + Date.now(),
      client_id: client.id,
      client_name: client.full_name,
      mapping_style: mappingStyle,
      curve,
      thickness,
      length_range: lengthRange,
      glue_lot: glueLot,
      allergies,
      consent_signed: consentSigned,
      date: new Date().toLocaleDateString('pt-BR'),
      notes,
    };

    const updated = [newRecord, ...records];
    setRecords(updated);
    localStorage.setItem('camilalash_lash_charts', JSON.stringify(updated));

    // Reset and close
    setIsModalOpen(false);
    setClientId('');
    setNotes('');
  };

  const filtered = records.filter(
    (r) =>
      r.client_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.mapping_style.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.curve.toLowerCase().includes(searchTerm.toLowerCase())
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

      {/* Grid of Cards */}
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
                    {record.client_name}
                  </h3>
                  <span className="text-xs text-studio-muted dark:text-champagne-400">Data: {record.date}</span>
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
                  <span className="text-xs font-bold text-studio-text dark:text-champagne-100">{record.length_range}</span>
                </div>
              </div>

              <div className="text-xs space-y-1 text-studio-muted dark:text-champagne-300">
                <p><strong>Cola / Lote:</strong> {record.glue_lot}</p>
                <p><strong>Alergias:</strong> {record.allergies}</p>
                {record.notes && <p className="italic text-studio-text/80 dark:text-champagne-200">"{record.notes}"</p>}
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-champagne-200 dark:border-studio-darkBorder flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs text-emerald-600 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                <span>Termo Assinado</span>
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
            <p className="font-semibold text-studio-text dark:text-champagne-100">Nenhum prontuário encontrado</p>
            <p className="text-xs mt-1">Clique em "Nova Ficha Técnica" para registrar o visagismo da cliente.</p>
          </div>
        )}
      </div>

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
                      {c.full_name} ({c.phone})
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
                    <option value="Efeito Gatinho (Cat Eye)">Efeito Gatinho (Cat Eye)</option>
                    <option value="Efeito Boneca (Doll Eye)">Efeito Boneca (Doll Eye)</option>
                    <option value="Efeito Esquilo (Squirrel)">Efeito Esquilo (Squirrel)</option>
                    <option value="Efeito Natural (Natural Lash)">Efeito Natural (Natural Lash)</option>
                    <option value="Efeito Fox Eyes">Efeito Fox Eyes</option>
                    <option value="Wispy / Kim Kardashian">Wispy / Kim Kardashian</option>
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Espessura
                  </label>
                  <input
                    type="text"
                    value={thickness}
                    onChange={(e) => setThickness(e.target.value)}
                    placeholder="Ex: 0.05, 0.07, 0.10"
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                    Faixa de Tamanhos
                  </label>
                  <input
                    type="text"
                    value={lengthRange}
                    onChange={(e) => setLengthRange(e.target.value)}
                    placeholder="Ex: 7mm a 13mm"
                    className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-studio-text dark:text-champagne-200 mb-1">
                  Adesivo / Cola e Lote Utilizado
                </label>
                <input
                  type="text"
                  value={glueLot}
                  onChange={(e) => setGlueLot(e.target.value)}
                  placeholder="Ex: Sobelle Master Elite 3ml - Lote 2026-09"
                  className="w-full px-3 py-2 rounded-xl border border-champagne-300 dark:border-studio-darkBorder bg-champagne-50/50 dark:bg-studio-darkBg text-sm text-studio-text dark:text-champagne-100"
                />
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
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-gold-500 to-gold-600 text-white text-sm font-semibold shadow-lux hover:from-gold-600 hover:to-gold-700"
                >
                  Salvar Ficha
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Prontuario;
