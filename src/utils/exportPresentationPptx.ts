import pptxgen from 'pptxgenjs';

const getLogoDataUrl = async (): Promise<string> => {
  try {
    const res = await fetch('/assets/aistudio/ap_logo-ISO-Manuli__002__42f5b2f1.png');
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = () => resolve('');
      reader.readAsDataURL(blob);
    });
  } catch {
    return '';
  }
};

export const exportBonusRulesPptx = async () => {
  const logoData = await getLogoDataUrl();
  const pptx = new pptxgen();
  pptx.layout = 'LAYOUT_WIDE'; // 16:9 widescreen (13.33" x 7.5")
  pptx.author = 'Adaías Melo – Supervisor de Produção';
  pptx.company = 'Manupackaging';
  pptx.subject = 'Regras de Bonificação de Produção';
  pptx.title = 'Gestão de Bônus de Produção - Regras e Critérios';

  const BG_COLOR = 'F8FAFC';
  const CARD_BG = 'FFFFFF';
  const BORDER_COLOR = 'CBD5E1';
  const TEXT_DARK = '0F172A';
  const TEXT_MUTED = '334155';
  const AMBER = 'D97706';
  const EMERALD = '059669';
  const BLUE = '2563EB';
  const ROSE = 'DC2626';
  const PURPLE = '7C3AED';

  // Helper to add header to any slide filling the upper space
  const addSlideHeader = (slide: pptxgen.Slide, category: string, title: string, subtitle: string) => {
    slide.background = { color: BG_COLOR };

    // Category Pill
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 0.28, w: 3.6, h: 0.38,
      rectRadius: 0.15,
      fill: { color: 'FEF3C7' },
      line: { color: 'FDE68A', width: 1 }
    });
    slide.addText(category.toUpperCase(), {
      x: 0.65, y: 0.28, w: 3.6, h: 0.38,
      fontSize: 11, bold: true, color: '92400E', align: 'center', valign: 'middle'
    });

    // Title
    slide.addText(title, {
      x: 0.65, y: 0.72, w: 10.6, h: 0.62,
      fontSize: 26, bold: true, color: TEXT_DARK
    });

    // Subtitle (Tamanho 14)
    slide.addText(subtitle, {
      x: 0.65, y: 1.36, w: 10.6, h: 0.38,
      fontSize: 14, color: TEXT_MUTED
    });

    // Logo ISO 9001 on top-right
    if (logoData) {
      slide.addImage({
        data: logoData,
        x: 11.5,
        y: 0.26,
        w: 1.32,
        h: 1.32
      });
    }

    // Supervisor Footer on bottom-right (Tamanho 14)
    slide.addText('Adaías Melo – Supervisor de Produção', {
      x: 7.0,
      y: 7.14,
      w: 5.68,
      h: 0.28,
      fontSize: 12,
      bold: true,
      color: '64748B',
      align: 'right'
    });
  };

  // ==========================================
  // SLIDE 1: INTRODUÇÃO
  // ==========================================
  {
    const slide = pptx.addSlide();
    addSlideHeader(slide, 'Programa de Excelência', 'Gestão de Bônus de Produção', 'Manual Completo de Regras, Metas Operacionais e Critérios • Vigência: a partir de 01/11/2026 (Ciclo Nov/2026+)');

    // Left card
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 1.82, w: 7.0, h: 5.24, rectRadius: 0.2,
      fill: { color: CARD_BG }, line: { color: BORDER_COLOR, width: 1.2 }
    });
    slide.addText('Reconhecer quem entrega performance real com disciplina e qualidade.', {
      x: 0.95, y: 2.05, w: 6.4, h: 1.05, fontSize: 22, bold: true, color: TEXT_DARK
    });
    slide.addText('O programa de bonificação da fábrica foi estruturado para recompensar a eficiência operacional nas condições reais de cada turno, equilibrando produtividade, redução de perdas técnicas e pontualidade da equipe.', {
      x: 0.95, y: 3.18, w: 6.4, h: 1.45, fontSize: 14, color: TEXT_MUTED
    });

    // 3 Metric Pills
    const metrics = [
      { label: 'Auxiliar / Operador (+Cesta)', val: 'R$ 250 / 300', color: AMBER },
      { label: 'Matriz com Teto Fixo', val: '8 Critérios', color: EMERALD },
      { label: 'Soma Oficial dos Pesos', val: '100%', color: BLUE }
    ];
    metrics.forEach((m, i) => {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.95 + i * 2.13, y: 4.8, w: 2.05, h: 2.05, rectRadius: 0.15,
        fill: { color: 'F1F5F9' }, line: { color: BORDER_COLOR, width: 1 }
      });
      slide.addText(m.val, {
        x: 0.95 + i * 2.13, y: 5.05, w: 2.05, h: 0.85,
        fontSize: 20, bold: true, color: m.color, align: 'center'
      });
      slide.addText(m.label, {
        x: 0.95 + i * 2.13, y: 5.95, w: 2.05, h: 0.75,
        fontSize: 13, bold: true, color: TEXT_DARK, align: 'center'
      });
    });

    // Right card: 4 pillars
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 7.85, y: 1.82, w: 4.83, h: 5.24, rectRadius: 0.2,
      fill: { color: CARD_BG }, line: { color: BORDER_COLOR, width: 1.2 }
    });
    slide.addText('OS 4 PILARES & MATRIZ DE 100%', {
      x: 8.15, y: 2.05, w: 4.25, h: 0.45, fontSize: 16, bold: true, color: AMBER
    });

    const pillars = [
      { n: '1', t: 'Matriz 100% com Tetos', d: '8 critérios somando 100%: bateu o teto do critério, o desconto nele trava.' },
      { n: '2', t: 'Refugo Eco A (10%) & Eco B (10%)', d: 'Isentos até 8%. Entre 8% e 10% proporcional; em 10% para no teto.' },
      { n: '3', t: 'Paradas de Máquina (Teto 20%)', d: 'Limpeza até 30 min isenta; acima de 30 min: 0,5%/min até o máximo de 20%.' },
      { n: '4', t: 'Segurança, Qualidade, RH & Apont.', d: 'Faltas, atestados, atrasos não justificados e faltas graves zeram 100%.' }
    ];
    pillars.forEach((p, i) => {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 8.15, y: 2.58 + i * 1.08, w: 4.23, h: 0.98, rectRadius: 0.12,
        fill: { color: 'F8FAFC' }, line: { color: BORDER_COLOR, width: 1 }
      });
      slide.addText(`${p.n}. ${p.t}`, {
        x: 8.35, y: 2.66 + i * 1.08, w: 3.9, h: 0.42, fontSize: 14.5, bold: true, color: TEXT_DARK
      });
      slide.addText(p.d, {
        x: 8.35, y: 3.06 + i * 1.08, w: 3.9, h: 0.46, fontSize: 12.5, color: TEXT_MUTED
      });
    });
  }

  // ==========================================
  // SLIDE 2: COMPARATIVO POR FUNÇÃO & CESTA BÁSICA (VR ALIMENTAÇÃO)
  // ==========================================
  {
    const slide = pptx.addSlide();
    addSlideHeader(slide, 'Benefícios & VR Alimentação', 'Comparativo de Metas por Função & Cesta Básica', 'Evolução dos Valores de Bonificação e Saldo Total Depositado no Cartão VR Alimentação (Vigência: 01/11/2026+)');

    // Top Explanatory Banner (Tamanho 14)
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 1.82, w: 12.03, h: 0.95, rectRadius: 0.15,
      fill: { color: 'ECFDF5' }, line: { color: 'A7F3D0', width: 1.2 }
    });
    slide.addText('CESTA BÁSICA PADRONIZADA EM R$ 236,00 PARA TODOS OS COLABORADORES:\nA nova meta mensal atingida é somada à cesta básica fixa (R$ 236,00). O valor total resultante cai direto no cartão VR Alimentação do colaborador!', {
      x: 0.9, y: 1.9, w: 11.5, h: 0.78, fontSize: 14, bold: true, color: '065F46'
    });

    // Comparative Table (3 Linhas - Tamanho 14)
    const tableHeader = [
      { text: 'Função', options: { bold: true, fill: { color: 'F1F5F9' }, color: TEXT_DARK, align: 'left' } },
      { text: 'Setor', options: { bold: true, fill: { color: 'F1F5F9' }, color: TEXT_DARK, align: 'left' } },
      { text: 'Meta Antiga', options: { bold: true, fill: { color: 'F1F5F9' }, color: TEXT_MUTED, align: 'center' } },
      { text: 'Nova Meta', options: { bold: true, fill: { color: 'FEF3C7' }, color: '92400E', align: 'center' } },
      { text: 'Aumento (R$)', options: { bold: true, fill: { color: 'ECFDF5' }, color: '065F46', align: 'center' } },
      { text: 'Aumento (%)', options: { bold: true, fill: { color: 'ECFDF5' }, color: '065F46', align: 'center' } },
      { text: 'Cesta Básica', options: { bold: true, fill: { color: 'F8FAFC' }, color: TEXT_DARK, align: 'center' } },
      { text: 'Total no Cartão VR', options: { bold: true, fill: { color: '059669' }, color: 'FFFFFF', align: 'center' } }
    ];

    const tableRows = [
      tableHeader,
      [
        { text: 'Aux. de Produção', options: { bold: true } },
        { text: 'Extrusão/ Fita' },
        { text: 'R$ 100,00', options: { color: TEXT_MUTED, align: 'center' } },
        { text: 'R$ 250,00', options: { bold: true, color: AMBER, align: 'center' } },
        { text: '+ R$ 150,00', options: { bold: true, color: EMERALD, align: 'center' } },
        { text: '+ 150,0%', options: { bold: true, color: EMERALD, align: 'center' } },
        { text: '+ R$ 236,00', options: { align: 'center' } },
        { text: 'R$ 486,00', options: { bold: true, color: '065F46', fill: { color: 'ECFDF5' }, align: 'center' } }
      ],
      [
        { text: 'Op. de Extrusora', options: { bold: true } },
        { text: 'Extrusão' },
        { text: 'R$ 200,00', options: { color: TEXT_MUTED, align: 'center' } },
        { text: 'R$ 300,00', options: { bold: true, color: BLUE, align: 'center' } },
        { text: '+ R$ 100,00', options: { bold: true, color: EMERALD, align: 'center' } },
        { text: '+ 50,0%', options: { bold: true, color: EMERALD, align: 'center' } },
        { text: '+ R$ 236,00', options: { align: 'center' } },
        { text: 'R$ 536,00', options: { bold: true, color: '1E3A8A', fill: { color: 'EFF6FF' }, align: 'center' } }
      ],
      [
        { text: 'Operador I', options: { bold: true } },
        { text: 'Corte de Fita' },
        { text: 'R$ 150,00', options: { color: TEXT_MUTED, align: 'center' } },
        { text: 'R$ 300,00', options: { bold: true, color: BLUE, align: 'center' } },
        { text: '+ R$ 150,00', options: { bold: true, color: EMERALD, align: 'center' } },
        { text: '+ 100,0%', options: { bold: true, color: EMERALD, align: 'center' } },
        { text: '+ R$ 236,00', options: { align: 'center' } },
        { text: 'R$ 536,00', options: { bold: true, color: '1E3A8A', fill: { color: 'EFF6FF' }, align: 'center' } }
      ]
    ];

    slide.addTable(tableRows as any, {
      x: 0.65, y: 2.88, w: 12.03, h: 2.35,
      fontSize: 14,
      border: { pt: 1, color: BORDER_COLOR },
      fill: { color: CARD_BG }
    });

    // 2 Quick Summary Cards (Títulos 16, Textos 14)
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 5.38, w: 5.9, h: 1.68, rectRadius: 0.15,
      fill: { color: 'FEF3C7' }, line: { color: 'FDE68A', width: 1.2 }
    });
    slide.addText('AUXILIARES DE PRODUÇÃO (TODOS OS SETORES)', { x: 0.9, y: 5.52, w: 5.4, h: 0.38, fontSize: 16, bold: true, color: '92400E' });
    slide.addText('Nova Meta: R$ 250,00 + Cesta Básica: R$ 236,00\n➔ VALOR NO CARTÃO VR ALIMENTAÇÃO: R$ 486,00', {
      x: 0.9, y: 5.95, w: 5.4, h: 0.95, fontSize: 14, bold: true, color: TEXT_DARK
    });

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 6.78, y: 5.38, w: 5.9, h: 1.68, rectRadius: 0.15,
      fill: { color: 'EFF6FF' }, line: { color: 'BFDBFE', width: 1.2 }
    });
    slide.addText('OPERADORES I (EXTRUSÃO E CORTE DE FITA)', { x: 7.05, y: 5.52, w: 5.4, h: 0.38, fontSize: 16, bold: true, color: '1E3A8A' });
    slide.addText('Nova Meta: R$ 300,00 + Cesta Básica: R$ 236,00\n➔ VALOR NO CARTÃO VR ALIMENTAÇÃO: R$ 536,00', {
      x: 7.05, y: 5.95, w: 5.4, h: 0.95, fontSize: 14, bold: true, color: TEXT_DARK
    });
  }

  // ==========================================
  // SLIDE 3: MATRIZ DOS 8 CRITÉRIOS E PESOS (100%)
  // ==========================================
  {
    const slide = pptx.addSlide();
    addSlideHeader(slide, 'Matriz Oficial (Peso = 100%)', 'Matriz dos 8 Critérios de Avaliação & Tetos (100%)', 'Distribuição Oficial dos Pesos Máximos + Assiduidade · Vigência: a partir de 01/11/2026 (Ciclo Nov/2026+)');

    const matrixHeader = [
      { text: 'Critério de Avaliação', options: { bold: true, fill: { color: '065F46' }, color: 'FFFFFF', align: 'left' } },
      { text: 'Regra Aplicada e Limite de Desconto', options: { bold: true, fill: { color: '065F46' }, color: 'FFFFFF', align: 'left' } },
      { text: 'Peso Máx.', options: { bold: true, fill: { color: '065F46' }, color: 'FFFFFF', align: 'center' } }
    ];
    const matrixRows = [
      matrixHeader,
      [
        { text: '1. RH', options: { bold: true } },
        { text: 'Atendimento aos processos administrativos, saídas e atrasos justificados (teto fixo no critério).' },
        { text: '10%', options: { bold: true, color: '065F46', fill: { color: 'ECFDF5' }, align: 'center' } }
      ],
      [
        { text: '2. Refugo Eco A', options: { bold: true } },
        { text: 'Isento até 8,0%. Entre 8,0% e 10,0%: proporcional (0,5%/décimo); em ≥ 10% para no teto.' },
        { text: '10%', options: { bold: true, color: '065F46', fill: { color: 'ECFDF5' }, align: 'center' } }
      ],
      [
        { text: '3. Refugo Eco B', options: { bold: true } },
        { text: 'Eco BP + Borra (Eco BM isento). Isento até 8,0%; proporcional de 8% a 10%; em ≥ 10% trava.' },
        { text: '10%', options: { bold: true, color: '065F46', fill: { color: 'ECFDF5' }, align: 'center' } }
      ],
      [
        { text: '4. Paradas de Máquina', options: { bold: true } },
        { text: 'Limpeza até 30 min = isenta; acima de 30 min desconta 0,5% por min excedente até o teto máximo.' },
        { text: '20%', options: { bold: true, color: '92400E', fill: { color: 'FEF3C7' }, align: 'center' } }
      ],
      [
        { text: '5. Segurança', options: { bold: true } },
        { text: 'Infrações de segurança e não uso obrigatório de EPIs (1ª ocorrência até o teto; grave = 100%).' },
        { text: '10%', options: { bold: true, color: '065F46', fill: { color: 'ECFDF5' }, align: 'center' } }
      ],
      [
        { text: '6. Qualidade', options: { bold: true } },
        { text: 'Não conformidades técnicas, reclamações internas, matéria-prima molhada e retrabalho.' },
        { text: '20%', options: { bold: true, color: '92400E', fill: { color: 'FEF3C7' }, align: 'center' } }
      ],
      [
        { text: '7. Erro Operacional', options: { bold: true } },
        { text: 'Devoluções externas, desperdício ou falhas na operação.' },
        { text: '10%', options: { bold: true, color: '065F46', fill: { color: 'ECFDF5' }, align: 'center' } }
      ],
      [
        { text: '8. Mau Preenchimento', options: { bold: true } },
        { text: 'Erros, omissões ou rasuras no apontamento diário de produção.' },
        { text: '10%', options: { bold: true, color: '065F46', fill: { color: 'ECFDF5' }, align: 'center' } }
      ],
      [
        { text: 'TOTAL OFICIAL DA MATRIZ DE DESCONTOS', options: { bold: true, fill: { color: 'ECFCCB' }, color: '064E3B', colspan: 2 } },
        { text: '100%', options: { bold: true, fill: { color: 'ECFCCB' }, color: '064E3B', align: 'center' } }
      ]
    ];

    slide.addTable(matrixRows as any, {
      x: 0.65, y: 1.82, w: 12.03, h: 4.18,
      fontSize: 11.5,
      colW: [2.7, 7.93, 1.4],
      border: { pt: 0.8, color: BORDER_COLOR },
      fill: { color: CARD_BG }
    });

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 6.16, w: 12.03, h: 0.85, rectRadius: 0.15,
      fill: { color: 'FEF2F2' }, line: { color: 'FCA5A5', width: 1.5 }
    });
    slide.addText('ATENÇÃO: Faltas, atestados, atrasos não justificados, uso de celular durante o horário de trabalho (falta grave: -100% + advertência), bem como faltas graves de segurança ou medidas disciplinares perdem 100% do bônus.', {
      x: 0.9, y: 6.24, w: 11.53, h: 0.68, fontSize: 12.5, bold: true, color: '991B1B', valign: 'middle'
    });
  }

  // ==========================================
  // SLIDE 3: QUILO-HORA EXTRUSÃO (TOLERÂNCIA 8%)
  // ==========================================
  {
    const slide = pptx.addSlide();
    addSlideHeader(slide, 'Extrusão (Cast 1 e Cast 2)', 'A Meta Baseada nas Condições Reais do Turno', 'Aferição Dinâmica em Quilo-Hora (kg/h) em Função do Material e Velocidade');

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 1.82, w: 12.03, h: 1.0, rectRadius: 0.15,
      fill: { color: 'EFF6FF' }, line: { color: 'BFDBFE', width: 1.2 }
    });
    slide.addText('Regra Fundamental: A meta é vinculada aos kg/h reais que a máquina está rodando naquele turno de 12 horas. Isso considera o material que está sendo puxado (LC3, LC2, ATX) e as velocidades nominais de processo com tolerância oficial de perda fixada em 8,0%.', {
      x: 0.9, y: 1.9, w: 11.5, h: 0.82, fontSize: 14, bold: true, color: '1E3A8A'
    });

    // Cast 1 Card
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 2.95, w: 5.9, h: 4.1, rectRadius: 0.2,
      fill: { color: CARD_BG }, line: { color: BORDER_COLOR, width: 1.2 }
    });
    slide.addText('CAST 1 (EXEMPLO PRÁTICO)', { x: 0.95, y: 3.12, w: 5.3, h: 0.4, fontSize: 16, bold: true, color: AMBER });
    slide.addText('1.000 kg/h', { x: 0.95, y: 3.55, w: 5.3, h: 0.8, fontSize: 34, bold: true, color: TEXT_DARK });
    slide.addText('Material Stretch LC3 rodando a 1.000 kg/h no turno de 12 horas:', { x: 0.95, y: 4.4, w: 5.3, h: 0.45, fontSize: 14, color: TEXT_MUTED });
    slide.addText('• Produção Teórica (12h): 12.000 Kg\n• Tolerância de Perdas (8,0%): - 960 Kg\n• Meta Líquida a Produzir: 11.040 Kg', {
      x: 0.95, y: 4.95, w: 5.3, h: 1.95, fontSize: 15, bold: true, color: TEXT_DARK
    });

    // Cast 2 Card
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 6.78, y: 2.95, w: 5.9, h: 4.1, rectRadius: 0.2,
      fill: { color: CARD_BG }, line: { color: BORDER_COLOR, width: 1.2 }
    });
    slide.addText('CAST 2 (EXEMPLO PRÁTICO)', { x: 7.08, y: 3.12, w: 5.3, h: 0.4, fontSize: 16, bold: true, color: BLUE });
    slide.addText('850 kg/h', { x: 7.08, y: 3.55, w: 5.3, h: 0.8, fontSize: 34, bold: true, color: TEXT_DARK });
    slide.addText('Material Stretch LC2 / ATX rodando a 850 kg/h no turno de 12 horas:', { x: 7.08, y: 4.4, w: 5.3, h: 0.45, fontSize: 14, color: TEXT_MUTED });
    slide.addText('• Produção Teórica (12h): 10.200 Kg\n• Tolerância de Perdas (8,0%): - 816 Kg\n• Meta Líquida a Produzir: 9.384 Kg', {
      x: 7.08, y: 4.95, w: 5.3, h: 1.95, fontSize: 15, bold: true, color: TEXT_DARK
    });
  }

  // ==========================================
  // SLIDE 4: META PROPORCIONAL DIÁRIA & O QUE FALTA NO DIA
  // ==========================================
  {
    const slide = pptx.addSlide();
    addSlideHeader(slide, 'Meta Proporcional Diária', 'Meta Ajustada Diária & O Que Falta no Dia', 'Como as Paradas Abatem a Meta do Turno e Como é Apurado o Déficit Diário (O Tanto que Falta)');

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 1.82, w: 12.03, h: 0.92, rectRadius: 0.15,
      fill: { color: 'ECFEFF' }, line: { color: 'A5F3FC', width: 1.2 }
    });
    slide.addText('JUSTIÇA OPERACIONAL NO DIA: A empresa não cobra o tempo de máquina parada por manutenção, energia ou processo. Todo dia a Meta Nominal vira Meta Ajustada pelas horas úteis. Se produzir menos, apura-se Falta = Meta Ajustada - Produzido e % = Falta ÷ Meta Ajustada.', {
      x: 0.9, y: 1.9, w: 11.5, h: 0.76, fontSize: 13.5, bold: true, color: '164E63'
    });

    const sectorCards = [
      {
        title: '1. EXTRUSÃO (CAST 1 e 2 · 12h)',
        formula: 'Meta Ajustada = (kg/h × Horas Úteis) × 92%',
        rule: 'Paradas de manutenção, energia e processo abatem 100%. Limpeza abate até 30 min por evento.',
        exTitle: 'Exemplo no Dia (Cast 1 · 1.000 kg/h):',
        exLines: '• 60m manut. + 25m limp. = 10,58h úteis\n• Meta Ajustada: 9.736 kg\n• Produzido Real: 8.762 kg\n➔ Faltaram 974 kg no dia (-10,0%)',
        color: BLUE
      },
      {
        title: '2. RECICLAGEM (EREMA 1 · 12h)',
        formula: 'Meta = Base 12h × (1 - Parados ÷ 720)',
        rule: 'Todas as paradas (Manutenção, Processo e Outros) abatem 100%. Regra dos 30 min não se aplica.',
        exTitle: 'Exemplo no Dia (Base 6.000 kg):',
        exLines: '• 90 min parados (60m man. + 30m proc.)\n• Meta Ajustada: 5.250 kg\n• Produzido Real: 4.987 kg\n➔ Faltaram 263 kg no dia (-5,0%)',
        color: EMERALD
      },
      {
        title: '3. CORTE DE FITA (8,4h / 504m)',
        formula: 'Meta = Nominal × (Horas Úteis ÷ 8,4h)',
        rule: 'Escala 5×2 (16/12): paradas elegíveis abatem 100% dos 504 min úteis. Múltiplos jumbos são ponderados.',
        exTitle: 'Exemplo no Dia (Ghezzi · 52.050 m²):',
        exLines: '• 50,4 min parados = 7,56h úteis (90%)\n• Meta Ajustada: 46.845 m²\n• Produzido Real: 44.503 m²\n➔ Faltaram 2.342 m² no dia (-5,0%)',
        color: PURPLE
      }
    ];

    sectorCards.forEach((sc, i) => {
      const x = 0.65 + i * 4.1;
      slide.addShape(pptx.ShapeType.roundRect, {
        x, y: 2.86, w: 3.85, h: 3.22, rectRadius: 0.18,
        fill: { color: CARD_BG }, line: { color: BORDER_COLOR, width: 1.2 }
      });
      slide.addText(sc.title, { x: x + 0.18, y: 2.98, w: 3.5, h: 0.34, fontSize: 13.5, bold: true, color: sc.color });
      slide.addShape(pptx.ShapeType.roundRect, {
        x: x + 0.18, y: 3.36, w: 3.5, h: 0.42, rectRadius: 0.1,
        fill: { color: '0F172A' }
      });
      slide.addText(sc.formula, { x: x + 0.22, y: 3.38, w: 3.42, h: 0.38, fontSize: 10.5, bold: true, color: 'FCD34D', align: 'center', valign: 'middle' });
      slide.addText(sc.rule, { x: x + 0.18, y: 3.84, w: 3.5, h: 0.65, fontSize: 11.5, color: TEXT_MUTED });

      slide.addShape(pptx.ShapeType.roundRect, {
        x: x + 0.18, y: 4.54, w: 3.5, h: 1.4, rectRadius: 0.12,
        fill: { color: 'F8FAFC' }, line: { color: BORDER_COLOR, width: 0.8 }
      });
      slide.addText(sc.exTitle, { x: x + 0.28, y: 4.6, w: 3.3, h: 0.28, fontSize: 11.5, bold: true, color: TEXT_DARK });
      slide.addText(sc.exLines, { x: x + 0.28, y: 4.9, w: 3.3, h: 0.98, fontSize: 11.5, bold: true, color: ROSE });
    });

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 6.2, w: 12.03, h: 0.82, rectRadius: 0.15,
      fill: { color: 'ECFDF5' }, line: { color: 'A7F3D0', width: 1.2 }
    });
    slide.addText('COMPENSAÇÃO DIÁRIA NO MÊS: Dias acima da meta compensam automaticamente dias abaixo! No fechamento do ciclo, somam-se todas as Metas Ajustadas e toda a Produção Real do mês para apurar o déficit final.', {
      x: 0.9, y: 6.28, w: 11.5, h: 0.66, fontSize: 13, bold: true, color: '065F46'
    });
  }

  // ==========================================
  // SLIDE 5: DESCONTO PROPORCIONAL POR META NÃO BATIDA
  // ==========================================
  {
    const slide = pptx.addSlide();
    addSlideHeader(slide, 'Regra de Déficit de Produção', 'Desconto Proporcional Quando a Meta Não é Batida', 'Quanto Faltou (Kg ou m²) = Mesmo Percentual Descontado do Bônus • Proporcionalidade 1 para 1');

    const topCards = [
      { title: 'BATEU A META = 0% DESCONTO', desc: 'Se Produzido ≥ Meta Ajustada no ciclo, nenhum valor é descontado por meta (R$ 0,00).', bg: 'ECFDF5', line: 'A7F3D0', color: '065F46' },
      { title: 'PROPORCIONAL AO QUE FALTOU', desc: 'Faltou 1%? Desconta 1%. Faltou 5%? Desconta 5%. Faltou 10%? Desconta 10% do bônus.', bg: 'FEF3C7', line: 'FDE68A', color: '92400E' },
      { title: 'FÓRMULA DO DÉFICIT', desc: '1. Falta = Meta - Produzido\n2. % Desc = (Falta ÷ Meta) × 100\n3. Abate R$ = Base × % Desc', bg: '0F172A', line: '334155', color: 'FCD34D', isDark: true }
    ];
    topCards.forEach((c: any, i) => {
      const x = 0.65 + i * 4.1;
      slide.addShape(pptx.ShapeType.roundRect, {
        x, y: 1.82, w: 3.85, h: 1.18, rectRadius: 0.15,
        fill: { color: c.bg }, line: { color: c.line, width: 1.2 }
      });
      slide.addText(c.title, { x: x + 0.16, y: 1.89, w: 3.53, h: 0.3, fontSize: 12.5, bold: true, color: c.color });
      slide.addText(c.desc, { x: x + 0.16, y: 2.2, w: 3.53, h: 0.74, fontSize: 11, bold: Boolean(c.isDark), color: c.isDark ? 'FFFFFF' : TEXT_DARK });
    });

    const goalTableHead = [
      { text: 'Cenário / Setor', options: { bold: true, fill: { color: 'F1F5F9' }, color: TEXT_DARK } },
      { text: 'Meta Ajustada', options: { bold: true, fill: { color: 'F1F5F9' }, color: TEXT_DARK, align: 'right' } },
      { text: 'Produzido Real', options: { bold: true, fill: { color: 'F1F5F9' }, color: TEXT_DARK, align: 'right' } },
      { text: 'O Tanto que Faltou', options: { bold: true, fill: { color: 'FEE2E2' }, color: '991B1B', align: 'right' } },
      { text: '% Desconto', options: { bold: true, fill: { color: 'FEF3C7' }, color: '92400E', align: 'center' } },
      { text: 'Abate Op. (R$ 300)', options: { bold: true, fill: { color: 'FEE2E2' }, color: '991B1B', align: 'right' } },
      { text: 'Abate Aux. (R$ 250)', options: { bold: true, fill: { color: 'FEF3C7' }, color: '92400E', align: 'right' } },
      { text: 'Bônus Op. (+Cesta R$ 236)', options: { bold: true, fill: { color: '059669' }, color: 'FFFFFF', align: 'right' } }
    ];

    const goalTableRows = [
      goalTableHead,
      [
        { text: 'Extrusão — Superou a meta', options: { bold: true, color: EMERALD, fill: { color: 'ECFDF5' } } },
        { text: '200.000 kg', options: { align: 'right', fill: { color: 'ECFDF5' } } },
        { text: '204.500 kg', options: { bold: true, align: 'right', fill: { color: 'ECFDF5' } } },
        { text: '0 kg (+4,5 t)', options: { bold: true, color: EMERALD, align: 'right', fill: { color: 'ECFDF5' } } },
        { text: '0,0%', options: { bold: true, color: EMERALD, align: 'center', fill: { color: 'D1FAE5' } } },
        { text: 'R$ 0,00', options: { bold: true, color: EMERALD, align: 'right', fill: { color: 'ECFDF5' } } },
        { text: 'R$ 0,00', options: { bold: true, color: EMERALD, align: 'right', fill: { color: 'ECFDF5' } } },
        { text: 'R$ 300,00 (VR: R$ 536)', options: { bold: true, color: '065F46', align: 'right', fill: { color: 'D1FAE5' } } }
      ],
      [
        { text: 'Extrusão — Faltou 1.500 kg', options: { bold: true } },
        { text: '150.000 kg', options: { align: 'right' } },
        { text: '148.500 kg', options: { align: 'right' } },
        { text: '1.500 kg', options: { bold: true, color: AMBER, align: 'right' } },
        { text: '1,0%', options: { bold: true, color: AMBER, align: 'center', fill: { color: 'FFFBEB' } } },
        { text: '- R$ 3,00', options: { bold: true, color: ROSE, align: 'right' } },
        { text: '- R$ 2,50', options: { bold: true, color: AMBER, align: 'right' } },
        { text: 'R$ 297,00 (VR: R$ 533)', options: { bold: true, align: 'right' } }
      ],
      [
        { text: 'Corte de Fita — Faltaram 30.000 m²', options: { bold: true } },
        { text: '600.000 m²', options: { align: 'right' } },
        { text: '570.000 m²', options: { align: 'right' } },
        { text: '30.000 m²', options: { bold: true, color: AMBER, align: 'right' } },
        { text: '5,0%', options: { bold: true, color: AMBER, align: 'center', fill: { color: 'FFFBEB' } } },
        { text: '- R$ 15,00', options: { bold: true, color: ROSE, align: 'right' } },
        { text: '- R$ 12,50', options: { bold: true, color: AMBER, align: 'right' } },
        { text: 'R$ 285,00 (VR: R$ 521)', options: { bold: true, align: 'right' } }
      ],
      [
        { text: 'Extrusão — Faltaram 12.000 kg', options: { bold: true } },
        { text: '120.000 kg', options: { align: 'right' } },
        { text: '108.000 kg', options: { align: 'right' } },
        { text: '12.000 kg', options: { bold: true, color: ROSE, align: 'right' } },
        { text: '10,0%', options: { bold: true, color: ROSE, align: 'center', fill: { color: 'FFFBEB' } } },
        { text: '- R$ 30,00', options: { bold: true, color: ROSE, align: 'right' } },
        { text: '- R$ 25,00', options: { bold: true, color: AMBER, align: 'right' } },
        { text: 'R$ 270,00 (VR: R$ 506)', options: { bold: true, align: 'right' } }
      ],
      [
        { text: 'Extrusão — Faltaram 30.000 kg', options: { bold: true } },
        { text: '150.000 kg', options: { align: 'right' } },
        { text: '120.000 kg', options: { align: 'right' } },
        { text: '30.000 kg', options: { bold: true, color: ROSE, align: 'right' } },
        { text: '20,0%', options: { bold: true, color: ROSE, align: 'center', fill: { color: 'FFFBEB' } } },
        { text: '- R$ 60,00', options: { bold: true, color: ROSE, align: 'right' } },
        { text: '- R$ 50,00', options: { bold: true, color: AMBER, align: 'right' } },
        { text: 'R$ 240,00 (VR: R$ 476)', options: { bold: true, align: 'right' } }
      ],
      [
        { text: 'Déficit Alto — Metade da meta', options: { bold: true, color: ROSE, fill: { color: 'FEF2F2' } } },
        { text: '120.000 kg', options: { align: 'right', fill: { color: 'FEF2F2' } } },
        { text: '60.000 kg', options: { align: 'right', fill: { color: 'FEF2F2' } } },
        { text: '60.000 kg', options: { bold: true, color: ROSE, align: 'right', fill: { color: 'FEF2F2' } } },
        { text: '50,0%', options: { bold: true, color: ROSE, align: 'center', fill: { color: 'FEE2E2' } } },
        { text: '- R$ 150,00', options: { bold: true, color: ROSE, align: 'right', fill: { color: 'FEF2F2' } } },
        { text: '- R$ 125,00', options: { bold: true, color: ROSE, align: 'right', fill: { color: 'FEF2F2' } } },
        { text: 'R$ 150,00 (VR: R$ 386)', options: { bold: true, color: '991B1B', align: 'right', fill: { color: 'FEE2E2' } } }
      ]
    ];

    slide.addTable(goalTableRows as any, {
      x: 0.65, y: 3.14, w: 12.03, h: 3.35,
      fontSize: 11,
      border: { pt: 0.8, color: BORDER_COLOR },
      fill: { color: CARD_BG }
    });

    slide.addText('* O desconto por meta soma-se aos 8 critérios da matriz (100%). A Cesta Básica de R$ 236,00 é fixa e nunca sofre desconto.', {
      x: 0.65, y: 6.62, w: 12.03, h: 0.38, fontSize: 11.5, bold: true, color: TEXT_MUTED, align: 'center'
    });
  }

  // ==========================================
  // SLIDE 7: AUXILIARES & FÓRMULA COMPLETA DO MÊS
  // ==========================================
  {
    const slide = pptx.addSlide();
    addSlideHeader(slide, 'Equipe de Apoio & Fechamento', 'Auxiliares (Base R$ 250) & Fórmula Completa do Mês', 'Vínculo Automático por Máquina e Turno + Soma dos 8 Critérios com Teto (100%) e Meta');

    // Left Card: Auxiliares
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 1.82, w: 5.9, h: 5.2, rectRadius: 0.2,
      fill: { color: CARD_BG }, line: { color: BORDER_COLOR, width: 1.2 }
    });
    slide.addText('REGRA DOS AUXILIARES (BASE R$ 250,00)', { x: 0.9, y: 2.0, w: 5.4, h: 0.38, fontSize: 15, bold: true, color: AMBER });
    slide.addText('• Como nos apontamentos vai o nome do operador titular, o sistema vincula o Auxiliar automaticamente pela Máquina e Turno do Quadro Geral de Pessoal.\n• Soma-se toda a Meta Ajustada e Produção da máquina/turno no ciclo.\n• Se faltar volume, o mesmo % faltante incide sobre os R$ 250,00.', {
      x: 0.9, y: 2.45, w: 5.4, h: 2.05, fontSize: 13, color: TEXT_MUTED
    });

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.9, y: 4.6, w: 5.4, h: 2.2, rectRadius: 0.15,
      fill: { color: 'FFFBEB' }, line: { color: 'FDE68A', width: 1.2 }
    });
    slide.addText('EXEMPLO REAL — AUXILIAR CAST 2 (NOTURNO)', { x: 1.1, y: 4.72, w: 5.0, h: 0.34, fontSize: 13, bold: true, color: '92400E' });
    slide.addText('• Meta Ajustada Cast 2 (Noite): 180.000 kg\n• Produção Real no Ciclo: 162.000 kg\n• Déficit: Faltaram 18.000 kg (18.000 ÷ 180.000 = 10,0%)\n➔ Bônus: R$ 250 - 10% (R$ 25) = R$ 225 (+ R$ 236 Cesta = R$ 461 VR)', {
      x: 1.1, y: 5.1, w: 5.0, h: 1.58, fontSize: 12.5, bold: true, color: TEXT_DARK
    });

    // Right Card: Closing Formula & End-to-End Simulation
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 6.78, y: 1.82, w: 5.9, h: 5.2, rectRadius: 0.2,
      fill: { color: CARD_BG }, line: { color: BORDER_COLOR, width: 1.2 }
    });
    slide.addText('FÓRMULA FINAL DO FECHAMENTO MENSAL', { x: 7.05, y: 2.0, w: 5.4, h: 0.38, fontSize: 15, bold: true, color: '0F766E' });

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 7.05, y: 2.48, w: 5.36, h: 0.98, rectRadius: 0.14,
      fill: { color: '0F172A' }
    });
    slide.addText('Desc. Total (%) = mín(100%, Soma dos 8 Critérios + % Meta)\nValor Final = Base - (Base × Desc. Total %) [0 se Eliminatório]', {
      x: 7.2, y: 2.55, w: 5.06, h: 0.84, fontSize: 11.5, bold: true, color: 'FCD34D', valign: 'middle'
    });

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 7.05, y: 3.64, w: 5.36, h: 3.16, rectRadius: 0.15,
      fill: { color: 'F8FAFC' }, line: { color: BORDER_COLOR, width: 1 }
    });
    slide.addText('SIMULAÇÃO COMPLETA — OPERADOR (BASE R$ 300,00)', { x: 7.25, y: 3.76, w: 4.96, h: 0.34, fontSize: 13, bold: true, color: TEXT_DARK });
    slide.addText('1) Meta: 190.000 / 200.000 kg (faltaram 10.000 kg): -5,0% (- R$ 15,00)\n2) Refugo Eco A: 8,40% (4 déc. > 8% × 0,5% | Teto 10%): -2,0% (- R$ 6,00)\n3) Critério RH: 1 saída comunicada (Teto 10%): -10,0% (- R$ 30,00)\n----------------------------------------------------\nDesconto Total: 5,0% + 2,0% + 10,0% = 17,0% (- R$ 51,00)\n➔ Bônus Líquido: R$ 249,00 (+ R$ 236 Cesta = R$ 485,00 VR)', {
      x: 7.25, y: 4.16, w: 4.96, h: 2.5, fontSize: 12, bold: true, color: '065F46'
    });
  }

  // ==========================================
  // SLIDE 8: REFUGO ECO A (10%) & REFUGO ECO B (10%)
  // ==========================================
  {
    const slide = pptx.addSlide();
    addSlideHeader(slide, 'Critérios 2 e 3 · Refugo (Teto 10% Cada)', 'Refugo Eco A (10%) & Refugo Eco B (10%)', 'Isenção Total até 8,0% • Desconto Proporcional de 8,0% a 10,0% • Teto em 10% (Vigência: 01/11/2026+)');

    const losses = [
      { t: 'Critério 2: Refugo Eco A (Teto 10%)', d: 'Isento até 8,0% da produção. Entre 8,0% e 10,0%, desconta proporcionalmente 0,5% do bônus por décimo. Bateu 10,0% ou mais, trava no teto de 10% (-R$ 30 em R$ 300).' },
      { t: 'Critério 3: Refugo Eco B (Teto 10%)', d: 'Soma Eco BP (marcado) + Borra Total. Mesma regra: isento até 8,0%; proporcional de 8,0% a 10,0%; bateu 10,0% ou mais, trava exatamente no teto de 10%.' },
      { t: 'Eco BM Manutenção (100% Isento)', d: 'Refugo decorrente de falha mecânica ou elétrica continua 100% isento — nunca entra na conta do Eco B nem causa qualquer desconto no bônus do operador.' }
    ];
    losses.forEach((l, i) => {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.65 + i * 4.1, y: 1.82, w: 3.85, h: 3.25, rectRadius: 0.2,
        fill: { color: CARD_BG }, line: { color: BORDER_COLOR, width: 1.2 }
      });
      slide.addText(l.t, { x: 0.85 + i * 4.1, y: 2.02, w: 3.45, h: 0.55, fontSize: 15, bold: true, color: TEXT_DARK });
      slide.addText(l.d, { x: 0.85 + i * 4.1, y: 2.68, w: 3.45, h: 2.25, fontSize: 13.5, color: TEXT_MUTED });
    });

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 5.2, w: 12.03, h: 1.85, rectRadius: 0.2,
      fill: { color: 'ECFDF5' }, line: { color: 'A7F3D0', width: 1.2 }
    });
    slide.addText('TRAVA MÁXIMA EM 10%: BATEU 10% DE DESCONTO NO CRITÉRIO, PARA OS DESCONTOS!', { x: 0.95, y: 5.35, w: 11.4, h: 0.4, fontSize: 15.5, bold: true, color: '065F46' });
    slide.addText('Cada décimo (0,10%) entre 8,00% e 10,00% desconta 0,50% do bônus (R$ 1,50/décimo em R$ 300; R$ 1,25 em R$ 250). Mesmo que o refugo no mês ultrapasse 10,00% (ex.: 12%, 15% ou perda total), o desconto trava no teto de 10% em cada critério.', {
      x: 0.95, y: 5.82, w: 11.4, h: 1.1, fontSize: 14, color: '047857'
    });
  }

  // ==========================================
  // SLIDE 9: TABELA PROPORCIONAL DE 8% A 10% (TETO 10%)
  // ==========================================
  {
    const slide = pptx.addSlide();
    addSlideHeader(slide, 'Faixa 8% → 10% (Eco A e Eco B)', 'Tabela Proporcional de Refugo: 8,0% até Teto de 10%', 'Isenção até 8,00% • 0,50% por Décimo até 10,00% • Parada no Teto de 10% (Vigência: a partir de 01/11/2026)');

    // 3 Summary Cards across the top
    const ruleCards = [
      {
        title: 'ATÉ 8,00% = 0% DESCONTO',
        desc: 'Dentro da tolerância oficial: 0% de desconto no critério (R$ 0,00 abatido).',
        bg: 'ECFDF5', line: 'A7F3D0', color: '065F46'
      },
      {
        title: 'DE 8,0% A 10,0% PROPORCIONAL',
        desc: '0,50% no bônus por cada 0,10% acima de 8% (R$ 1,50/décimo em R$ 300; R$ 1,25 em R$ 250).',
        bg: 'FEF3C7', line: 'FDE68A', color: '92400E'
      },
      {
        title: 'BATEU 10,0% ➔ TRAVA NO TETO',
        desc: 'Atingiu 10,0% ou mais: trava no teto de 10% (-R$ 30 em R$ 300 / -R$ 25 em R$ 250).',
        bg: 'FEF2F2', line: 'FECACA', color: '991B1B'
      }
    ];

    ruleCards.forEach((c, i) => {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.65 + i * 4.1, y: 1.82, w: 3.85, h: 1.18, rectRadius: 0.15,
        fill: { color: c.bg }, line: { color: c.line, width: 1.2 }
      });
      slide.addText(c.title, {
        x: 0.8, y: 1.9, w: 3.55, h: 0.35, fontSize: 13, bold: true, color: c.color
      });
      slide.addText(c.desc, {
        x: 0.8, y: 2.25, w: 3.55, h: 0.68, fontSize: 11, color: TEXT_DARK
      });
    });

    // Detailed Simulation Table
    const tableHeader = [
      { text: 'Índice no Critério (Eco A ou B)', options: { bold: true, fill: { color: 'F1F5F9' }, color: TEXT_DARK, align: 'left' } },
      { text: 'Excesso (8→10%)', options: { bold: true, fill: { color: 'F1F5F9' }, color: TEXT_DARK, align: 'center' } },
      { text: 'Décimos', options: { bold: true, fill: { color: 'F1F5F9' }, color: TEXT_DARK, align: 'center' } },
      { text: '% Desconto', options: { bold: true, fill: { color: 'FEE2E2' }, color: '991B1B', align: 'center' } },
      { text: 'Abate Op. (R$ 300)', options: { bold: true, fill: { color: 'FEE2E2' }, color: '991B1B', align: 'right' } },
      { text: 'Abate Aux. (R$ 250)', options: { bold: true, fill: { color: 'FEF3C7' }, color: '92400E', align: 'right' } },
      { text: 'Op. (+Cesta R$ 236)', options: { bold: true, fill: { color: '059669' }, color: 'FFFFFF', align: 'right' } },
      { text: 'Regra / Limite', options: { bold: true, fill: { color: 'F1F5F9' }, color: TEXT_DARK, align: 'center' } }
    ];

    const tableRows = [
      tableHeader,
      [
        { text: '≤ 8,00% (Meta)', options: { bold: true, color: EMERALD, fill: { color: 'ECFDF5' } } },
        { text: '0,00% (Isento)', options: { color: EMERALD, align: 'center', fill: { color: 'ECFDF5' } } },
        { text: '0', options: { align: 'center', fill: { color: 'ECFDF5' } } },
        { text: '0,0%', options: { bold: true, color: EMERALD, align: 'center', fill: { color: 'ECFDF5' } } },
        { text: 'R$ 0,00', options: { bold: true, color: EMERALD, align: 'right', fill: { color: 'ECFDF5' } } },
        { text: 'R$ 0,00', options: { bold: true, color: EMERALD, align: 'right', fill: { color: 'ECFDF5' } } },
        { text: 'R$ 300,00 (VR: R$ 536)', options: { bold: true, color: '065F46', align: 'right', fill: { color: 'D1FAE5' } } },
        { text: '100% Isento', options: { bold: true, color: '065F46', align: 'center', fill: { color: 'ECFDF5' } } }
      ],
      [
        { text: '8,10%', options: { bold: true } },
        { text: '+ 0,10%', options: { color: TEXT_MUTED, align: 'center' } },
        { text: '1 décimo', options: { align: 'center' } },
        { text: '- 0,5%', options: { bold: true, color: AMBER, align: 'center' } },
        { text: '- R$ 1,50', options: { bold: true, color: AMBER, align: 'right' } },
        { text: '- R$ 1,25', options: { bold: true, color: AMBER, align: 'right' } },
        { text: 'R$ 298,50 (VR: R$ 534,50)', options: { bold: true, color: TEXT_DARK, align: 'right' } },
        { text: 'Início da Faixa', options: { color: AMBER, bold: true, align: 'center' } }
      ],
      [
        { text: '8,50%', options: { bold: true } },
        { text: '+ 0,50%', options: { color: TEXT_MUTED, align: 'center' } },
        { text: '5 décimos', options: { align: 'center' } },
        { text: '- 2,5%', options: { bold: true, color: AMBER, align: 'center' } },
        { text: '- R$ 7,50', options: { bold: true, color: AMBER, align: 'right' } },
        { text: '- R$ 6,25', options: { bold: true, color: AMBER, align: 'right' } },
        { text: 'R$ 292,50 (VR: R$ 528,50)', options: { bold: true, color: TEXT_DARK, align: 'right' } },
        { text: 'Proporcional', options: { color: TEXT_MUTED, align: 'center' } }
      ],
      [
        { text: '9,00%', options: { bold: true } },
        { text: '+ 1,00%', options: { color: TEXT_MUTED, align: 'center' } },
        { text: '10 décimos', options: { align: 'center' } },
        { text: '- 5,0%', options: { bold: true, color: ROSE, align: 'center' } },
        { text: '- R$ 15,00', options: { bold: true, color: ROSE, align: 'right' } },
        { text: '- R$ 12,50', options: { bold: true, color: ROSE, align: 'right' } },
        { text: 'R$ 285,00 (VR: R$ 521,00)', options: { bold: true, color: TEXT_DARK, align: 'right' } },
        { text: 'Meio da Faixa', options: { color: TEXT_MUTED, align: 'center' } }
      ],
      [
        { text: '9,50%', options: { bold: true } },
        { text: '+ 1,50%', options: { color: TEXT_MUTED, align: 'center' } },
        { text: '15 décimos', options: { align: 'center' } },
        { text: '- 7,5%', options: { bold: true, color: ROSE, align: 'center' } },
        { text: '- R$ 22,50', options: { bold: true, color: ROSE, align: 'right' } },
        { text: '- R$ 18,75', options: { bold: true, color: ROSE, align: 'right' } },
        { text: 'R$ 277,50 (VR: R$ 513,50)', options: { bold: true, color: TEXT_DARK, align: 'right' } },
        { text: 'Proporcional', options: { color: ROSE, bold: true, align: 'center' } }
      ],
      [
        { text: '10,00%', options: { bold: true, color: ROSE, fill: { color: 'FFFBEB' } } },
        { text: '+ 2,00%', options: { color: ROSE, align: 'center', fill: { color: 'FFFBEB' } } },
        { text: '20 décimos', options: { align: 'center', fill: { color: 'FFFBEB' } } },
        { text: '- 10,0%', options: { bold: true, color: ROSE, align: 'center', fill: { color: 'FFFBEB' } } },
        { text: '- R$ 30,00', options: { bold: true, color: ROSE, align: 'right', fill: { color: 'FFFBEB' } } },
        { text: '- R$ 25,00', options: { bold: true, color: ROSE, align: 'right', fill: { color: 'FFFBEB' } } },
        { text: 'R$ 270,00 (VR: R$ 506,00)', options: { bold: true, color: TEXT_DARK, align: 'right', fill: { color: 'FFFBEB' } } },
        { text: 'Bateu Teto 10%', options: { bold: true, color: '92400E', align: 'center', fill: { color: 'FEF3C7' } } }
      ],
      [
        { text: '> 10,00% (12%, 15%...)', options: { bold: true, color: ROSE, fill: { color: 'FEF2F2' } } },
        { text: 'Travado em 2,00%', options: { color: ROSE, align: 'center', fill: { color: 'FEF2F2' } } },
        { text: '20 (Trava)', options: { align: 'center', fill: { color: 'FEF2F2' } } },
        { text: '- 10,0%', options: { bold: true, color: ROSE, align: 'center', fill: { color: 'FEF2F2' } } },
        { text: '- R$ 30,00', options: { bold: true, color: ROSE, align: 'right', fill: { color: 'FEF2F2' } } },
        { text: '- R$ 25,00', options: { bold: true, color: ROSE, align: 'right', fill: { color: 'FEF2F2' } } },
        { text: 'R$ 270,00 (VR: R$ 506,00)', options: { bold: true, color: TEXT_DARK, align: 'right', fill: { color: 'FEE2E2' } } },
        { text: 'TETO MÁX. (PARA EM 10%)', options: { bold: true, color: '991B1B', align: 'center', fill: { color: 'FEE2E2' } } }
      ]
    ];

    slide.addTable(tableRows as any, {
      x: 0.65, y: 3.12, w: 12.03, h: 3.82,
      fontSize: 10.5,
      border: { pt: 0.8, color: BORDER_COLOR },
      fill: { color: CARD_BG }
    });
  }

  // ==========================================
  // SLIDE 6: ISENÇÃO DO ECOBM
  // ==========================================
  {
    const slide = pptx.addSlide();
    addSlideHeader(slide, 'Regra de Ouro da Extrusão', 'Isenção de ECOBM (Manutenção)', 'Refugo Decorrente de Problemas Mecânicos ou Elétricos Não Prejudica o Operador');

    // Left Explanation
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 1.82, w: 5.9, h: 5.24, rectRadius: 0.2,
      fill: { color: CARD_BG }, line: { color: BORDER_COLOR, width: 1.2 }
    });
    slide.addText('O que é ECOBM?', { x: 0.95, y: 2.05, w: 5.3, h: 0.5, fontSize: 20, bold: true, color: TEXT_DARK });
    slide.addText('ECOBM significa Eco B de Manutenção. É todo refugo gerado por quebras técnicas, trocas de peças, reparos elétricos ou problemas na infraestrutura da máquina.\n\nREGRA MANDATÓRIA:\nO ECOBM é 100% ISENTO da avaliação do operador. Ele é registrado para controle da manutenção, mas no cálculo do bônus ele é COMPLETAMENTE DESCONSIDERADO.', {
      x: 0.95, y: 2.7, w: 5.3, h: 4.15, fontSize: 14, color: TEXT_MUTED
    });

    // Right Comparison Cards
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 6.78, y: 1.82, w: 5.9, h: 2.52, rectRadius: 0.2,
      fill: { color: 'FEF2F2' }, line: { color: 'FECACA', width: 1.2 }
    });
    slide.addText('ECOBP (Produção) - CONTA NA META', { x: 7.08, y: 2.02, w: 5.3, h: 0.42, fontSize: 16, bold: true, color: ROSE });
    slide.addText('Refugo gerado por erro operacional, bobinamento torto ou ajuste de produção. Desconta da meta se passar do limite de tolerância estabelecido (8%).', {
      x: 7.08, y: 2.52, w: 5.3, h: 1.65, fontSize: 14, color: '991B1B'
    });

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 6.78, y: 4.54, w: 5.9, h: 2.52, rectRadius: 0.2,
      fill: { color: 'ECFDF5' }, line: { color: 'A7F3D0', width: 1.2 }
    });
    slide.addText('ECOBM (Manutenção) - 100% ISENTO', { x: 7.08, y: 4.74, w: 5.3, h: 0.42, fontSize: 16, bold: true, color: EMERALD });
    slide.addText('Refugo gerado por parada de motor, quebra mecânica, falha de aquecimento ou manutenção preventiva. Totalmente isento no bônus.', {
      x: 7.08, y: 5.24, w: 5.3, h: 1.65, fontSize: 14, color: '065F46'
    });
  }

  // ==========================================
  // SLIDE 11: PARADAS DE MÁQUINA & LIMPEZA (TETO 20%)
  // ==========================================
  {
    const slide = pptx.addSlide();
    addSlideHeader(slide, 'Critério 4 · Paradas de Máquina (Teto 20%)', 'Paradas de Máquina & Limpeza (Teto Máximo de 20%)', 'Até 30 min = Isento • Passou de 30 min = 0,5% por Minuto Excedente até 20% (Vigência: 01/11/2026+)');

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 1.82, w: 5.9, h: 2.75, rectRadius: 0.2,
      fill: { color: CARD_BG }, line: { color: BORDER_COLOR, width: 1.2 }
    });
    slide.addText('TODAS AS OUTRAS PARADAS ABATEM A META', { x: 0.95, y: 2.02, w: 5.3, h: 0.42, fontSize: 16, bold: true, color: AMBER });
    slide.addText('Na Extrusão, todas as paradas de máquina (manutenção, queda de energia, aquecimento de água, raio, processo ou outros) descontam 100% do tempo produtivo para ajustar a meta justa.\n\nA única parada que gera desconto no critério Paradas de Máquina é a limpeza de matriz/máquina acima de 30 min.', {
      x: 0.95, y: 2.52, w: 5.3, h: 1.9, fontSize: 13.5, color: TEXT_MUTED
    });

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 6.78, y: 1.82, w: 5.9, h: 2.75, rectRadius: 0.2,
      fill: { color: CARD_BG }, line: { color: BORDER_COLOR, width: 1.2 }
    });
    slide.addText('ESCALA PROPORCIONAL > 30 MIN (TETO DE 20%)', { x: 7.08, y: 2.02, w: 5.3, h: 0.42, fontSize: 15, bold: true, color: ROSE });
    slide.addText('Até 30 min por limpeza abate normalmente da meta. Passou de 30 min? Desconta 0,5% por minuto excedente até bater o teto máximo de 20%:\n• 31m = -0,5% • 32m = -1,0% • 50m = -10% • ≥ 70m = -20% (TRAVA)\nChegou em 20%, para o desconto no critério!', {
      x: 7.08, y: 2.52, w: 5.3, h: 1.9, fontSize: 13.5, bold: true, color: TEXT_DARK
    });

    // Ranking and Bonus penalty block
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 4.75, w: 12.03, h: 2.3, rectRadius: 0.2,
      fill: { color: 'FEF2F2' }, line: { color: 'FECACA', width: 1.2 }
    });
    slide.addText('LIMPEZA OBRIGATÓRIA NÃO REALIZADA ➔ -50% NO RANKING E -20% (TETO) NO BÔNUS', {
      x: 0.95, y: 4.95, w: 11.4, h: 0.42, fontSize: 15.5, bold: true, color: ROSE
    });
    slide.addText('Se for determinada uma quantidade de paradas para limpeza no turno (ex.: 2 paradas de limpeza obrigatórias) e o operador realizar menos (ex.: apenas 1 parada):\n• 📉 Desconto de 50% na produção líquida do dia no Ranking de Produtividade (anula a vantagem indevida de volume).\n• 💰 Desconto de 20% diretamente na Bonificação de Produção mensal do operador.\n• 📊 Relatórios contábeis e faturamento mantêm 100% dos quilos reais produzidos na fábrica.', {
      x: 0.95, y: 5.42, w: 11.4, h: 1.5, fontSize: 14, color: '991B1B'
    });
  }

  // ==========================================
  // SLIDE 11: CORTE DE FITA
  // ==========================================
  {
    const slide = pptx.addSlide();
    addSlideHeader(slide, 'Setor de Corte de Fita', 'Regras do Setor de Corte de Fita (Rebobinadeiras)', 'Metas em m² (Turno 8,8h) com Abatimento de Tipo 1, Tipo 2, Lixo e Paradas 100%');

    const machs = [
      { m: 'Ghezzi', g: '60.000 m²', d: 'Meta diária padrão de referência por turno.' },
      { m: 'Lintech', g: '50.000 m²', d: 'Meta diária padrão de referência por turno.' },
      { m: 'Wultec', g: '40.000 m²', d: 'Meta diária padrão de referência por turno.' }
    ];
    machs.forEach((item, i) => {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.65 + i * 4.1, y: 1.82, w: 3.85, h: 2.75, rectRadius: 0.2,
        fill: { color: CARD_BG }, line: { color: BORDER_COLOR, width: 1.2 }
      });
      slide.addText(item.m, { x: 0.85 + i * 4.1, y: 2.02, w: 3.45, h: 0.42, fontSize: 16, bold: true, color: PURPLE });
      slide.addText(item.g, { x: 0.85 + i * 4.1, y: 2.48, w: 3.45, h: 0.8, fontSize: 30, bold: true, color: TEXT_DARK });
      slide.addText(item.d, { x: 0.85 + i * 4.1, y: 3.38, w: 3.45, h: 1.0, fontSize: 14, color: TEXT_MUTED });
    });

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 4.75, w: 12.03, h: 2.3, rectRadius: 0.2,
      fill: { color: 'FAF5FF' }, line: { color: 'E9D5FF', width: 1.2 }
    });
    slide.addText('ABATIMENTO DE PERDAS E PARADAS (FITA & EREMA - DESDE 01/11/2026):', { x: 0.95, y: 4.95, w: 11.4, h: 0.42, fontSize: 16, bold: true, color: '6B21A8' });
    slide.addText('• Perda Tipo 1 e Tipo 2 (m²): Abatem diretamente da metragem atingida no dia.\n• Lixo / Refugo (kg ➔ m²): O peso em kg é convertido em m² pela gramatura do jumbo e abatido da meta.\n• Paradas de Máquina (Fita e Erema): TODAS as paradas (Manutenção, Processo e Outros) descontam 100% do tempo na meta — a regra de 30 min de limpeza não se aplica.', {
      x: 0.95, y: 5.45, w: 11.4, h: 1.45, fontSize: 13.5, color: TEXT_DARK
    });
  }

  // ==========================================
  // SLIDE 13: QUALIDADE (20%), ERRO OPERACIONAL (10%) & APONTAMENTO (10%)
  // ==========================================
  {
    const slide = pptx.addSlide();
    addSlideHeader(slide, 'Critérios 6, 7 e 8 · Qualidade, Erro & Apontamento', 'Qualidade (20%), Erro Operacional (10%) & Apontamento (10%)', 'Regras da Matriz 100% (Vigência: 01/11/2026+): Não Conformidades, Devoluções e Registros Diários');

    const qualityItems = [
      {
        t: 'Erro Operacional (Devolução)',
        p: 'Teto 10%: perde até 10%',
        d: 'Devoluções externas, desperdício ou falhas na operação (ex.: espessura ou bobinamento fora do padrão).'
      },
      {
        t: 'Qualidade: Reclamação Interna',
        p: 'Teto 20%: perde até 20%',
        d: 'Não conformidade técnica detectada pela expedição, controle de qualidade ou retrabalho gerado.'
      },
      {
        t: 'Qualidade: MP Molhada',
        p: 'Teto 20%: perde 20%',
        d: 'Abastecimento com matéria-prima molhada decorrente de falta de atenção no processo produtivo.'
      },
      {
        t: 'Mau Preenchimento',
        p: 'Teto 10%: perde 10%',
        d: 'Erros, omissões de paradas, rasuras ou falhas no apontamento diário de produção.'
      }
    ];

    qualityItems.forEach((q, i) => {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.65 + i * 3.05, y: 1.82, w: 2.9, h: 4.15, rectRadius: 0.2,
        fill: { color: CARD_BG }, line: { color: BORDER_COLOR, width: 1.2 }
      });
      slide.addText(q.t, { x: 0.8 + i * 3.05, y: 2.02, w: 2.6, h: 0.6, fontSize: 15, bold: true, color: TEXT_DARK });
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.8 + i * 3.05, y: 2.72, w: 2.6, h: 0.55, rectRadius: 0.1,
        fill: { color: 'EEF2FF' }, line: { color: 'C7D2FE', width: 1 }
      });
      slide.addText(q.p, { x: 0.8 + i * 3.05, y: 2.78, w: 2.6, h: 0.45, fontSize: 13.5, bold: true, color: '3730A3', align: 'center' });
      slide.addText(q.d, { x: 0.8 + i * 3.05, y: 3.42, w: 2.6, h: 2.4, fontSize: 13.5, color: TEXT_MUTED });
    });

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 6.15, w: 12.03, h: 0.9, rectRadius: 0.15,
      fill: { color: 'F1F5F9' }, line: { color: BORDER_COLOR, width: 1.2 }
    });
    slide.addText('Conferência diária: Todos os apontamentos são validados diariamente pelo líder de turno, respeitando o teto de cada critério.', {
      x: 0.95, y: 6.25, w: 11.4, h: 0.65, fontSize: 13.5, bold: true, color: TEXT_MUTED, align: 'center'
    });
  }

  // ==========================================
  // SLIDE 14: CRITÉRIO RH (10%) & ELIMINATÓRIOS (-100%)
  // ==========================================
  {
    const slide = pptx.addSlide();
    addSlideHeader(slide, 'Critério 1 (RH 10%) & Regra Eliminatória', 'RH (Teto 10%) & Infrações Eliminatórias (-100%)', 'Faltas, Atestados, Atrasos Não Justificados e Medidas Disciplinares Zeram 100% (Vigência: 01/11/2026+)');

    // 4 Zero Tolerance Pills
    const zeroPills = [
      { t: 'Atestado Médico', r: 'PERDE 100%', d: 'Desqualificação total do bônus no mês.' },
      { t: 'Falta (Just./Injust.)', r: 'PERDE 100%', d: 'Qualquer falta no mês zera 100%.' },
      { t: 'Atraso Não Justif.', r: 'PERDE 100%', d: 'Conforme regra oficial, zera 100%.' },
      { t: 'Medida Disciplinar', r: 'PERDE 100%', d: 'Advertência, uso de celular no trabalho (falta grave) ou falta grave zera 100%.' }
    ];
    zeroPills.forEach((p, i) => {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.65 + i * 3.05, y: 1.82, w: 2.9, h: 2.1, rectRadius: 0.18,
        fill: { color: 'FEF2F2' }, line: { color: 'FECACA', width: 1.2 }
      });
      slide.addText(p.t, { x: 0.8 + i * 3.05, y: 1.98, w: 2.6, h: 0.4, fontSize: 14.5, bold: true, color: '991B1B' });
      slide.addText(p.r, { x: 0.8 + i * 3.05, y: 2.42, w: 2.6, h: 0.55, fontSize: 19, bold: true, color: ROSE });
      slide.addText(p.d, { x: 0.8 + i * 3.05, y: 3.05, w: 2.6, h: 0.72, fontSize: 12.5, color: '7F1D1D' });
    });

    // Bottom RH 10% Cap Cards
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 4.15, w: 5.9, h: 2.85, rectRadius: 0.18,
      fill: { color: CARD_BG }, line: { color: BORDER_COLOR, width: 1.2 }
    });
    slide.addText('RH: ATRASO JUSTIFICADO & HE NÃO AUTORIZADA (TETO 10%)', { x: 0.95, y: 4.35, w: 5.3, h: 0.45, fontSize: 14, bold: true, color: AMBER });
    slide.addText('• 1% a cada 10 min (HE não autorizada / atraso) ou -5% (atraso justificado) — máximo de 10%.\n• Ocorrências administrativas de RH somam até o limite máximo de 10% do bônus no critério RH.', {
      x: 0.95, y: 4.9, w: 5.3, h: 1.8, fontSize: 13.5, color: TEXT_MUTED
    });

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 6.78, y: 4.15, w: 5.9, h: 2.85, rectRadius: 0.18,
      fill: { color: 'FEF3C7' }, line: { color: 'FDE68A', width: 1.2 }
    });
    slide.addText('RH: SAÍDA FORA DO HORÁRIO (TETO 10%)', { x: 7.08, y: 4.35, w: 5.3, h: 0.45, fontSize: 14, bold: true, color: '92400E' });
    slide.addText('➔ Desconto de até 10% no critério RH (limitado ao teto de 10%).\n• Saídas antecipadas ou irregularidades de ponto/documentação de RH travam no teto de 10% do critério (abandono grave com medida disciplinar zera 100%).', {
      x: 7.08, y: 4.9, w: 5.3, h: 1.8, fontSize: 13.5, color: '78350F'
    });
  }

  // ==========================================
  // SLIDE 15: SEGURANÇA (10%) & FALTA GRAVE CELULAR (-100% + ADVERTÊNCIA)
  // ==========================================
  {
    const slide = pptx.addSlide();
    addSlideHeader(slide, 'Critério 5 · Segurança (10%) & Falta Grave (-100%)', 'Segurança (Teto 10%) & Normas Disciplinares', 'Uso de Celular = Falta Grave (-100% + Advertência) • EPIs e Tabagismo = Teto 10% na 1ª e 100% Grave');

    const safetyItems = [
      {
        t: 'Uso de Celular (Falta Grave)',
        first: 'Punição Imediata: Perde 100%',
        rec: 'Medida Disciplinar: + Advertência',
        d: 'Uso de celular durante o horário de trabalho é falta grave e será punido com perda de 100% da meta/bônus mais advertência.',
        isCritical: true
      },
      {
        t: 'Fumar em Área Proibida (Seg.)',
        first: '1ª Ocorrência: Perde 10% (Teto)',
        rec: 'Falta Grave / Reinc.: Perde 100%',
        d: 'Tabagismo fora das áreas expressamente designadas. Infração grave contra segurança de incêndio.',
        isCritical: false
      },
      {
        t: 'Não Uso de EPIs (Segurança)',
        first: '1ª Ocorrência: Perde 10% (Teto)',
        rec: 'Falta Grave / Reinc.: Perde 100%',
        d: 'Uso mandatório de protetor auricular, calçado com biqueira, luvas e óculos no ambiente fabril.',
        isCritical: false
      }
    ];

    safetyItems.forEach((s, i) => {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.65 + i * 4.1, y: 1.82, w: 3.85, h: 5.24, rectRadius: 0.2,
        fill: { color: s.isCritical ? 'FFF1F2' : CARD_BG },
        line: { color: s.isCritical ? 'FCA5A5' : BORDER_COLOR, width: s.isCritical ? 1.8 : 1.2 }
      });
      slide.addText(s.t, { x: 0.85 + i * 4.1, y: 2.05, w: 3.45, h: 0.55, fontSize: 15.5, bold: true, color: s.isCritical ? '991B1B' : TEXT_DARK });

      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.85 + i * 4.1, y: 2.75, w: 3.45, h: 0.65, rectRadius: 0.1,
        fill: { color: s.isCritical ? 'DC2626' : 'FEF3C7' },
        line: { color: s.isCritical ? 'B91C1C' : 'FDE68A', width: 1 }
      });
      slide.addText(s.first, { x: 0.85 + i * 4.1, y: 2.82, w: 3.45, h: 0.5, fontSize: 13.5, bold: true, color: s.isCritical ? 'FFFFFF' : '92400E', align: 'center' });

      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.85 + i * 4.1, y: 3.55, w: 3.45, h: 0.65, rectRadius: 0.1,
        fill: { color: 'FEF2F2' }, line: { color: 'FECACA', width: 1 }
      });
      slide.addText(s.rec, { x: 0.85 + i * 4.1, y: 3.62, w: 3.45, h: 0.5, fontSize: 13.5, bold: true, color: ROSE, align: 'center' });

      slide.addText(s.d, { x: 0.85 + i * 4.1, y: 4.45, w: 3.45, h: 2.4, fontSize: 13.5, color: s.isCritical ? '7F1D1D' : TEXT_MUTED });
    });
  }

  // ==========================================
  // SLIDE 12: INFORMAÇÃO FALSA (-100%)
  // ==========================================
  {
    const slide = pptx.addSlide();
    addSlideHeader(slide, 'Ética & Fraude', 'Tolerância Zero: Informação Falsa / Fraude', 'Manipulação de Apontamentos ou Declarações Inverídicas = 100% de Desconto Imediato');

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 1.82, w: 4.8, h: 5.24, rectRadius: 0.2,
      fill: { color: 'FEF2F2' }, line: { color: 'FECACA', width: 1.2 }
    });
    slide.addText('DESQUALIFICAÇÃO IMEDIATA (-100%)', { x: 0.95, y: 2.15, w: 4.2, h: 0.8, fontSize: 20, bold: true, color: ROSE });
    slide.addText('O sistema possui auditoria cruzada por balanças eletrônicas, câmeras do circuito interno e registros de CLP.\n\nA tentativa de burlar as regras resulta em perda imediata e irrecorrível de 100% do bônus no ciclo.', {
      x: 0.95, y: 3.1, w: 4.2, h: 3.65, fontSize: 14, color: '991B1B'
    });

    const frauds = [
      { t: 'Desvio de Refugo para Manutenção (ECOBM)', d: 'Pegar o refugo gerado por erro operacional (Eco BP) e classificar como ECOBM Manutenção para não estourar a meta.' },
      { t: 'Declaração Falsa de Parada Automática', d: 'Afirmar que a máquina quebrou em processo automático quando as câmeras/CLP comprovam negligência ou ação indevida.' },
      { t: 'Fraude em Tara, Peso ou Metragem', d: 'Lançar pesos inexistentes, taras incorretas de bobinas ou metragens falsas de corte para simular cumprimento da meta.' }
    ];
    frauds.forEach((f, i) => {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 5.75, y: 1.82 + i * 1.78, w: 6.93, h: 1.62, rectRadius: 0.15,
        fill: { color: CARD_BG }, line: { color: BORDER_COLOR, width: 1.2 }
      });
      slide.addText(f.t, { x: 6.05, y: 1.98 + i * 1.78, w: 6.35, h: 0.42, fontSize: 16, bold: true, color: TEXT_DARK });
      slide.addText(f.d, { x: 6.05, y: 2.45 + i * 1.78, w: 6.35, h: 0.9, fontSize: 14, color: TEXT_MUTED });
    });
  }

  // ==========================================
  // SLIDE 16: CONCLUSÃO & 5 CHAVES (CENTRALIZADAS NO MEIO DA TELA)
  // ==========================================
  {
    const slide = pptx.addSlide();
    addSlideHeader(slide, 'Compromisso com o Sucesso', 'Conclusão: As 5 Chaves do Operador Nota 10', 'Resumo das Melhores Práticas para Garantir a Bonificação Máxima Todos os Meses');

    const keys = [
      { n: '1', t: 'Meta & Ritmo', d: 'Atingir 100% da meta proporcional ajustada (kg/h ou m²) para evitar descontos por déficit.' },
      { n: '2', t: 'Refugo Eco A & B', d: 'Manter Eco A e Eco B até 8%; acima de 8% até 10% proporcional, travando no teto de 10% cada.' },
      { n: '3', t: 'Limpeza Ágil', d: 'Cumprir paradas obrigatórias sem nunca passar de 30 min por evento.' },
      { n: '4', t: 'Pontualidade', d: 'Cumprir a jornada integral, zelar por EPIs e comunicar a liderança.' },
      { n: '5', t: 'Honestidade', d: 'Apontar 100% da verdade no sistema. A confiança operacional é inegociável.' }
    ];
    keys.forEach((k, i) => {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.65 + i * 2.45, y: 2.15, w: 2.3, h: 3.25, rectRadius: 0.15,
        fill: { color: CARD_BG }, line: { color: BORDER_COLOR, width: 1.2 }
      });
      slide.addText(k.n, { x: 0.85 + i * 2.45, y: 2.32, w: 1.9, h: 0.55, fontSize: 26, bold: true, color: AMBER, align: 'center' });
      slide.addText(k.t, { x: 0.85 + i * 2.45, y: 2.92, w: 1.9, h: 0.42, fontSize: 16, bold: true, color: TEXT_DARK, align: 'center' });
      slide.addText(k.d, { x: 0.8 + i * 2.45, y: 3.42, w: 2.0, h: 1.85, fontSize: 14, color: TEXT_MUTED, align: 'center' });
    });

    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.65, y: 5.65, w: 12.03, h: 1.45, rectRadius: 0.2,
      fill: { color: 'FEF3C7' }, line: { color: 'FDE68A', width: 1.2 }
    });
    slide.addText('MUITO OBRIGADO PELA ATENÇÃO E DEDICAÇÃO DE TODOS!', {
      x: 0.95, y: 5.8, w: 11.4, h: 0.45, fontSize: 18, bold: true, color: '92400E', align: 'center'
    });
    slide.addText('Produzir com qualidade, segurança e disciplina é o nosso maior valor.\nContamos com o compromisso e profissionalismo de toda a equipe para superarmos todas as metas!', {
      x: 0.95, y: 6.3, w: 11.4, h: 0.65, fontSize: 14, color: 'B45309', align: 'center'
    });
  }

  await pptx.writeFile({ fileName: 'Regras_Bonus_Producao_Manupackaging.pptx' });
};
