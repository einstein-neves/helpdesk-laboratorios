# Modificações de Hilccer — Backend de OCR e Anexos

Este documento registra a parte 5 da issue #26: **Backend de OCR de PDF/Documentos
e Anexos**. O backend recebe um PDF ou foto anexado ao chamado, extrai o texto
(laudos, número de tombamento/patrimônio, ordens de serviço) e grava e indexa
esses dados no chamado.

Branch: `feature/backend-ocr-hilccer`.

## Origem: OCR do SIGAC

O OCR foi adaptado do módulo `js/ocr.js` do SIGAC (Sistema Integrado de Gestão de
Atividades Complementares), que lia certificados no navegador. O fluxo de leitura
é o mesmo: PDF com texto é lido direto, PDF sem texto vira imagem e passa pelo
OCR, e foto vai direto para o OCR. As diferenças são estas:

| SIGAC (`js/ocr.js`) | Help Desk (este backend) |
|---|---|
| Rodava no navegador | Roda no servidor (Node.js) |
| Baixava `pdf.js` e `tesseract.js` de CDN | Bibliotecas instaladas pelo npm, com dicionário de português local (funciona sem internet) |
| Lia só a 1ª página do PDF | Lê todas as páginas, até o limite configurável `OCR_MAX_PAGINAS` (padrão 5) |
| Procurava horas, nome e instituição de certificados | Procura tombamento/patrimônio, ordem de serviço, número de série, datas e tipo do documento |
| Resultado ficava no `localStorage` | Resultado fica no PostgreSQL, com índices para busca |

O critério de "texto útil" (pelo menos 30 caracteres por página antes de partir
para o OCR) e o resumo em linguagem natural também vieram do SIGAC.

## Arquivos criados e alterados

| Arquivo | O que faz |
|---|---|
| `backend/src/services/ocr/ocrService.js` | Identifica o tipo pelo conteúdo do arquivo, extrai o texto do PDF com `pdfjs-dist` e faz OCR com `tesseract.js` (português). Tem limite de páginas, de resolução e de tempo. |
| `backend/src/services/ocr/textPatterns.js` | Detecta tombamentos, OS, números de série, datas, tipo do documento e conclusão do laudo, e monta o resumo. |
| `backend/src/services/attachmentsService.js` | Regras comuns: valida o arquivo, roda o OCR, calcula o SHA-256, limpa o nome do arquivo e monta o download. |
| `backend/src/middlewares/upload.js` | Recebe o upload (`multer`) em memória, até 10 MB, um arquivo no campo `arquivo`. |
| `backend/src/controllers/attachmentsController.js` | Rotas do modo integrado (Supabase e PostgreSQL). |
| `backend/src/routes/ocrRoutes.js` | Rotas `/api/ocr/preview` e `/api/attachments/search`. |
| `backend/src/routes/ticketsRoutes.js` | Rotas `/api/tickets/:id/attachments`. |
| `backend/src/routes/index.js` | Registra as rotas de OCR. |
| `backend/src/demo/attachments.js` e `backend/src/demo/routes.js` | As mesmas rotas no modo demo (OCR real, arquivos em memória). |
| `backend/database/migrations/010_ticket_attachments.sql` | Tabela `ticket_attachments` e índices. |
| `backend/database/schema.sql` | Mesma tabela, para instalações novas. |
| `backend/.env.example` | Variáveis opcionais do OCR. |
| `backend/test/ocr.test.js`, `backend/test/attachmentsApi.test.js` e `backend/test/helpers/arquivosOcr.js` | Testes, com PDFs e imagens gerados na hora (nenhum arquivo binário no repositório). |

### Dependências novas (`backend/package.json`)

- `tesseract.js`: o OCR em si.
- `@tesseract.js-data/por`: o dicionário de português, instalado localmente.
- `pdfjs-dist`: lê PDFs e renderiza páginas escaneadas.
- `@napi-rs/canvas`: o "canvas" do Node, usado para transformar a página do PDF em imagem.
- `multer`: recebe o upload em `multipart/form-data`.
- `image-size`: lê as dimensões da imagem antes do OCR, para recusar imagens gigantes.

## API

Todas as rotas exigem login, como o restante da API. Respostas JSON seguem o
padrão do projeto: `{ success, data, message }`.

### `POST /api/ocr/preview`
Lê o arquivo **sem salvar**. Serve para a tela de abertura de chamado (parte do
Arthur) mostrar o texto extraído antes de o chamado existir.

- Corpo: `multipart/form-data`, campo `arquivo` (PDF, PNG, JPEG ou WEBP, até 10 MB).
- Resposta `200`:

```json
{
  "tipoMime": "application/pdf",
  "statusOcr": "CONCLUIDO",
  "metodoOcr": "TEXTO_PDF",
  "confiancaOcr": 100,
  "paginasTotais": 1,
  "paginasProcessadas": 1,
  "textoExtraido": "LAUDO TECNICO\nEquipamento: Projetor Epson\nPatrimonio n 123456 ...",
  "dados": {
    "tipoDocumento": "LAUDO_TECNICO",
    "tombamentos": ["123456"],
    "ordensServico": ["2024-0153"],
    "numerosSerie": [],
    "datas": ["12/03/2026"],
    "conclusaoLaudo": "lampada queimada",
    "resumo": "O documento parece ser um(a) laudo técnico. O OCR encontrou o tombamento 123456, a ordem de serviço 2024-0153 e a data 12/03/2026."
  },
  "nomeArquivo": "laudo.pdf",
  "tamanhoBytes": 1834
}
```

### `POST /api/tickets/:id/attachments`
Anexa o arquivo ao chamado, roda o OCR e grava tudo. Mesmo corpo do preview.
Responde `201` com o anexo salvo (sem o conteúdo binário):

`id, chamadoId, usuarioId, usuarioNome, nomeArquivo, tipoMime, tamanhoBytes,
statusOcr, metodoOcr, confiancaOcr, paginasTotais, paginasProcessadas,
textoExtraido, tipoDocumento, tombamentos, ordensServico, numerosSerie,
dadosExtraidos { datas, conclusaoLaudo, resumo }, criadoEm`

### `GET /api/tickets/:id/attachments`
Lista os anexos do chamado, do mais recente para o mais antigo, no mesmo formato.

### `GET /api/tickets/:id/attachments/:attachmentId/download`
Devolve o arquivo original (`Content-Disposition: attachment`).

### `GET /api/attachments/search`
Busca nos anexos já indexados. Exclusiva de `GESTOR` e `SUPER_ADMIN`, que já
enxergam todos os chamados. Aceita **um** filtro:

- `?tombamento=123456`: pontos e espaços são ignorados (`12.345 6` vira `123456`);
- `?os=2024-0153`: número da ordem de serviço;
- `?q=lâmpada queimada`: busca de texto em português (full-text do PostgreSQL),
  sem diferença entre maiúsculas e minúsculas nem entre palavras com e sem acento.

Retorna até 50 itens: `id, chamadoId, chamadoTitulo, chamadoStatus, nomeArquivo,
tipoDocumento, tombamentos, ordensServico, criadoEm`.

### Campos de status

| Campo | Valores |
|---|---|
| `statusOcr` | `CONCLUIDO` (texto extraído), `SEM_TEXTO` (nada legível, segue para análise manual), `FALHOU` (erro interno ou demora; o anexo é salvo mesmo assim) |
| `metodoOcr` | `TEXTO_PDF` (camada de texto), `OCR` (imagem/escaneado), `MISTO` (PDF com os dois tipos de página) |
| `tipoDocumento` | `LAUDO_TECNICO`, `ORDEM_SERVICO`, `NOTA_FISCAL`, `TERMO_PATRIMONIAL`, `OUTRO` |

### Erros

| Status | Quando |
|---|---|
| 400 | Sem arquivo, campo com outro nome, filtro de busca inválido |
| 401 | Sem login |
| 403 | Busca feita por professor ou técnico |
| 404 | Chamado não existe **ou** o usuário não pode vê-lo (não revela qual dos dois) |
| 409 | Chamado `FECHADO`, limite de 10 anexos por chamado, ou o mesmo arquivo já anexado ao chamado |
| 413 | Arquivo maior que 10 MB ou imagem com resolução acima do limite |
| 415 | Formato não suportado (o tipo é conferido pelo conteúdo, não pela extensão) |
| 422 | PDF corrompido ou protegido por senha |

## Regras de acesso

Os anexos seguem a mesma regra de consulta do chamado (`podeConsultar` em
`config/permissions.js`, da parte do Davi):

- **Professor**: só nos próprios chamados.
- **Técnico**: nos chamados atribuídos a ele ou abertos no departamento dele.
- **Gestor** e **Super Admin**: em todos.

O acesso é conferido antes do OCR, que é a parte demorada, e de novo dentro da
transação, com o chamado bloqueado (`FOR UPDATE`), porque o chamado pode mudar
enquanto o OCR roda.

## Banco de dados (`ticket_attachments`)

O arquivo e o resultado do OCR ficam na mesma linha:

- metadados: `chamado_id`, `usuario_id`, `nome_arquivo`, `tipo_mime`,
  `tamanho_bytes`, `sha256`, `criado_em`;
- o arquivo em si: `conteudo` (`BYTEA`);
- resultado: `status_ocr`, `metodo_ocr`, `confianca_ocr`, `paginas_*`,
  `texto_extraido`, `tipo_documento`;
- `texto_busca`: cópia do texto sem acentos e em minúsculas, usada só na busca.
  Assim "lâmpada" encontra "lampada" e o contrário, sem depender da extensão
  `unaccent` no Supabase;
- dados indexados: `tombamentos`, `ordens_servico`, `numeros_serie` (`TEXT[]`) e
  `dados_extraidos` (`JSONB` com datas, conclusão e resumo).

Índices:

- único em `(chamado_id, sha256)`, para não anexar o mesmo arquivo duas vezes;
- GIN em `tombamentos` e `ordens_servico`;
- GIN de texto em português em `texto_busca`.

A tabela tem RLS ligado e nenhuma permissão para `anon`/`authenticated`, igual
às outras tabelas: todo acesso passa pelo Express.

**Para a Alexcia (banco):** a migration é a `010_ticket_attachments.sql`. O número
010 evita colidir com as migrations 004 a 007 (modo offline e push, do Matheus)
e com a 008 e a 009, que estão no branch `db`. Vale
revisar juntos os nomes, os CHECKs e se o arquivo deve ficar no banco (`BYTEA`) ou
ir para o Supabase Storage no futuro. Hoje fica no banco porque é mais simples e
o limite é de 10 MB por arquivo e 10 arquivos por chamado.

## Segurança e limites

- O tipo do arquivo é conferido pela assinatura (`%PDF-`, PNG, JPEG, WEBP), não
  pela extensão nem pelo `Content-Type`.
- Upload só em memória, um arquivo por vez, até 10 MB.
- Imagens acima de 40 megapixels são recusadas antes do OCR, e páginas de PDF
  são renderizadas no máximo nesse tamanho.
- O `pdf.js` roda com `isEvalSupported: false`, sem fontes do sistema e sem XFA.
- Tempo máximo de 120 s por arquivo. Se estourar, o worker do OCR é reiniciado e
  o anexo é salvo com `statusOcr = FALHOU`.
- O nome do arquivo é limpo: sem caminho, sem caracteres de controle e com o
  cabeçalho de download montado com segurança.

Variáveis opcionais no `backend/.env`:

```
OCR_MAX_PAGINAS=5
OCR_TIMEOUT_MS=120000
OCR_MAX_PIXELS=40000000
```

## Como testar

```powershell
npm install --prefix backend
npm test
```

São 20 testes novos, e a suíte inteira tem 91 testes passando. Eles cobrem:

- a detecção de dados, inclusive acentos e o artigo "os", que não pode virar ordem de serviço;
- PDF digital, PDF escaneado, foto PNG e limite de páginas;
- arquivo inválido, PDF corrompido e arquivo maior que 10 MB;
- as rotas no modo demo: preview, anexo, duplicado, listagem, download e busca;
- as rotas no modo integrado, com o banco simulado: permissões por perfil,
  chamado fechado, limite de anexos, SQL gravado, preview sem gravar e busca
  restrita a gestor e super admin.

Para testar na mão no modo demo (`npm start`, depois faça login), troque
`TOKEN` pelo `access_token` do login:

```powershell
curl.exe -X POST http://127.0.0.1:3000/api/tickets/1042/attachments -H "Authorization: Bearer TOKEN" -F "arquivo=@C:\caminho\laudo.pdf"
```

### Verificado num PostgreSQL de verdade

Além dos testes com o banco simulado, a migration 010 e o SQL do controller
foram executados num PostgreSQL em memória (PGlite). Funcionaram:

- criar a tabela e os índices;
- gravar o anexo;
- recusar o mesmo arquivo duas vezes;
- listar os anexos;
- baixar o arquivo com os mesmos bytes do original;
- buscar por tombamento, por OS e por texto com e sem acento.

Ainda não foi testado no Supabase do projeto.

## Pendências e combinados com a equipe

- **Arthur (front):** usar `POST /api/ocr/preview` na tela de abertura para
  mostrar `textoExtraido` e `dados.resumo`. Depois de criar o chamado, enviar o
  arquivo para `POST /api/tickets/:id/attachments`. O campo do formulário deve se
  chamar `arquivo`.
- **Alexcia (banco):** revisar e aplicar a migration 010 (`npm run db:migrate
  --prefix backend`).
- **Einstein (testes de aceitação):** se algum CA envolver anexos, os testes
  podem reaproveitar `test/helpers/arquivosOcr.js`, que gera PDFs e imagens de
  teste.
- **Matheus (offline):** um anexo feito offline precisa ser enviado quando a
  conexão voltar; a rota é a mesma.
- **Limitações conhecidas:** o OCR é heurístico. Foto torta, borrada ou com pouca
  luz reduz a confiança e pode cair em `SEM_TEXTO`. O primeiro OCR depois de
  ligar o servidor demora um pouco mais, porque carrega o dicionário.
