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