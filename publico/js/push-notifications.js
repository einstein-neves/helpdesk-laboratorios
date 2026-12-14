(function () {
    const button = document.querySelector('#botaoAlertasP1');
    if (!button) return;

    function decodeKey(value) {
        const padding = '='.repeat((4 - value.length % 4) % 4);
        const raw = atob((value + padding).replace(/-/g, '+').replace(/_/g, '/'));
        return Uint8Array.from(raw, character => character.charCodeAt(0));
    }

    async function iniciar(user) {
        if (!['TECNICO', 'GESTOR', 'SUPER_ADMIN'].includes(user.perfil) ||
            !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;

        button.hidden = false;
        const marcarAtivado = () => {
            button.textContent = 'Alertas P1 ativados';
            button.title = 'Este navegador receberá alertas de chamados P1.';
            button.disabled = true;
        };

        // A permissão e a inscrição pertencem ao navegador e continuam após navegar entre páginas.
        // Reenvia a inscrição ao backend para restaurar o cadastro após reiniciar o servidor demo.
        try {
            const registration = await navigator.serviceWorker.ready;
            const subscription = await registration.pushManager.getSubscription();
            if (subscription && Notification.permission === 'granted') {
                await HelpDeskAuth.request('/push/subscriptions', {
                    method: 'POST',
                    body: JSON.stringify(subscription)
                });
                marcarAtivado();
            }
        } catch (error) {
            console.warn('Não foi possível restaurar a inscrição de alertas P1:', error.message);
        }

        button.addEventListener('click', async () => {
            button.disabled = true;
            try {
                const response = await fetch('/api/config', { cache: 'no-store' });
                if (!response.ok) throw new Error('Não foi possível carregar a configuração de alertas.');
                const config = await response.json();
                const publicKey = config?.data?.vapidPublicKey;
                if (!publicKey) throw new Error('O servidor ainda não configurou as chaves VAPID.');

                const permission = await Notification.requestPermission();
                if (permission !== 'granted') throw new Error('Permissão para notificações não concedida.');
                const registration = await navigator.serviceWorker.ready;
                let subscription = await registration.pushManager.getSubscription();
                if (!subscription) {
                    subscription = await registration.pushManager.subscribe({
                        userVisibleOnly: true,
                        applicationServerKey: decodeKey(publicKey)
                    });
                }
                await HelpDeskAuth.request('/push/subscriptions', {
                    method: 'POST',
                    body: JSON.stringify(subscription)
                });
                marcarAtivado();
            } catch (error) {
                window.alert(error.message || 'Não foi possível ativar os alertas.');
                button.disabled = false;
            }
        });
    }

    window.HelpDeskPushNotifications = { iniciar };
}());
