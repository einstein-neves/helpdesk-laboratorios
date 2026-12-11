O que é SLA
SLA significa Service Level Agreement (Acordo de Nível de Serviço).

Na prática, é o prazo máximo combinado para atender e resolver um chamado de acordo com a prioridade/nível definido.

---------------Registro Técnico — Help Desk (05/12/2026)-------------------

-- Instalação das dependências e erro MODULE_NOT_FOUND
Ao baixar o .zip do Help Desk e rodar npm install na raiz, o npm start ainda retornou MODULE_NOT_FOUND porque as dependências da pasta backend não haviam sido instaladas.

Para instalar as dependências do backend corretamente, rodei:

        npm install --prefix backend


--Criação do .env e inicialização do servidor Para criar o .env a partir do .env.example no PowerShell, utilizei:

        Copy-Item backend\.env.example backend\.env

--Com o .env criado, iniciei o sistema com:
        npm start

--Saída no terminal:

    Servidor Help Desk iniciado em http://127.0.0.1:3000
    Modo demo local: os dados ficam em memória e serão reiniciados ao parar o servidor.
    Acesso do desenvolvedor:
    E-mail: desenvolvedor@localhost.test
    Senha: defina-uma-senha-local
    Acesso limitado a http://127.0.0.1

--Consolidação da regra de negócio e validação dos testes (05/12/2026)
Regra consolidada (prazo_sla preservado): A consulta bloqueia o registro com FOR UPDATE, lê prazo_sla sem alterar o prazo ao longo do ciclo do chamado (PENDENTE, RESOLVIDO e FECHADO) e devolve prazoSla (prazo_sla) no retorno da atualização.

Validação no terminal: Para confirmar que tudo seguiu íntegro após a alteração, rodei:

                npm test --prefix backend


<                Resultado: 58/58 testes aprovados (0 falhas).                     >





Alinhamento de Testes (`vapidPublicKey` em `/api/config`) 


**Data:** 08/12/2026
- **Autor:** Einstein
- **Branch de correção:** `fix/teste-vapid-public-config`
- **Comando de validação:** `npm test --prefix backend`


Contexto e falhas encontradas
Após rodar `npm test --prefix backend` com as alterações integradas no repositório, a suíte apontou **2 falhas de asserção** relacionadas à exposição de `vapidPublicKey` na configuração pública:

`backend/test/api.test.js` (linha 103) — `config pública não expõe secret key e respostas bloqueiam scripts externos` (`80.5857ms`):

  1 - **Erro (`ERR_ASSERTION` / `deepStrictEqual`):** o retorno trouxe `['publishableKey', 'url', 'vapidPublicKey']`, mas o teste esperava apenas `['publishableKey', 'url']`.

2. `backend/test/demo.test.js` (linha 25) — `demo local publica somente o e-mail e exige a senha configurada` (`68.2352ms`):
- **Erro (`ERR_ASSERTION` / `deepStrictEqual`):** o retorno trouxe `{ mode: 'demo', demoEmail: 'demo@localhost.test', vapidPublicKey: '' }`, mas o teste esperava `{ mode: 'demo', demoEmail: 'demo@localhost.test' }`.

## 2. Correções aplicadas

### `backend/test/demo.test.js`
Substituído:
```js
assert.deepEqual((await config.json()).data, { mode: 'demo', demoEmail: process.env.DEMO_EMAIL });


por > : assert.deepEqual((await config.json()).data, {
  mode: 'demo',
  demoEmail: process.env.DEMO_EMAIL,
  vapidPublicKey: process.env.VAPID_PUBLIC_KEY || ''
});


backend/test/api.test.js
Substituído: assert.deepEqual(Object.keys((await response.json()).data).sort(), ['publishableKey', 'url']); 

por>: assert.deepEqual(Object.keys((await response.json()).data).sort(), ['publishableKey', 'url', 'vapidPublicKey']);

Resultado após a correção
Com os ajustes aplicados, a suíte voltou a passar integralmente (70/70 testes aprovados, 0 falhas). 


----------------------10/12/2026------------------------ 

**Data:** 08/12/2026
- **Autor:** Einstein
- **Modificação :** backend/test/demo.test.js


 Sincronização com a PR #31 do Hillcer, o OCR 
 Para sincronia no terminal: 
  git checkout main  = checar o que está na main
  git pull origin main  = fazer o pull do GitHub direto para a minha máquina 
  npm test --prefix backend  = testes para ter certeza que tudo está alinhado e não ter incompatibilidade. 

  O resultado do npm test foi 5 falhas:
  test\ocr.test.js
  test\demo.test.js
  test\attachmentsApi.test.js
  test\api.test.js

  Logo, vou usar alguns comandos para identificar a causa e resolver:

npm install --prefix backend  para importar e carregar alguns pacotes.
node --test backend/test/ocr.test.js  node para analisar todo o Node.js e procurar por falhas dentro do OCR. Resultado: 13 testes, 13 passaram! 
node --test backend/test/api.test.js então vou usar o node test para testar a API onde está o problema provavelmente.  
  Bom, era só questão do npm install: a falta de dependência acusou os 5 erros. Como já foi instalado, agora todos os testes feitos com "node --test backend/test/ocr.test.js" e "node --test backend/test/api.test.js" foram aprovados. 

  Para confirmar, darei um npm test --prefix backend e um type backend\package.json

  npm test --prefix backend = 91 testes, 91 passaram, 4 suítes. 
type backend\package.json = tudo aprovado. 

Começando os 10% que falta do SLA! 
Para ter certeza de que o SLA está funcionando, preciso colocar um comando no CMD:
        
        Select-String -Path backend\src\controllers\ticketOperationsController.js -Pattern "sla|Sla|prazo|Prazo|prioridade" -Context 2,3

O que será avaliado: validação do cálculo do SLA na criação e confirmação de POST /api/tickets e no modo demo, para cobrir todos os cenários de prioridade alta, média e baixa, nível de SLA P1 a P4, e devem devolver nivelSla e prazoSla de forma consistente.

        Comportamento nas transições: confirmação se a regra pausa/retorna de SLA ou se o SLA segue correndo conforme o modelo do banco.

        Após o comando, ele me trouxe os resultados de confirmação: confirmo que o cálculo do SLA na criação já está pronto.  
         O próximo passo é mapear onde os testes atuais cobrem: 
                Select-String -Path backend\test\*.js,docs\*.md -Pattern "nivelSla|prazoSla|SLA|sla|P1|P2|P3|P4" -Context 1,2

Com isso já sabemos o que está faltando! 
Adicionar testes explícitos de SLA cobrindo:
        Cálculo de prazoSla para P1 (4h), P2 (8h), P3 (24h) e P4 (72h) e prioridade padrão (MEDIA → P3).

Rejeição com status 400 quando nivelSla é incompatível com a prioridade (ex.: prioridade: 'BAIXA' com nivelSla: 'P1').

Preservação de prazoSla nas transições de status (PENDENTE, RESOLVIDO, FECHADO).
Conferir se há diferença entre ticketOperationsController.js e demo/routes.js (por exemplo, cálculo de prazo e retorno de nivelSla / prazoSla na criação).

Comando: 
Select-String -Path backend\src\demo\routes.js -Pattern "sla|Sla|prazo|Prazo|prioridade" -Context 2,3

Para cobrir o bloco de criação no backend e ver como os testes estão estruturados:
 Todos os testes estão em routes.js alinhados com o controller.js.
  A demo já faz tabelas SLA e validação, cálculos na criação de prazo somado com nível no servidor, grava nível e prazo no chamado criado também e calcula nos tickets iniciais.
   O que falta ver nos testes demo.test.js e api.test.js: vou dar um comando no CMD para checar tudo e fechar o SLA.

   Comando de teste: Get-Content backend\test\demo.test.js 
   PS C:\Users\PC\Downloads\helpdesk-laboratorios> Get-Content backend\test\demo.test.js
const { test, after } = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'development';
process.env.DEMO_MODE = 'true';
process.env.DEMO_EMAIL = 'demo@localhost.test';
process.env.DEMO_PASSWORD = 'test-demo-password-long-enough'; 

Ok. Caso de problema com login — por exemplo, errado — ele retorna 401 caso a senha esteja errada.
Como passou em todos os testes, vou implementar a validação ou rejeição de cálculos e confirmações de prazo e nível.
 Após a implementação, fiz mais testes com prefix:

        npm test --prefix backend -> o resultado esperado é tudo aprovado.

Resultado: 1 teste falhou por não ter técnico atribuído. Técnico ID: vou verificar e corrigir o ID. Quando o loop tentou mudar o status de pendente, o loop precisou que o técnico ID estivesse atribuído e ele não está!
Com o comando:
        Select-String -Path backend\test\demo.test.js -Pattern "assign|PENDENTE|prazoOriginal|patchRes" -Context 2,3

 Olhando da linha 211 a 223, o problema causado foi que:
- O teste chama o técnico sem checar o retorno e, como o técnico já estava com chamado ativo no teste anterior, é como se o técnico estivesse em dois chamados ativos ao mesmo tempo — aí veio o retorno de erro 409, então vamos corrigir.
"test.js:211: await request('/tickets/' + chamado.id + '/assign', token, {"

Após o teste prefix: 92/92 aprovados, 4 suítes.

Para ter certeza do que foi modificado hoje:
Comando no CMD: git status -> resultado:
(use "git add <file>..." to update what will be committed)
  (use "git restore <file>..." to discard changes in working directory)
        modified:   backend/test/demo.test.js
        modified:   docs/Einstein.md

-----------------------------------------------------------------
Modificação da pull de Alexcia
Ajustes no dashboard, schema e migrations - #41
#41
Problemas: existem conflitos que tenho que corrigir e verificar o funcionamento do sistema, cujo ainda penso em um nome melhor que HelpDesk. Enfim, o que será feito: como temos a suíte com 92 testes na minha máquina, o jeito mais seguro que encontrei é fazer pelo terminal em vez de usar o editor do GitHub, pois podemos rodar o npm test e mandar para o GitHub.
Os comandos que irei fazer serão o git fetch, checkout e um merge.

git fetch origin = baixa todas as branches do GitHub.
git checkout -b db origin/db = cria uma branch local chamada db.
git merge main = pega as atualizações da minha main e da branch de Alexcia e procura por conflitos.

Com os dois comandos dados, apareceu um erro devido a um ajuste feito localmente; tive que subir o arquivo, caso contrário o Git bloqueia a troca de branch para não perder a edição, mas enfim.

O erro: PS C:\Users\PC\Downloads\helpdesk-laboratorios> git checkout -b db origin/db
error: Your local changes to the following files would be overwritten by checkout:
docs/Einstein.md
Please commit your changes or stash them before you switch branches.
Aborting

E como resolver: git add docs\Einstein.md
git commit -m "docs: atualiza registro tecnico"
git push origin main

Após resolver o problema de atualização de arquivo, o comando dado foi Get-Content backend\database\schema.sql.
Get-Content backend\database\schema.sql
No terminal, ele mostra tudo para leitura.

O conflito: a branch de Alexcia tem DO $$ BEGIN ... END $$;
que checa em pg_roles se as roles anon e authenticated existem antes dos REVOKE ALL; já na minha main tem o REVOKE ALL direto e, logo em seguida, toda a estrutura e índices da tabela public.ticket_attachments do OCR (de Hilccer). O ideal é manter o DO $$ de Alexcia incluindo ticket_attachments e ticket_attachments_id_seq e manter a tabela ticket_attachments. Agora, para resolver, temos que atualizar o backend\database\schema.sql.
backend\database\schema.sql

Para fazer essas alterações, precisamos de um bloco:

    \$sql = Get-Content backend\database\schema.sql -Raw
$pattern = '(?s)<<<<<<< HEAD\r?\n(.?)\r?\n=======\r?\n(.?)\r?\n>>>>>>> main'$match = [regex]::Match($sql,$pattern)

if ($match.Success) {
$afterEquals =$match.Groups[2].Value
$idx =$afterEquals.IndexOf('-- Anexos dos chamados')
$attachmentsBlock = if ($idx -ge 0) { $afterEquals.Substring($idx) } else { '' }

$resolvedBlock = @" DO $$ BEGIN IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON public.users, public.departments, public.user_departments, public.tickets, public.ticket_history, public.ticket_client_operations, public.push_subscriptions, public.ticket_attachments FROM anon; REVOKE ALL ON SEQUENCE public.users_id_seq, public.departments_id_seq, public.tickets_id_seq, public.ticket_history_id_seq, public.push_subscriptions_id_seq, public.ticket_attachments_id_seq FROM anon; END IF; IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON public.users, public.departments, public.user_departments, public.tickets, public.ticket_history, public.ticket_client_operations, public.push_subscriptions, public.ticket_attachments FROM authenticated; REVOKE ALL ON SEQUENCE public.users_id_seq, public.departments_id_seq, public.tickets_id_seq, public.ticket_history_id_seq, public.push_subscriptions_id_seq, public.ticket_attachments_id_seq FROM authenticated; END IF; END $$;$attachmentsBlock
"@.Trim()

$newSql = [regex]::Replace($sql, $pattern, [System.Text.RegularExpressions.MatchEvaluator]{ param($m) $resolvedBlock })
Set-Content -Path backend\database\schema.sql -Value $newSql -NoNewline
Write-Host "Conflito resolvido com sucesso!"
} else {
Write-Host "Marcadores de conflito nao encontrados."
}

Após esse bloco:
Select-String -Path backend\database\schema.sql -Pattern "<<<<<<<|=======|>>>>>>>|ticket_attachments"
npm test --prefix backend
git add backend\database\schema.sql
git commit -m "merge: resolve conflito no schema.sql mantendo ticket_attachments"
git push origin db

O correto é não voltar nenhum conflito.

Finalizadas as atualizações do schema de Alexcia, os meus SLAs e o OCR de Hilccer, rodei npm test --prefix backend e o resultado foi 93/93 com 4 suítes aprovadas. Logo, pude aceitar a PR de Alexcia e atualizar na minha máquina!

Basicamente, o que fiz foi: "clonar a PR dela de forma temporária, testar e identificar os conflitos, corrigir os conflitos, fazer nossos testes; todos os testes foram aprovados localmente, o sistema está aprovado, então subir para a main."