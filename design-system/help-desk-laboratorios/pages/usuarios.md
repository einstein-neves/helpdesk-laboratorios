# Override visual — Usuarios

Este arquivo complementa `../MASTER.md`; nao altera permissoes, papeis, validacoes ou operacoes administrativas.

## Gestao e tabela

- Cabecalho identifica a area de gestao e a acao principal sem competir com a tabela.
- Tabela de usuarios mantém colunas, cabecalhos, acoes e estados de carregamento/vazio legiveis. Em desktop amplo, ocupar a largura disponivel; em telas estreitas, conservar rolagem horizontal contida.
- Nome/e-mail tem leitura primaria; perfil, ativo e acoes administrativas devem permanecer claramente associados a cada linha.
- Selects, checkboxes, botoes e paginacao usam estados consistentes de hover/foco/disabled, com alvos de toque claros e sem texto truncado.
- Mensagens de erro/sucesso e estados de carregamento usam rotulos explicitos; nenhuma cor representa autorizacao ou estado sozinha.

## Responsividade e acessibilidade

- Em 375px/768px, permitir rolagem apenas dentro da tabela e reorganizar a paginacao sem esconder a contagem ou controles.
- Em 1024px, manter colunas administrativas utilizaveis; em 1440px, aproveitar a largura sem esticar excessivamente o conteudo textual.
- Contraste >= 4.5:1, foco visivel, labels associados e `prefers-reduced-motion` respeitados.
