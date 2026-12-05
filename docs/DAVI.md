# Modificações de Davi — Backend Help Desk

Este documento registra as mudanças feitas por Davi no backend do Help Desk
durante esta conversa. O escopo inclui perfis de usuário, provisionamento,
permissões, departamentos, roteamento de chamados, consistência transacional,
modo demo, migrations e testes.

## Funcionalidades implementadas

- Padronização dos perfis: `SOLICITANTE` para `PROFESSOR`, `ATENDENTE` para
  `GESTOR` e `ADMIN` para `SUPER_ADMIN`. `TECNICO` permanece inalterado.
- Cadastro administrativo de usuários integrado ao Supabase Auth e ao cadastro
  local em `public.users`.
- Cadastro e administração dinâmica de departamentos e associações entre
  técnicos e departamentos.
- Abertura de chamados com departamento, listagem de técnicos por departamento,
  atribuição, classificação de chamados legados e validações de autorização.
- Ajustes de consistência para consultas de detalhe e histórico e para operações
  sujeitas a concorrência.
- Adaptação dos fluxos relevantes ao modo demo, sem persistência entre reinícios.

## Perfis, regras de negócio e permissões

As rotas integradas validam a sessão Supabase e consultam o perfil local ativo.
O middleware aplica autenticação e as rotas administrativas restringem operações
por perfil. As regras implementadas são:

| Perfil | Acesso a chamados |
|---|---|
| `PROFESSOR` | Abre chamados e consulta somente os próprios. |
| `TECNICO` | Consulta chamados atribuídos a si e chamados abertos sem responsável nos departamentos aos quais está associado. Só atualiza status dos próprios chamados atribuídos. Chamados legados ainda sem departamento preservam o acesso do técnico já atribuído. |
| `GESTOR` | Consulta todos os chamados, lista técnicos e atribui chamados abertos a técnicos associados ao departamento correspondente. Não altera status. |
| `SUPER_ADMIN` | Acesso administrativo global, gestão de usuários e departamentos, classificação de chamados legados e alteração de status. |

As decisões de consulta e alteração de status ficam no backend; ocultar controles
na interface não substitui autorização da API.

## Cadastro e gerenciamento de usuários

- `POST /api/usuarios` cria uma identidade pelo fluxo público do Supabase Auth.
  O cliente não escolhe perfil ou identidade local nesse cadastro.
- `POST /api/users/me` associa a identidade autenticada ao perfil local inicial
  `PROFESSOR`.
- `POST /api/users` é exclusivo de `SUPER_ADMIN`; valida nome, e-mail e perfil,
  permite convidar `PROFESSOR`, `TECNICO` ou `GESTOR`, e usa a chave administrativa
  somente no backend. Se a gravação local falha após o convite, o código tenta
  remover a identidade criada no Supabase.
- `GET /api/users` lista usuários para `SUPER_ADMIN`; `PATCH /api/users/:id`
  permite alterar perfil ou situação, mas impede a remoção do próprio acesso
  administrativo.
- Desativar um técnico ou mudar seu perfil é recusado enquanto houver chamados
  atribuídos em estado diferente de `RESOLVIDO` ou `FECHADO`. A validação e a
  atualização são transacionais; o bloqueio da linha do usuário coordena a
  operação com novas atribuições.
- `GET /api/users/technicians` aceita `departmentId`; gestores e administradores
  podem listar técnicos ativos associados ao departamento solicitado.

## Gerenciamento de departamentos e técnicos

Os nomes dos departamentos são dinâmicos; nenhum departamento é inventado ou
pré-cadastrado para chamados antigos.

- `GET /api/departments` lista departamentos ativos; `SUPER_ADMIN` pode solicitar
  a inclusão de inativos com `incluirInativos=true`.
- `POST /api/departments` cria departamento e `PATCH /api/departments/:departmentId`
  altera nome ou situação. Ambos são exclusivos de `SUPER_ADMIN`.
- `GET /api/departments/:departmentId/technicians` lista técnicos associados.
- `PUT /api/departments/:departmentId/technicians/:userId` associa técnico ativo
  a departamento ativo; `DELETE` remove a associação, desde que não haja chamado
  ativo atribuído ao técnico naquele departamento.
- A associação verifica e bloqueia departamento e usuário dentro de uma
  transação, prevenindo desativação ou mudança de perfil entre validação e
  inserção.

## Roteamento departamental de chamados

- O professor informa o departamento ao abrir chamado. O backend valida o
  departamento ativo em transação e grava o chamado ligado a ele.
- O gestor consulta chamados globalmente, mas a atribuição exige técnico ativo
  associado ao departamento do chamado.
- A atribuição também verifica, dentro da transação, se o departamento continua
  ativo e mantém o bloqueio até concluir a operação.
- `PATCH /api/tickets/:id/department` é exclusivo de `SUPER_ADMIN` e classifica
  somente chamados que ainda não têm `department_id`. A operação valida chamado
  e departamento ativo sob transação. Se o chamado já tiver técnico, exige que
  ele esteja associado ao departamento escolhido; caso contrário, retorna
  conflito com instrução para tratar o vínculo ou a atribuição.
- A classificação não escolhe departamentos automaticamente. O esquema atual de
  `ticket_history` registra transições de status e exige status anterior e novo;
  por isso, a classificação atualiza a data do chamado, mas não cria uma entrada
  de histórico de status artificial.
- A interface de abertura consulta departamentos ativos. A tela de atendimento
  permite ao administrador classificar chamados legados.

## Segurança e consistência

- Rotas protegidas passam pela autenticação existente; acesso administrativo é
  verificado no servidor.
- O backend deriva identidade e solicitante da sessão autenticada e valida os
  perfis permitidos no cadastro administrativo.
- Consultas de detalhe e histórico verificam autorização e mantêm a leitura na
  mesma transação. Para técnicos, os bloqueios dos vínculos evitam que a
  desassociação concorra com uma consulta autorizada.
- Mudança de status, atribuição, abertura, classificação, associação de técnico
  e atualização protegida de perfil/situação usam transações nos pontos em que a
  operação depende de verificações concorrentes.
- O schema mantém `tickets.department_id` anulável para preservar chamados
  existentes sem classificação.

## Modo demo

O modo demo mantém estado em memória e disponibiliza um `SUPER_ADMIN` local e um
técnico de demonstração. Foram mantidos os fluxos de departamento, associação,
abertura, atribuição, classificação, status e histórico, com validações
equivalentes às regras relevantes do modo integrado. O demo não acessa Supabase
ou PostgreSQL e seus dados são reiniciados quando o processo termina.

## Arquivos associados às modificações

### Backend, banco e scripts

- `backend/database/schema.sql`
- `backend/database/migrations/002_renomear_perfis.sql`
- `backend/database/migrations/003_departments.sql`
- `backend/src/config/permissions.js`
- `backend/src/config/supabase.js`
- `backend/src/middlewares/auth.js`
- `backend/src/routes/authRoutes.js`
- `backend/src/routes/index.js`
- `backend/src/routes/usersRoutes.js`
- `backend/src/routes/departmentsRoutes.js`
- `backend/src/routes/ticketsRoutes.js`
- `backend/src/controllers/ticketOperationsController.js`
- `backend/src/controllers/ticketsController.js`
- `backend/src/services/statusService.js`
- `backend/src/demo/config.js`
- `backend/src/demo/routes.js`
- `backend/src/scripts/bootstrapAdmin.js`
- `backend/src/scripts/verifyIntegration.js`

### Interface e documentação

- `publico/abertura.html`
- `publico/js/abertura.js`
- `publico/atendimentos.html`
- `publico/js/atendimentos.js`
- `publico/js/chamados-service.js`
- `docs/GUIA-PROJETO.md`
- `docs/DAVI.md` (este registro)

### Testes

- `backend/test/api.test.js`
- `backend/test/demo.test.js`
- `backend/test/permissions.test.js`
- `backend/test/historicoService.test.js`
- `backend/test/status.test.js`
- `backend/test/statusService.test.js`
- `backend/test/alterarStatus.test.js`
- `backend/test/frontend.test.js`
- `backend/test/ticketsController.test.js`

## Migrations e integração

- `002_renomear_perfis.sql` migra os nomes antigos dos perfis, recria a
  restrição de valores permitidos e atualiza o perfil padrão.
- `003_departments.sql` cria `departments` e `user_departments`, adiciona o
  `department_id` anulável em `tickets`, cria índices, ativa RLS nas tabelas
  departamentais e revoga acesso direto de `anon` e `authenticated`.
- `backend/database/schema.sql` contém a estrutura de instalação para banco
  novo. As migrations são para atualização de instalações existentes; não se
  deve reaplicar o schema inicial em um banco existente.
- Nenhuma migration foi aplicada a banco externo durante esta conversa.
- A integração real ainda depende da configuração de `DATABASE_URL`, TLS quando
  necessário, URL/chaves Supabase e permissões da conexão de banco. O primeiro
  administrador integrado requer conta Auth confirmada e o comando documentado
  `admin:bootstrap`.
- Os testes locais usam mocks e não comprovam concorrência em PostgreSQL real.
  A execução do teste de integração (`npm run test:integration --prefix backend`)
  depende de ambiente Supabase/PostgreSQL de teste configurado e autorizado.
- A migration de perfis remove restrições `CHECK` que referenciam `perfil` antes
  de criar a nova restrição de perfis. Em bancos existentes, a DBA deve confirmar
  se há restrições personalizadas envolvendo essa coluna antes da aplicação.

## Testes realizados

Foi executado `npm.cmd test` após as últimas correções. Resultado: **70 testes
aprovados, 0 falhas**. A suíte cobre API, permissões, cadastro, roteamento,
classificação, transações simuladas, histórico, interface e modo demo. A
integração com serviços reais não foi executada.
