# Help Desk dos Laboratorios — Design System

> **Escopo:** sistema interno de suporte a laboratorios, com abertura de chamados,
> leitura opcional de documentos por OCR, acompanhamento de fila e SLA, dashboard
> operacional e gestao de usuarios.
>
> Antes de alterar uma tela, consulte `design-system/help-desk-laboratorios/pages/`.
> Um override existente por pagina prevalece somente sobre esta especificacao visual.
> O design system nunca altera rotas, contratos de API, permissoes ou regras de negocio.

---

## Principios do produto

- **Operacional primeiro:** priorize leitura rapida, hierarquia clara e acoes previsiveis; nao use padroes de landing page ou funis de conversao.
- **Identidade:** azul transmite confiabilidade; laranja destaca a acao principal sem competir com estados de urgencia.
- **Dados legiveis:** valores de SLA, status e prioridades devem ser visiveis por texto, nao apenas por cor.
- **Progressive disclosure:** OCR, historico, detalhes e acoes secundarias aparecem junto do contexto e sem esconder informacao necessaria.
- **Acessibilidade:** contraste minimo WCAG AA de 4.5:1 para texto normal, foco de teclado evidente, controles nomeados e movimento reduzido respeitado.
- **Integridade funcional:** nao renomear/remover IDs, atributos `data-*`, rotas, chamadas de API ou estados consumidos por JavaScript/testes durante trabalho visual.

## Tokens compartilhados

`publico/css/design-tokens.css` e a fonte de verdade visual carregada depois das folhas especificas de cada tela. Atualize os tokens e seus aliases juntos; nao crie uma paleta paralela por pagina.

### Cores

| Funcao | Valor | Token | Uso |
|---|---|---|---|
| Azul primario | `#2563EB` | `--color-primary` | Links, selecao, graficos |
| Texto sobre azul primario | `#FFFFFF` | `--color-on-primary` | Acoes com fundo azul primario |
| Azul de interacao | `#1D4ED8` | `--color-primary-hover` | Links e botoes com texto branco |
| Azul secundario | `#3B82F6` | `--color-secondary` | Realces e dados; texto branco somente se contraste for verificado |
| Texto sobre azul secundario | `#111827` | `--color-on-secondary` | Texto quando o azul secundario for fundo |
| Laranja de destaque | `#EA580C` | `--color-accent` | Ornamento/destaque visual; nao usar texto branco normal sobre este fundo |
| Texto legado sobre destaque | `#111827` | `--color-on-accent` | Compatibilidade de usos genericos; nao usar no CTA principal |
| CTA normal | `#C2410C` | `--color-accent-cta` | Fundo e borda do CTA principal, sempre com branco |
| CTA hover | `#9A3412` | `--color-accent-cta-hover` | Fundo e borda em hover; texto e icone brancos |
| CTA active | `#7C2D12` | `--color-accent-cta-active` | Fundo e borda pressionados; texto e icone brancos |
| Texto/icone do CTA | `#FFFFFF` | `--color-on-accent-cta` | Texto e SVG em normal, hover, focus e active |
| Fundo | `#F8FAFC` | `--color-background` | Fundo das paginas |
| Superficie | `#FFFFFF` | `--color-surface` | Formularios, paineis e tabelas |
| Superficie elevada | `#FFFFFF` | `--color-surface-raised` | Dialogos, gavetas e cartoes |
| Superficie suave | `#F1F5F9` | `--color-surface-soft` | Cabecalhos de tabela e controles agrupados |
| Texto principal | `#1E293B` | `--color-text` | Conteudo e titulos |
| Texto secundario | `#475569` | `--color-text-muted` | Ajuda, descricoes e metadados; manter contraste AA |
| Borda | `#CBD5E1` | `--color-border` | Separadores e limites de controles |
| Borda forte | `#94A3B8` | `--color-border-strong` | Limites de campos e componentes interativos |
| Sucesso | `#166534` / `#DCFCE7` | `--color-success` / `--color-success-bg` | Resolvido, sincronizado e dentro do prazo |
| Atencao | `#854D0E` / `#FEF3C7` | `--color-warning` / `--color-warning-bg` | SLA proximo do vencimento e revisao manual |
| Critico | `#B91C1C` / `#FEE2E2` | `--color-danger` / `--color-danger-bg` | SLA vencido e erros |
| Foco | `#1D4ED8` | `--color-focus` | Indicador externo de foco em superficies claras |
| Menu | `#12305A` | `--color-navy` | Sidebar e marca |

As combinacoes semanticas de texto/estado acima devem atingir 4.5:1. O laranja generico e uma excecao explicitada abaixo; verifique sempre a combinacao real, incluindo hover, disabled e badges. Cor nunca e o unico indicador de prioridade, estado ou erro.

### Tipografia

- **Corpo e titulos:** Fira Sans, com fallback para Inter, Segoe UI e sans-serif de sistema.
- **Dados tecnicos:** Fira Code somente para identificadores, codigo do chamado, tombamento, numero de serie, ordem de servico e valores tecnicos que se beneficiem de largura tabular.
- Nao usar fonte monoespacada em titulos, labels, botoes ou texto corrido.
- Escala sugerida: corpo `15px`; texto auxiliar `13–14px`; labels `13–14px`; titulo de pagina `26–32px`; titulo de painel `18–22px`.
- Usar `font-variant-numeric: tabular-nums` em contadores, prazos, percentuais e codigos.

```css
--font-sans: "Fira Sans", Inter, "Segoe UI", system-ui, sans-serif;
--font-mono: "Fira Code", ui-monospace, SFMono-Regular, Consolas, monospace;
```

### Espacamento, raios e elevacao

| Token | Valor | Uso |
|---|---:|---|
| `--space-xs` | `4px` | Alinhamento compacto |
| `--space-sm` | `8px` | Espaco entre icone e texto |
| `--space-md` | `16px` | Padding padrao e campos |
| `--space-lg` | `24px` | Separacao entre secoes |
| `--space-xl` | `32px` | Respiro de pagina |
| `--space-2xl` | `48px` | Separacao ampla |
| `--radius-sm` | `8px` | Campos e botoes |
| `--radius-md` | `14px` | Paineis e cartoes |
| `--radius-lg` | `20px` | Cartao principal de login |
| `--shadow-sm` | `0 2px 6px rgb(15 23 42 / 6%)` | Elevacao discreta |
| `--shadow-md` | `0 10px 26px rgb(15 23 42 / 8%)` | Cartoes e paineis |
| `--shadow-lg` | `0 22px 56px rgb(15 23 42 / 14%)` | Dialogos e gavetas |

Sombras devem reforcar camadas, nao substituir bordas ou foco.

## Padroes de componentes

### Botoes e links de acao

- CTA principal: usar exclusivamente os tokens dedicados `--color-accent-cta*` com `--color-on-accent-cta`; todas as variantes e proporcoes estao definidas em "Regra de CTA laranja e contraste".
- Acao secundaria: fundo de superficie, texto `--color-primary-hover`, borda visivel.
- Acao destrutiva e estados indisponiveis precisam de texto/rotulo explicito; nao comunicar estado apenas por cor.
- Alvos de toque devem ter altura minima de 40–44px. Botoes desabilitados mantem texto legivel e indicam indisponibilidade sem parecer ativos.
- Hover muda cor/borda/sombra de forma sutil, sem deslocar o layout. Foco de teclado e independente do hover.

### Formularios e OCR

- Labels permanecem visiveis e associados aos campos; instrucoes, formato e limites ficam proximos do controle.
- Campos usam borda `--color-border-strong`, texto `--color-text` e foco com contorno externo de pelo menos 3px.
- Erros devem identificar campo/acao e apresentar texto legivel; nao apagar valores do formulario.
- A area de documento apresenta, nesta ordem visual, selecao do arquivo e formatos/limite aceitos, nome do arquivo escolhido, acao explicita de analisar, resultado, acao para aplicar dados e texto extraido expansivel. Nao apresentar selecao como envio concluido.
- Durante analise, manter o status proximo da acao; distinguir documento pronto, analisando, leitura concluida, sem texto/revisao manual e falha. Status inclui texto e nao depende de cor isolada.
- Exibir confianca como valor percentual rotulado e contexto de revisao; confianca baixa/ausente ou campos vazios devem convidar a conferencia manual, nao afirmar que o dado foi validado.
- Tombamento/patrimonio, ordem de servico e numero de serie ficam em campos editaveis separados. Permitir aplicar os valores reconhecidos ao formulario de forma explicita; nao sobrescrever silenciosamente conteudo ja digitado. O texto bruto extraido e opcional, recolhivel e legivel sem deslocar o formulario.
- Tombamento, OS e serie usam Fira Code; labels, confianca, status e explicacoes usam Fira Sans.
- OCR e anexo sao opcionais. Preservar feedback da fila de anexo pendente e uma acao de nova tentativa claramente identificada; nenhuma apresentacao visual deve sugerir que o envio pendente foi concluido.
- O aviso de uso offline explica que o chamado pode ser guardado localmente e enviado quando a conexao voltar, sem prometer sincronizacao instantanea. Manter estados offline/pendente/sincronizado textuais e distinguiveis, sem alterar a fila ou a logica de sincronizacao.

### Fila, SLA e badges

- Mostrar status por texto e, quando util, icone; prioridade e SLA nao dependem apenas de vermelho/verde. Prioridades P1/P2/P3/P4 mantem ordem, nomes e simbolos/rotulos estaveis; nao mudar sua semantica visual por tela.
- SLA deve distinguir dentro do prazo, proximo do vencimento, vencido e finalizado com rotulo/valor legivel e combinacao AA. Valor curto pode servir para leitura rapida, mas prazo absoluto deve estar acessivel no contexto (por exemplo, titulo/descricao acessivel).
- Badges devem caber sem cortar o rotulo. Em espacos estreitos, permitir quebra controlada ou reorganizar colunas; nao esconder informacao de prazo em ellipsis.
- Filtros e abas expõem estado selecionado por mais de uma pista visual e preservam foco visivel. Busca e selects mantem label, alvo confortavel e estados de foco/disabled.
- Estados de rede e sincronizacao pendente sao distintos dos estados de SLA: usar rótulo e icone/contexto, manter contraste AA e oferecer feedback de pendencia/reenvio conforme ja suportado pelo fluxo, sem adicionar uma promessa de conclusao.
- Em telas pequenas, tabelas podem rolar horizontalmente ou virar cartoes sem remover os dados/acoes.

### Dashboard e gestao

- KPIs priorizam valor, nome e contexto; graficos incluem legenda/rotulos acessiveis e nao dependem exclusivamente da cor.
- Tabelas mantem cabecalhos e acoes alinhados; controles administrativos nao devem parecer texto decorativo.
- Gavetas e dialogos mantem hierarquia, rotulo acessivel, acao de fechar identificavel e foco visivel.

### Navegacao e layout

- Sidebar escura usa texto de alto contraste, estados ativo/hover evidentes e foco claro.
- Em larguras menores a navegacao pode se adaptar para barra superior/rolagem horizontal; preservar rótulos e acesso por teclado.
- Cabecalhos devem permitir que titulo, descricao e acoes quebrem linha; sem sobreposicao ou truncamento.

## Movimento e responsividade

- Transicoes de cor/borda/sombra: 150–220ms. Evitar parallax, animacoes decorativas persistentes e mudancas de layout no hover.
- Em `prefers-reduced-motion: reduce`, remover deslocamentos, scroll suave e animacoes nao essenciais; manter estados finais e informacao.
- Validar larguras de 375px, 433px, 768px, 1024px e 1440px. Evitar rolagem horizontal da pagina; rolagem de tabela/abas deve permanecer contida.
- Conteudo funcional, labels, badges, nomes de usuario e prazos nao podem ser truncados de modo ambiguo.

## Compatibilidade e implementacao

As folhas por tela ainda usam aliases historicos. Mantê-los apontados para os tokens compartilhados em `publico/css/design-tokens.css` enquanto forem usados; nao criar aliases divergentes.

| Token legado | Token canonico |
|---|---|
| `--hd-azul-900`, `--azul-900` | `--color-navy` |
| `--hd-azul-700`, `--azul-700`, `--acento-hover` | `--color-primary-hover` |
| `--hd-azul-500`, `--azul-500`, `--acento` | `--color-primary`; `--acento` historicamente e azul, nao laranja |
| `--texto`, `--texto-2`, `--texto-secundario` | `--color-text`, `--color-text-muted` |
| `--borda`, `--color-border` | `--color-border` |
| `--fundo`, `--bg` | `--color-background` |
| `--branco`, `--superficie`, `--color-card` | `--color-surface` |
| `--fonte`, `--hd-fonte` | `--font-sans` |
| `--sombra`, `--raio`, `--raio-g` | `--shadow-md`, `--radius-sm`, `--radius-md` |
| `--ok`, `--ok-bg`, `--atencao`, `--atencao-bg`, `--vencido`, `--vencido-bg` | `--color-success`, `--color-success-bg`, `--color-warning`, `--color-warning-bg`, `--color-danger`, `--color-danger-bg` |
| `--p1`, `--p2`, `--p3`, `--p4` | `--color-danger`, `#9A3412`, `--color-primary-hover`, `--color-text-muted`; sempre manter rotulo/nivel alem da cor |
| `--serie-1`, `--serie-2` | Cores de dados para graficos; validar contraste e nao depender apenas da cor |
| `--color-accent` | Laranja de destaque/ornamento (`#EA580C`); nao usar texto branco em texto normal sobre esse fundo |
| `--color-accent-cta`, `--color-accent-cta-hover`, `--color-accent-cta-active`, `--color-on-accent-cta` | Tokens exclusivos de CTA: `#C2410C`, `#9A3412`, `#7C2D12` e `#FFFFFF` |

Ordem de carregamento: folha especifica da tela, folhas legadas compartilhadas e, por ultimo, `design-tokens.css`. A folha deve constar no shell do service worker para continuar disponivel offline. Ao mudar assets CSS, verificar que o cache/precache do Service Worker inclui os arquivos necessarios e que qualquer alteracao de cache versionado e intencional; nao alterar estrategias, sincronizacao ou comportamento offline como parte de uma tarefa exclusivamente visual.

### Regra de CTA laranja e contraste

- `--color-accent` (`#EA580C`) e um acento visual geral e nao e o fundo recomendado para texto branco em tamanho normal: branco nesse laranja tem contraste aproximado de `3.56:1`, abaixo de WCAG AA.
- Todos os botoes/links que sejam CTA principal usam o conjunto dedicado: fundo normal `--color-accent-cta` (`#C2410C`), hover `--color-accent-cta-hover` (`#9A3412`) e active `--color-accent-cta-active` (`#7C2D12`). O texto, icone e grafismo do CTA usam `--color-on-accent-cta` (`#FFFFFF`) em todos esses estados.
- Contrastes medidos com branco: normal/foco `5.18:1`, hover `7.31:1`, active `9.37:1`. Foco deve acrescentar contorno externo nitido, sem reduzir a diferenca de contraste do texto ou mudar dimensoes do botao.
- Nao reutilizar `--color-on-accent` (`#111827`) no CTA dedicado, nem aplicar `opacity` ao botao/filhos em hover ou disabled de forma que reduza o contraste. Se desabilitado, manter o rótulo legivel, indicar indisponibilidade claramente e validar o contraste composto da cor resultante.
- Cor do texto e do icone precisa ser definida no componente e herdada por SVGs com `currentColor`; nao confiar em regras globais mais fracas para vencer especificidade por pagina.

## Anti-padroes

- Nao usar padrao de landing page, hero de conversao ou CTA de marketing em telas operacionais.
- Nao usar Fira Code em titulos/copy nem Fira Sans para identificadores tecnicos quando alinhamento tabular for importante.
- Nao usar texto branco sobre o laranja generico `--color-accent` (`#EA580C`) nem sobre azul secundario sem medir contraste. Texto branco e permitido em CTA somente com a paleta dedicada de alto contraste documentada acima.
- Nao usar cor sozinha para indicar status/prioridade, foco invisivel, placeholders como substituto de labels ou texto de baixo contraste.
- Nao cortar labels, prazos, badges ou opcoes do seletor de prioridade com ellipsis.
- Nao usar transformacoes que movam controles no hover ou movimento nao essencial sem suporte a `prefers-reduced-motion`.
- Nao alterar rotas, APIs, IDs, atributos usados por JS/testes, regras de SLA, permissoes, OCR, anexos ou sincronizacao offline como parte de uma tarefa visual.

## Checklist de entrega

- [ ] Seguiu os tokens e padroes deste arquivo e verificou overrides da pagina.
- [ ] Fira Sans em corpo/titulos; Fira Code restrita a identificadores/dados tecnicos.
- [ ] Texto normal com contraste >= 4.5:1 em estado normal, hover e badges.
- [ ] CTA laranja usa somente os tokens dedicados; branco sobre `#C2410C` / `#9A3412` / `#7C2D12` permanece >= 4.5:1 em normal, hover, focus e active, inclusive texto e SVG.
- [ ] Estados disabled mantem rótulo legivel, sao visualmente indisponiveis e nao simulam hover/active.
- [ ] Foco de teclado evidente e separado do hover.
- [ ] `prefers-reduced-motion` respeitado.
- [ ] Labels, status, prazos e nomes sem truncamento ambiguo.
- [ ] Layout verificado visualmente em 375px, 433px, 768px, 1024px e 1440px; registrar que viewport real foi conferido, nao apenas regras CSS.
- [ ] Nenhuma rota, chamada, permissao, regra de negocio ou seletor funcional foi alterado.
- [ ] Fluxos offline, OCR/anexos e testes relevantes continuam funcionando.
- [ ] Cache/precaching do Service Worker verificado para assets adicionados/alterados; versao e estrategia de cache mantidas, salvo mudanca funcional solicitada explicitamente.
- [ ] `npm test --prefix backend` passou; testes/contratos de frontend relevantes foram preservados.
