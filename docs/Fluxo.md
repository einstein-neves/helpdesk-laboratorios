# Fluxo de atendimento por perfil

Este documento descreve o comportamento atual do Help Desk. O fluxo de atendimento é organizado por departamento e atribuição manual; não há encaminhamento automático por categoria, laboratório ou tipo de ocorrência.

## Abertura e distribuição

O chamado é criado no estado `ABERTO` e precisa indicar um departamento ativo. A solicitação entra na fila desse departamento sem técnico atribuído. Um GESTOR ou SUPER_ADMIN escolhe manualmente um técnico ativo vinculado ao departamento; a atribuição muda o chamado para `EM_ATENDIMENTO`.

O técnico acompanha chamados atribuídos a ele e chamados abertos disponíveis nos departamentos aos quais está vinculado. Ele atualiza o status dos chamados sob sua responsabilidade. O botão de autoatribuição fica oculto e a rota de atribuição é permitida a GESTOR e SUPER_ADMIN.

**Atenção sobre a regra de abertura:** o fluxo esperado é o professor relatar um problema em sala ou laboratório para a equipe resolver. Atualmente, porém, a tela e a rota de criação não restringem a abertura ao perfil PROFESSOR: qualquer perfil autenticado pode abrir um chamado, que fica registrado em nome de quem o criou. Tornar a abertura exclusiva para professores exige uma decisão de negócio e uma validação correspondente no backend.

## O que cada perfil vê e pode fazer

| Perfil | O que vê nas telas | O que pode fazer | Limites e observações |
|---|---|---|---|
| **PROFESSOR** | Início direcionado a abrir e acompanhar solicitações próprias; em Atendimentos vê seus chamados, status, departamento, técnico atribuído e histórico. Dashboard e Usuários não aparecem no menu. | Abrir chamado, anexar documentos e acompanhar o andamento das próprias solicitações. | A API limita os dados de chamados aos que abriu. A tela não bloqueia o acesso direto ao endereço do Dashboard, mas isso não concede acesso a dados de outros perfis. |

| **TECNICO** | Atalhos gerais; em Atendimentos vê chamados atribuídos a si e chamados abertos dos departamentos aos quais está vinculado. Dashboard aparece conforme as permissões da conta. | Atualizar o status dos chamados sob sua responsabilidade. No comportamento atual, também pode abrir chamados. | Não pode atribuir chamados a si mesmo pela rota atual e não pode acessar Usuários. |

| **GESTOR** | Atalhos gerais; em Atendimentos consulta a fila dos departamentos sob sua gestão. Dashboard disponível. Usuários não aparece. | Atribuir manualmente chamados abertos a técnicos ativos do departamento. No comportamento atual, também pode abrir chamados. | A atribuição muda o chamado para `EM_ATENDIMENTO`. Não pode atualizar status pela rota atual nem acessar Usuários. |
| **SUPER_ADMIN** | Atalhos gerais; acesso à fila de atendimentos, ao Dashboard e à tela de Usuários. | Atribuir técnicos, atualizar status, classificar chamados antigos sem departamento e administrar usuários. No comportamento atual, também pode abrir chamados. | O encaminhamento e a atribuição são ações manuais; não há roteamento automático por categoria, laboratório ou tipo de ocorrência. |

## Contas de demonstração local

O demo mantém dados em memória e não substitui o ambiente integrado ou o login do Senac.

| Conta | E-mail | Senha |
|-------|--------|-------|
| Desenvolvedor (SUPER_ADMIN) | `DEMO_EMAIL` configurado, por padrão `desenvolvedor@localhost.test` | `DEMO_PASSWORD` |
| Professor (PROFESSOR) | `professor@localhost.test` | `DEMO_PASSWORD`, salvo se `DEMO_PROFESSOR_PASSWORD` estiver configurada |
| Técnico (TECNICO) | `tecnico@localhost.test` | `DEMO_PASSWORD`, salvo se `DEMO_TECHNICIAN_PASSWORD` estiver configurada |

O modo demo não oferece uma conta GESTOR pronta. No modo integrado, o cadastro público cria o perfil PROFESSOR após a confirmação do e-mail e o primeiro acesso. Contas de TECNICO e GESTOR são provisionadas por SUPER_ADMIN; o backend possui a rota de convite, mas a tela atual de Usuários não apresenta um formulário para enviar convites.

## Decisões pendentes para o uso institucional

- Confirmar se somente PROFESSOR pode abrir chamados ou se outros perfis também precisam registrar solicitações.
- Cadastrar os departamentos reais e vincular técnicos a cada equipe.
- Definir se algum critério institucional deverá automatizar o encaminhamento. No código atual, a seleção do departamento é manual e a atribuição do técnico também.
- Integrar o Help Desk ao portal do Senac e ao SSO institucional; o modo demo local não realiza essa integração.
