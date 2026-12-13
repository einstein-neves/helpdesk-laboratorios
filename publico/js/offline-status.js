(function () {
    'use strict';

    const panel = document.querySelector('#estadoFilaOffline');
    if (!panel) return;

    const title = panel.querySelector('#tituloFilaOffline');
    const text = panel.querySelector('#textoFilaOffline');
    const list = panel.querySelector('#itensFilaOffline');
    const retry = panel.querySelector('#tentarFilaOffline');
    const labels = {
        CRIAR_CHAMADO: 'Abrir chamado',
        ENVIAR_ANEXO: 'Enviar anexo',
        ATUALIZAR_STATUS: 'Atualizar atendimento',
        ATRIBUIR_TECNICO: 'Atribuir técnico',
        CLASSIFICAR_CHAMADO: 'Classificar chamado'
    };

    function atualizar(event) {
        const state = event.detail || {};
        const itens = Array.isArray(state.itens) ? state.itens : [];
        const falhas = itens.filter(item => item.estado === 'ERRO');
        const pendentes = itens.filter(item => item.estado !== 'ERRO');
        let estadoVisual = 'conectado';
        if (state.indisponivel) estadoVisual = 'indisponivel';
        else if (!state.conectado) estadoVisual = 'offline';
        else if (state.sincronizando) estadoVisual = 'sincronizando';
        else if (falhas.length) estadoVisual = 'falha';
        else if (state.total) estadoVisual = 'pendente';
        panel.dataset.estadoFila = estadoVisual;

        if (state.indisponivel) {
            title.textContent = 'Fila local indisponível';
            text.textContent = 'Não foi possível ler as pendências salvas neste navegador. Mantenha esta página aberta e tente novamente.';
        } else if (!state.conectado) {
            title.textContent = 'Sem conexão';
            text.textContent = state.total
                ? `${state.total} item(ns) continuam salvos neste dispositivo. A sincronização será tentada ao abrir o sistema com conexão ou quando a conexão voltar. O SLA oficial começa quando o servidor recebe o chamado.`
                : 'Você pode continuar usando os dados disponíveis neste dispositivo. Novos chamados ficarão pendentes aqui; o SLA oficial começa quando o servidor receber cada chamado.';
        } else if (state.sincronizando) {
            title.textContent = 'Sincronizando';
            text.textContent = state.total
                ? `Enviando itens pendentes. ${state.total} item(ns) permanecem salvos até o servidor confirmar o recebimento.`
                : 'Verificando a fila local…';
        } else if (state.total) {
            title.textContent = falhas.length ? 'Há itens que precisam de atenção' : 'Aguardando sincronização';
            text.textContent = `${pendentes.length} pendente(s) e ${falhas.length} falha(s). Os itens permanecem salvos neste dispositivo; falhas não são descartadas automaticamente.`;
        } else {
            title.textContent = 'Conectado';
            text.textContent = 'Nenhuma pendência local. O servidor calcula o prazo oficial de SLA ao receber o chamado.';
        }

        list.replaceChildren();
        for (const item of itens.slice(0, 5)) {
            const row = document.createElement('li');
            row.className = item.estado === 'ERRO' ? 'hd-offline-item-falha' : 'hd-offline-item-pendente';
            const name = labels[item.tipo] || 'Operação';
            const subject = item.titulo ? `: ${item.titulo}` : '';
            const stateText = item.estado === 'ERRO'
                ? `Falha após ${item.tentativas} tentativa(s): ${item.erro || 'Não foi possível sincronizar.'}`
                : 'Aguardando envio ao servidor.';
            row.textContent = `${name}${subject} — ${stateText}`;
            list.append(row);
        }
        if (itens.length > 5) {
            const more = document.createElement('li');
            more.className = 'hd-offline-item-pendente';
            more.textContent = `Mais ${itens.length - 5} item(ns) na fila local.`;
            list.append(more);
        }
        list.hidden = itens.length === 0;
        retry.hidden = !state.conectado || falhas.length === 0;
        retry.disabled = Boolean(state.sincronizando);
    }

    window.addEventListener('helpdesk:offline-queue', atualizar);
    retry.addEventListener('click', async () => {
        retry.disabled = true;
        try {
            await window.ChamadosService.tentarSincronizarFalhas();
        } catch (error) {
            panel.dataset.estadoFila = 'falha';
            text.textContent = `Não foi possível tentar novamente: ${error.message}`;
        } finally {
            retry.disabled = false;
        }
    });
})();
