# 🎫 Help Desk — Sistema de Gerenciamento de Chamados

## 📌 Sobre o Projeto

O **Help Desk dos Laboratórios** é um sistema de gerenciamento de chamados desenvolvido para funcionar como uma rota integrada ao **Portal dos Professores**, organizando o atendimento técnico entre professores, técnicos de diferentes departamentos (como TI, Elétrica e Patrimônio) e a gestão/coordenação. O repositório oferece autenticação integrada pelo Supabase e modo demo local. A publicação no Portal do Senac e o SSO dependem de uma integração institucional própria; o modo demo não os substitui.

O projeto nasce da necessidade de substituir relatos informais e desorganizados por uma fila priorizada com SLA, fluxo de status controlado, leitura de documentos via OCR (com extração de tombamento e ordem de serviço), suporte offline e provisionamento de usuários alinhado ao fluxo RH/GTI, reduzindo o repasse manual de chamados pela coordenação.

---

## 👥 Equipe e Divisão de Responsabilidades

Todos os 7 integrantes atuam diretamente no código e na evolução do sistema:

| Integrante | Responsabilidade |
| :--- | :--- |
| **Einstein** | Liderança técnica, arquitetura, integração com o Portal dos Professores, regras de SLA/transições de status e integração dos módulos. |
| **Arthur** | Front-end (`publico/`): fluxo dentro do Portal dos Professores, tela de abertura de chamados e interface de envio/visualização de anexos com OCR. |
| **Guilherme** | Front-end (`publico/`): fila de atendimentos, transições/solução obrigatória, dashboard/visão da gestão e testes. |
| **Davi** | Back-end e gestão de acesso: cadastro/provisionamento de usuários (RH/GTI → Portal), perfis (`PROFESSOR`, `TECNICO`, `GESTOR`, `SUPER_ADMIN`) e roteamento por departamento. |
| **Alexcia** | Banco de dados (`backend/database/`): schema, migrations, seeds e consultas/regras de persistência para SLA, departamentos e chamados. |
| **Hilccer** | Back-end de OCR: upload e extração de texto e metadados (tombamento, OS, número de série) de PDFs e imagens enviados nos chamados. |
| **Matheus** | Modo offline e sincronização: cache/fila local para operação sem conexão e sincronização idempotente com o backend. |

---

## ⚙️ Funcionalidades do Sistema

- 🔗 **Rota no Portal dos Professores & Perfis:** Acesso integrado ao portal com perfis para `PROFESSOR`, `TECNICO`, `GESTOR` e `SUPER_ADMIN` (RH/GTI).
- 🏢 **Atendimento Multi-Departamental:** Direcionamento e organização de chamados para departamentos como TI, Elétrica e Patrimônio, com acompanhamento da gestão.
- ⏱️ **Prioridade e SLA:** Cálculo automático de prazo por nível (`P1 = 4h`, `P2 = 8h`, `P3 = 24h`, `P4 = 72h`), fila ordenada por prioridade/prazo e indicação de SLA vencido.
- 🔄 **Controle de Status:** Transições válidas (`ABERTO → EM_ATENDIMENTO → PENDENTE → RESOLVIDO → FECHADO`) e exigência de solução técnica ao marcar como resolvido.
- 📄 **OCR em PDFs e Imagens:** Envio de anexos (`PDF`, `PNG`, `JPEG`, `WEBP`) nos chamados com extração automática de texto e indexação de tombamento, ordem de serviço e número de série.
- 📴 **Suporte Offline:** Continuidade de consulta e registro em cenários sem rede com sincronização posterior.
- 📊 **Dashboard e Histórico:** Indicadores por status e departamento, busca por patrimônio e trilha de auditoria de alterações.

---

## 🔄 Fluxo de Funcionamento

1. O **RH / GTI** realiza o cadastro que provisiona o acesso do usuário no Portal dos Professores, onde ficam disponíveis as rotas do sistema conforme o perfil.
2. O **Professor** acessa a rota do Help Desk no portal e abre um chamado informando laboratório, departamento e prioridade (podendo anexar laudo, nota ou foto processada por OCR).
3. O sistema define o prazo de **SLA** e posiciona o chamado na fila priorizada do departamento correspondente.
4. O **Técnico** (TI, Elétrica, Patrimônio, etc.) assume o atendimento — inclusive em modo offline, com sincronização posterior — e registra a solução ao resolver.
5. A **Gestão / Coordenação** acompanha o andamento, os indicadores do dashboard e as buscas por tombamento sem precisar atuar como intermediária manual.

---

## 🚀 Como Executar

O modo demo roda apenas localmente, mantém dados em memória e não representa
contas ou chamados reais. Para o fluxo integrado, configure Supabase Auth e
PostgreSQL; a autenticação do Portal dos Professores/SSO precisa ser integrada
separadamente.

Requer **Node.js 22** ou superior.

```powershell
npm install --prefix backend
Copy-Item backend\.env.example backend\.env
# Preencha DEMO_PASSWORD no backend/.env para usar o modo demo local.
npm start --prefix backend
```

No modo demo, o terminal informa as credenciais de desenvolvedor,
`professor@localhost.test` e `tecnico@localhost.test`. As contas de professor
e técnico usam `DEMO_PASSWORD`, salvo quando suas variáveis específicas de
senha (`DEMO_PROFESSOR_PASSWORD` e `DEMO_TECHNICIAN_PASSWORD`) forem definidas.

Para executar os testes do backend:

```powershell
npm test --prefix backend
```
