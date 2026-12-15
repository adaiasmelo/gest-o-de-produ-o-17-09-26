import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  ClipboardCheck,
  Save,
  Calendar,
  Hash,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Paperclip,
  Info,
} from 'lucide-react';
import { QualityOccurrence, QualityOccurrenceStatus } from '../types';
import {
  QUALITY_OCCURRENCE_CATALOG,
  QUALITY_STATUS_OPTIONS,
  QUALITY_MACHINE_NUMBER_MAP,
  QUALITY_MACHINE_OPTIONS,
  QUALITY_REQUESTER_SUGGESTIONS,
  QUALITY_SUPPLIER_SUGGESTIONS,
  QUALITY_PRODUCT_SUGGESTIONS,
  QUALITY_FIELD_GUIDANCE,
  PT_BR_MONTH_NAMES,
  deriveDateParts,
} from '../constants/qualityConstants';

export interface QualityLaunchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (entry: QualityOccurrence) => void;
  editingEntry?: QualityOccurrence | null;
  existingEntries?: QualityOccurrence[];
  loggedUserName?: string;
}

const getTodayIso = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const QualityLaunchModal: React.FC<QualityLaunchModalProps> = ({
  isOpen,
  onClose,
  onSave,
  editingEntry = null,
  existingEntries = [],
  loggedUserName = 'Sistema',
}) => {
  const todayIso = getTodayIso();
  const defaultParts = deriveDateParts(todayIso);

  const [data, setData] = useState(todayIso);
  const [mesNumero, setMesNumero] = useState(defaultParts.mesNumero);
  const [mesNome, setMesNome] = useState(defaultParts.mesNome);
  const [ano, setAno] = useState(defaultParts.ano);
  const [solicitante, setSolicitante] = useState('');
  const [ordemProducao, setOrdemProducao] = useState('');
  const [descricaoProduto, setDescricaoProduto] = useState('');
  const [ocorrenciaCodigo, setOcorrenciaCodigo] = useState('');
  const [descricaoOcorrencia, setDescricaoOcorrencia] = useState('');
  const [resumoOcorrencia, setResumoOcorrencia] = useState('');
  const [qtdeJumbos, setQtdeJumbos] = useState('');
  const [numeroPallet, setNumeroPallet] = useState('');
  const [fornecedor, setFornecedor] = useState('');
  const [numeroMaquina, setNumeroMaquina] = useState('');
  const [maquinaConvertida, setMaquinaConvertida] = useState('');
  const [analiseQualidade, setAnaliseQualidade] = useState('');
  const [causaRaiz, setCausaRaiz] = useState('');
  const [acaoCorretivaPreventiva, setAcaoCorretivaPreventiva] = useState('');
  const [respostaCliente, setRespostaCliente] = useState('');
  const [responsavelResposta, setResponsavelResposta] = useState('');
  const [prazoResposta, setPrazoResposta] = useState('');
  const [dataResposta, setDataResposta] = useState('');
  const [status, setStatus] = useState<QualityOccurrenceStatus | string>('Em análise');
  const [evidenciaAnexo, setEvidenciaAnexo] = useState('');
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setValidationError('');
    if (editingEntry) {
      setData(editingEntry.data || '');
      const derived = deriveDateParts(editingEntry.data || '');
      setMesNumero(editingEntry.mesNumero || derived.mesNumero);
      setMesNome(editingEntry.mesNome || derived.mesNome);
      setAno(editingEntry.ano || derived.ano);
      setSolicitante(editingEntry.solicitante || '');
      setOrdemProducao(editingEntry.ordemProducao || '');
      setDescricaoProduto(editingEntry.descricaoProduto || '');
      setOcorrenciaCodigo(editingEntry.ocorrenciaCodigo || '');
      setDescricaoOcorrencia(editingEntry.descricaoOcorrencia || '');
      setResumoOcorrencia(editingEntry.resumoOcorrencia || '');
      setQtdeJumbos(editingEntry.qtdeJumbos || '');
      setNumeroPallet(editingEntry.numeroPallet || '');
      setFornecedor(editingEntry.fornecedor || '');
      setNumeroMaquina(editingEntry.numeroMaquina || '');
      setMaquinaConvertida(editingEntry.maquinaConvertida || '');
      setAnaliseQualidade(editingEntry.analiseQualidade || '');
      setCausaRaiz(editingEntry.causaRaiz || '');
      setAcaoCorretivaPreventiva(editingEntry.acaoCorretivaPreventiva || '');
      setRespostaCliente(editingEntry.respostaCliente || '');
      setResponsavelResposta(editingEntry.responsavelResposta || '');
      setPrazoResposta(editingEntry.prazoResposta || '');
      setDataResposta(editingEntry.dataResposta || '');
      setStatus(editingEntry.status || 'Em análise');
      setEvidenciaAnexo(editingEntry.evidenciaAnexo || '');
    } else {
      const today = getTodayIso();
      const parts = deriveDateParts(today);
      setData(today);
      setMesNumero(parts.mesNumero);
      setMesNome(parts.mesNome);
      setAno(parts.ano);
      setSolicitante('');
      setOrdemProducao('');
      setDescricaoProduto('');
      setOcorrenciaCodigo('');
      setDescricaoOcorrencia('');
      setResumoOcorrencia('');
      setQtdeJumbos('');
      setNumeroPallet('');
      setFornecedor('');
      setNumeroMaquina('');
      setMaquinaConvertida('');
      setAnaliseQualidade('');
      setCausaRaiz('');
      setAcaoCorretivaPreventiva('');
      setRespostaCliente('');
      setResponsavelResposta('');
      setPrazoResposta('');
      setDataResposta('');
      setStatus('Em análise');
      setEvidenciaAnexo('');
    }
  }, [isOpen, editingEntry]);

  // Sugestões dinâmicas combinando base da planilha + registros já lançados pelo usuário
  const requesterOptions = useMemo(() => {
    const set = new Set(QUALITY_REQUESTER_SUGGESTIONS);
    existingEntries.forEach((item) => {
      if (item.solicitante?.trim()) set.add(item.solicitante.trim());
    });
    return Array.from(set);
  }, [existingEntries]);

  const productOptions = useMemo(() => {
    const set = new Set(QUALITY_PRODUCT_SUGGESTIONS);
    existingEntries.forEach((item) => {
      if (item.descricaoProduto?.trim()) set.add(item.descricaoProduto.trim());
    });
    return Array.from(set);
  }, [existingEntries]);

  const supplierOptions = useMemo(() => {
    const set = new Set(QUALITY_SUPPLIER_SUGGESTIONS);
    existingEntries.forEach((item) => {
      if (item.fornecedor?.trim()) set.add(item.fornecedor.trim());
    });
    return Array.from(set);
  }, [existingEntries]);

  const machineOptions = useMemo(() => {
    const set = new Set(QUALITY_MACHINE_OPTIONS);
    existingEntries.forEach((item) => {
      if (item.maquinaConvertida?.trim()) set.add(item.maquinaConvertida.trim());
    });
    return Array.from(set);
  }, [existingEntries]);

  const responsibleOptions = useMemo(() => {
    const set = new Set<string>();
    existingEntries.forEach((item) => {
      if (item.responsavelResposta?.trim()) set.add(item.responsavelResposta.trim());
    });
    return Array.from(set);
  }, [existingEntries]);

  const handleDateChange = (nextDate: string) => {
    setData(nextDate);
    const derived = deriveDateParts(nextDate);
    if (derived.mesNumero) setMesNumero(derived.mesNumero);
    if (derived.mesNome) setMesNome(derived.mesNome);
    if (derived.ano) setAno(derived.ano);
  };

  const handleCodeChange = (nextCode: string) => {
    setOcorrenciaCodigo(nextCode);
    const match = QUALITY_OCCURRENCE_CATALOG.find((item) => item.code === nextCode.trim());
    if (match) {
      setDescricaoOcorrencia(match.description);
    }
  };

  const handleDescriptionSelect = (nextDesc: string) => {
    setDescricaoOcorrencia(nextDesc);
    const match = QUALITY_OCCURRENCE_CATALOG.find(
      (item) => item.description.toLowerCase() === nextDesc.trim().toLowerCase()
    );
    if (match) {
      setOcorrenciaCodigo(match.code);
    }
  };

  const handleMachineNumberChange = (nextNumber: string) => {
    setNumeroMaquina(nextNumber);
    const mapped = QUALITY_MACHINE_NUMBER_MAP[nextNumber.trim().toUpperCase()];
    if (mapped) {
      setMaquinaConvertida(mapped);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!data) {
      setValidationError('Informe a Data da ocorrência.');
      return;
    }
    if (!solicitante.trim()) {
      setValidationError('Informe o Solicitante da ocorrência.');
      return;
    }
    if (!descricaoOcorrencia.trim() && !resumoOcorrencia.trim()) {
      setValidationError('Selecione a Descrição da Ocorrência ou preencha o Resumo da Ocorrência.');
      return;
    }

    const now = new Date().toISOString();
    const derived = deriveDateParts(data);

    const payload: QualityOccurrence = {
      id: editingEntry?.id || `qual_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      mesNumero: mesNumero.trim() || derived.mesNumero,
      solicitante: solicitante.trim(),
      data,
      mesNome: mesNome.trim() || derived.mesNome,
      ano: ano.trim() || derived.ano,
      ordemProducao: ordemProducao.trim(),
      descricaoProduto: descricaoProduto.trim(),
      ocorrenciaCodigo: ocorrenciaCodigo.trim(),
      descricaoOcorrencia: descricaoOcorrencia.trim(),
      resumoOcorrencia: resumoOcorrencia.trim(),
      qtdeJumbos: qtdeJumbos.trim(),
      numeroPallet: numeroPallet.trim(),
      fornecedor: fornecedor.trim(),
      numeroMaquina: numeroMaquina.trim(),
      maquinaConvertida: maquinaConvertida.trim(),
      analiseQualidade: analiseQualidade.trim(),
      causaRaiz: causaRaiz.trim(),
      acaoCorretivaPreventiva: acaoCorretivaPreventiva.trim(),
      respostaCliente: respostaCliente.trim(),
      responsavelResposta: responsavelResposta.trim(),
      prazoResposta: prazoResposta.trim(),
      dataResposta: dataResposta.trim(),
      status: status || 'Em análise',
      evidenciaAnexo: evidenciaAnexo.trim(),
      createdAt: editingEntry?.createdAt || now,
      updatedAt: now,
      createdBy: editingEntry?.createdBy || loggedUserName,
      updatedBy: loggedUserName,
    };

    onSave(payload);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs cursor-pointer"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 12 }}
            transition={{ duration: 0.18 }}
            className="relative w-full max-w-5xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-10 my-4 flex flex-col max-h-[92vh]"
          >
            {/* Cabeçalho */}
            <div className="bg-slate-900 px-5 py-4 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                  <ClipboardCheck size={20} />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base sm:text-lg font-bold tracking-tight truncate">
                    {editingEntry ? 'Editar Lançamento — Dados de Qualidade' : 'Novo Lançamento — Dados de Qualidade'}
                  </h2>
                  <p className="text-xs text-slate-300 truncate">
                    Registro completo de ocorrências, análise técnica, ação corretiva e resposta ao cliente
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                title="Fechar"
                aria-label="Fechar"
              >
                <X size={18} />
              </button>
            </div>

            {/* Corpo do formulário */}
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 bg-slate-50/50">
              {validationError && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center gap-2.5">
                  <AlertTriangle size={16} className="text-red-600 shrink-0" />
                  <span>{validationError}</span>
                </div>
              )}

              {/* SEÇÃO 1: IDENTIFICAÇÃO E RASTREABILIDADE (COLUNAS A - G) */}
              <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Calendar size={16} className="text-teal-700" />
                    <h3 className="text-sm font-bold text-slate-900">
                      1. Identificação &amp; Rastreabilidade
                    </h3>
                  </div>
                  <span className="text-xs text-slate-500">
                    Data · Solicitante · OP · Produto
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Data (Col C) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Data <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="date"
                      value={data}
                      onChange={(e) => handleDateChange(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                  </div>

                  {/* Mês Número (Col A) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mês (Nº)
                    </label>
                    <input
                      type="text"
                      value={mesNumero}
                      onChange={(e) => setMesNumero(e.target.value)}
                      placeholder="Ex.: 12"
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-mono tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                  </div>

                  {/* Mês Nome (Col D) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Mês (Extenso)
                    </label>
                    <select
                      value={mesNome}
                      onChange={(e) => setMesNome(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600 capitalize"
                    >
                      <option value="">Selecione...</option>
                      {PT_BR_MONTH_NAMES.map((m) => (
                        <option key={m} value={m}>
                          {m.charAt(0).toUpperCase() + m.slice(1)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Ano (Col E) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ano
                    </label>
                    <input
                      type="text"
                      value={ano}
                      onChange={(e) => setAno(e.target.value)}
                      placeholder="Ex.: 2026"
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-mono tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                  </div>

                  {/* Solicitante (Col B) */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Solicitante <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      list="quality-requesters-list"
                      value={solicitante}
                      onChange={(e) => setSolicitante(e.target.value)}
                      placeholder="Ex.: Qualidade Curitiba, Qualidade Manaus, cliente..."
                      required
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                    <datalist id="quality-requesters-list">
                      {requesterOptions.map((opt) => (
                        <option key={opt} value={opt} />
                      ))}
                    </datalist>
                  </div>

                  {/* Ordem de produção (Col F) */}
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ordem de produção (OP)
                    </label>
                    <input
                      type="text"
                      value={ordemProducao}
                      onChange={(e) => setOrdemProducao(e.target.value)}
                      placeholder="Ex.: 53649"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                  </div>

                  {/* DESCRIÇÃO (Col G) */}
                  <div className="sm:col-span-2 lg:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Descrição do Produto / Material
                    </label>
                    <input
                      type="text"
                      list="quality-products-list"
                      value={descricaoProduto}
                      onChange={(e) => setDescricaoProduto(e.target.value)}
                      placeholder='Ex.: STRETCH FIL. 3"500X19 MAQ ATX/50 LIQ - MANAUS'
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                    <datalist id="quality-products-list">
                      {productOptions.map((opt) => (
                        <option key={opt} value={opt} />
                      ))}
                    </datalist>
                  </div>
                </div>
              </section>

              {/* SEÇÃO 2: DADOS DA OCORRÊNCIA E CONVERSÃO (COLUNAS H - O) */}
              <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <Hash size={16} className="text-teal-700" />
                    <h3 className="text-sm font-bold text-slate-900">
                      2. Detalhes da Ocorrência &amp; Conversão
                    </h3>
                  </div>
                  <span className="text-xs text-slate-500">
                    Código · Descrição · Jumbos · Pallet · Máquina
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Ocorrência - Código (Col H) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ocorrência (Código)
                    </label>
                    <select
                      value={ocorrenciaCodigo}
                      onChange={(e) => handleCodeChange(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    >
                      <option value="">Selecionar código...</option>
                      {QUALITY_OCCURRENCE_CATALOG.map((item) => (
                        <option key={item.code} value={item.code}>
                          {item.code} — {item.description}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Descrição da Ocorrência (Col I) */}
                  <div className="sm:col-span-1 lg:col-span-3">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Descrição da Ocorrência <span className="text-red-600">*</span>
                    </label>
                    <input
                      type="text"
                      list="quality-occurrence-desc-list"
                      value={descricaoOcorrencia}
                      onChange={(e) => handleDescriptionSelect(e.target.value)}
                      placeholder="Selecione na lista ou digite a descrição da ocorrência"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                    <datalist id="quality-occurrence-desc-list">
                      {QUALITY_OCCURRENCE_CATALOG.map((item) => (
                        <option key={item.code} value={item.description} />
                      ))}
                    </datalist>
                  </div>

                  {/* Resumo da Ocorrência (Col J) */}
                  <div className="sm:col-span-2 lg:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Resumo da Ocorrência
                    </label>
                    <textarea
                      rows={2}
                      value={resumoOcorrencia}
                      onChange={(e) => setResumoOcorrencia(e.target.value)}
                      placeholder="Descreva o relato do problema observado no material ou processo..."
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600 resize-y"
                    />
                  </div>

                  {/* Qtde de Jumbos (Col K) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Qtde de Jumbos
                    </label>
                    <input
                      type="text"
                      value={qtdeJumbos}
                      onChange={(e) => setQtdeJumbos(e.target.value)}
                      placeholder="Ex.: 1"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                  </div>

                  {/* Nº DO PALLET (Col L) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nº do Pallet
                    </label>
                    <input
                      type="text"
                      value={numeroPallet}
                      onChange={(e) => setNumeroPallet(e.target.value)}
                      placeholder="Ex.: 05, 17, 18"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                  </div>

                  {/* Fornecedor (Col M) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Fornecedor
                    </label>
                    <input
                      type="text"
                      list="quality-suppliers-list"
                      value={fornecedor}
                      onChange={(e) => setFornecedor(e.target.value)}
                      placeholder="Ex.: MANAUS"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                    <datalist id="quality-suppliers-list">
                      {supplierOptions.map((opt) => (
                        <option key={opt} value={opt} />
                      ))}
                    </datalist>
                  </div>

                  {/* Número (Col N) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Número (Máquina)
                    </label>
                    <input
                      type="text"
                      list="quality-machine-numbers-list"
                      value={numeroMaquina}
                      onChange={(e) => handleMachineNumberChange(e.target.value)}
                      placeholder="Ex.: 10, 11, 12, 51, 53, 54"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                    <datalist id="quality-machine-numbers-list">
                      {Object.keys(QUALITY_MACHINE_NUMBER_MAP).map((num) => (
                        <option key={num} value={num}>
                          {QUALITY_MACHINE_NUMBER_MAP[num]}
                        </option>
                      ))}
                    </datalist>
                  </div>

                  {/* Máquina Convertida (Col O) */}
                  <div className="sm:col-span-2 lg:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Máquina Convertida
                    </label>
                    <input
                      type="text"
                      list="quality-machines-list"
                      value={maquinaConvertida}
                      onChange={(e) => setMaquinaConvertida(e.target.value)}
                      placeholder="Ex.: LRF-0010 (HP), LRF-0054 (REBOMIL)..."
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                    <datalist id="quality-machines-list">
                      {machineOptions.map((opt) => (
                        <option key={opt} value={opt} />
                      ))}
                    </datalist>
                  </div>
                </div>
              </section>

              {/* SEÇÃO 3: TRATAMENTO DA QUALIDADE & RESPOSTA AO CLIENTE (COLUNAS P - X) */}
              <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <FileText size={16} className="text-teal-700" />
                    <h3 className="text-sm font-bold text-slate-900">
                      3. Tratamento da Qualidade &amp; Resposta ao Cliente
                    </h3>
                  </div>
                  <span className="text-xs text-slate-500">
                    Análise · Causa Raiz · Ação · Prazo · Status
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Análise da Qualidade (Col P) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Análise da Qualidade
                    </label>
                    <textarea
                      rows={3}
                      value={analiseQualidade}
                      onChange={(e) => setAnaliseQualidade(e.target.value)}
                      placeholder={QUALITY_FIELD_GUIDANCE.analiseQualidade}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600 resize-y"
                    />
                  </div>

                  {/* Causa Raiz (Col Q) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Causa Raiz
                    </label>
                    <textarea
                      rows={3}
                      value={causaRaiz}
                      onChange={(e) => setCausaRaiz(e.target.value)}
                      placeholder={QUALITY_FIELD_GUIDANCE.causaRaiz}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600 resize-y"
                    />
                  </div>

                  {/* Ação Corretiva / Preventiva (Col R) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ação Corretiva / Preventiva
                    </label>
                    <textarea
                      rows={3}
                      value={acaoCorretivaPreventiva}
                      onChange={(e) => setAcaoCorretivaPreventiva(e.target.value)}
                      placeholder={QUALITY_FIELD_GUIDANCE.acaoCorretivaPreventiva}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600 resize-y"
                    />
                  </div>

                  {/* Resposta ao Cliente (Col S) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Resposta ao Cliente
                    </label>
                    <textarea
                      rows={3}
                      value={respostaCliente}
                      onChange={(e) => setRespostaCliente(e.target.value)}
                      placeholder={QUALITY_FIELD_GUIDANCE.respostaCliente}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600 resize-y"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 pt-1">
                  {/* Responsável pela Resposta (Col T) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Responsável pela Resposta
                    </label>
                    <input
                      type="text"
                      list="quality-responsibles-list"
                      value={responsavelResposta}
                      onChange={(e) => setResponsavelResposta(e.target.value)}
                      placeholder="Nome do responsável"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                    <datalist id="quality-responsibles-list">
                      {responsibleOptions.map((opt) => (
                        <option key={opt} value={opt} />
                      ))}
                    </datalist>
                  </div>

                  {/* Prazo para Resposta (Col U) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Prazo para Resposta
                    </label>
                    <input
                      type="date"
                      value={prazoResposta}
                      onChange={(e) => setPrazoResposta(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                  </div>

                  {/* Data da Resposta (Col V) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Data da Resposta
                    </label>
                    <input
                      type="date"
                      value={dataResposta}
                      onChange={(e) => setDataResposta(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                  </div>

                  {/* Status (Col W) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    >
                      {QUALITY_STATUS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Evidência / Anexo (Col X) */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                      <Paperclip size={12} className="text-slate-500" />
                      <span>Evidência / Anexo</span>
                    </label>
                    <input
                      type="text"
                      value={evidenciaAnexo}
                      onChange={(e) => setEvidenciaAnexo(e.target.value)}
                      placeholder="Ex.: 02. FMQ-028, laudo..."
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                    />
                  </div>
                </div>

                <div className="flex items-start gap-2 text-xs text-slate-500 pt-1">
                  <Info size={14} className="text-slate-400 shrink-0 mt-0.5" />
                  <span>
                    Ao selecionar o <strong>Código da Ocorrência</strong> ou o <strong>Número da Máquina</strong>, a descrição correspondente é preenchida automaticamente conforme a base de qualidade.
                  </span>
                </div>
              </section>
            </form>

            {/* Rodapé fixo de ações */}
            <div className="px-5 py-3.5 bg-white border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                className="px-5 py-2.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-sm transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                {editingEntry ? <Save size={15} /> : <CheckCircle2 size={15} />}
                <span>{editingEntry ? 'Salvar Alterações' : 'Salvar Lançamento de Qualidade'}</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
