(async function(){try{
    const user = await HelpDeskAuth.requireUser();
    HelpDeskAuth.navigation(user);
    document.querySelector('#saudacao').textContent = 'Olá, ' + user.nome;
    document.querySelector('#acoes').hidden = false;
    document.querySelector('#administracao').hidden = user.perfil !== 'SUPER_ADMIN';
    if (user.perfil === 'PROFESSOR') {
        document.querySelector('.pagina-inicio .hd-page-desc').textContent =
            'Abra uma solicitação de suporte e acompanhe os chamados que você registrou.';
        document.querySelector('.pagina-inicio a[href="dashboard.html"]')?.remove();
        const acompanhamento = document.querySelector('.pagina-inicio a[href="atendimentos.html"]');
        if (acompanhamento) {
            acompanhamento.querySelector('strong').textContent = 'Meus chamados';
            acompanhamento.querySelector('small').textContent = 'Veja o andamento e quem está responsável pela sua solicitação.';
        }
    }
} catch (error) {
    document.querySelector('#mensagem').textContent = error.message;
}
})();
