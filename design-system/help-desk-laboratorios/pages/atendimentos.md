# Override visual — Atendimentos

Este arquivo complementa `../MASTER.md`; nao redefine filtros, permissao, transicoes ou dados da fila.

## Fila, abas e filtros

- Abas mostram selecao por texto, fundo/indicador e `aria-selected` ja fornecido pela tela; hover nao desloca componentes e foco de teclado permanece distinto.
- Busca, prioridade e ordenacao formam uma barra alinhada em desktop. Labels nao se comprimem junto aos selects; em larguras menores os controles quebram/empilham sem corte.
- Tabela conserva cabecalhos, celulas e acoes alinhados. Em mobile, manter o padrao responsivo/rolagem existente sem ocultar dados funcionais.
- Linhas usam hover discreto e bordas suaves; titulo, codigo, laboratorio, prioridade, status e prazo permanecem distinguiveis.

## SLA, prioridade e estados

- Prioridade exibe nome legivel e estilo semantico; SLA exibe valor curto com contexto acessivel para prazo absoluto.
- Dentro do prazo, atencao, vencido e finalizado mantem cores/rotulos consistentes com os tokens globais. Nunca alterar calculo, ordenacao, transicao ou semantica para obter destaque visual.
- Estados vazios, carregamento e erro devem ter texto explicito e nao depender apenas da cor.

## Responsividade e acessibilidade

- Em 375px/433px, abas e filtros podem rolar/quebrar de forma contida; nao comprimir o rotulo "Ordenar por". A navegacao global deve quebrar em duas colunas, sem truncar o meio dos rotulos.
- Em 768px/1024px, manter busca utilizavel e selects com largura suficiente; em 1440px, distribuir filtros sem espacos excessivos.
- Contraste >= 4.5:1, foco visivel, alvos de toque adequados e `prefers-reduced-motion` respeitado.
