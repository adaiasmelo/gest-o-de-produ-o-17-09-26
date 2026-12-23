import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Award, AlertTriangle, CheckCircle2, XCircle, Clock, FileText,
  ShieldAlert, ChevronLeft, ChevronRight, Maximize2, Minimize2,
  X, Scale, Gauge, Flame, Wrench, Sparkles, AlertOctagon,
  Check, Play, Pause, RotateCcw, MonitorPlay, Download,
  Smartphone, HardHat, Ban, FileSpreadsheet, UserX, Droplets,
  CreditCard, ShoppingBasket, TrendingUp, LogOut, Calculator,
  Target, Users, Percent
} from 'lucide-react';
import { exportBonusRulesPptx } from '../utils/exportPresentationPptx';

interface BonusRulesPresentationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface SlideData {
  id: number;
  category: string;
  badgeColor: string;
  title: string;
  subtitle: string;
  content: React.ReactNode;
}

export const BonusRulesPresentationModal: React.FC<BonusRulesPresentationModalProps> = ({
  isOpen,
  onClose
}) => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isAutoplay, setIsAutoplay] = useState(false);
  const [isDownloadingPptx, setIsDownloadingPptx] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleDownloadPptx = async () => {
    try {
      setIsDownloadingPptx(true);
      await exportBonusRulesPptx();
    } catch (err) {
      console.error('Erro ao gerar PowerPoint:', err);
    } finally {
      setIsDownloadingPptx(false);
    }
  };

  const slides: SlideData[] = [
    // SLIDE 1: INTRODUÇÃO
    {
      id: 1,
      category: 'Programa de Excelência',
      badgeColor: 'bg-amber-100 text-amber-800 border-amber-300',
      title: 'Gestão de Bônus de Produção',
      subtitle: 'Manual Completo de Regras, Metas Operacionais e Critérios · Vigência: a partir de 01/11/2026 (Ciclo Nov/2026+)',
      content: (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch w-full py-1">
          {/* Coluna Esquerda: Visão Geral e Indicadores */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-4 bg-white/70 p-6 xl:p-8 rounded-3xl border border-slate-200/90 shadow-2xs">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-800 text-xs font-black uppercase tracking-wider">
                <Sparkles className="w-4 h-4 text-amber-600" />
                Transparência & Mérito · Vigência: 01/11/2026+
              </div>
              <h3 className="text-2xl xl:text-4xl font-black text-slate-900 tracking-tight leading-snug">
                Reconhecer quem entrega <span className="text-amber-600 underline decoration-amber-400">performance real</span> com disciplina e qualidade.
              </h3>
              <p className="text-slate-700 text-base xl:text-lg leading-relaxed font-normal">
                O programa de bonificação da fábrica foi estruturado para recompensar a eficiência operacional nas condições reais de cada turno, equilibrando produtividade, redução de perdas técnicas e pontualidade da equipe.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-3">
              <div className="p-4 xl:p-5 rounded-2xl bg-slate-50 border border-slate-200 shadow-2xs text-center">
                <div className="text-3xl xl:text-4xl font-black text-amber-600">R$ 250 / 300</div>
                <div className="text-xs sm:text-sm text-slate-700 mt-1 font-bold">Auxiliar / Operador (+Cesta)</div>
              </div>
              <div className="p-4 xl:p-5 rounded-2xl bg-slate-50 border border-slate-200 shadow-2xs text-center">
                <div className="text-3xl xl:text-4xl font-black text-emerald-600">8 Critérios</div>
                <div className="text-xs sm:text-sm text-slate-700 mt-1 font-bold">Matriz com Teto Fixo</div>
              </div>
              <div className="p-4 xl:p-5 rounded-2xl bg-slate-50 border border-slate-200 shadow-2xs text-center">
                <div className="text-3xl xl:text-4xl font-black text-blue-600">100%</div>
                <div className="text-xs sm:text-sm text-slate-700 mt-1 font-bold">Soma Oficial dos Pesos</div>
              </div>
            </div>
          </div>

          {/* Coluna Direita: 4 Pilares + Matriz 100% */}
          <div className="lg:col-span-5 bg-white p-6 xl:p-8 rounded-3xl border border-slate-200 shadow-xs flex flex-col justify-between space-y-3">
            <div className="text-sm font-black text-slate-500 uppercase tracking-wider flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-600" />
              Os 4 Pilares &amp; Matriz de 100%
            </div>

            <div className="flex items-start gap-3.5 p-3.5 xl:p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="w-8 h-8 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 font-black text-sm shadow-xs">
                1
              </div>
              <div>
                <div className="text-sm xl:text-base font-bold text-slate-900">Matriz 100% com Tetos por Critério</div>
                <div className="text-xs xl:text-sm text-slate-600 mt-0.5">8 critérios somando 100%: bateu o teto de um critério, os descontos nele travam no limite.</div>
              </div>
            </div>

            <div className="flex items-start gap-3.5 p-3.5 xl:p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 font-black text-sm shadow-xs">
                2
              </div>
              <div>
                <div className="text-sm xl:text-base font-bold text-slate-900">Refugo Eco A (10%) &amp; Eco B (10%)</div>
                <div className="text-xs xl:text-sm text-slate-600 mt-0.5">Isentos até 8%. Entre 8% e 10% descontam proporcionalmente; em 10% param no teto.</div>
              </div>
            </div>

            <div className="flex items-start gap-3.5 p-3.5 xl:p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 font-black text-sm shadow-xs">
                3
              </div>
              <div>
                <div className="text-sm xl:text-base font-bold text-slate-900">Paradas de Máquina (Teto 20%)</div>
                <div className="text-xs xl:text-sm text-slate-600 mt-0.5">Limpeza até 30 min é isenta; passou de 30 min desconta 0,5%/min até o máximo de 20%.</div>
              </div>
            </div>

            <div className="flex items-start gap-3.5 p-3.5 xl:p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 font-black text-sm shadow-xs">
                4
              </div>
              <div>
                <div className="text-sm xl:text-base font-bold text-slate-900">Segurança, Qualidade, RH &amp; Apontamento</div>
                <div className="text-xs xl:text-sm text-slate-600 mt-0.5">Faltas, atestados, atrasos não justificados e faltas graves zeram 100% do bônus.</div>
              </div>
            </div>
          </div>
        </div>
      )
    },

    // SLIDE 2: COMPARATIVO POR FUNÇÃO & CESTA BÁSICA (VR ALIMENTAÇÃO)
    {
      id: 2,
      category: 'Benefícios & VR Alimentação',
      badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      title: 'Comparativo de Metas por Função & Cesta Básica',
      subtitle: 'Evolução dos Valores de Bonificação e Saldo Total Creditado no Cartão VR Alimentação (Vigência: 01/11/2026+)',
      content: (
        <div className="space-y-4 w-full py-1">
          {/* Banner explicativo: Cesta Básica de R$ 236,00 + Nova Meta = Cartão VR */}
          <div className="p-4 xl:p-5 rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 border border-emerald-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-2xs">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <ShoppingBasket className="w-6 h-6" />
              </div>
              <div>
                <div className="text-sm xl:text-base font-black text-slate-900 flex items-center gap-2">
                  <span>CESTA BÁSICA PADRONIZADA: R$ 236,00 PARA TODOS OS COLABORADORES</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black uppercase tracking-wider">Benefício Fixo</span>
                </div>
                <p className="text-xs sm:text-sm xl:text-base text-slate-700 mt-1 leading-relaxed font-medium">
                  A nova meta atingida no mês é somada à cesta básica fixa (<strong>R$ 236,00</strong>). O valor total resultante cai direto no cartão <strong>VR Alimentação</strong> do colaborador!
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0 bg-white/95 px-4 py-2.5 rounded-xl border border-emerald-300 shadow-2xs">
              <CreditCard className="w-5 h-5 text-emerald-600" />
              <div className="text-right">
                <div className="text-[11px] uppercase font-bold text-slate-500">Crédito Mensal</div>
                <div className="font-black text-emerald-700 text-base">VR Alimentação</div>
              </div>
            </div>
          </div>

          {/* Tabela Comparativa Exata (3 Linhas Padronizadas) */}
          <div className="overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs md:text-sm font-black uppercase tracking-wider text-slate-700">
                    <th className="py-3.5 px-4">Função</th>
                    <th className="py-3.5 px-4">Setor</th>
                    <th className="py-3.5 px-4 text-center">Meta Antiga</th>
                    <th className="py-3.5 px-4 text-center bg-amber-50/80 text-amber-900 border-x border-amber-200">Nova Meta</th>
                    <th className="py-3.5 px-4 text-center text-emerald-800" colSpan={2}>Aumento</th>
                    <th className="py-3.5 px-4 text-center text-slate-800 bg-slate-100/80">Cesta Básica</th>
                    <th className="py-3.5 px-4 text-center bg-emerald-700 text-white font-black">Total no Cartão VR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm md:text-base">
                  {/* Linha 1: Aux. de Produção */}
                  <tr className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-4 px-4 font-black text-slate-900">Aux. de Produção</td>
                    <td className="py-4 px-4 font-bold text-slate-700">Extrusão/ Fita</td>
                    <td className="py-4 px-4 text-center text-slate-500 font-semibold">R$ 100,00</td>
                    <td className="py-4 px-4 text-center font-black text-amber-700 bg-amber-50/50 border-x border-amber-200">R$ 250,00</td>
                    <td className="py-4 px-3 text-center font-black text-emerald-600">+ R$ 150,00</td>
                    <td className="py-4 px-3 text-center font-black text-emerald-700">+ 150,0%</td>
                    <td className="py-4 px-4 text-center font-bold text-slate-700 bg-slate-50/60">+ R$ 236,00</td>
                    <td className="py-4 px-4 text-center font-black text-emerald-800 bg-emerald-50/90 text-base md:text-lg">
                      R$ 486,00
                    </td>
                  </tr>

                  {/* Linha 2: Op. de Extrusora */}
                  <tr className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-4 px-4 font-black text-slate-900">Op. de Extrusora</td>
                    <td className="py-4 px-4 font-bold text-slate-700">Extrusão</td>
                    <td className="py-4 px-4 text-center text-slate-500 font-semibold">R$ 200,00</td>
                    <td className="py-4 px-4 text-center font-black text-blue-700 bg-blue-50/50 border-x border-blue-200">R$ 300,00</td>
                    <td className="py-4 px-3 text-center font-black text-emerald-600">+ R$ 100,00</td>
                    <td className="py-4 px-3 text-center font-black text-emerald-700">+ 50,0%</td>
                    <td className="py-4 px-4 text-center font-bold text-slate-700 bg-slate-50/60">+ R$ 236,00</td>
                    <td className="py-4 px-4 text-center font-black text-blue-800 bg-blue-50/90 text-base md:text-lg">
                      R$ 536,00
                    </td>
                  </tr>

                  {/* Linha 3: Operador I */}
                  <tr className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-4 px-4 font-black text-slate-900">Operador I</td>
                    <td className="py-4 px-4 font-bold text-slate-700">Corte de Fita</td>
                    <td className="py-4 px-4 text-center text-slate-500 font-semibold">R$ 150,00</td>
                    <td className="py-4 px-4 text-center font-black text-blue-700 bg-blue-50/50 border-x border-blue-200">R$ 300,00</td>
                    <td className="py-4 px-3 text-center font-black text-emerald-600">+ R$ 150,00</td>
                    <td className="py-4 px-3 text-center font-black text-emerald-700">+ 100,0%</td>
                    <td className="py-4 px-4 text-center font-bold text-slate-700 bg-slate-50/60">+ R$ 236,00</td>
                    <td className="py-4 px-4 text-center font-black text-blue-800 bg-blue-50/90 text-base md:text-lg">
                      R$ 536,00
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Cards de Resumo Rápido para Facilitar a Explicação */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="p-4 xl:p-5 rounded-2xl bg-amber-50/80 border border-amber-300 flex items-center justify-between shadow-2xs">
              <div className="space-y-1">
                <span className="text-xs xl:text-sm font-black uppercase text-amber-900 tracking-wider">Auxiliares de Produção (Todos os Setores)</span>
                <div className="text-sm xl:text-base text-slate-800 font-medium">Bônus Meta: <strong>R$ 250</strong> + Cesta Básica: <strong>R$ 236</strong></div>
              </div>
              <div className="text-right">
                <div className="text-xs font-bold text-slate-600 uppercase">Total no Cartão VR</div>
                <div className="text-2xl xl:text-3xl font-black text-amber-700">R$ 486,00</div>
              </div>
            </div>

            <div className="p-4 xl:p-5 rounded-2xl bg-blue-50/80 border border-blue-300 flex items-center justify-between shadow-2xs">
              <div className="space-y-1">
                <span className="text-xs xl:text-sm font-black uppercase text-blue-900 tracking-wider">Operadores I (Extrusão & Corte)</span>
                <div className="text-sm xl:text-base text-slate-800 font-medium">Bônus Meta: <strong>R$ 300</strong> + Cesta Básica: <strong>R$ 236</strong></div>
              </div>
              <div className="text-right">
                <div className="text-xs font-bold text-slate-600 uppercase">Total no Cartão VR</div>
                <div className="text-2xl xl:text-3xl font-black text-blue-700">R$ 536,00</div>
              </div>
            </div>
          </div>
        </div>
      )
    },

    // SLIDE 3: MATRIZ OFICIAL DOS 8 CRITÉRIOS E PESOS (TOTAL = 100%)
    {
      id: 3,
      category: 'Matriz Oficial (Peso = 100%)',
      badgeColor: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      title: 'Matriz dos 8 Critérios de Avaliação & Tetos (100%)',
      subtitle: 'Distribuição Oficial dos Pesos Máximos de Desconto + Assiduidade · Vigência: a partir de 01/11/2026 (Ciclo Nov/2026+)',
      content: (
        <div className="space-y-3.5 w-full py-1">
          <div className="overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs xl:text-sm">
                <thead>
                  <tr className="bg-emerald-900 text-white font-black uppercase tracking-wider text-[11px] xl:text-xs">
                    <th className="py-2.5 px-4">Critério de Avaliação</th>
                    <th className="py-2.5 px-4">Regra Aplicada e Limite de Desconto</th>
                    <th className="py-2.5 px-4 text-center w-28">Peso Máx.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs xl:text-sm">
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-4 font-black text-slate-900">1. RH</td>
                    <td className="py-2 px-4 text-slate-700">Atendimento aos processos administrativos, saídas e atrasos justificados (teto fixo no critério).</td>
                    <td className="py-2 px-4 text-center font-black text-emerald-800 bg-emerald-50/70">10%</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-4 font-black text-slate-900">2. Refugo Eco A</td>
                    <td className="py-2 px-4 text-slate-700">Isento até 8,0%. Entre 8,0% e 10,0%: desconto proporcional (0,5%/décimo); em ≥ 10% para no teto.</td>
                    <td className="py-2 px-4 text-center font-black text-emerald-800 bg-emerald-50/70">10%</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-4 font-black text-slate-900">3. Refugo Eco B</td>
                    <td className="py-2 px-4 text-slate-700">Eco BP + Borra (Eco BM isento). Isento até 8,0%; proporcional de 8,0% a 10,0%; em ≥ 10% para no teto.</td>
                    <td className="py-2 px-4 text-center font-black text-emerald-800 bg-emerald-50/70">10%</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-4 font-black text-slate-900">4. Paradas de Máquina</td>
                    <td className="py-2 px-4 text-slate-700">Limpeza até 30 min = isenta; acima de 30 min desconta 0,5% por minuto excedente até o teto máximo.</td>
                    <td className="py-2 px-4 text-center font-black text-amber-900 bg-amber-50/80">20%</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-4 font-black text-slate-900">5. Segurança</td>
                    <td className="py-2 px-4 text-slate-700">Infrações de segurança e não uso obrigatório de EPIs (1ª ocorrência até o teto; grave = 100%).</td>
                    <td className="py-2 px-4 text-center font-black text-emerald-800 bg-emerald-50/70">10%</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-4 font-black text-slate-900">6. Qualidade</td>
                    <td className="py-2 px-4 text-slate-700">Não conformidades técnicas, reclamações internas, matéria-prima molhada e retrabalho.</td>
                    <td className="py-2 px-4 text-center font-black text-amber-900 bg-amber-50/80">20%</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-4 font-black text-slate-900">7. Erro Operacional</td>
                    <td className="py-2 px-4 text-slate-700">Devoluções externas, desperdício ou falhas na operação.</td>
                    <td className="py-2 px-4 text-center font-black text-emerald-800 bg-emerald-50/70">10%</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-4 font-black text-slate-900">8. Mau Preenchimento</td>
                    <td className="py-2 px-4 text-slate-700">Erros, omissões ou rasuras no apontamento diário de produção.</td>
                    <td className="py-2 px-4 text-center font-black text-emerald-800 bg-emerald-50/70">10%</td>
                  </tr>
                  <tr className="bg-lime-100/90 border-t-2 border-emerald-700 font-black text-slate-900">
                    <td className="py-2.5 px-4 text-sm uppercase" colSpan={2}>Total Oficial da Matriz de Descontos (Soma dos 8 Critérios)</td>
                    <td className="py-2.5 px-4 text-center text-base text-emerald-950">100%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="p-3.5 xl:p-4 rounded-2xl bg-rose-50 border-2 border-rose-300 flex items-center gap-3 shadow-2xs">
            <AlertTriangle className="w-6 h-6 text-rose-600 shrink-0" />
            <p className="text-xs sm:text-sm xl:text-base text-rose-950 font-bold leading-snug">
              ATENÇÃO: Faltas, atestados, atrasos não justificados, uso de celular durante o horário de trabalho (falta grave: -100% + advertência), bem como faltas graves de segurança ou medidas disciplinares perdem 100% do bônus. Regra vigente a partir de 01/11/2026.
            </p>
          </div>
        </div>
      )
    },

    // SLIDE 4: CONDIÇÃO DA MÁQUINA & QUILO-HORA (EXTRUSÃO)
    {
      id: 4,
      category: 'Extrusão (Cast 1 e Cast 2)',
      badgeColor: 'bg-blue-100 text-blue-800 border-blue-300',
      title: 'A Meta Baseada nas Condições Reais do Turno',
      subtitle: 'Aferição Dinâmica em Quilo-Hora (kg/h) em Função do Material e Velocidade',
      content: (
        <div className="space-y-4 w-full py-1">
          <div className="p-4 xl:p-5 rounded-2xl bg-blue-50 border border-blue-200 flex items-start gap-3.5 shadow-2xs">
            <Gauge className="w-6 h-6 text-blue-600 shrink-0 mt-0.5" />
            <p className="text-sm xl:text-base text-blue-950 leading-relaxed font-medium">
              <strong>Regra Fundamental:</strong> Um turno pode estar rodando um material mais pesado, outro turno um material mais leve, ou a velocidade da máquina pode ter sido ajustada pelo processo. Por isso, <strong>a meta é sempre vinculada aos kg/h reais que a máquina está rodando naquele turno de 12 horas</strong> com tolerância oficial de perdas fixada em <strong>8,0%</strong>.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 xl:gap-6">
            <div className="p-6 xl:p-7 rounded-3xl bg-white border border-slate-200 shadow-2xs space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs xl:text-sm font-black uppercase text-amber-700 tracking-wider">Cast 1 (Exemplo Prático)</span>
                <span className="px-3 py-1 rounded-full bg-slate-100 text-xs font-bold text-slate-700">Alta Velocidade</span>
              </div>
              <div className="text-3xl xl:text-4xl font-black text-slate-900">1.000 kg/h</div>
              <div className="text-sm xl:text-base text-slate-700 leading-relaxed font-medium">
                Material tipo <strong>Stretch LC3</strong> rodando a 1.000 kg/h durante o turno de 12 horas.
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-sm xl:text-base">
                <div className="flex justify-between text-slate-700">
                  <span>Produção Teórica Bruta (12h):</span>
                  <span className="font-bold text-slate-900">12.000 Kg</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Tolerância de Perdas (8,0%):</span>
                  <span className="font-bold text-amber-700">- 960 Kg</span>
                </div>
                <div className="flex justify-between text-emerald-700 font-black border-t border-slate-200 pt-2 text-base xl:text-lg">
                  <span>Meta Líquida a Produzir:</span>
                  <span>11.040 Kg</span>
                </div>
              </div>
            </div>

            <div className="p-6 xl:p-7 rounded-3xl bg-white border border-slate-200 shadow-2xs space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs xl:text-sm font-black uppercase text-blue-700 tracking-wider">Cast 2 (Exemplo Prático)</span>
                <span className="px-3 py-1 rounded-full bg-slate-100 text-xs font-bold text-slate-700">Material Padrão / ATX</span>
              </div>
              <div className="text-3xl xl:text-4xl font-black text-slate-900">850 kg/h</div>
              <div className="text-sm xl:text-base text-slate-700 leading-relaxed font-medium">
                Material tipo <strong>Stretch LC2 / ATX</strong> rodando a 850 kg/h no turno de 12 horas.
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-sm xl:text-base">
                <div className="flex justify-between text-slate-700">
                  <span>Produção Teórica Bruta (12h):</span>
                  <span className="font-bold text-slate-900">10.200 Kg</span>
                </div>
                <div className="flex justify-between text-slate-700">
                  <span>Tolerância de Perdas (8,0%):</span>
                  <span className="font-bold text-amber-700">- 816 Kg</span>
                </div>
                <div className="flex justify-between text-emerald-700 font-black border-t border-slate-200 pt-2 text-base xl:text-lg">
                  <span>Meta Líquida a Produzir:</span>
                  <span>9.384 Kg</span>
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-2 text-sm text-slate-700 font-medium">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              Quando há paradas justificadas, a meta líquida do turno é recalculada proporcionalmente às horas úteis (Meta Ajustada).
            </span>
            <span className="font-mono text-slate-600 font-bold">12 Horas por Turno (Diurno / Noturno)</span>
          </div>
        </div>
      )
    },

    // SLIDE 5: META PROPORCIONAL DIÁRIA & O QUE FALTA NO DIA
    {
      id: 5,
      category: 'Meta Proporcional Diária',
      badgeColor: 'bg-cyan-100 text-cyan-800 border-cyan-300',
      title: 'Meta Ajustada Diária & O Que Falta no Dia',
      subtitle: 'Como as Paradas Abatem a Meta do Turno e Como é Apurado o Déficit Diário (O Tanto que Falta)',
      content: (
        <div className="space-y-3.5 xl:space-y-4 w-full py-1">
          {/* Banner de Conceito */}
          <div className="p-4 rounded-2xl bg-cyan-50 border border-cyan-300 flex items-start gap-3.5 shadow-2xs">
            <Target className="w-6 h-6 text-cyan-700 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm xl:text-base text-cyan-950 leading-relaxed font-medium">
              <strong>Justiça Operacional no Dia:</strong> A empresa não cobra o tempo em que a máquina ficou parada por manutenção, queda de energia ou processo. Todo dia, a Meta Nominal vira <strong>Meta Ajustada</strong> pelas horas úteis. Se produzir menos que a Meta Ajustada, apura-se exatamente <strong>o tanto que faltou</strong> (<code className="bg-white px-1.5 py-0.5 rounded border border-cyan-200 font-bold">Falta = Meta Ajustada - Produzido</code>) e o percentual correspondente (<code className="bg-white px-1.5 py-0.5 rounded border border-cyan-200 font-bold">% = Falta ÷ Meta Ajustada</code>).
            </div>
          </div>

          {/* 3 Cards de Setores com Exemplos Diários */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 xl:gap-4">
            {/* Extrusão Cast */}
            <div className="p-4 xl:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase text-blue-700 tracking-wider">1. Extrusão (Cast 1 e 2)</span>
                  <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 text-[11px] font-bold">12h • Kg</span>
                </div>
                <div className="p-2 rounded-xl bg-slate-900 text-amber-300 font-mono text-[11px] xl:text-xs font-bold">
                  Meta Ajustada = (kg/h × Horas Úteis) × 92%
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Paradas de manutenção, energia e processo abatem 100%. Limpeza abate até <strong>30 min</strong> por evento.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="font-black text-slate-800">Exemplo no Dia (Cast 1 · 1.000 kg/h):</div>
                <div className="text-slate-600">• 60m manut. + 25m limp. = <strong>10,58h úteis</strong></div>
                <div className="text-slate-700">• Meta Ajustada: <strong>9.736 kg</strong></div>
                <div className="text-slate-700">• Produzido Real: <strong>8.762 kg</strong></div>
                <div className="text-rose-700 font-black border-t border-slate-200 pt-1">
                  ➔ Faltaram 974 kg no dia (-10,0%)
                </div>
              </div>
            </div>

            {/* Reciclagem Erema */}
            <div className="p-4 xl:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase text-emerald-700 tracking-wider">2. Reciclagem (Erema 1)</span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-bold">12h (720m) • Kg</span>
                </div>
                <div className="p-2 rounded-xl bg-slate-900 text-emerald-300 font-mono text-[11px] xl:text-xs font-bold">
                  Meta Ajustada = Base 12h × (1 - Parados ÷ 720)
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Todas as paradas (Manutenção, Processo, Outros) abatem 100% da meta. Regra dos 30 min <strong>não se aplica</strong>.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="font-black text-slate-800">Exemplo no Dia (Base 6.000 kg):</div>
                <div className="text-slate-600">• 90 min parados (60m man. + 30m proc.)</div>
                <div className="text-slate-700">• Meta Ajustada: <strong>5.250 kg</strong></div>
                <div className="text-slate-700">• Produzido Real: <strong>4.987 kg</strong></div>
                <div className="text-rose-700 font-black border-t border-slate-200 pt-1">
                  ➔ Faltaram 263 kg no dia (-5,0%)
                </div>
              </div>
            </div>

            {/* Corte de Fita */}
            <div className="p-4 xl:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase text-purple-700 tracking-wider">3. Corte de Fita</span>
                  <span className="px-2 py-0.5 rounded-full bg-purple-50 text-purple-800 text-[11px] font-bold">8,4h (504m) • m²</span>
                </div>
                <div className="p-2 rounded-xl bg-slate-900 text-purple-300 font-mono text-[11px] xl:text-xs font-bold">
                  Meta Ajustada = Meta Nominal × (Horas Úteis ÷ 8,4h)
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Escala 5×2 (vigência 16/12): todas as paradas elegíveis abatem 100% dos 504 min úteis. Múltiplos jumbos são ponderados automaticamente.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="font-black text-slate-800">Exemplo no Dia (Ghezzi · 52.050 m²):</div>
                <div className="text-slate-600">• 50,4 min parados = <strong>7,56h úteis (90%)</strong></div>
                <div className="text-slate-700">• Meta Ajustada: <strong>46.845 m²</strong></div>
                <div className="text-slate-700">• Produzido Real: <strong>44.503 m²</strong></div>
                <div className="text-rose-700 font-black border-t border-slate-200 pt-1">
                  ➔ Faltaram 2.342 m² no dia (-5,0%)
                </div>
              </div>
            </div>
          </div>

          {/* Rodapé Explicativo: Compensação no Ciclo */}
          <div className="p-3.5 xl:p-4 rounded-2xl bg-emerald-50 border border-emerald-300 flex items-center gap-3 shadow-2xs text-xs sm:text-sm text-emerald-950 font-medium">
            <TrendingUp className="w-5 h-5 text-emerald-700 shrink-0" />
            <span>
              <strong>Compensação Diária Dentro do Mês:</strong> O saldo positivo dos dias em que você <strong>supera a meta</strong> compensa automaticamente eventuais dias abaixo! No fechamento, o sistema soma <strong>todas as Metas Ajustadas</strong> e <strong>toda a Produção Real</strong> do mês para calcular se faltou volume.
            </span>
          </div>
        </div>
      )
    },

    // SLIDE 6: DESCONTO PROPORCIONAL POR META NÃO BATIDA
    {
      id: 6,
      category: 'Regra de Déficit de Produção',
      badgeColor: 'bg-amber-100 text-amber-800 border-amber-300',
      title: 'Desconto Proporcional Quando a Meta Não é Batida',
      subtitle: 'Quanto Faltou (Kg ou m²) = Mesmo Percentual Descontado do Bônus • Proporcionalidade 1 para 1',
      content: (
        <div className="space-y-3.5 xl:space-y-4 w-full py-1">
          {/* Banner Superior: Regras + Fórmula */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
            <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 space-y-1">
                <div className="text-xs xl:text-sm font-black text-emerald-800 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Bateu a Meta = 0%</span>
                </div>
                <p className="text-[11px] xl:text-xs text-emerald-950 leading-relaxed font-medium">
                  Se <strong>Produzido Total ≥ Meta Ajustada Total</strong>, não há nenhum desconto de meta (<strong>R$ 0,00</strong> abatido).
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 space-y-1">
                <div className="text-xs xl:text-sm font-black text-amber-900 flex items-center gap-1.5">
                  <Percent className="w-4 h-4 shrink-0" />
                  <span>Desconto Proporcional</span>
                </div>
                <p className="text-[11px] xl:text-xs text-amber-950 leading-relaxed font-medium">
                  Faltou <strong>1%</strong> da meta? Desconta <strong>1%</strong> do bônus. Faltou <strong>5%</strong>? Desconta <strong>5%</strong>. Faltou <strong>10%</strong>? Desconta <strong>10%</strong>.
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-300 space-y-1">
                <div className="text-xs xl:text-sm font-black text-blue-900 flex items-center gap-1.5">
                  <ShoppingBasket className="w-4 h-4 shrink-0" />
                  <span>Misto &amp; Cesta Protegida</span>
                </div>
                <p className="text-[11px] xl:text-xs text-blue-950 leading-relaxed font-medium">
                  Se atuar em <strong>Kg e m²</strong> no mês, pondera pelos dias de cada setor. A <strong>Cesta de R$ 236</strong> não sofre desconto.
                </p>
              </div>
            </div>

            <div className="lg:col-span-4 p-3.5 xl:p-4 rounded-2xl bg-slate-900 text-white shadow-2xs flex flex-col justify-between space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono font-bold text-amber-400">
                <span>FÓRMULA DE CÁLCULO</span>
                <span>PASSO A PASSO</span>
              </div>
              <div className="space-y-1 font-mono text-[11px] xl:text-xs bg-slate-800/80 p-2.5 rounded-xl border border-slate-700">
                <div className="text-slate-200">1. Falta = Meta Ajustada - Produzido</div>
                <div className="text-amber-300 font-bold">2. % Desc = (Falta ÷ Meta Ajustada) × 100</div>
                <div className="text-emerald-400 font-bold">3. Abate R$ = Valor Base × % Desc</div>
              </div>
            </div>
          </div>

          {/* Tabela Prática de Exemplos (Kg e m², Operador R$ 300 e Auxiliar R$ 250) */}
          <div className="overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs xl:text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-black uppercase tracking-wider text-slate-700 text-[10px] xl:text-xs">
                    <th className="py-2.5 px-3">Cenário / Setor</th>
                    <th className="py-2.5 px-3 text-right">Meta Ajustada</th>
                    <th className="py-2.5 px-3 text-right">Produzido Real</th>
                    <th className="py-2.5 px-3 text-right text-rose-800">O Tanto que Faltou</th>
                    <th className="py-2.5 px-3 text-center bg-amber-50 text-amber-900">% Desconto</th>
                    <th className="py-2.5 px-3 text-right text-rose-700">Abate Op. (R$ 300)</th>
                    <th className="py-2.5 px-3 text-right text-amber-800">Abate Aux. (R$ 250)</th>
                    <th className="py-2.5 px-3 text-right bg-emerald-50 text-emerald-900 font-black">Bônus Op. (+Cesta R$ 236)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[11px] xl:text-xs font-medium">
                  <tr className="bg-emerald-50/50">
                    <td className="py-2.5 px-3 font-black text-emerald-800">Extrusão — Superou a meta</td>
                    <td className="py-2.5 px-3 text-right">200.000 kg</td>
                    <td className="py-2.5 px-3 text-right font-bold">204.500 kg</td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700">0 kg (+4,5 t)</td>
                    <td className="py-2.5 px-3 text-center font-black text-emerald-700 bg-emerald-100/50">0,0%</td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700">R$ 0,00</td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700">R$ 0,00</td>
                    <td className="py-2.5 px-3 text-right font-black text-emerald-800 bg-emerald-100/40">R$ 300,00 (VR: R$ 536)</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-bold text-slate-800">Extrusão — Faltou 1.500 kg</td>
                    <td className="py-2.5 px-3 text-right">150.000 kg</td>
                    <td className="py-2.5 px-3 text-right">148.500 kg</td>
                    <td className="py-2.5 px-3 text-right font-bold text-amber-700">1.500 kg</td>
                    <td className="py-2.5 px-3 text-center font-black text-amber-800 bg-amber-50/70">1,0%</td>
                    <td className="py-2.5 px-3 text-right font-bold text-rose-700">- R$ 3,00</td>
                    <td className="py-2.5 px-3 text-right font-bold text-amber-800">- R$ 2,50</td>
                    <td className="py-2.5 px-3 text-right font-black text-slate-900 bg-emerald-50/30">R$ 297,00 (VR: R$ 533)</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-bold text-slate-800">Corte de Fita — Faltaram 30.000 m²</td>
                    <td className="py-2.5 px-3 text-right">600.000 m²</td>
                    <td className="py-2.5 px-3 text-right">570.000 m²</td>
                    <td className="py-2.5 px-3 text-right font-bold text-amber-700">30.000 m²</td>
                    <td className="py-2.5 px-3 text-center font-black text-amber-800 bg-amber-50/70">5,0%</td>
                    <td className="py-2.5 px-3 text-right font-bold text-rose-700">- R$ 15,00</td>
                    <td className="py-2.5 px-3 text-right font-bold text-amber-800">- R$ 12,50</td>
                    <td className="py-2.5 px-3 text-right font-black text-slate-900 bg-emerald-50/30">R$ 285,00 (VR: R$ 521)</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-bold text-slate-800">Extrusão — Faltaram 12.000 kg</td>
                    <td className="py-2.5 px-3 text-right">120.000 kg</td>
                    <td className="py-2.5 px-3 text-right">108.000 kg</td>
                    <td className="py-2.5 px-3 text-right font-bold text-rose-700">12.000 kg</td>
                    <td className="py-2.5 px-3 text-center font-black text-rose-700 bg-amber-50/70">10,0%</td>
                    <td className="py-2.5 px-3 text-right font-bold text-rose-700">- R$ 30,00</td>
                    <td className="py-2.5 px-3 text-right font-bold text-amber-800">- R$ 25,00</td>
                    <td className="py-2.5 px-3 text-right font-black text-slate-900 bg-emerald-50/30">R$ 270,00 (VR: R$ 506)</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-bold text-slate-800">Extrusão — Faltaram 30.000 kg</td>
                    <td className="py-2.5 px-3 text-right">150.000 kg</td>
                    <td className="py-2.5 px-3 text-right">120.000 kg</td>
                    <td className="py-2.5 px-3 text-right font-bold text-rose-700">30.000 kg</td>
                    <td className="py-2.5 px-3 text-center font-black text-rose-700 bg-amber-50/70">20,0%</td>
                    <td className="py-2.5 px-3 text-right font-bold text-rose-700">- R$ 60,00</td>
                    <td className="py-2.5 px-3 text-right font-bold text-amber-800">- R$ 50,00</td>
                    <td className="py-2.5 px-3 text-right font-black text-slate-900 bg-emerald-50/30">R$ 240,00 (VR: R$ 476)</td>
                  </tr>
                  <tr className="bg-rose-50/40 hover:bg-rose-50/60">
                    <td className="py-2.5 px-3 font-bold text-rose-900">Déficit Alto — Metade da meta</td>
                    <td className="py-2.5 px-3 text-right">120.000 kg</td>
                    <td className="py-2.5 px-3 text-right">60.000 kg</td>
                    <td className="py-2.5 px-3 text-right font-black text-rose-700">60.000 kg</td>
                    <td className="py-2.5 px-3 text-center font-black text-rose-800 bg-rose-100/70">50,0%</td>
                    <td className="py-2.5 px-3 text-right font-black text-rose-700">- R$ 150,00</td>
                    <td className="py-2.5 px-3 text-right font-black text-rose-700">- R$ 125,00</td>
                    <td className="py-2.5 px-3 text-right font-black text-rose-900 bg-rose-50/70">R$ 150,00 (VR: R$ 386)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 text-center font-medium">
            * O desconto por meta não batida soma-se aos 8 critérios da matriz (RH 10%, Eco A 10%, Eco B 10%, Paradas 20%, Segurança 10%, Qualidade 20%, Erro Op. 10%, Mau Preenchimento 10%), limitado a 100%.
          </div>
        </div>
      )
    },

    // SLIDE 7: REGRA DOS AUXILIARES & FÓRMULA FINAL DE FECHAMENTO
    {
      id: 7,
      category: 'Equipe de Apoio & Fechamento',
      badgeColor: 'bg-teal-100 text-teal-800 border-teal-300',
      title: 'Auxiliares (Base R$ 250) & Fórmula Completa do Mês',
      subtitle: 'Vínculo Automático por Máquina e Turno + Soma dos 8 Critérios com Teto (100%) e Meta',
      content: (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch w-full py-1">
          {/* Coluna Esquerda: Auxiliares */}
          <div className="lg:col-span-6 bg-white p-5 xl:p-6 rounded-3xl border border-slate-200 shadow-2xs flex flex-col justify-between space-y-3">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-50 border border-amber-300 text-amber-900 text-xs font-black uppercase tracking-wider">
                <Users className="w-4 h-4 text-amber-700" />
                Regra dos Auxiliares (Base R$ 250,00)
              </div>
              <p className="text-xs xl:text-sm text-slate-700 leading-relaxed font-medium">
                Como nos apontamentos diários normalmente consta o nome do operador titular, o sistema vincula o Auxiliar automaticamente à <strong>Máquina e Turno</strong> em que está alocado no <strong>Quadro Geral de Pessoal</strong>.
              </p>
              <ul className="text-xs xl:text-sm text-slate-700 space-y-1.5 list-disc pl-5 font-medium">
                <li><strong>Meta da Equipe:</strong> Soma as Metas Ajustadas e a Produção daquela máquina/turno no mês.</li>
                <li><strong>Bateu a meta (≥ 100%):</strong> Desconto por meta é <strong>0%</strong> (bônus integral).</li>
                <li><strong>Faltou volume:</strong> Aplica o mesmo <strong>% faltante</strong> sobre os <strong>R$ 250,00</strong>.</li>
              </ul>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-300 space-y-1.5 text-xs xl:text-sm">
              <div className="font-black text-amber-950 uppercase text-xs">Exemplo Real — Auxiliar na Cast 2 (Noturno)</div>
              <div className="text-slate-800">• Meta Ajustada da Cast 2 (Noite): <strong>180.000 kg</strong></div>
              <div className="text-slate-800">• Produção Realizada no Ciclo: <strong>162.000 kg</strong></div>
              <div className="text-rose-700 font-bold">• Déficit: Faltaram 18.000 kg (18.000 ÷ 180.000 = <strong>10,0%</strong>)</div>
              <div className="border-t border-amber-300 pt-1.5 font-black text-emerald-900">
                ➔ Bônus: R$ 250,00 - 10% (R$ 25,00) = R$ 225,00 (+ R$ 236 Cesta = R$ 461 VR)
              </div>
            </div>
          </div>

          {/* Coluna Direita: Fórmula Final Ponta a Ponta */}
          <div className="lg:col-span-6 bg-white p-5 xl:p-6 rounded-3xl border border-slate-200 shadow-2xs flex flex-col justify-between space-y-3">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-50 border border-teal-300 text-teal-900 text-xs font-black uppercase tracking-wider">
                <Calculator className="w-4 h-4 text-teal-700" />
                Fórmula Final do Fechamento Mensal
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-900 text-white font-mono text-xs xl:text-sm space-y-1">
                <div className="text-amber-300 font-bold">
                  Desc. Total (%) = mín(100%, Soma dos 8 Critérios + % Meta)
                </div>
                <div className="text-emerald-400 font-bold">
                  Valor Final = Base - (Base × Desc. Total %) [0 se Eliminatório]
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs xl:text-sm">
              <div className="font-black text-slate-900 uppercase text-xs">Simulação Completa — Operador (Base R$ 300,00)</div>
              <div className="flex justify-between text-slate-700">
                <span>1) Meta: 190.000 / 200.000 kg (faltaram 10.000 kg):</span>
                <span className="font-bold text-rose-700">- 5,0% (- R$ 15,00)</span>
              </div>
              <div className="flex justify-between text-slate-700">
                <span>2) Refugo Eco A: 8,40% (4 décimos &gt; 8% × 0,5% | Teto 10%):</span>
                <span className="font-bold text-rose-700">- 2,0% (- R$ 6,00)</span>
              </div>
              <div className="flex justify-between text-slate-700">
                <span>3) Critério RH: 1 saída comunicada (Teto 10%):</span>
                <span className="font-bold text-rose-700">- 10,0% (- R$ 30,00)</span>
              </div>
              <div className="flex justify-between font-black text-slate-900 border-t border-slate-300 pt-2">
                <span>Desconto Total (5,0% + 2,0% + 10,0% = 17,0%):</span>
                <span className="text-rose-700">- R$ 51,00</span>
              </div>
              <div className="flex justify-between font-black text-emerald-800 text-sm xl:text-base bg-emerald-50 p-2 rounded-xl border border-emerald-200">
                <span>Bônus Líquido (+ R$ 236 Cesta):</span>
                <span>R$ 249,00 (VR: R$ 485,00)</span>
              </div>
            </div>
          </div>
        </div>
      )
    },

    // SLIDE 8: REFUGO ECO A (10%) & REFUGO ECO B (10%)
    {
      id: 8,
      category: 'Critérios 2 e 3 · Refugo (Teto 10% Cada)',
      badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      title: 'Refugo Eco A (10%) & Refugo Eco B (10%)',
      subtitle: 'Isenção Total até 8,0% • Desconto Proporcional de 8,0% a 10,0% • Teto Travado em 10% (Vigência: 01/11/2026+)',
      content: (
        <div className="space-y-4 w-full py-1">
          <p className="text-slate-700 text-sm xl:text-base leading-relaxed">
            Na nova matriz de 100%, o controle de perdas foi dividido em <strong>dois critérios independentes</strong>: <strong>Refugo Eco A (peso máx. 10%)</strong> e <strong>Refugo Eco B (peso máx. 10%)</strong>. Ambos possuem isenção até <strong>8,0%</strong> e janela proporcional entre <strong>8,0% e 10,0%</strong>.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 xl:p-6 rounded-2xl bg-white border-2 border-emerald-300 shadow-2xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-black text-sm">
                  A
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black">TETO: 10%</span>
              </div>
              <div className="text-base xl:text-lg font-bold text-slate-900">
                Critério 2: Refugo Eco A
              </div>
              <p className="text-sm text-slate-600 leading-relaxed font-medium">
                <strong>Isento até 8,0%</strong> da produção. Entre 8,0% e 10,0%, desconta proporcionalmente <strong>0,5% do bônus por décimo</strong>. Bateu 10,0% ou mais, <strong>trava no teto de 10%</strong>.
              </p>
            </div>

            <div className="p-5 xl:p-6 rounded-2xl bg-white border-2 border-amber-300 shadow-2xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-black text-sm">
                  B
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-black">TETO: 10%</span>
              </div>
              <div className="text-base xl:text-lg font-bold text-slate-900">
                Critério 3: Refugo Eco B
              </div>
              <p className="text-sm text-slate-600 leading-relaxed font-medium">
                Soma <strong>Eco BP (marcado) + Borra Total</strong>. Segue a mesma regra: <strong>isento até 8,0%</strong>; proporcional de 8,0% a 10,0%; bateu 10,0% ou mais, <strong>trava em 10%</strong>.
              </p>
            </div>

            <div className="p-5 xl:p-6 rounded-2xl bg-slate-50 border border-slate-200 shadow-2xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="w-9 h-9 rounded-xl bg-slate-200 text-slate-800 flex items-center justify-center font-black text-sm">
                  M
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black">ISENTO</span>
              </div>
              <div className="text-base xl:text-lg font-bold text-slate-900">
                Eco BM (Manutenção)
              </div>
              <p className="text-sm text-slate-600 leading-relaxed font-medium">
                Refugo decorrente de falha mecânica ou elétrica <strong>continua 100% isento</strong> — nunca entra no índice do Eco B nem desconta do bônus.
              </p>
            </div>
          </div>

          {/* Regra Oficial do Teto 10% */}
          <div className="p-5 xl:p-6 rounded-2xl bg-emerald-50 border border-emerald-300 flex items-start gap-4 shadow-2xs">
            <Sparkles className="w-7 h-7 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm xl:text-base font-black text-emerald-950 uppercase tracking-wide">
                Trava Máxima em 10%: Bateu 10% de Desconto no Critério, Para os Descontos!
              </div>
              <div className="text-sm xl:text-base text-emerald-900 mt-1 leading-relaxed font-medium">
                Cada décimo (0,10%) entre <strong>8,00% e 10,00%</strong> desconta <strong>0,50% do bônus</strong> (R$ 1,50 por décimo na base R$ 300; R$ 1,25 na base R$ 250). Mesmo que o refugo no mês passe de 10,00% (ex.: 12%, 15% ou perda total), o desconto <strong>trava exatamente no teto de 10%</strong> em cada critério (-R$ 30,00 em R$ 300).
              </div>
            </div>
          </div>
        </div>
      )
    },

    // SLIDE 9: TABELA PROPORCIONAL DE 8% A 10% (TETO MÁXIMO 10%)
    {
      id: 9,
      category: 'Faixa 8% → 10% (Eco A e Eco B)',
      badgeColor: 'bg-rose-100 text-rose-800 border-rose-300',
      title: 'Tabela Proporcional de Refugo: 8,0% até Teto de 10%',
      subtitle: 'Isenção até 8,00% • 0,50% de Desconto por Décimo até 10,00% • Teto de 10% (Vigência: a partir de 01/11/2026)',
      content: (
        <div className="space-y-3.5 xl:space-y-4 w-full py-1">
          {/* Banner de Destaque das 3 Regras Mestras */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 xl:gap-4 items-stretch">
            <div className="lg:col-span-8 p-4 xl:p-5 rounded-2xl bg-gradient-to-r from-emerald-50 via-amber-50 to-rose-50 border border-slate-200 shadow-2xs space-y-2.5">
              <div className="flex items-center gap-2 text-xs xl:text-sm font-black uppercase tracking-wider text-slate-800">
                <Calculator className="w-4 h-4 text-amber-600" />
                <span>Escala Proporcional Dentro da Janela de 8,00% a 10,00%</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs xl:text-sm">
                <div className="p-3 rounded-xl bg-emerald-100/70 border border-emerald-300 text-emerald-950 space-y-1">
                  <div className="font-black text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Até 8,00% = 0%</span>
                  </div>
                  <p className="text-[11px] xl:text-xs leading-relaxed text-emerald-900 font-medium">
                    Dentro da tolerância oficial: <strong>0% de desconto</strong> no critério (R$ 0,00 abatido).
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-amber-100/70 border border-amber-300 text-amber-950 space-y-1">
                  <div className="font-black text-amber-900 flex items-center gap-1.5">
                    <Scale className="w-4 h-4 shrink-0" />
                    <span>De 8,0% a 10,0%</span>
                  </div>
                  <p className="text-[11px] xl:text-xs leading-relaxed text-amber-950 font-medium">
                    <strong>0,50% no bônus por cada 0,10%</strong> acima de 8% (<strong>R$ 1,50/décimo</strong> em R$ 300; R$ 1,25 em R$ 250).
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-rose-100/70 border border-rose-300 text-rose-950 space-y-1">
                  <div className="font-black text-rose-900 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>Bateu 10,0% ➔ TRAVA</span>
                  </div>
                  <p className="text-[11px] xl:text-xs leading-relaxed text-rose-950 font-medium">
                    Atingiu 10,0% (ou qualquer valor acima): <strong>trava no teto de 10%</strong> (-R$ 30 em R$ 300).
                  </p>
                </div>
              </div>
            </div>

            {/* Fórmula Prática */}
            <div className="lg:col-span-4 p-4 xl:p-5 rounded-2xl bg-slate-900 text-white shadow-2xs flex flex-col justify-between space-y-2">
              <div className="flex items-center justify-between text-xs font-mono font-bold text-amber-400">
                <span>FÓRMULA DO CRITÉRIO</span>
                <span>TETO = 10%</span>
              </div>
              <div className="space-y-1 font-mono text-[11px] xl:text-xs bg-slate-800/80 p-2.5 rounded-xl border border-slate-700">
                <div className="text-slate-300">1. Excesso = mín(2%, Perda% - 8%)</div>
                <div className="text-slate-300">2. Décimos = Excesso ÷ 0,10%</div>
                <div className="text-amber-300 font-bold">3. % Desc = mín(10%, Décimos × 0,5%)</div>
                <div className="text-emerald-400 font-bold">4. Abate = Base × % Desc (máx R$ 30)</div>
              </div>
              <div className="text-[10px] text-slate-400">
                * Aplicado separadamente para Eco A (teto 10%) e Eco B (teto 10%).
              </div>
            </div>
          </div>

          {/* Tabela de Simulação 8% -> 10%+ */}
          <div className="overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs xl:text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 font-black uppercase tracking-wider text-slate-700 text-[10px] xl:text-xs">
                    <th className="py-2.5 px-3">Índice no Critério (Eco A ou B)</th>
                    <th className="py-2.5 px-3">Excesso na Faixa (8→10%)</th>
                    <th className="py-2.5 px-3 text-center">Décimos</th>
                    <th className="py-2.5 px-3 text-center">% Desconto</th>
                    <th className="py-2.5 px-3 text-right">Abate Op. (R$ 300)</th>
                    <th className="py-2.5 px-3 text-right">Abate Aux. (R$ 250)</th>
                    <th className="py-2.5 px-3 text-right bg-emerald-50 text-emerald-900 font-black">Op. (+Cesta R$ 236)</th>
                    <th className="py-2.5 px-3 text-center">Regra / Limite</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[11px] xl:text-xs font-medium">
                  <tr className="bg-emerald-50/40">
                    <td className="py-2 px-3 font-black text-emerald-800">≤ 8,00% (Meta)</td>
                    <td className="py-2 px-3 text-emerald-700 font-bold">0,00% (Isento)</td>
                    <td className="py-2 px-3 text-center font-bold text-emerald-700">0</td>
                    <td className="py-2 px-3 text-center font-black text-emerald-700">0,0%</td>
                    <td className="py-2 px-3 text-right font-bold text-emerald-700">R$ 0,00</td>
                    <td className="py-2 px-3 text-right font-bold text-emerald-700">R$ 0,00</td>
                    <td className="py-2 px-3 text-right font-black text-emerald-800 bg-emerald-100/50">R$ 300,00 (VR: R$ 536)</td>
                    <td className="py-2 px-3 text-center"><span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">100% Isento</span></td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-bold text-slate-800">8,10%</td>
                    <td className="py-2 px-3 text-slate-600">+ 0,10%</td>
                    <td className="py-2 px-3 text-center font-bold">1 décimo</td>
                    <td className="py-2 px-3 text-center font-black text-amber-700">- 0,5%</td>
                    <td className="py-2 px-3 text-right font-bold text-amber-700">- R$ 1,50</td>
                    <td className="py-2 px-3 text-right font-bold text-amber-700">- R$ 1,25</td>
                    <td className="py-2 px-3 text-right font-black text-slate-900 bg-emerald-50/30">R$ 298,50 (VR: R$ 534,50)</td>
                    <td className="py-2 px-3 text-center text-[10px] text-amber-700 font-bold">Início da Faixa</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-bold text-slate-800">8,50%</td>
                    <td className="py-2 px-3 text-slate-600">+ 0,50%</td>
                    <td className="py-2 px-3 text-center font-bold">5 décimos</td>
                    <td className="py-2 px-3 text-center font-black text-amber-700">- 2,5%</td>
                    <td className="py-2 px-3 text-right font-bold text-amber-700">- R$ 7,50</td>
                    <td className="py-2 px-3 text-right font-bold text-amber-700">- R$ 6,25</td>
                    <td className="py-2 px-3 text-right font-black text-slate-900 bg-emerald-50/30">R$ 292,50 (VR: R$ 528,50)</td>
                    <td className="py-2 px-3 text-center text-[10px] text-slate-600 font-semibold">Proporcional</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-bold text-slate-800">9,00%</td>
                    <td className="py-2 px-3 text-slate-600">+ 1,00%</td>
                    <td className="py-2 px-3 text-center font-bold">10 décimos</td>
                    <td className="py-2 px-3 text-center font-black text-rose-600">- 5,0%</td>
                    <td className="py-2 px-3 text-right font-bold text-rose-600">- R$ 15,00</td>
                    <td className="py-2 px-3 text-right font-bold text-rose-600">- R$ 12,50</td>
                    <td className="py-2 px-3 text-right font-black text-slate-900 bg-emerald-50/30">R$ 285,00 (VR: R$ 521,00)</td>
                    <td className="py-2 px-3 text-center text-[10px] text-slate-600 font-semibold">Meio da Faixa</td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-bold text-slate-800">9,50%</td>
                    <td className="py-2 px-3 text-slate-600">+ 1,50%</td>
                    <td className="py-2 px-3 text-center font-bold">15 décimos</td>
                    <td className="py-2 px-3 text-center font-black text-rose-600">- 7,5%</td>
                    <td className="py-2 px-3 text-right font-bold text-rose-600">- R$ 22,50</td>
                    <td className="py-2 px-3 text-right font-bold text-rose-600">- R$ 18,75</td>
                    <td className="py-2 px-3 text-right font-black text-slate-900 bg-emerald-50/30">R$ 277,50 (VR: R$ 513,50)</td>
                    <td className="py-2 px-3 text-center text-[10px] text-rose-600 font-bold">Proporcional</td>
                  </tr>
                  <tr className="bg-amber-50/50">
                    <td className="py-2 px-3 font-black text-rose-800">10,00%</td>
                    <td className="py-2 px-3 font-bold text-rose-700">+ 2,00%</td>
                    <td className="py-2 px-3 text-center font-bold text-rose-700">20 décimos</td>
                    <td className="py-2 px-3 text-center font-black text-rose-700">- 10,0%</td>
                    <td className="py-2 px-3 text-right font-black text-rose-700">- R$ 30,00</td>
                    <td className="py-2 px-3 text-right font-black text-rose-700">- R$ 25,00</td>
                    <td className="py-2 px-3 text-right font-black text-slate-900 bg-emerald-50/40">R$ 270,00 (VR: R$ 506,00)</td>
                    <td className="py-2 px-3 text-center"><span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-black">Bateu Teto 10%</span></td>
                  </tr>
                  <tr className="bg-rose-50/50">
                    <td className="py-2 px-3 font-black text-rose-800">&gt; 10,00% (12%, 15%...)</td>
                    <td className="py-2 px-3 font-bold text-rose-700">Travado em 2,00%</td>
                    <td className="py-2 px-3 text-center font-bold text-rose-700">20 (Trava)</td>
                    <td className="py-2 px-3 text-center font-black text-rose-700">- 10,0%</td>
                    <td className="py-2 px-3 text-right font-black text-rose-700">- R$ 30,00</td>
                    <td className="py-2 px-3 text-right font-black text-rose-700">- R$ 25,00</td>
                    <td className="py-2 px-3 text-right font-black text-slate-900 bg-emerald-100/40">R$ 270,00 (VR: R$ 506,00)</td>
                    <td className="py-2 px-3 text-center"><span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-black">TETO MÁX. (PARA EM 10%)</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )
    },

    // SLIDE 10: ISENÇÃO DO ECOBM (MANUTENÇÃO)
    {
      id: 10,
      category: 'Regra de Ouro da Extrusão',
      badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      title: 'Isenção de ECOBM (Manutenção)',
      subtitle: 'Refugo Decorrente de Problemas Mecânicos ou Elétricos Não Prejudica o Operador',
      content: (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch w-full py-1">
          <div className="lg:col-span-6 space-y-4 bg-white/70 p-6 xl:p-8 rounded-3xl border border-slate-200 shadow-2xs flex flex-col justify-between">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-black uppercase border border-emerald-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Proteção Operacional
              </div>
              <h3 className="text-2xl xl:text-3xl font-black text-slate-900 leading-snug">
                O que é <span className="text-emerald-700">ECOBM</span> e por que ele é 100% isento?
              </h3>
              <p className="text-slate-700 text-sm xl:text-base leading-relaxed">
                <strong>ECOBM</strong> significa <em>Eco B de Manutenção</em>. É todo aquele refugo gerado por quebras técnicas, trocas de peças, reparos elétricos ou problemas na infraestrutura da máquina.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2 text-sm xl:text-base text-slate-700">
              <div className="font-bold text-slate-900 flex items-center gap-2 text-base">
                <Check className="w-5 h-5 text-emerald-600" />
                Regra Clara & Mandatória:
              </div>
              <p className="leading-relaxed">
                O ECOBM <strong>NÃO desconta da meta do operador</strong>. Ele é registrado para fins de controle de manutenção da fábrica, mas no cálculo do bônus de produção ele é <strong>completamente desconsiderado</strong>.
              </p>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4 flex flex-col justify-between">
            <div className="p-5 xl:p-6 rounded-2xl bg-rose-50 border border-rose-200 space-y-2 shadow-2xs">
              <div className="flex items-center gap-2.5 text-rose-800 font-black text-base xl:text-lg">
                <Flame className="w-5 h-5 text-rose-600" />
                ECOBP (Produção)
              </div>
              <div className="text-sm xl:text-base text-rose-950 leading-relaxed font-medium">
                Refugo gerado por erro operacional, bobinamento torto, filme furado ou descuido. 
                <span className="text-rose-700 font-bold block mt-1.5">➔ CONTA como perda e desconta do bônus se passar do limite de 8%.</span>
              </div>
            </div>

            <div className="p-5 xl:p-6 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2 shadow-2xs">
              <div className="flex items-center gap-2.5 text-emerald-800 font-black text-base xl:text-lg">
                <Wrench className="w-5 h-5 text-emerald-600" />
                ECOBM (Manutenção)
              </div>
              <div className="text-sm xl:text-base text-emerald-950 leading-relaxed font-medium">
                Refugo gerado por parada do motor, falha de termopar, rompimento por rolamento travado ou intervenção técnica.
                <span className="text-emerald-700 font-bold block mt-1.5">➔ 100% ISENTO da meta de bônus do operador.</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200 text-xs sm:text-sm text-slate-700 text-center font-medium">
              * Identificado separadamente no extrato individual em PDF: "EcoBM Isento".
            </div>
          </div>
        </div>
      )
    },

    // SLIDE 11: PARADAS DE MÁQUINA E LIMPEZA OBRIGATÓRIA (TETO 20%)
    {
      id: 11,
      category: 'Critério 4 · Paradas de Máquina (Teto 20%)',
      badgeColor: 'bg-amber-100 text-amber-800 border-amber-300',
      title: 'Paradas de Máquina & Limpeza (Teto Máximo de 20%)',
      subtitle: 'Até 30 min = Isento • Passou de 30 min = 0,5% por Minuto Excedente até Travar em 20% (Vigência: 01/11/2026+)',
      content: (
        <div className="space-y-4 xl:space-y-5 w-full flex-1 flex flex-col justify-between">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 xl:gap-6">
            <div className="p-5 xl:p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3">
              <div className="flex items-center gap-2.5 text-amber-700 font-black text-sm xl:text-base uppercase">
                <Clock className="w-5 h-5 text-amber-600 shrink-0" />
                Todas as Outras Paradas Abatem o Tempo da Meta
              </div>
              <p className="text-sm xl:text-base text-slate-700 leading-relaxed font-medium">
                Na Extrusão, <strong>todas as paradas operacionais ou externas</strong> (manutenção, queda de energia, aquecimento de água, raio, processo ou outros) <strong>descontam 100% do tempo produtivo (12h)</strong> para ajustar a meta do operador.
              </p>
              <p className="text-sm xl:text-base text-slate-700 leading-relaxed font-medium">
                A <strong>única parada que gera desconto no critério Paradas de Máquina</strong> é a <span className="text-slate-900 font-bold underline decoration-amber-400">limpeza da matriz, cabeçote, roscas ou rolos</span> quando <strong>passar de 30 minutos</strong>.
              </p>
            </div>

            <div className="p-5 xl:p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3">
              <div className="flex items-center gap-2.5 text-rose-700 font-black text-sm xl:text-base uppercase">
                <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0" />
                Escala Proporcional &gt; 30 min (Teto de 20%)
              </div>
              <p className="text-sm xl:text-base text-slate-700 leading-relaxed font-medium">
                <strong>ATENÇÃO:</strong> Até 30 minutos por limpeza individual abate normalmente da meta. Passou de 30 min? Desconta <strong>0,5% por minuto excedente</strong> até bater o teto de <strong>20%</strong>:
              </p>
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-xs xl:text-sm text-rose-950 font-bold leading-relaxed space-y-1.5">
                <div className="flex items-center gap-2 text-rose-700 font-black uppercase text-xs">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  31m = -0,5% • 32m = -1,0% • 50m = -10% • ≥ 70m = -20% (TRAVA)
                </div>
                <p className="text-xs text-rose-900 font-medium">
                  Chegou em <strong>20%</strong> (70 min ou mais), <strong>para o desconto</strong> do critério Paradas de Máquina mesmo que o tempo ultrapasse 70 minutos.
                </p>
              </div>
            </div>
          </div>

          {/* NOVA REGRA: PARADA DE LIMPEZA OBRIGATÓRIA NÃO REALIZADA / FEITA A MENOS */}
          <div className="p-5 xl:p-6 rounded-2xl bg-gradient-to-r from-rose-50 to-amber-50 border-2 border-rose-300 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5 text-rose-900 font-black text-sm xl:text-base uppercase tracking-wide">
                <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
                Limpeza Obrigatória Não Realizada ➔ -50% no Ranking e -20% (Teto) no Bônus
              </div>
              <span className="px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-black uppercase tracking-wider shrink-0">
                Regra de Disciplina e Justiça
              </span>
            </div>
            <p className="text-sm xl:text-base text-slate-800 leading-relaxed font-medium">
              Se for determinada uma quantidade de paradas para limpeza no turno (ex.: <strong>2 paradas obrigatórias de limpeza</strong>) e o operador realizar menos (ex.: apenas 1 parada), para não dar vantagem injusta sobre quem cumpriu o procedimento e teve menos tempo de máquina rodando:
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs xl:text-sm">
              <div className="p-3.5 rounded-xl bg-white/95 border border-rose-300 space-y-1 shadow-2xs">
                <strong className="text-rose-800 text-sm xl:text-base block">📉 -50% no Ranking do Operador:</strong>
                <span className="text-slate-700 leading-relaxed block">O sistema abate automaticamente <strong>50% da produção líquida do dia exclusivamente no ranking de produtividade</strong> para anular a vantagem indevida de volume.</span>
              </div>
              <div className="p-3.5 rounded-xl bg-white/95 border border-amber-300 space-y-1 shadow-2xs">
                <strong className="text-amber-900 text-sm xl:text-base block">💰 -20% no Bônus de Produção:</strong>
                <span className="text-slate-700 leading-relaxed block">Aplica-se <strong>desconto de 20% diretamente na bonificação mensal</strong> do operador pelo descumprimento da diretriz técnica de limpeza do maquinário.</span>
              </div>
              <div className="p-3.5 rounded-xl bg-white/95 border border-emerald-300 space-y-1 shadow-2xs">
                <strong className="text-emerald-800 text-sm xl:text-base block">📊 Relatórios Gerais Preservados:</strong>
                <span className="text-slate-700 leading-relaxed block">Nos relatórios contábeis, faturamento e estoque fabril, <strong>o volume real físico fabricado é 100% mantido</strong>.</span>
              </div>
            </div>
          </div>
        </div>
      )
    },

    // SLIDE 12: CORTE DE FITA (METAS EM M² E ABATIMENTO DE PERDAS)
    {
      id: 12,
      category: 'Setor de Corte de Fita',
      badgeColor: 'bg-purple-100 text-purple-800 border-purple-300',
      title: 'Regras do Setor de Corte de Fita (Rebobinadeiras)',
      subtitle: 'Metas em m² (Turno 8,8h) com Abatimento de Tipo 1, Tipo 2, Lixo e Paradas 100%',
      content: (
        <div className="space-y-4 xl:space-y-6 w-full flex-1 flex flex-col justify-between">
          <div className="p-4 xl:p-5 rounded-2xl bg-purple-50 border border-purple-200 flex items-start gap-3">
            <Award className="w-5 h-5 text-purple-600 shrink-0 mt-0.5" />
            <p className="text-sm xl:text-base text-purple-950 leading-relaxed font-medium">
              Diferente da Extrusão que mede quilo-hora (kg/h), <strong>as máquinas de Corte de Fita (Ghezzi, Lintech e Wultec) têm sua meta avaliada exclusivamente em Metros Quadrados (m²/dia)</strong>.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 xl:gap-6">
            <div className="p-5 xl:p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-1.5">
              <span className="text-xs font-black uppercase text-purple-700 tracking-wider">Ghezzi</span>
              <div className="text-3xl xl:text-4xl font-black text-slate-900">60.000 m²</div>
              <p className="text-xs xl:text-sm text-slate-600 font-medium">Meta diária padrão de referência por turno.</p>
            </div>

            <div className="p-5 xl:p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-1.5">
              <span className="text-xs font-black uppercase text-purple-700 tracking-wider">Lintech</span>
              <div className="text-3xl xl:text-4xl font-black text-slate-900">50.000 m²</div>
              <p className="text-xs xl:text-sm text-slate-600 font-medium">Meta diária padrão de referência por turno.</p>
            </div>

            <div className="p-5 xl:p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-1.5">
              <span className="text-xs font-black uppercase text-purple-700 tracking-wider">Wultec</span>
              <div className="text-3xl xl:text-4xl font-black text-slate-900">40.000 m²</div>
              <p className="text-xs xl:text-sm text-slate-600 font-medium">Meta diária padrão de referência por turno.</p>
            </div>
          </div>

          <div className="p-5 xl:p-6 rounded-3xl bg-white border border-slate-200 shadow-2xs space-y-3">
            <div className="text-sm xl:text-base font-black text-slate-900 uppercase tracking-wider flex items-center gap-2.5">
              <Flame className="w-5 h-5 text-purple-600" />
              Abatimento de Perdas e Paradas (Fita e Erema — desde 01/11/2026)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs xl:text-sm">
              <div className="p-3.5 xl:p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="font-bold text-slate-900 text-sm xl:text-base block mb-1">Perda Tipo 1 (m²)</span>
                <span className="text-slate-600 text-xs xl:text-sm leading-relaxed block">Abate diretamente da produtividade atingida no dia.</span>
              </div>
              <div className="p-3.5 xl:p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="font-bold text-slate-900 text-sm xl:text-base block mb-1">Perda Tipo 2 (m²)</span>
                <span className="text-slate-600 text-xs xl:text-sm leading-relaxed block">Abate diretamente da produtividade atingida no dia.</span>
              </div>
              <div className="p-3.5 xl:p-4 rounded-xl bg-slate-50 border border-slate-200">
                <span className="font-bold text-slate-900 text-sm xl:text-base block mb-1">Lixo / Refugo (kg ➔ m²)</span>
                <span className="text-slate-600 text-xs xl:text-sm leading-relaxed block">O peso em kg é convertido em m² pela gramatura e abatido da meta.</span>
              </div>
              <div className="p-3.5 xl:p-4 rounded-xl bg-amber-50 border border-amber-300">
                <span className="font-bold text-amber-950 text-sm xl:text-base block mb-1">Todas as Paradas Abatem (Fita &amp; Erema)</span>
                <span className="text-amber-900 text-xs xl:text-sm leading-relaxed block">Manutenção, Processo e Outros descontam 100% do tempo na meta. <strong>Regra dos 30 min de limpeza não se aplica</strong>.</span>
              </div>
            </div>
          </div>
        </div>
      )
    },

    // SLIDE 13: QUALIDADE (20%), ERRO OPERACIONAL (10%) & MAU PREENCHIMENTO (10%)
    {
      id: 13,
      category: 'Critérios 6, 7 e 8 · Qualidade, Erro & Apontamento',
      badgeColor: 'bg-indigo-100 text-indigo-800 border-indigo-300',
      title: 'Qualidade (20%), Erro Operacional (10%) & Apontamento (10%)',
      subtitle: 'Regras da Matriz 100% (Vigência: 01/11/2026+): Impacto de Não Conformidades, Devoluções e Registros Diários',
      content: (
        <div className="space-y-4 xl:space-y-5 w-full flex-1 flex flex-col justify-between">
          <p className="text-slate-700 text-sm xl:text-base leading-relaxed font-medium">
            Cada critério possui um <strong>teto máximo fixo</strong> dentro da matriz de 100%: <strong>Qualidade (até 20%)</strong>, <strong>Erro Operacional (até 10%)</strong> e <strong>Mau Preenchimento (até 10%)</strong>:
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 xl:gap-4">
            <div className="p-4 xl:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
              <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center font-bold text-sm">
                <AlertTriangle className="w-5 h-5 text-amber-700" />
              </div>
              <div className="text-sm xl:text-base font-bold text-slate-900 leading-tight">
                Erro Operacional (Devolução)
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs xl:text-sm text-amber-950 font-black">
                ➔ Teto 10%: perde até 10%
              </div>
              <p className="text-xs xl:text-sm text-slate-600 leading-relaxed font-medium">
                Devoluções externas, desperdício ou falhas na operação (ex.: espessura ou bobinamento fora do padrão).
              </p>
            </div>

            <div className="p-4 xl:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
              <div className="w-9 h-9 rounded-lg bg-indigo-100 text-indigo-800 flex items-center justify-center font-bold text-sm">
                <AlertOctagon className="w-5 h-5 text-indigo-700" />
              </div>
              <div className="text-sm xl:text-base font-bold text-slate-900 leading-tight">
                Qualidade: Reclamação Interna
              </div>
              <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs xl:text-sm text-indigo-950 font-black">
                ➔ Teto 20%: perde até 20%
              </div>
              <p className="text-xs xl:text-sm text-slate-600 leading-relaxed font-medium">
                Não conformidade técnica detectada pela expedição, controle de qualidade ou retrabalho gerado.
              </p>
            </div>

            <div className="p-4 xl:p-5 rounded-2xl bg-white border border-amber-200 shadow-2xs space-y-2.5">
              <div className="w-9 h-9 rounded-lg bg-cyan-100 text-cyan-800 flex items-center justify-center font-bold text-sm">
                <Droplets className="w-5 h-5 text-cyan-700" />
              </div>
              <div className="text-sm xl:text-base font-bold text-slate-900 leading-tight">
                Qualidade: Matéria-Prima Molhada
              </div>
              <div className="p-2.5 rounded-xl bg-cyan-50 border border-cyan-200 text-xs xl:text-sm text-cyan-950 font-black">
                ➔ Teto 20%: perde 20%
              </div>
              <p className="text-xs xl:text-sm text-slate-600 leading-relaxed font-medium">
                Abastecimento com matéria-prima molhada decorrente de falta de atenção no processo produtivo.
              </p>
            </div>

            <div className="p-4 xl:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
              <div className="w-9 h-9 rounded-lg bg-indigo-100 text-indigo-800 flex items-center justify-center font-bold text-sm">
                <FileSpreadsheet className="w-5 h-5 text-indigo-700" />
              </div>
              <div className="text-sm xl:text-base font-bold text-slate-900 leading-tight">
                Mau Preenchimento
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs xl:text-sm text-amber-950 font-black">
                ➔ Teto 10%: perde 10%
              </div>
              <p className="text-xs xl:text-sm text-slate-600 leading-relaxed font-medium">
                Erros, omissões de paradas ou rasuras no apontamento diário de produção.
              </p>
            </div>
          </div>

          <div className="p-3.5 xl:p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs xl:text-sm text-slate-700 flex items-center gap-2.5 font-medium">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>Todos os apontamentos são conferidos diariamente pelo líder de turno, respeitando o teto máximo de cada critério.</span>
          </div>
        </div>
      )
    },

    // SLIDE 14: CRITÈRIO RH (10%) & ELIMINATÓRIOS (-100%)
    {
      id: 14,
      category: 'Critério 1 (RH 10%) & Regra Eliminatória',
      badgeColor: 'bg-rose-100 text-rose-800 border-rose-300',
      title: 'RH (Teto 10%) & Infrações Eliminatórias (-100%)',
      subtitle: 'Faltas, Atestados, Atrasos Não Justificados e Medidas Disciplinares Zeram 100% (Vigência: 01/11/2026+)',
      content: (
        <div className="space-y-4 xl:space-y-5 w-full flex-1 flex flex-col justify-between">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 xl:gap-4">
            <div className="p-4 xl:p-5 rounded-2xl bg-rose-50 border-2 border-rose-300 space-y-1.5 shadow-2xs">
              <div className="flex items-center gap-2 text-rose-900 font-bold text-sm">
                <UserX className="w-5 h-5 text-rose-600 shrink-0" />
                Atestado Médico
              </div>
              <div className="text-xl font-black text-rose-700">PERDE 100%</div>
              <p className="text-xs text-rose-950/80 leading-relaxed font-medium">
                Desqualificação total do bônus no mês de referência.
              </p>
            </div>

            <div className="p-4 xl:p-5 rounded-2xl bg-rose-50 border-2 border-rose-300 space-y-1.5 shadow-2xs">
              <div className="flex items-center gap-2 text-rose-900 font-bold text-sm">
                <UserX className="w-5 h-5 text-rose-600 shrink-0" />
                Falta (Just. ou Injust.)
              </div>
              <div className="text-xl font-black text-rose-700">PERDE 100%</div>
              <p className="text-xs text-rose-950/80 leading-relaxed font-medium">
                Qualquer falta no mês zera 100% do bônus.
              </p>
            </div>

            <div className="p-4 xl:p-5 rounded-2xl bg-rose-50 border-2 border-rose-300 space-y-1.5 shadow-2xs">
              <div className="flex items-center gap-2 text-rose-900 font-bold text-sm">
                <Clock className="w-5 h-5 text-rose-600 shrink-0" />
                Atraso Não Justificado
              </div>
              <div className="text-xl font-black text-rose-700">PERDE 100%</div>
              <p className="text-xs text-rose-950/80 leading-relaxed font-medium">
                Conforme comunicado oficial, atraso não justificado perde 100%.
              </p>
            </div>

            <div className="p-4 xl:p-5 rounded-2xl bg-rose-50 border-2 border-rose-300 space-y-1.5 shadow-2xs">
              <div className="flex items-center gap-2 text-rose-900 font-bold text-sm">
                <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0" />
                Medida Disciplinar / Adv.
              </div>
              <div className="text-xl font-black text-rose-700">PERDE 100%</div>
              <p className="text-xs text-rose-950/80 leading-relaxed font-medium">
                Advertência, uso de celular no trabalho (falta grave + adv.) ou falta grave de segurança zera 100% do bônus.
              </p>
            </div>
          </div>

          {/* Critério RH: Teto Máximo de 10% */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 xl:gap-5">
            <div className="p-5 xl:p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-amber-800 font-bold text-sm xl:text-base">
                  <Clock className="w-5 h-5 text-amber-600 shrink-0" />
                  RH: Atraso Justificado &amp; HE Não Autorizada
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-black">TETO RH: 10%</span>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 font-bold text-xs xl:text-sm text-amber-950">
                1% a cada 10 min (HE / Atraso) ou -5% (Atraso Justificado) — máx. 10%
              </div>
              <p className="text-xs xl:text-sm text-slate-600 font-medium leading-relaxed">
                Ocorrências administrativas de RH somam até o limite máximo de <strong>10% do bônus</strong> no critério RH.
              </p>
            </div>

            <div className="p-5 xl:p-6 rounded-2xl bg-amber-50 border border-amber-300 shadow-2xs space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-amber-900 font-bold text-sm xl:text-base">
                  <LogOut className="w-5 h-5 text-amber-700 shrink-0" />
                  RH: Saída Fora do Horário (Critério RH)
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-200 text-amber-950 text-[11px] font-black">TETO RH: 10%</span>
              </div>
              <div className="p-3 rounded-xl bg-white/90 border border-amber-200 font-black text-xs xl:text-sm text-amber-950">
                ➔ Desconto de até 10% no critério RH (limitado ao teto de 10%)
              </div>
              <p className="text-xs xl:text-sm text-amber-950/80 font-medium leading-relaxed">
                Saídas antecipadas ou irregularidades de ponto/documentação de RH travam no teto de 10% do critério (abandono grave com medida disciplinar zera 100%).
              </p>
            </div>
          </div>
        </div>
      )
    },

    // SLIDE 15: SEGURANÇA (10%) & FALTA GRAVE CELULAR (-100% + ADVERTÊNCIA)
    {
      id: 15,
      category: 'Critério 5 · Segurança (10%) & Falta Grave (-100%)',
      badgeColor: 'bg-rose-100 text-rose-800 border-rose-300',
      title: 'Segurança (Teto 10%) & Normas Disciplinares',
      subtitle: 'Uso de Celular = Falta Grave (-100% + Advertência) • EPIs e Tabagismo = Teto 10% na 1ª e 100% em Falta Grave',
      content: (
        <div className="space-y-4 xl:space-y-5 w-full flex-1 flex flex-col justify-between">
          <p className="text-slate-700 text-sm xl:text-base leading-relaxed font-medium">
            A integridade física e a disciplina na linha de produção são inegociáveis. <strong>O uso de celular durante o horário de trabalho é FALTA GRAVE (perda de 100% da meta/bônus + advertência)</strong>. Para EPIs e tabagismo, a 1ª infração aplica o <strong>teto de 10%</strong> e faltas graves/reincidências zeram <strong>100%</strong>:
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 xl:gap-5">
            <div className="p-5 xl:p-6 rounded-2xl bg-rose-50/70 border-2 border-rose-300 shadow-2xs space-y-3">
              <div className="flex items-center gap-2 text-rose-800 font-black text-sm xl:text-base uppercase">
                <Smartphone className="w-5 h-5 text-rose-600 shrink-0" />
                Uso de Celular (Falta Grave)
              </div>
              <div className="space-y-2 text-xs xl:text-sm">
                <div className="p-2.5 xl:p-3 rounded-xl bg-rose-600 text-white font-black shadow-2xs">
                  Punição Imediata: ➔ Perde 100% da Meta/Bônus
                </div>
                <div className="p-2.5 xl:p-3 rounded-xl bg-rose-100 border border-rose-300 font-black text-rose-950">
                  Medida Disciplinar: ➔ + Advertência Formal
                </div>
              </div>
              <p className="text-xs xl:text-sm text-rose-950/90 leading-relaxed font-semibold">
                Uso de celular durante o horário de trabalho é falta grave e será punido com perda de 100% da meta/bônus mais advertência.
              </p>
            </div>

            <div className="p-5 xl:p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3">
              <div className="flex items-center gap-2 text-rose-700 font-black text-sm xl:text-base uppercase">
                <Ban className="w-5 h-5 text-rose-600 shrink-0" />
                Fumar em Área Proibida (Segurança)
              </div>
              <div className="space-y-2 text-xs xl:text-sm">
                <div className="p-2.5 xl:p-3 rounded-xl bg-amber-50 border border-amber-200 font-bold text-amber-950">
                  1ª Ocorrência: ➔ Perde 10% (Teto Seg.)
                </div>
                <div className="p-2.5 xl:p-3 rounded-xl bg-rose-50 border border-rose-300 font-black text-rose-900">
                  Falta Grave / Reinc.: ➔ Perde 100%
                </div>
              </div>
              <p className="text-xs xl:text-sm text-slate-600 leading-relaxed font-medium">
                Tabagismo fora das áreas e horários expressamente permitidos. Infração sanitária e risco de incêndio.
              </p>
            </div>

            <div className="p-5 xl:p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3">
              <div className="flex items-center gap-2 text-rose-700 font-black text-sm xl:text-base uppercase">
                <HardHat className="w-5 h-5 text-rose-600 shrink-0" />
                Não Uso de EPIs (Segurança)
              </div>
              <div className="space-y-2 text-xs xl:text-sm">
                <div className="p-2.5 xl:p-3 rounded-xl bg-amber-50 border border-amber-200 font-bold text-amber-950">
                  1ª Ocorrência: ➔ Perde 10% (Teto Seg.)
                </div>
                <div className="p-2.5 xl:p-3 rounded-xl bg-rose-50 border border-rose-300 font-black text-rose-900">
                  Falta Grave / Reinc.: ➔ Perde 100%
                </div>
              </div>
              <p className="text-xs xl:text-sm text-slate-600 leading-relaxed font-medium">
                Obrigatório uso de protetor auricular, calçado de segurança, luvas adequadas e óculos de proteção na fábrica.
              </p>
            </div>
          </div>

          <div className="p-4 xl:p-5 rounded-2xl bg-rose-50 border border-rose-200 text-xs xl:text-sm text-rose-950 flex items-center justify-between font-medium">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-rose-700 shrink-0" />
              A segurança e a vida de cada colaborador estão sempre em 1º lugar.
            </span>
            <span className="font-bold text-rose-800 uppercase tracking-wide text-xs">Celular: -100% + Advertência • EPIs/Fumar: 10% (1ª) / 100% (Grave)</span>
          </div>
        </div>
      )
    },

    // SLIDE 16: TOLERÂNCIA ZERO - INFORMAÇÃO FALSA (-100%)
    {
      id: 16,
      category: 'Ética & Fraude',
      badgeColor: 'bg-rose-100 text-rose-800 border-rose-300',
      title: 'Tolerância Zero: Informação Falsa / Fraude',
      subtitle: 'Manipulação de Apontamentos ou Declarações Inverídicas = 100% de Desconto Imediato',
      content: (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center w-full flex-1">
          <div className="lg:col-span-5 bg-rose-50 p-6 xl:p-8 rounded-3xl border border-rose-200 shadow-2xs space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-xs">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <div className="text-2xl xl:text-3xl font-black text-rose-900 tracking-tight leading-tight">
              Desqualificação Imediata (-100%)
            </div>
            <p className="text-sm xl:text-base text-rose-900/90 leading-relaxed font-medium">
              O sistema possui auditoria cruzada por balanças eletrônicas, câmeras do circuito interno e registros de CLP. A tentativa de burlar as regras resulta em perda imediata e irrecorrível do bônus.
            </p>
          </div>

          <div className="lg:col-span-7 space-y-3.5 xl:space-y-4">
            <div className="text-xs font-black uppercase text-slate-500 tracking-wider">
              Exemplos que Configuram Informação Falsa:
            </div>

            <div className="p-4 xl:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-start gap-3.5">
              <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm xl:text-base font-bold text-slate-900">Desvio de Refugo para Manutenção (ECOBM)</div>
                <div className="text-xs xl:text-sm text-slate-600 mt-1 leading-relaxed">
                  Pegar o refugo gerado por erro operacional (Eco B Produção) e classificar fraudulentamente como "ECOBM Manutenção" para não estourar a tolerância de perda.
                </div>
              </div>
            </div>

            <div className="p-4 xl:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-start gap-3.5">
              <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm xl:text-base font-bold text-slate-900">Declaração Falsa de Parada Automática</div>
                <div className="text-xs xl:text-sm text-slate-600 mt-1 leading-relaxed">
                  Afirmar que a máquina quebrou sozinha em processo automático quando as câmeras e telemetria comprovam que houve intervenção ou negligência operacional.
                </div>
              </div>
            </div>

            <div className="p-4 xl:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-start gap-3.5">
              <AlertOctagon className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm xl:text-base font-bold text-slate-900">Fraude em Tara, Peso ou Metragem</div>
                <div className="text-xs xl:text-sm text-slate-600 mt-1 leading-relaxed">
                  Lançar pesos brutos inexistentes, taras incorretas de bobinas ou metragens falsas de corte para simular cumprimento de meta.
                </div>
              </div>
            </div>
          </div>
        </div>
      )
    },

    // SLIDE 17: CONCLUSÃO & DIRETRIZES FINAIS
    {
      id: 17,
      category: 'Compromisso com o Sucesso',
      badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      title: 'Conclusão: As 5 Chaves do Operador Nota 10',
      subtitle: 'Resumo das Melhores Práticas para Garantir a Bonificação Máxima Todos os Meses',
      content: (
        <div className="flex-1 flex flex-col justify-center items-center my-auto w-full space-y-5 xl:space-y-7 py-2">
          {/* As 5 Chaves Centralizadas no Meio da Tela */}
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3.5 xl:gap-4 w-full">
            <div className="p-5 xl:p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center font-black text-sm">
                1
              </div>
              <div className="text-sm xl:text-base font-bold text-slate-900">Meta &amp; Ritmo</div>
              <div className="text-xs xl:text-sm text-slate-600 leading-relaxed font-medium">
                Atingir 100% da meta proporcional ajustada (kg/h ou m²) para evitar descontos por déficit.
              </div>
            </div>

            <div className="p-5 xl:p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center font-black text-sm">
                2
              </div>
              <div className="text-sm xl:text-base font-bold text-slate-900">Refugo Eco A &amp; B</div>
              <div className="text-xs xl:text-sm text-slate-600 leading-relaxed font-medium">
                Manter Eco A e Eco B até 8%; acima de 8% até 10% o desconto é proporcional (teto 10% cada).
              </div>
            </div>

            <div className="p-5 xl:p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-black text-sm">
                3
              </div>
              <div className="text-sm xl:text-base font-bold text-slate-900">Limpeza Ágil</div>
              <div className="text-xs xl:text-sm text-slate-600 leading-relaxed font-medium">
                Cumprir paradas obrigatórias de limpeza sem nunca passar de 30 minutos em um único evento.
              </div>
            </div>

            <div className="p-5 xl:p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-purple-600 text-white flex items-center justify-center font-black text-sm">
                4
              </div>
              <div className="text-sm xl:text-base font-bold text-slate-900">Pontualidade</div>
              <div className="text-xs xl:text-sm text-slate-600 leading-relaxed font-medium">
                Cumprir a jornada, zelar pelos EPIs e comunicar liderança imediatamente em imprevistos.
              </div>
            </div>

            <div className="p-5 xl:p-6 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center font-black text-sm">
                5
              </div>
              <div className="text-sm xl:text-base font-bold text-slate-900">Honestidade</div>
              <div className="text-xs xl:text-sm text-slate-600 leading-relaxed font-medium">
                Apontar 100% da verdade no sistema. A confiança operacional é inegociável.
              </div>
            </div>
          </div>

          {/* Card de Finalização e Agradecimento (Sem botão de reiniciar) */}
          <div className="p-6 xl:p-7 rounded-3xl bg-gradient-to-r from-amber-50 via-amber-100/70 to-emerald-50 border-2 border-amber-300 w-full text-center space-y-2.5 shadow-xs">
            <div className="text-lg xl:text-2xl font-black text-slate-900 flex items-center justify-center gap-3">
              <Award className="w-6 h-6 text-amber-600 shrink-0" />
              <span>MUITO OBRIGADO PELA ATENÇÃO E DEDICAÇÃO DE TODOS!</span>
            </div>
            <p className="text-sm xl:text-base text-slate-700 font-medium max-w-4xl mx-auto leading-relaxed">
              Produzir com <strong>qualidade, segurança e disciplina</strong> é o nosso maior compromisso. Contamos com o empenho e o profissionalismo de cada operador e auxiliar para superarmos juntos todas as metas e alcançarmos a bonificação máxima!
            </p>
            <div className="pt-1 flex items-center justify-center gap-2 text-xs xl:text-sm font-bold text-amber-900 uppercase tracking-wider">
              <Sparkles className="w-4 h-4 text-amber-600" />
              <span>Manupackaging Brasil — Rumo à Excelência Operacional</span>
              <Sparkles className="w-4 h-4 text-amber-600" />
            </div>
          </div>
        </div>
      )
    }
  ];

  const totalSlides = slides.length;

  const nextSlide = useCallback(() => {
    setCurrentSlide(prev => (prev < totalSlides - 1 ? prev + 1 : prev));
  }, [totalSlides]);

  const prevSlide = useCallback(() => {
    setCurrentSlide(prev => (prev > 0 ? prev - 1 : prev));
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        nextSlide();
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        prevSlide();
      } else if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
          setIsFullscreen(false);
        } else {
          onClose();
        }
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, nextSlide, prevSlide, onClose]);

  // Autoplay support
  useEffect(() => {
    if (!isOpen || !isAutoplay) return;
    const interval = setInterval(() => {
      setCurrentSlide(prev => (prev < totalSlides - 1 ? prev + 1 : 0));
    }, 15000);
    return () => clearInterval(interval);
  }, [isOpen, isAutoplay, totalSlides]);

  // Sync fullscreen change events
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  if (!isOpen) return null;

  const activeSlide = slides[currentSlide];

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 bg-slate-100 text-slate-900 flex flex-col justify-between h-screen w-screen overflow-hidden select-none"
    >
      {/* Top Header / Progress Bar (HIDDEN IN FULLSCREEN per user instruction) */}
      {!isFullscreen && (
        <div className="w-full bg-white border-b border-slate-200/90 shadow-2xs px-4 md:px-8 py-2.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center text-slate-950 font-black shadow-2xs">
              <MonitorPlay className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="text-[10px] font-black uppercase tracking-wider text-amber-700 flex items-center gap-1.5">
                <span>Manupackaging</span>
                <span className="text-slate-300">•</span>
                <span>Apresentação de Regras</span>
              </div>
              <div className="text-xs md:text-sm font-black text-slate-900 tracking-tight">
                Gestão de Bônus de Produção
              </div>
            </div>
          </div>

          {/* Slide Tracker / Pills */}
          <div className="hidden md:flex items-center gap-1.5 bg-slate-100 px-3 py-1 rounded-full border border-slate-200">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                onClick={() => setCurrentSlide(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === currentSlide
                    ? 'w-6 bg-amber-500 shadow-2xs'
                    : 'w-2 bg-slate-300 hover:bg-slate-400'
                }`}
                title={`Slide ${idx + 1}: ${s.title}`}
              />
            ))}
            <span className="text-[11px] font-mono font-bold text-slate-600 ml-2">
              {String(currentSlide + 1).padStart(2, '0')} / {String(totalSlides).padStart(2, '0')}
            </span>
          </div>

          {/* Header Controls */}
          <div className="flex items-center gap-2">
            {/* Download PowerPoint Button */}
            <button
              onClick={handleDownloadPptx}
              disabled={isDownloadingPptx}
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-95 text-slate-950 border border-amber-600/30 text-xs font-black flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
              title="Baixar Apresentação no formato PowerPoint (.pptx)"
            >
              <Download className={`w-3.5 h-3.5 ${isDownloadingPptx ? 'animate-bounce' : ''}`} />
              <span className="hidden sm:inline">{isDownloadingPptx ? 'Gerando PPTX...' : 'Baixar PowerPoint'}</span>
            </button>

            {/* Autoplay button */}
            <button
              onClick={() => setIsAutoplay(prev => !prev)}
              className={`p-1.5 px-2.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                isAutoplay
                  ? 'bg-amber-100 border-amber-300 text-amber-900'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
              title={isAutoplay ? 'Pausar Autoplay (15s)' : 'Iniciar Autoplay (15s)'}
            >
              {isAutoplay ? <Pause className="w-3.5 h-3.5 text-amber-700" /> : <Play className="w-3.5 h-3.5 text-slate-600" />}
              <span className="hidden sm:inline">{isAutoplay ? 'Pausar' : 'Automático'}</span>
            </button>

            {/* Fullscreen Toggle */}
            <button
              onClick={toggleFullscreen}
              className="p-1.5 px-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 transition-colors cursor-pointer shadow-2xs"
              title="Tela Cheia (F)"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="p-1.5 px-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 transition-colors cursor-pointer"
              title="Fechar Apresentação (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Slide Area: Full viewport presence, optimal vertical distribution */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 md:px-12 lg:px-16 py-3 sm:py-4 w-full flex flex-col justify-between">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeSlide.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="w-full min-h-full flex-1 flex flex-col justify-between gap-3"
          >
            {/* Header: Categoria, Títulos e Logo Manupackaging ISO 9001 */}
            <div className="flex items-start justify-between gap-4 shrink-0">
              <div className="space-y-1.5 max-w-4xl">
                <div className="flex items-center gap-2.5">
                  <span className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border shadow-2xs ${activeSlide.badgeColor}`}>
                    {activeSlide.category}
                  </span>
                  <span className="text-xs sm:text-sm text-slate-500 font-mono font-bold">
                    Slide {activeSlide.id} de {totalSlides}
                  </span>
                </div>

                <h2 className="text-2xl md:text-3xl lg:text-4xl font-black text-slate-900 tracking-tight leading-tight">
                  {activeSlide.title}
                </h2>
                <p className="text-sm md:text-base text-slate-600 font-medium leading-relaxed">
                  {activeSlide.subtitle}
                </p>
              </div>

              {/* Logo Manupackaging ISO 9001 & Fullscreen Controls */}
              <div className="flex items-center gap-3 shrink-0">
                <img
                  src="/assets/aistudio/ap_logo-ISO-Manuli__002__42f5b2f1.png"
                  alt="Manupackaging ISO 9001:2015"
                  className="w-20 h-20 md:w-24 md:h-24 object-contain drop-shadow-2xs select-none"
                />

                {isFullscreen && (
                  <div className="flex items-center gap-1.5 ml-1">
                    <button
                      onClick={handleDownloadPptx}
                      disabled={isDownloadingPptx}
                      className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black flex items-center gap-1 cursor-pointer"
                      title="Baixar PowerPoint (.pptx)"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PPTX</span>
                    </button>
                    <button
                      onClick={toggleFullscreen}
                      className="p-1.5 rounded-lg bg-white/80 hover:bg-white text-slate-700 text-xs border border-slate-300 cursor-pointer"
                      title="Sair da Tela Cheia (F)"
                    >
                      <Minimize2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={onClose}
                      className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs border border-rose-200 cursor-pointer"
                      title="Fechar (Esc)"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Slide Body: Expands to fill available vertical space */}
            <div className="flex-1 flex flex-col justify-center py-1 w-full">
              {activeSlide.content}
            </div>

            {/* Rodapé do Slide com Nome do Supervisor Adaías Melo */}
            <div className="flex justify-end pt-1 shrink-0">
              <span className="text-xs md:text-sm text-slate-500 font-bold tracking-wide">
                Adaías Melo – Supervisor de Produção
              </span>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Bottom Footer Navigation */}
      <div className="w-full bg-white border-t border-slate-200/90 shadow-2xs px-4 md:px-8 py-2.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-mono hidden sm:flex">
            <span>Navegue com</span>
            <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-[9px] text-slate-700 font-bold">←</kbd>
            <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-[9px] text-slate-700 font-bold">→</kbd>
            <span>ou</span>
            <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 text-[9px] text-slate-700 font-bold">ESPAÇO</kbd>
          </div>

          <button
            onClick={handleDownloadPptx}
            disabled={isDownloadingPptx}
            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Baixar Apresentação PowerPoint (.pptx)"
          >
            <Download className="w-3.5 h-3.5 text-amber-600" />
            <span>PowerPoint (.pptx)</span>
          </button>
        </div>

        {/* Center Progress Text */}
        <div className="text-xs font-bold text-slate-600">
          Slide <span className="text-slate-900 font-mono font-black text-sm">{currentSlide + 1}</span> de <span className="text-slate-900 font-mono font-black text-sm">{totalSlides}</span>
        </div>

        {/* Previous / Next Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={prevSlide}
            disabled={currentSlide === 0}
            className={`px-3.5 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 border transition-all cursor-pointer ${
              currentSlide === 0
                ? 'opacity-40 cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400'
                : 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700 shadow-2xs'
            }`}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Anterior</span>
          </button>

          <button
            onClick={nextSlide}
            disabled={currentSlide === totalSlides - 1}
            className={`px-4 py-1.5 rounded-xl font-black text-xs flex items-center gap-1.5 uppercase tracking-wider transition-all cursor-pointer ${
              currentSlide === totalSlides - 1
                ? 'opacity-40 cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400'
                : 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 shadow-xs active:scale-95'
            }`}
          >
            <span>{currentSlide === totalSlides - 1 ? 'Fim' : 'Próximo'}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
