# Override visual — Abertura de chamado

Este arquivo complementa `../MASTER.md`; nao redefine rotas, contratos, regras ou estados da aplicacao.

## Hierarquia e formulario

- Manter o formulario como foco principal, com cartao legivel, labels visiveis e agrupamento previsivel: solicitante/laboratorio, descricao, anexo/OCR, categoria e prioridade.
- O laboratorio e informado em texto livre; orientar o formato com exemplo no placeholder e manter o valor como string no campo `laboratorio`.
- O prazo por prioridade permanece junto ao seletor, sem truncamento; a prioridade indica urgencia, mas nao substitui o calculo de SLA feito pelo sistema.
- O CTA "Abrir chamado" usa `--color-accent-cta`, `--color-accent-cta-hover`, `--color-accent-cta-active` e `--color-on-accent-cta`. Texto e icones ficam brancos em todos os estados e preservam foco externo visivel.

## Documento e OCR

- O bloco opcional deve se distinguir do formulario sem competir com o CTA: borda/fundo azul suave, titulo e formatos aceitos claramente visiveis.
- Selecionar arquivo, iniciar analise, conferir resultado e aplicar dados sao etapas visuais distintas. Mostrar nome do arquivo e manter a acao de analise indisponivel quando o controle funcional a indicar.
- Status de leitura usa texto e cores semanticas AA: pronto/em analise, concluido, sem texto/revisao manual e falha. Confianca fica rotulada, proxima do status, e nao e apresentada como garantia.
- Tombamento/patrimonio, ordem de servico e numero de serie sao campos separados, editaveis e com valores tecnicos tabulares. A aplicacao ao formulario e explicita. Texto extraido fica em disclosure recolhivel.
- Anexo pendente exibe mensagem objetiva e acao de nova tentativa; nao deve parecer enviado. O aviso offline descreve salvamento local e envio posterior sem mudar a semantica de sincronizacao.

## Responsividade e acessibilidade

- Em 375px/433px, empilhar campos e metadados OCR, preservar botoes com largura util e manter o texto extraido dentro da viewport.
- Em 768px/1024px, evitar que formulario, OCR e painel lateral fiquem comprimidos; reorganizar/empilhar paineis quando necessario.
- Em 1440px, manter largura de leitura confortavel e painel lateral alinhado ao formulario.
- Foco de teclado visivel, movimento reduzido respeitado e nenhum ID/atributo funcional renomeado ou removido.
