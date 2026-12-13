(function () {
    const form = document.querySelector('#formChamado');
    const message = document.querySelector('#mensagem');
    const submit = form.querySelector('[type=submit]');
    const departmentSelect = document.querySelector('#departamento');
    const departmentHelp = document.querySelector('#ajudaDepartamento');
    const retryDepartments = document.querySelector('#recarregarDepartamentos');
    const laboratoryInput = document.querySelector('#laboratorio');
    const fileInput = document.querySelector('#arquivoAnexo');
    const fileName = document.querySelector('#nomeArquivoAnexo');
    const analyzeButton = document.querySelector('#analisarAnexo');
    const ocrResult = document.querySelector('#resultadoOcr');
    const ocrStatus = document.querySelector('#statusOcr');
    const ocrMessage = document.querySelector('#mensagemAnexo');
    const applyButton = document.querySelector('#aplicarDadosOcr');
    const retryPanel = document.querySelector('#pendenciaAnexo');
    const retryMessage = document.querySelector('#mensagemPendenciaAnexo');
    const retryButton = document.querySelector('#tentarEnviarAnexo');
    const MAX_FILE_SIZE = 10 * 1024 * 1024;
    const prioridades = { P1: 'ALTA', P2: 'ALTA', P3: 'MEDIA', P4: 'BAIXA' };

    let user;
    let selectedFile = null;
    let appliedOcrText = '';
    let pendingAttachment = null;

    submit.disabled = true;

    async function renderRecent() {
        const list = document.querySelector('#ultimosChamados');
        const tickets = (await ChamadosService.listarChamados())
            .filter((ticket) => ticket.solicitanteId === user.id)
            .slice(0, 5);

        list.replaceChildren();
        if (!tickets.length) {
            list.textContent = 'Você ainda não abriu chamados.';
            return;
        }

        for (const ticket of tickets) {
            const item = document.createElement('p');
            item.textContent = '#' + ticket.id + ' · ' + ticket.titulo + ' · ' + ticket.status;
            list.append(item);
        }
    }

    function setOcrStatus(status) {
        const descricoes = {
            PROCESSANDO: 'Processando',
            CONCLUIDO: 'Concluído',
            SEM_TEXTO: 'Sem texto legível',
            FALHOU: 'Falha na leitura'
        };
        const classes = {
            CONCLUIDO: 'concluido',
            SEM_TEXTO: 'sem-texto',
            FALHOU: 'falhou'
        };
        ocrStatus.className = 'status-ocr ' + (classes[status] || '');
        ocrStatus.textContent = descricoes[status] || status || 'Não analisado';
    }

    function atualizarBotaoAplicar() {
        const temDados = ['#tombamentoOcr', '#ordemServicoOcr', '#numeroSerieOcr']
            .some((seletor) => document.querySelector(seletor).value.trim());
        applyButton.disabled = !temDados;
    }

    function mostrarResultadoOcr(resultado) {
        const dados = resultado.dados || resultado;
        const tombamentos = Array.isArray(dados.tombamentos) ? dados.tombamentos : [];
        const ordensServico = Array.isArray(dados.ordensServico) ? dados.ordensServico : [];
        const numerosSerie = Array.isArray(dados.numerosSerie) ? dados.numerosSerie : [];
        const paginasTotais = resultado.paginasTotais;
        const paginasProcessadas = resultado.paginasProcessadas;

        ocrResult.hidden = false;
        setOcrStatus(resultado.statusOcr || 'FALHOU');
        document.querySelector('#confiancaOcr').textContent =
            Number.isFinite(resultado.confiancaOcr)
                ? new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(resultado.confiancaOcr) + '%'
                : 'Não disponível';
        document.querySelector('#metodoOcr').textContent = resultado.metodoOcr || '—';
        document.querySelector('#paginasOcr').textContent =
            Number.isFinite(paginasProcessadas) && Number.isFinite(paginasTotais)
                ? `${paginasProcessadas} de ${paginasTotais}`
                : '—';
        document.querySelector('#resumoOcr').textContent =
            dados.resumo || resultado.dadosExtraidos?.resumo || 'Não foi possível obter um resumo da leitura.';
        document.querySelector('#tombamentoOcr').value = tombamentos.join(', ');
        document.querySelector('#ordemServicoOcr').value = ordensServico.join(', ');
        document.querySelector('#numeroSerieOcr').value = numerosSerie.join(', ');
        document.querySelector('#textoExtraidoOcr').textContent = resultado.textoExtraido || 'Nenhum texto foi extraído.';
        atualizarBotaoAplicar();
    }

    function mostrarMensagemAnexo(texto, tipo) {
        ocrMessage.textContent = texto;
        ocrMessage.className = 'mensagem-anexo' + (tipo ? ' ' + tipo : '');
    }

    function limparSelecaoAnexo(limparResultado) {
        selectedFile = null;
        fileInput.value = '';
        fileName.textContent = 'Nenhum arquivo selecionado.';
        analyzeButton.disabled = true;
        if (limparResultado) {
            ocrResult.hidden = true;
            ocrMessage.textContent = '';
            ocrMessage.className = 'mensagem-anexo';
        }
    }

    function limparFormulario(manterResultadoOcr) {
        form.reset();
        document.querySelector('#solicitante').value = user.nome;
        limparSelecaoAnexo(!manterResultadoOcr);
        appliedOcrText = '';
    }

    function apresentarDepartamentos(departamentos) {
        departmentSelect.replaceChildren();
        departmentSelect.add(new Option('Escolha o departamento...', ''));
        retryDepartments.hidden = true;

        if (!departamentos.length) {
            departmentSelect.disabled = true;
            departmentSelect.replaceChildren(new Option('Nenhum departamento ativo disponível', ''));
            departmentHelp.textContent = !navigator.onLine
                ? 'Não há uma lista de departamentos salva neste dispositivo. Conecte-se e tente carregar novamente.'
                : 'Ainda não há departamentos ativos cadastrados. Peça à equipe administradora para cadastrar o departamento responsável.';
            retryDepartments.hidden = !navigator.onLine;
            return false;
        }

        for (const department of departamentos) {
            departmentSelect.add(new Option(department.nome, department.id));
        }
        departmentSelect.disabled = false;
        const nomes = departamentos.map((department) => department.nome).join(', ');
        departmentHelp.textContent = !navigator.onLine
            ? `Opções salvas neste dispositivo: ${nomes}. Selecione uma no campo acima; o chamado será validado pelo servidor quando sincronizar.`
            : `Opções disponíveis: ${nomes}. Selecione uma no campo acima. O chamado entra na fila da equipe; um gestor ou administrador atribui um técnico.`;
        return true;
    }

    async function carregarDepartamentos() {
        retryDepartments.disabled = true;
        departmentSelect.disabled = true;
        departmentSelect.replaceChildren(new Option('Carregando departamentos...', ''));
        departmentHelp.textContent = 'Carregando os departamentos ativos…';
        try {
            const departamentos = await ChamadosService.listarDepartamentos();
            const disponivel = apresentarDepartamentos(departamentos);
            submit.disabled = !disponivel;
            return disponivel;
        } catch (error) {
            departmentSelect.replaceChildren(new Option('Falha ao carregar departamentos', ''));
            departmentSelect.disabled = true;
            departmentHelp.textContent = 'Não foi possível carregar a lista. Verifique a conexão e tente novamente; se continuar, peça ajuda à equipe administradora.';
            retryDepartments.hidden = !navigator.onLine;
            message.textContent = error.message || 'Não foi possível carregar os departamentos.';
            message.className = 'erro';
            submit.disabled = true;
            return false;
        } finally {
            retryDepartments.disabled = false;
        }
    }

    retryDepartments.addEventListener('click', carregarDepartamentos);
    window.addEventListener('online', () => { carregarDepartamentos(); });

    async function enviarAnexoDoChamado(chamado, arquivo) {
        const anexo = await ChamadosService.enviarAnexo(chamado, arquivo);
        if (anexo.pendenteOffline) {
            mostrarMensagemAnexo('Anexo salvo neste dispositivo. Será enviado quando a conexão voltar.', 'ok');
            return anexo;
        }

        mostrarResultadoOcr(anexo);
        mostrarMensagemAnexo(
            anexo.statusOcr === 'FALHOU'
                ? 'Arquivo anexado. A leitura falhou e o documento poderá ser analisado manualmente.'
                : 'Arquivo anexado ao chamado.',
            'ok'
        );
        return anexo;
    }

    async function tentarEnviarAnexoPendente() {
        if (!pendingAttachment) return;

        retryButton.disabled = true;
        retryMessage.textContent = 'Enviando anexo...';
        try {
            const anexo = await enviarAnexoDoChamado(pendingAttachment.chamado, pendingAttachment.arquivo);
            if (anexo.pendenteOffline) {
                retryPanel.hidden = true;
                pendingAttachment = null;
            } else {
                retryPanel.hidden = true;
                pendingAttachment = null;
            }
        } catch (error) {
            retryMessage.textContent = 'O chamado foi aberto, mas o anexo não foi enviado: ' + error.message;
        } finally {
            retryButton.disabled = false;
        }
    }

    fileInput.addEventListener('change', () => {
        const arquivo = fileInput.files?.[0] || null;
        if (arquivo && arquivo.size > MAX_FILE_SIZE) {
            limparSelecaoAnexo(true);
            mostrarMensagemAnexo('O arquivo deve ter no máximo 10 MB.', 'erro');
            ocrResult.hidden = false;
            setOcrStatus('FALHOU');
            return;
        }

        selectedFile = arquivo;
        fileName.textContent = arquivo
            ? `${arquivo.name} · ${(arquivo.size / (1024 * 1024)).toFixed(2)} MB`
            : 'Nenhum arquivo selecionado.';
        analyzeButton.disabled = !arquivo;
        ocrResult.hidden = !arquivo;
        if (arquivo) {
            mostrarMensagemAnexo('');
            setOcrStatus('Não analisado');
            document.querySelector('#confiancaOcr').textContent = '—';
            document.querySelector('#metodoOcr').textContent = '—';
            document.querySelector('#paginasOcr').textContent = '—';
            document.querySelector('#resumoOcr').textContent = 'Analise o documento para preencher os dados encontrados.';
            document.querySelector('#tombamentoOcr').value = '';
            document.querySelector('#ordemServicoOcr').value = '';
            document.querySelector('#numeroSerieOcr').value = '';
            document.querySelector('#textoExtraidoOcr').textContent = '';
            atualizarBotaoAplicar();
        }
    });

    analyzeButton.addEventListener('click', async () => {
        if (!selectedFile || analyzeButton.disabled) return;
        const arquivo = selectedFile;
        analyzeButton.disabled = true;
        fileInput.disabled = true;
        ocrResult.hidden = false;
        setOcrStatus('PROCESSANDO');
        document.querySelector('#resumoOcr').textContent = 'O documento está sendo analisado. Isso pode levar alguns instantes.';
        mostrarMensagemAnexo('');
        try {
            const resultado = await ChamadosService.analisarAnexo(arquivo);
            mostrarResultadoOcr(resultado);
        } catch (error) {
            setOcrStatus('FALHOU');
            document.querySelector('#resumoOcr').textContent = 'Não foi possível concluir a leitura. Você ainda pode anexar o arquivo ao chamado.';
            mostrarMensagemAnexo(error.message, 'erro');
        } finally {
            fileInput.disabled = false;
            analyzeButton.disabled = !selectedFile;
        }
    });

    ['#tombamentoOcr', '#ordemServicoOcr', '#numeroSerieOcr'].forEach((seletor) => {
        document.querySelector(seletor).addEventListener('input', atualizarBotaoAplicar);
    });

    applyButton.addEventListener('click', () => {
        const linhas = [
            ['Tombamento / patrimônio', document.querySelector('#tombamentoOcr').value],
            ['Ordem de serviço', document.querySelector('#ordemServicoOcr').value],
            ['Número de série', document.querySelector('#numeroSerieOcr').value]
        ]
            .filter(([, valor]) => valor.trim())
            .map(([rotulo, valor]) => `${rotulo}: ${valor.trim()}`);
        if (!linhas.length) return;

        const descricao = document.querySelector('#descricao');
        const textoAtual = descricao.value.trimEnd();
        const semBlocoAnterior = appliedOcrText
            ? textoAtual.replace('\n\n' + appliedOcrText, '').replace(appliedOcrText, '').trimEnd()
            : textoAtual;
        appliedOcrText = 'Dados do equipamento:\n' + linhas.join('\n');
        descricao.value = semBlocoAnterior
            ? semBlocoAnterior + '\n\n' + appliedOcrText
            : appliedOcrText;
        descricao.dispatchEvent(new Event('input', { bubbles: true }));
    });

    retryButton.addEventListener('click', tentarEnviarAnexoPendente);

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!user || submit.disabled) return;

        const nivelSla = document.querySelector('#prioridade').value;
        const body = {
            titulo: document.querySelector('#titulo').value.trim(),
            descricao: document.querySelector('#descricao').value.trim(),
            departmentId: departmentSelect.value,
            laboratorio: laboratoryInput.value.trim(),
            categoria: document.querySelector('#categoria').value,
            prioridade: prioridades[nivelSla],
            nivelSla,
        };

        if (!body.titulo || !body.descricao || !body.departmentId || !body.laboratorio || !body.categoria || !body.prioridade) {
            message.textContent = 'Preencha todos os campos.';
            message.className = 'erro';
            return;
        }

        const arquivo = selectedFile;
        submit.disabled = true;
        try {
            const ticket = await ChamadosService.criarChamado(body, arquivo);
            if (ticket.pendenteOffline) {
                message.textContent = 'Chamado salvo neste dispositivo. Ele será enviado ao servidor quando a conexão voltar.';
                if (arquivo) {
                    mostrarMensagemAnexo('O anexo também foi salvo neste dispositivo e será enviado junto com o chamado.', 'ok');
                }
                message.className = 'ok';
                limparFormulario(Boolean(arquivo));
            } else {
                message.textContent = 'Chamado #' + ticket.id + ' aberto! Prazo: '
                    + new Date(ticket.prazoSla).toLocaleString('pt-BR');
                message.className = 'ok';

                if (arquivo) {
                    try {
                        await enviarAnexoDoChamado(ticket, arquivo);
                        limparFormulario(true);
                    } catch (error) {
                        pendingAttachment = { chamado: ticket, arquivo };
                        retryPanel.hidden = false;
                        retryMessage.textContent = 'O chamado foi aberto, mas o anexo não foi enviado: ' + error.message;
                        limparFormulario(true);
                    }
                } else {
                    limparFormulario(false);
                }
            }

            try {
                await renderRecent();
            } catch {
                message.textContent += ' Atualize a página para recarregar a lista.';
            }
        } catch (error) {
            message.textContent = error.message;
            message.className = 'erro';
        } finally {
            submit.disabled = false;
        }
    });

    window.addEventListener('helpdesk:offline-sync', (event) => {
        const quantidade = event.detail?.sincronizados || 0;
        if (!quantidade) return;

        const chamados = quantidade === 1 ? 'chamado foi sincronizado.' : 'chamados foram sincronizados.';
        message.textContent = `${quantidade} ${chamados}`;
        message.className = 'ok';

        const anexos = event.detail?.anexosSincronizados || [];
        if (anexos.length) {
            const anexo = anexos[anexos.length - 1];
            mostrarResultadoOcr(anexo);
            mostrarMensagemAnexo('Anexo sincronizado com o chamado.', 'ok');
        }

        if (user) {
            renderRecent().catch(() => {});
        }
    });

    (async () => {
        try {
            user = await ChamadosService.iniciar();
            HelpDeskAuth.navigation(user);
            const input = document.querySelector('#solicitante');
            input.value = user.nome;
            input.readOnly = true;
            await renderRecent();
            submit.disabled = !(await carregarDepartamentos());
        } catch (error) {
            message.textContent = error.message;
            message.className = 'erro';
        }
    })();
})();
