(function () {
    "use strict";

    const pesosPrioridade = {
        ALTA: 3,
        MEDIA: 2,
        BAIXA: 1
    };

    const estado = {
        // A tela filtra localmente apenas os chamados já autorizados pela API.
        chamados: [],
        fila: "disponiveis",
        chamadoSelecionadoId: null
    };

    const elementos = {
        totalDisponiveis: document.querySelector("#totalDisponiveis"),
        totalEmAtendimento: document.querySelector("#totalEmAtendimento"),
        totalAltaPrioridade: document.querySelector("#totalAltaPrioridade"),
        botaoAtualizar: document.querySelector("#botaoAtualizar"),
        abas: document.querySelectorAll(".aba"),
        busca: document.querySelector("#busca"),
        filtroPrioridade: document.querySelector("#filtroPrioridade"),
        ordenacao: document.querySelector("#ordenacao"),
        tituloFila: document.querySelector("#tituloFila"),
        descricaoFila: document.querySelector("#descricaoFila"),
        quantidadeResultados: document.querySelector("#quantidadeResultados"),
        listaChamados: document.querySelector("#listaChamados"),
        estadoVazio: document.querySelector("#estadoVazio"),
        estadoCarregando: document.querySelector("#estadoCarregando"),
        modal: document.querySelector("#modalDetalhes"),
        fecharModal: document.querySelector("#fecharModal"),
        detalheTitulo: document.querySelector("#detalheTitulo"),
        detalheId: document.querySelector("#detalheId"),
        detalheStatus: document.querySelector("#detalheStatus"),
        detalhePrioridade: document.querySelector("#detalhePrioridade"),
        detalheDescricao: document.querySelector("#detalheDescricao"),
        detalheLaboratorio: document.querySelector("#detalheLaboratorio"),
        detalheCategoria: document.querySelector("#detalheCategoria"),
        detalheDepartamento: document.querySelector("#detalheDepartamento"),
        detalheSolicitante: document.querySelector("#detalheSolicitante"),
        detalheData: document.querySelector("#detalheData"),
        detalheTecnico: document.querySelector("#detalheTecnico"),
        mensagemAtribuicao: document.querySelector("#mensagemAtribuicao"),
        botaoAssumir: document.querySelector("#botaoAssumir"),
        toast: document.querySelector("#toast")
    };

    function escaparHtml(texto) {
        const elemento = document.createElement("div");
        elemento.textContent = texto == null ? "" : String(texto);
        return elemento.innerHTML;
    }

    function formatarTextoEnum(valor) {
        if (!valor) return "—";
        if (valor === "MEDIA") return "Média";
        return valor
            .toLowerCase()
            .replaceAll("_", " ")
            .replace(/(^|\s)\S/g, (letra) => letra.toUpperCase());
    }

    function formatarData(dataIso) {
        return new Intl.DateTimeFormat("pt-BR", {
            dateStyle: "short",
            timeStyle: "short"
        }).format(new Date(dataIso));
    }

    function chamadosDaFila() {
        const tecnicoId = window.ChamadosService.tecnicoAtual.id;
        if (estado.fila === "todos") return estado.chamados;

        if (estado.fila === "disponiveis") {
            return estado.chamados.filter((chamado) =>
                chamado.status === "ABERTO" && chamado.tecnicoId === null
            );
        }

        return estado.chamados.filter((chamado) =>
            chamado.tecnicoId === tecnicoId &&
            !["RESOLVIDO", "FECHADO"].includes(chamado.status)
        );
    }

    function aplicarFiltros(chamados) {
        const termo = elementos.busca.value.trim().toLocaleLowerCase("pt-BR");
        const prioridade = elementos.filtroPrioridade.value;

        return chamados.filter((chamado) => {
            const correspondePrioridade = prioridade === "TODAS" || chamado.prioridade === prioridade;
            const conteudoBusca = [chamado.titulo, chamado.laboratorio, chamado.categoria]
                .join(" ")
                .toLocaleLowerCase("pt-BR");
            const correspondeBusca = !termo || conteudoBusca.includes(termo);

            return correspondePrioridade && correspondeBusca;
        });
    }

    function ordenarChamados(chamados) {
        const ordenacao = elementos.ordenacao.value;
        const copia = [...chamados];

        if (ordenacao === "MAIS_ANTIGOS") {
            return copia.sort((a, b) => new Date(a.dataAbertura) - new Date(b.dataAbertura));
        }

        if (ordenacao === "MAIS_RECENTES") {
            return copia.sort((a, b) => new Date(b.dataAbertura) - new Date(a.dataAbertura));
        }

        return copia.sort((a, b) => {
            const diferencaPrioridade = pesosPrioridade[b.prioridade] - pesosPrioridade[a.prioridade];
            return diferencaPrioridade || new Date(a.dataAbertura) - new Date(b.dataAbertura);
        });
    }

    function criarLinha(chamado) {
        const responsavel = chamado.tecnicoNome || "Não atribuído";
        const departamento = chamado.departmentName || "Departamento não informado";
        return `
            <tr>
                <td data-label="Chamado">
                    <strong>#${chamado.id} · ${escaparHtml(chamado.titulo)}</strong>
                    <small>${escaparHtml(chamado.categoria)}</small>
                    <small class="departamento-chamado">${escaparHtml(departamento)}</small>
                </td>
                <td data-label="Laboratório">${escaparHtml(chamado.laboratorio)}</td>
                <td data-label="Prioridade">
                    <span class="prioridade prioridade-${chamado.prioridade.toLowerCase()}">
                        ${formatarTextoEnum(chamado.prioridade)}
                    </span>
                </td>
                <td data-label="Aberto em">${formatarData(chamado.dataAbertura)}</td>
                <td data-label="Responsável">
                    <span class="responsavel ${chamado.tecnicoId === null ? "sem-responsavel" : ""}">
                        ${escaparHtml(responsavel)}
                    </span>
                </td>
                <td class="coluna-acao">
                    <button class="botao-link" type="button" data-detalhes-id="${chamado.id}">
                        Ver detalhes
                    </button>
                </td>
            </tr>
        `;
    }

    function renderizarIndicadores() {
        const tecnicoId = window.ChamadosService.tecnicoAtual.id;
        const disponiveis = estado.chamados.filter((chamado) =>
            chamado.status === "ABERTO" && chamado.tecnicoId === null
        );
        const meus = estado.chamados.filter((chamado) =>
            chamado.tecnicoId === tecnicoId && !["RESOLVIDO", "FECHADO"].includes(chamado.status)
        );

        elementos.totalDisponiveis.textContent = disponiveis.length;
        elementos.totalEmAtendimento.textContent = meus.length;
        elementos.totalAltaPrioridade.textContent = disponiveis.filter((chamado) =>
            chamado.prioridade === "ALTA"
        ).length;
    }

    function renderizarLista() {
        const chamados = ordenarChamados(aplicarFiltros(chamadosDaFila()));
        const quantidade = chamados.length;

        elementos.listaChamados.innerHTML = chamados.map(criarLinha).join("");
        elementos.quantidadeResultados.textContent = `${quantidade} ${quantidade === 1 ? "chamado" : "chamados"}`;
        elementos.estadoVazio.hidden = quantidade > 0;

        elementos.listaChamados.querySelectorAll("[data-detalhes-id]").forEach((botao) => {
            botao.addEventListener("click", () => abrirDetalhes(Number(botao.dataset.detalhesId)));
        });
    }

    function atualizarCabecalhoFila() {
        if (estado.fila === 'todos') {
            if (window.ChamadosService.tecnicoAtual.perfil === 'PROFESSOR') {
                elementos.tituloFila.textContent = 'Chamados abertos por você';
                elementos.descricaoFila.textContent = 'Acompanhe o departamento responsável e o técnico atribuído pela equipe.';
                return;
            }
            elementos.tituloFila.textContent = 'Chamados permitidos para sua conta';
            elementos.descricaoFila.textContent = 'Acompanhe o status e consulte o histórico dos chamados.';
            return;
        }
        const disponiveis = estado.fila === "disponiveis";
        elementos.tituloFila.textContent = disponiveis
            ? "Fila de chamados disponíveis"
            : "Chamados sob sua responsabilidade";
        elementos.descricaoFila.textContent = disponiveis
            ? "Chamados ainda sem um técnico responsável."
            : "Acompanhe os chamados que você assumiu e que ainda estão em andamento.";
    }

    async function carregarChamados(mostrarMensagem = false) {
        elementos.estadoCarregando.hidden = false;
        elementos.estadoVazio.hidden = true;
        elementos.listaChamados.innerHTML = "";

        try {
            estado.chamados = await window.ChamadosService.listarChamados();
            renderizarIndicadores();
            renderizarLista();
            if (mostrarMensagem) mostrarToast("Fila atualizada com sucesso.", "sucesso");
        } catch (erro) {
            mostrarToast(erro.message || "Não foi possível carregar os chamados.", "erro");
        } finally {
            elementos.estadoCarregando.hidden = true;
        }
    }

    async function abrirDetalhes(id) {
        try {
            const chamado = await window.ChamadosService.buscarChamado(id);
            estado.chamadoSelecionadoId = chamado.id;

            elementos.detalheTitulo.textContent = chamado.titulo;
            elementos.detalheId.textContent = `Chamado #${chamado.id}`;
            elementos.detalheStatus.textContent = formatarTextoEnum(chamado.status);
            elementos.detalheStatus.className = `status status-${chamado.status.toLowerCase()}`;
            elementos.detalhePrioridade.textContent = formatarTextoEnum(chamado.prioridade);
            elementos.detalhePrioridade.className = `prioridade prioridade-${chamado.prioridade.toLowerCase()}`;
            elementos.detalheDescricao.textContent = chamado.descricao;
            elementos.detalheLaboratorio.textContent = chamado.laboratorio;
            elementos.detalheCategoria.textContent = chamado.categoria;
            elementos.detalheDepartamento.textContent = chamado.departmentName || "Não informado";
            elementos.detalheSolicitante.textContent = chamado.solicitanteNome || `Usuário #${chamado.solicitanteId}`;
            elementos.detalheData.textContent = formatarData(chamado.dataAbertura);
            elementos.detalheTecnico.textContent = chamado.tecnicoNome || "Aguardando atribuição";

            const disponivel = chamado.status === "ABERTO" && chamado.tecnicoId === null;
            const perfil = window.ChamadosService.tecnicoAtual.perfil;
            // O endpoint de atribuição aceita gestor/administração; não oferecer autoatribuição ao técnico.
            elementos.botaoAssumir.hidden = true;
            if (chamado.tecnicoNome) {
                elementos.mensagemAtribuicao.textContent = `Técnico responsável: ${chamado.tecnicoNome}. Departamento: ${chamado.departmentName || "não informado"}.`;
            } else if (perfil === "PROFESSOR") {
                elementos.mensagemAtribuicao.textContent = disponivel
                    ? `Seu chamado está na fila de ${chamado.departmentName || "um departamento ainda não informado"}. A equipe responsável fará a atribuição a um técnico.`
                    : "O chamado ainda não tem um técnico responsável.";
            } else if (disponivel) {
                elementos.mensagemAtribuicao.textContent = `${chamado.departmentName || "Departamento não informado"}: um gestor ou super administrador atribui o chamado a um técnico. A atribuição não é automática.`;
            } else {
                elementos.mensagemAtribuicao.textContent = `Responsável atual: ${chamado.tecnicoNome || "não definido"}.`;
            }

            await prepararControles(chamado);
            elementos.modal.showModal();
        } catch (erro) {
            mostrarToast(erro.message || "Não foi possível abrir os detalhes.", "erro");
        }
    }

    async function assumirChamado() {
        if (!estado.chamadoSelecionadoId) return;

        elementos.botaoAssumir.disabled = true;
        elementos.botaoAssumir.textContent = "Atribuindo...";

        try {
            await window.ChamadosService.atribuirChamado(
                estado.chamadoSelecionadoId,
                window.ChamadosService.tecnicoAtual.id
            );
            elementos.modal.close();
            await carregarChamados();
            mostrarToast("Chamado atribuído a você com sucesso.", "sucesso");
        } catch (erro) {
            mostrarToast(erro.message || "Não foi possível atribuir o chamado.", "erro");
        } finally {
            elementos.botaoAssumir.disabled = false;
            elementos.botaoAssumir.textContent = "Assumir chamado";
        }
    }

    let temporizadorToast;
    function mostrarToast(mensagem, tipo) {
        clearTimeout(temporizadorToast);
        elementos.toast.textContent = mensagem;
        elementos.toast.className = `toast visivel toast-${tipo}`;
        temporizadorToast = setTimeout(() => {
            elementos.toast.classList.remove("visivel");
        }, 3500);
    }

    function configurarEventos() {
        elementos.abas.forEach((aba) => {
            aba.addEventListener("click", () => {
                estado.fila = aba.dataset.fila;
                elementos.abas.forEach((item) => {
                    const ativa = item === aba;
                    item.classList.toggle("ativa", ativa);
                    item.setAttribute("aria-selected", String(ativa));
                });
                atualizarCabecalhoFila();
                renderizarLista();
            });
        });

        [elementos.busca, elementos.filtroPrioridade, elementos.ordenacao].forEach((controle) => {
            controle.addEventListener("input", renderizarLista);
        });

        elementos.botaoAtualizar.addEventListener("click", () => carregarChamados(true));
        elementos.fecharModal.addEventListener("click", () => elementos.modal.close());
        elementos.botaoAssumir.addEventListener("click", assumirChamado);
        document.querySelector('#classificarChamado').addEventListener('click', async (event) => {
            const button=event.currentTarget; button.disabled=true;
            try {
                const resultado = await ChamadosService.classificarChamado(estado.chamadoSelecionadoId, Number(document.querySelector('#departamentoDestino').value));
                await carregarChamados(); await abrirDetalhes(estado.chamadoSelecionadoId);
                mostrarToast(resultado?.pendenteOffline
                    ? 'Classificação salva neste dispositivo. Será enviada quando a conexão voltar.'
                    : 'Chamado classificado.', 'sucesso');
            } catch(error) { mostrarToast(error.message,'erro'); }
            finally { button.disabled=false; }
        });
        elementos.modal.addEventListener("click", (evento) => {
            if (evento.target === elementos.modal) elementos.modal.close();
        });
    }

    async function iniciar() {
        const tecnico = await window.ChamadosService.iniciar();
        HelpDeskAuth.navigation(tecnico);
        window.HelpDeskPushNotifications?.iniciar(tecnico);
        if (tecnico.perfil === 'PROFESSOR') {
            document.querySelector('.hd-page-titulo h1').textContent = 'Meus chamados';
            document.querySelector('.hd-page-desc').textContent = 'Acompanhe o andamento, o departamento responsável e o técnico atribuído aos chamados que você abriu.';
            elementos.botaoAtualizar.textContent = 'Atualizar meus chamados';
            document.querySelector('.indicadores').hidden = true;
            estado.fila = 'todos';
            elementos.abas.forEach(aba => {
                aba.hidden = aba.dataset.fila !== 'todos';
                aba.classList.toggle('ativa', aba.dataset.fila === 'todos');
                aba.setAttribute('aria-selected', String(aba.dataset.fila === 'todos'));
                if (aba.dataset.fila === 'todos') aba.textContent = 'Meus chamados';
            });
            document.querySelector('#estadoVazio h3').textContent = 'Nenhum chamado para mostrar';
            document.querySelector('#estadoVazio p').textContent = 'Ajuste os filtros ou abra um chamado para registrar um problema ou solicitação.';
            document.querySelector('#acaoAbrirChamadoVazio').hidden = false;
        }
        atualizarCabecalhoFila();
        configurarEventos();
        carregarChamados();
    }


    const transicoes = {
        ABERTO: ["EM_ATENDIMENTO"],
        EM_ATENDIMENTO: ["PENDENTE", "RESOLVIDO"],
        PENDENTE: ["EM_ATENDIMENTO", "RESOLVIDO"],
        RESOLVIDO: ["FECHADO"],
        FECHADO: []
    };

    // Os controles refletem as permissões e transições; o servidor continua sendo a autoridade final.
    async function prepararControles(chamado) {
        const user = ChamadosService.tecnicoAtual;
        const statuses = transicoes[chamado.status] || [];
        document.querySelector('#controlesAtendimento').hidden = !(
            statuses.length
            && (user.perfil === 'SUPER_ADMIN' || (user.perfil === 'TECNICO' && chamado.tecnicoId === user.id))
        );

        const select = document.querySelector('#novoStatus');
        select.replaceChildren();
        for (const status of statuses) {
            const option = document.createElement('option');
            option.value = status;
            option.textContent = formatarTextoEnum(status);
            select.append(option);
        }

        document.querySelector('#observacaoStatus').value = '';
        const atribuir = ['GESTOR', 'SUPER_ADMIN'].includes(user.perfil)
            && chamado.status === 'ABERTO'
            && chamado.tecnicoId === null;
        document.querySelector('#controlesAtribuicao').hidden = !atribuir;
        const classificar = user.perfil==='SUPER_ADMIN' && chamado.departmentId==null;
        const classificacao=document.querySelector('#controlesClassificacao');
        classificacao.hidden=!classificar;
        if(classificar){
            const select=document.querySelector('#departamentoDestino');select.replaceChildren();
            const departments=await ChamadosService.listarDepartamentos();
            for(const department of departments){const option=document.createElement('option');option.value=department.id;option.textContent=department.nome;select.append(option);}
            document.querySelector('#classificarChamado').disabled=!departments.length;
        }

        if (atribuir) {
            const target = document.querySelector('#tecnicoDestino');
            target.replaceChildren();
            if (!chamado.departmentId) {
                elementos.mensagemAtribuicao.textContent = 'Este chamado antigo ainda não tem departamento. Solicite a classificação antes de atribuir um técnico.';
                document.querySelector('#atribuirTecnico').disabled = true;
            } else {
                const tecnicos = await ChamadosService.listarTecnicos(chamado.departmentId);
                for (const tecnico of tecnicos) {
                    const option = document.createElement('option');
                    option.value = tecnico.id;
                    option.textContent = tecnico.nome;
                    target.append(option);
                }
                document.querySelector('#atribuirTecnico').disabled = !tecnicos.length;
            }
        }

        const history = document.querySelector('#historicoChamado');
        history.replaceChildren();
        try {
            const entries = await ChamadosService.consultarHistorico(chamado.id);
            if (!entries.length) history.textContent = 'Nenhuma alteração registrada.';
            for (const entry of entries) {
                const item = document.createElement('p');
                item.textContent = formatarData(entry.dataAlteracao)
                    + ' · ' + formatarTextoEnum(entry.statusAnterior)
                    + ' → ' + formatarTextoEnum(entry.statusNovo)
                    + (entry.observacao ? ' · ' + entry.observacao : '');
                history.append(item);
            }
        } catch (error) {
            history.textContent = error.message;
        }
    }

    document.querySelector('#salvarStatus').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    button.disabled = true;

    try {
        const resultado = await ChamadosService.atualizarStatus(
            estado.chamadoSelecionadoId,
            document.querySelector('#novoStatus').value,
            document.querySelector('#observacaoStatus').value.trim()
        );

        await carregarChamados();
        await abrirDetalhes(estado.chamadoSelecionadoId);

        if (resultado?.pendenteOffline) {
            mostrarToast(
                'Status salvo neste dispositivo. Será enviado quando a conexão voltar.',
                'sucesso'
            );
        } else {
            mostrarToast('Status atualizado.', 'sucesso');
        }
    } catch (error) {
        mostrarToast(error.message, 'erro');
    } finally {
        button.disabled = false;
    }
});

    document.querySelector('#atribuirTecnico').addEventListener('click', async (event) => {
        const button = event.currentTarget;
        button.disabled = true;
        try {
            const resultado = await ChamadosService.atribuirChamado(
                estado.chamadoSelecionadoId,
                Number(document.querySelector('#tecnicoDestino').value)
            );
            await carregarChamados();
            await abrirDetalhes(estado.chamadoSelecionadoId);
            mostrarToast(resultado?.pendenteOffline
                ? 'Atribuição salva neste dispositivo. Será enviada quando a conexão voltar.'
                : 'Técnico atribuído.', 'sucesso');
        } catch (error) {
            mostrarToast(error.message, 'erro');
        } finally {
            button.disabled = false;
        }
    });

window.addEventListener('helpdesk:offline-sync', async (event) => {
    const total = event.detail?.sincronizados || 0;
    if (!total) return;

    await carregarChamados();

    if (estado.chamadoSelecionadoId) {
        await abrirDetalhes(estado.chamadoSelecionadoId);
    }

    const texto = total === 1
        ? 'operação pendente foi sincronizada.'
        : 'operações pendentes foram sincronizadas.';

    mostrarToast(`${total} ${texto}`, 'sucesso');
});

    iniciar().catch((error) => {
        elementos.estadoCarregando.hidden = true;
        mostrarToast(error.message, 'erro');
    });
}());
