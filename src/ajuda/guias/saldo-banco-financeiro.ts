import type { GuiaDef } from '../tipos';

export const GUIA_SALDO_BANCO_FINANCEIRO: GuiaDef = {
  id: 'saldo-banco-financeiro',
  titulo: 'Por que meu saldo do banco não bate com o financeiro do sistema?',
  resumo: 'Entenda a diferença entre o extrato bancário e os números do Caixa & financeiro.',
  cargos: ['DONO', 'FINANCEIRO', 'master'],
  palavrasChave: ['saldo', 'banco', 'extrato', 'diferença', 'bate', 'lucro', 'balanço', 'custo'],
  abas: ['financeiro'],
  passos: [
    {
      texto:
        'O sistema acompanha ordens de serviço e contas cadastradas na oficina, não o extrato bancário em tempo real (taxas de maquininha, saques pessoais ou transferências não lançadas não entram sozinhas).',
    },
    {
      texto:
        'No Balanço, o valor de caixa é uma estimativa baseada nas OS marcadas como pagas e nas receitas/despesas liquidadas no sistema.',
    },
    {
      texto:
        'Peças e serviços lançados sem custo unitário não entram no cálculo de lucro para não gerar resultado fictício — se um item foi gratuito, preencha 0 no custo.',
    },
    {
      texto:
        'Contas pendentes ou atrasadas e OS finalizadas que ainda não foram marcadas como "Pago / entregue" aparecem como previsto, não como dinheiro recebido.',
    },
  ],
};
