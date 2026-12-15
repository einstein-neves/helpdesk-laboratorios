# Override visual — Dashboard

Este arquivo complementa `../MASTER.md`; nao redefine consultas, permissoes, filtros ou navegacao interna.

## Indicadores, graficos e fila

- KPIs mantem valor, rotulo e contexto em hierarquia clara. Graficos preservam legenda, rotulos e cores distintas; nao depender apenas de cor.
- Paineis podem usar profundidade sutil e bordas consistentes sem apagar a leitura dos graficos.
- A fila de acompanhamento prioriza nivel, codigo, titulo, laboratorio, SLA e tempo. Titulo tem hierarquia maior que descricao; codigo tecnico usa numeros tabulares e estilo monoespacado.
- Badges de prioridade e SLA ficam alinhados ao centro da celula/linha, com texto legivel, fundo/borda semanticos e prazo completo disponivel como contexto acessivel.
- Busca e segmentos de estado devem ter estados selecionado, hover e foco distintos sem alterar o conjunto de resultados ou os valores consumidos pela aplicacao.

## Modo offline/demo e sincronizacao

- Se a tela estiver em modo de demonstracao, identificar essa condicao com rotulo persistente e distinguivel dos dados reais, sem sugerir sincronizacao.
- Estados de rede, itens salvos localmente e sincronizacao pendente sao apresentados somente quando suportados pelo fluxo atual. Diferenciar pendente, sincronizado e erro por texto/contexto; nunca representar pendencia como sucesso.
- Manter controles de restauracao e acoes da fila com a mesma disponibilidade/permissao do estado funcional.

## Responsividade e acessibilidade

- Em 375px/768px, KPIs e paineis refluem sem cortar valores ou legendas; fila usa sua apresentacao responsiva existente.
- Em 1024px, equilibrar a grade sem reduzir a legibilidade de dados; em 1440px, preservar largura e respiro consistentes.
- Contraste >= 4.5:1, foco visivel, interacao por teclado e `prefers-reduced-motion` respeitados.
