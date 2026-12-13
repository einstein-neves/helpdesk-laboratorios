(function () {
    const form = document.querySelector('#formLogin');
    const message = document.querySelector('#mensagem');
    const button = document.querySelector('#entrar');
    const toggle = document.querySelector('#alternar');
    const demoToggle = document.querySelector('#alternarDemo');
    const accessDescription = document.querySelector('#descricaoAcesso');
    const accessHelp = document.querySelector('#ajudaAcesso');
    let signup = false;
    let initializing = true;
    let demoEmail = '';
    let demoAccount = 'developer';
    const demoAccounts = {
        developer: {
            email: () => demoEmail,
            title: 'Acesso do desenvolvedor',
            next: 'professor',
            nextLabel: 'Usar conta de professor solicitante',
            passwordMessage: 'Use a senha DEMO_PASSWORD exibida no terminal.'
        },
        professor: {
            email: () => 'professor@localhost.test',
            title: 'Acesso de professor solicitante',
            next: 'technician',
            nextLabel: 'Usar conta de técnico',
            passwordMessage: 'Use a senha DEMO_PASSWORD do terminal, ou DEMO_PROFESSOR_PASSWORD se estiver configurada.'
        },
        technician: {
            email: () => 'tecnico@localhost.test',
            title: 'Acesso de técnico',
            next: 'developer',
            nextLabel: 'Usar conta de desenvolvedor (admin)',
            passwordMessage: 'Use a senha DEMO_PASSWORD do terminal, ou DEMO_TECHNICIAN_PASSWORD se estiver configurada.'
        }
    };

    function selecionarContaDemo(conta) {
        demoAccount = conta;
        const selected = demoAccounts[conta];
        document.querySelector('#email').value = selected.email();
        document.querySelector('#titulo').textContent = selected.title;
        demoToggle.textContent = selected.nextLabel;
        message.textContent = `Conta selecionada. ${selected.passwordMessage}`;
    }
    button.disabled = toggle.disabled = true;
    HelpDeskAuth.ready.then(async client => {
        if (client.mode === 'demo') {
            demoEmail = client.demoEmail;
            document.querySelector('#titulo').textContent = 'Acesso do desenvolvedor';
            document.querySelector('#email').value = client.demoEmail;
            toggle.hidden = true;
            demoToggle.hidden = false;
            accessDescription.textContent = 'Modo demo local: use uma das contas de teste para experimentar a interface.';
            accessHelp.textContent = 'Demo local em memória; não representa contas reais, não substitui o ambiente integrado nem o SSO do Portal dos Professores. Professor usa DEMO_PASSWORD, exceto se DEMO_PROFESSOR_PASSWORD estiver configurada. Técnico usa DEMO_PASSWORD, exceto se DEMO_TECHNICIAN_PASSWORD estiver configurada.';
            selecionarContaDemo('developer');
        }
        const { data } = await client.auth.getSession();
        if (data.session) {
            await HelpDeskAuth.requireUser();
            location.replace('/index.html');
        }
    }).catch(error => { message.textContent = error.message; }).finally(() => {
        initializing = false;
        button.disabled = toggle.disabled = false;
    });
    toggle.addEventListener('click', () => {
        signup = !signup;
        document.querySelector('#titulo').textContent = signup ? 'Crie sua conta' : 'Entre na sua conta';
        document.querySelector('#campoNome').hidden = !signup;
        document.querySelector('#nome').required = signup;
        document.querySelector('#senha').minLength = signup ? 8 : 1;
        document.querySelector('#senha').autocomplete = signup ? 'new-password' : 'current-password';
        accessDescription.textContent = signup
            ? 'Após confirmar o e-mail e entrar, o primeiro acesso cria seu perfil Professor (solicitante).'
            : 'Use sua conta cadastrada ou recebida por convite para abrir e acompanhar chamados.';
        button.textContent = signup ? 'Criar conta' : 'Entrar';
        toggle.textContent = signup ? 'Já tenho uma conta' : 'Criar uma conta';
        message.textContent = '';
    });
    demoToggle.addEventListener('click', () => {
        selecionarContaDemo(demoAccounts[demoAccount].next);
    });
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (initializing || button.disabled) return;
        button.disabled = toggle.disabled = true;
        message.textContent = signup ? 'Criando conta…' : 'Entrando…';
        try {
            // O Express responde em JSON e mantém as credenciais fora das rotas de perfil/chamados.
            const email = document.querySelector('#email').value.trim();
            const password = document.querySelector('#senha').value;
            let result;
            if (signup) {
                result = await HelpDeskAuth.authenticate('/usuarios', {
                    nome: document.querySelector('#nome').value.trim(),
                    email,
                    senha: password
                });
            } else result = await HelpDeskAuth.authenticate('/login', { email, senha: password });
            document.querySelector('#senha').value = '';
            if (!result.session) {
                message.textContent = 'Confirme o endereço pelo e-mail recebido. Depois entre na sua conta; no primeiro acesso será criado seu perfil de Professor (solicitante).';
                return;
            }
            const client = await HelpDeskAuth.ready;
            const { error } = await client.auth.setSession({
                access_token: result.session.access_token,
                refresh_token: result.session.refresh_token
            });
            if (error) throw new Error('Não foi possível iniciar a sessão. Tente novamente.');
            await HelpDeskAuth.requireUser();
            location.replace('/index.html');
        } catch (error) { message.textContent = error.message || 'Falha de conexão. Tente novamente.'; }
        finally { button.disabled = toggle.disabled = false; }
    });
})();
