# 🎫 Help Desk — Sistema de Gerenciamento de Chamados

## 📌 Sobre o Projeto

O **Help Desk dos Laboratórios** é um sistema de gerenciamento de chamados projetado para funcionar como uma **rota integrada ao Portal dos Professores**, organizando o atendimento técnico entre **professores**, **técnicos de diferentes departamentos** (como **TI**, **Elétrica** e **Patrimônio**) e a **coordenação**. O repositório inclui autenticação integrada pelo Supabase e modo demo local; o SSO e a publicação dentro do portal do Senac dependem de integração própria e não são substituídos pelo modo demo.

O projeto nasce da necessidade de substituir relatos informais e desorganizados por uma fila priorizada com **SLA**, **fluxo de status controlado**, **leitura de PDFs via OCR**, **suporte offline** e **provisionamento de usuários alinhado ao fluxo RH/GTI**, reduzindo o repasse manual de chamados pela coordenação.

## 👥 Equipe e Divisão de Responsabilidades

Todos os 7 integrantes atuam diretamente no código e na evolução do sistema:

| Integrante | Responsabilidade |
|---|---|
| **1. Einstein** | Liderança técnica, arquitetura, integração com o Portal dos Professores, regras de SLA/transições de status e integração dos módulos. |
| **2. Arthur** | Front-end (`publico/`): fluxo dentro do Portal dos Professores, tela de abertura de chamados e interface de envio/visualização de PDF com OCR. |
| **3. Guilherme** | Front-end (`publico/`): fila de atendimentos, transições/solução obrigatória, dashboard/visão da coordenação e testes. |
| **4. Davi** | Back-end e gestão de acesso: cadastro/provisionamento de usuários (RH/GTI → Portal), perfis (Professor, Técnico, Super Admin/RH) e roteamento por departamento. |
| **5. Alexcia** | Banco de dados (`backend/database/`): schema, migrations, seeds e consultas/regras de persistência para SLA, departamentos e chamados. |
| **6. Hilccer** | Back-end de OCR: upload e extração de texto de PDFs/documentos enviados nos chamados. |
| **7. Matheus** | Modo offline e sincronização: cache/fila local para operação sem conexão e sincronização com o backend. |

## ⚙️ Funcionalidades do Sistema

- 🔗 **Rota no Portal dos Professores & Perfis:** Acesso integrado ao portal com perfis para **Professor**, **Técnico** e **Super Admin (RH)**, a partir do fluxo de cadastro do RH/GTI.
- 🏢 **Atendimento Multi-Departamental:** Direcionamento e organização de chamados para departamentos como **TI**, **Elétrica** e **Patrimônio**, com acompanhamento da coordenação.
- ⏱️ **Prioridade e SLA:** Cálculo de prazo por prioridade (`P1 = 4h`, `P2 = 8h`, `P3 = 24h`, `P4 = 72h`), fila ordenada por prioridade e antiguidade e indicação de **SLA vencido**.
- 🔄 **Controle de Status:** Transições válidas (`aberto → em_atendimento → resolvido → fechado`, permitindo `em_atendimento → aberto`) e exigência de solução ao marcar como resolvido.
- 📄 **OCR em PDFs:** Envio de arquivos PDF nos chamados com extração automática de texto.
- 📴 **Suporte Offline:** Continuidade de consulta/registro em cenários sem rede com sincronização posterior.
- 📊 **Dashboard e Histórico:** Acompanhamento de chamados, status e histórico de alterações.

## 🔄 Fluxo de Funcionamento

1. O **RH / GTI** realiza o cadastro que provisiona o acesso do usuário no **Portal dos Professores**, onde ficam disponíveis as rotas do sistema conforme o perfil.
2. O **Professor** acessa a rota do Help Desk no portal e abre um chamado informando laboratório, departamento e prioridade (podendo anexar PDF processado por OCR).
3. O sistema define o prazo de SLA e posiciona o chamado na fila priorizada do departamento correspondente.
4. O **Técnico** (TI, Elétrica, Patrimônio, etc.) assume o atendimento — inclusive em modo offline, com sincronização posterior — e registra a solução ao resolver.
5. A **Coordenação** acompanha o andamento e os indicadores sem precisar atuar como intermediária manual para repassar cada ocorrência.

## 🚀 Como Executar

O modo demo roda apenas localmente, mantém dados em memória e não representa
contas ou chamados reais. Para o fluxo integrado, configure Supabase Auth e
PostgreSQL; a autenticação do Portal dos Professores/SSO precisa ser integrada
separadamente.

Requer **Node.js 22** ou superior.

```powershell
npm install --prefix backend
Copy-Item backend\.env.example backend\.env   # defina DEMO_PASSWORD
npm start
```

No modo demo, o terminal informa as credenciais de desenvolvedor,
`professor@localhost.test` e `tecnico@localhost.test`. As contas de professor
e técnico usam `DEMO_PASSWORD`, salvo quando suas variáveis específicas de
senha (`DEMO_PROFESSOR_PASSWORD` e `DEMO_TECHNICIAN_PASSWORD`) forem definidas.
