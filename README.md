# 🎫 Help Desk — Sistema de Gerenciamento de Chamados

## 📌 Sobre o Projeto

O **Help Desk dos Laboratórios** é um sistema de gerenciamento de chamados desenvolvido para funcionar como uma rota integrada ao **Portal dos Professores**, organizando o atendimento técnico entre professores, técnicos de diferentes departamentos (como TI, Elétrica e Patrimônio) e a gestão/coordenação.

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

Requer **Node.js 22** ou superior.

```powershell
# 1. Instalar dependências
npm install --prefix backend

# 2. Configurar variáveis de ambiente (defina DEMO_PASSWORD para rodar localmente sem Supabase)
Copy-Item backend\.env.example backend\.env

# 3. Iniciar o servidor
npm start --prefix backend

# 4. Executar a suíte de testes automatizados (93 testes)
npm test --prefix backend
