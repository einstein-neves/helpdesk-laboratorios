# Diário técnico — Help Desk dos Laboratórios

Este arquivo registra estudos, alterações, integrações e resultados de testes realizados no projeto. Os números de testes e as saídas de terminal abaixo são registros das respectivas datas; eles não representam necessariamente o estado atual do repositório.

## O que é SLA

SLA significa *Service Level Agreement* (Acordo de Nível de Serviço). Na prática, é o prazo combinado para atender e resolver um chamado, de acordo com a prioridade definida.

## 05/12/2026 — Instalação e inicialização

### Instalação das dependências

Depois de baixar o arquivo ZIP do Help Desk e executar `npm install` na raiz, `npm start` retornou `MODULE_NOT_FOUND`. As dependências da pasta `backend` ainda não haviam sido instaladas. Resolvi isso com:

```powershell
npm install --prefix backend
```

### Criação do arquivo `.env` e inicialização

Para criar o arquivo local de configuração a partir do modelo, usei:

```powershell
Copy-Item backend\.env.example backend\.env
```

Com o arquivo criado e preenchido, iniciei o sistema com `npm start`.

O terminal informou que o servidor Help Desk havia iniciado em `http://127.0.0.1:3000`, no modo demo local. Nesse modo, os dados ficam em memória e são reiniciados ao parar o servidor. A saída também apresentou o e-mail de desenvolvedor e o endereço de acesso limitado a `http://127.0.0.1`.

### Regra de negócio e testes

Consolidei a regra de preservação de `prazo_sla`: a consulta bloqueia o registro com `FOR UPDATE`, lê o prazo sem alterá-lo durante as transições `PENDENTE`, `RESOLVIDO` e `FECHADO`, e devolve `prazoSla` no retorno da atualização.

Para validar a alteração, executei:

```powershell
npm test --prefix backend
```

**Resultado registrado:** 58 testes aprovados, sem falhas.

## 08/12/2026 — Ajuste dos testes de `vapidPublicKey`

**Autor:** Einstein
**Branch:** `fix/teste-vapid-public-config`
**Validação:** `npm test --prefix backend`

Após integrar alterações no repositório, a suíte apontou duas falhas de asserção relacionadas à propriedade `vapidPublicKey` na configuração pública:

1. Em `backend/test/api.test.js`, o teste `config pública não expõe secret key e respostas bloqueiam scripts externos` esperava as chaves `publishableKey` e `url`, mas a resposta também incluía `vapidPublicKey`.
2. Em `backend/test/demo.test.js`, o teste `demo local publica somente o e-mail e exige a senha configurada` esperava apenas `mode` e `demoEmail`, mas a resposta também incluía `vapidPublicKey` com valor vazio.

Atualizei as asserções para refletir o contrato da configuração pública. No teste do modo demo, a expectativa passou a incluir:

```js
{
  mode: 'demo',
  demoEmail: process.env.DEMO_EMAIL,
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY || ''
}
```

No teste da configuração integrada, a lista esperada passou a incluir `vapidPublicKey` junto de `publishableKey` e `url`.

**Resultado registrado após a correção:** 70 testes aprovados, sem falhas.

## 10/12/2026 — Sincronização da PR #31 e investigação do OCR

Sincronizei a PR #31, relacionada ao OCR do Hilccer. Para atualizar a cópia local e conferir a compatibilidade, usei os comandos:

```powershell
git checkout main
git pull origin main
npm test --prefix backend
```

A primeira execução dos testes apresentou cinco falhas, distribuídas entre `test/ocr.test.js`, `test/demo.test.js`, `test/attachmentsApi.test.js` e `test/api.test.js`. Instalei as dependências do backend e rodei os testes do OCR e da API separadamente:

```powershell
npm install --prefix backend
node --test backend/test/ocr.test.js
node --test backend/test/api.test.js
```

Os 13 testes do OCR passaram. A falta de dependências explicava as falhas encontradas; depois da instalação, os testes individuais do OCR e da API passaram. Em seguida, executei novamente `npm test --prefix backend`; o resultado registrado foi de 91 testes aprovados em quatro suítes.

Também consultei `backend/package.json` com `type backend\package.json`. Esse comando exibe o conteúdo do arquivo; a validação dos testes foi feita por `npm test`.

## 10/12/2026 — Verificação das regras de SLA

Para localizar o cálculo e as validações de SLA no controlador, usei:

```powershell
Select-String -Path backend\src\controllers\ticketOperationsController.js -Pattern "sla|Sla|prazo|Prazo|prioridade" -Context 2,3
```

Os pontos a conferir eram:

- cálculo de `nivelSla` e `prazoSla` na criação do chamado, tanto pela API quanto no modo demo;
- prioridades P1 a P4 e seus níveis correspondentes;
- respostas consistentes com `nivelSla` e `prazoSla`;
- comportamento do prazo nas transições: se o SLA pausa ou continua correndo conforme o modelo do banco.

A inspeção indicou que o cálculo na criação já estava implementado. Para mapear a cobertura de testes, usei:

```powershell
Select-String -Path backend\test\*.js,docs\*.md -Pattern "nivelSla|prazoSla|SLA|sla|P1|P2|P3|P4" -Context 1,2
```

Os testes explícitos que planejei conferir incluíam o prazo para P1 (4 horas), P2 (8 horas), P3 (24 horas) e P4 (72 horas), além da prioridade padrão `MEDIA` com nível P3; rejeição com HTTP 400 de combinações incompatíveis; e preservação do prazo nas transições `PENDENTE`, `RESOLVIDO` e `FECHADO`.

Também comparei a criação no controlador integrado e no modo demo:

```powershell
Select-String -Path backend\src\demo\routes.js -Pattern "sla|Sla|prazo|Prazo|prioridade" -Context 2,3
Get-Content backend\test\demo.test.js
```

A implementação do demo também mantinha as regras de prioridade, calculava o prazo no servidor e guardava o nível e o prazo no chamado. Durante a validação, um teste falhou porque o chamado não tinha técnico atribuído. A investigação apontou uma atribuição que retornava HTTP 409 por conflito com um chamado ativo do técnico. Ajustei a sequência do teste e, na execução seguinte, foram aprovados 92 testes em quatro suítes.

## 10/12/2026 — Integração da PR #41 da Alexcia

A PR #41 incluía ajustes no dashboard, no schema e nas migrations. Para avaliar a integração, usei uma branch temporária e comparei as alterações:

```powershell
git fetch origin
git checkout -b db origin/db
git merge main
```

O Git impediu a troca de branch porque havia alterações locais em `docs/Einstein.md`. Na ocasião, registrei a resolução com:

```powershell
git add docs\Einstein.md
git commit -m "docs: atualiza registro tecnico"
git push origin main
```

Depois, consultei `backend\database\schema.sql`. O conflito envolvia o bloco `DO $$ ... END $$;` da branch da Alexcia, que verifica a existência das roles `anon` e `authenticated` antes de executar `REVOKE ALL`, e as definições da tabela e dos índices `public.ticket_attachments`, relacionados ao OCR do Hilccer.

A solução planejada foi preservar a verificação das roles e incluir nela `ticket_attachments` e `ticket_attachments_id_seq`, mantendo também a definição da tabela de anexos. Resolvi o bloco no schema e verifiquei o arquivo com:

```powershell
Select-String -Path backend\database\schema.sql -Pattern "<<<<<<<|=======|>>>>>>>|ticket_attachments"
npm test --prefix backend
```

O processo registrado também incluiu os comandos de commit e envio da branch `db`. Após a integração do schema da Alexcia, das regras de SLA e do OCR do Hilccer, a suíte passou com 93 testes aprovados em quatro suítes. Então aceitei a PR e atualizei minha cópia local.

Em resumo, baixei a PR, identifiquei os conflitos, preservei as definições necessárias do schema, rodei os testes e só então integrei as alterações à `main`.

## 13/12/2026 — OCR e interface

Identifiquei que o OCR não tinha uma área correspondente no frontend. Implementei a interface de anexos e leitura de documentos na tela **Abrir chamado**, abaixo do formulário principal.

Também apliquei a skill de UI/UX indicada pelo professor Roni para aprimorar a apresentação do frontend existente. O uso com o Copilot ajudou a reunir e aplicar vários ajustes.

**Validação registrada:** 95 testes aprovados em quatro suítes.

## 13/12/2026 — Cache do Service Worker

Encontrei um problema em que, após atualizar o sistema, a interface continuava com a aparência antiga até usar `Ctrl+F5`. A estratégia `cache-first` em `publico/sw.js` devolvia a cópia local sem consultar a rede, mantendo arquivos HTML, CSS e JS desatualizados no reload normal.

Ajustei o Service Worker para buscar primeiro a versão da rede e atualizar o cache com respostas válidas. Se a rede falhar, a cópia local continua disponível para o uso offline.

## 13/12/2026 — Acesso de professores e integração com o Senac

Ao testar o sistema, percebi que faltava um fluxo claro de conta para solicitantes. A ideia de produto é que o professor chegue ao Help Desk por uma rota no sistema do Senac e use a conta institucional; isso depende da integração com o portal e do SSO, que ainda precisam de aprovação e implementação institucional.

No código, ajustei o login e o modo demo para permitir testar localmente o perfil PROFESSOR. Também esclareci a abertura de chamados, a escolha do departamento, a opção “Outro laboratório”, os estados da fila offline e o cálculo do SLA pelo servidor. Mantive a demonstração local separada do ambiente integrado e do login do Senac.

Os ajustes de frontend, backend demo, fila offline e Service Worker preservaram os contratos da API, IDs, permissões e regras de SLA. **Resultado registrado:** 96 testes do backend aprovados.

## 13/12/2026 — Separação das experiências por perfil

Separei a navegação de acordo com os perfis existentes. A experiência do professor passou a destacar a abertura e o acompanhamento dos próprios chamados, sem atalhos de administração como Dashboard e Usuários. Para permitir os testes locais de atendimento, o modo demo também passou a oferecer uma conta de técnico, além das contas de desenvolvedor e professor.

No demo, o terminal informa:

```text
Acesso do desenvolvedor:
  E-mail: desenvolvedor@localhost.test
  Senha: definida em backend/.env

Conta solicitante para teste local:
  E-mail: professor@localhost.test
  Senha: a mesma senha demo, salvo se DEMO_PROFESSOR_PASSWORD estiver definida

Conta da equipe técnica para teste local:
  E-mail: tecnico@localhost.test
  Senha: a mesma senha demo, salvo se DEMO_TECHNICIAN_PASSWORD estiver definida
```

Os perfis principais são PROFESSOR, TECNICO, GESTOR e SUPER_ADMIN. O cadastro público integrado cria um perfil de professor no primeiro acesso; as contas da equipe dependem de provisionamento administrativo. O SSO do Senac segue como integração externa.

No fluxo atual, o professor abre chamados e acompanha os próprios registros. A atribuição de chamados a técnicos é feita por gestor ou super administrador; o departamento organiza a fila, sem roteamento automático por categoria ou laboratório. A tela de abertura ainda pode ser acessada por outros perfis autenticados, pois a criação não tem uma restrição específica por perfil no backend. Essa regra deve ser confirmada institucionalmente.
