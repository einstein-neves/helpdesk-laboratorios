import { createClient } from '@supabase/supabase-js';

let profile;
function createDemoClient(email) {
    const storageKey = 'helpdesk-demo-token';
    const listeners = new Set();
    function currentSession() {
        const token = localStorage.getItem(storageKey);
        return token ? {
            access_token: token,
            refresh_token: token,
            user: { id: 'local-demo-user:' + token, email, user_metadata: { nome: 'Desenvolvedor' } }
        } : null;
    }
    function notify(event, session) {
        for (const listener of listeners) listener(event, session);
    }
    return {
        mode: 'demo',
        demoEmail: email,
        auth: {
            getSession: async () => ({ data: { session: currentSession() }, error: null }),
            setSession: async tokens => {
                if (!tokens.access_token || !tokens.refresh_token) {
                    return { data: { session: null }, error: new Error('Sessão demo inválida.') };
                }
                localStorage.setItem(storageKey, tokens.access_token);
                const session = currentSession();
                notify('SIGNED_IN', session);
                return { data: { session }, error: null };
            },
            signOut: async () => {
                localStorage.removeItem(storageKey);
                notify('SIGNED_OUT', null);
                return { error: null };
            },
            onAuthStateChange: callback => {
                listeners.add(callback);
                return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } };
            }
        }
    };
}
async function readJson(response) {
    try { return await response.json(); }
    catch { throw new Error('O servidor retornou uma resposta inválida.'); }
}
const CONFIG_STORAGE_KEY = 'helpdesk-public-config';

const ready = (async () => {
    let config;
    let response;

    try {
        response = await fetch('/api/config', { cache: 'no-store' });
    } catch (erroDeRede) {
        const configSalva = localStorage.getItem(CONFIG_STORAGE_KEY);
        if (!configSalva) throw erroDeRede;
        config = JSON.parse(configSalva);
    }

    if (response) {
        const body = await readJson(response);
        if (!response.ok) {
            throw new Error('Não foi possível carregar a autenticação.');
        }

        config = body.data;
        localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    }

    const client = config.mode === 'demo'
        ? createDemoClient(config.demoEmail)
        : createClient(config.url, config.publishableKey, {
            auth: {
                storage: localStorage,
                autoRefreshToken: true,
                persistSession: true,
                detectSessionInUrl: true
            }
        });

    client.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') {
            profile = null;
            if (!location.pathname.endsWith('/login.html')) {
                location.replace('/login.html');
            }
        }
    });

    return client;
})();
// Evita rejeição não tratada antes de uma página aguardar a inicialização.
ready.catch(() => {});

async function request(path, options = {}) {
    const client = await ready;
    const { data, error } = await client.auth.getSession();

    if (error || !data.session) {
        location.replace('/login.html');
        throw new Error('Entre na sua conta para continuar.');
    }

    const headers = { ...options.headers };
    for (const name of Object.keys(headers)) {
        if (name.toLowerCase() === 'content-type') delete headers[name];
    }
    if (!(typeof FormData !== 'undefined' && options.body instanceof FormData)) {
        headers['Content-Type'] = 'application/json';
    }
    headers.Authorization = 'Bearer ' + data.session.access_token;

    const response = await fetch('/api' + path, {
        ...options,
        headers,
        cache: 'no-store'
    });

    const body = await readJson(response);

    if (!response.ok) {
        if (response.status === 401) {
            await client.auth.signOut({ scope: 'local' });
            location.replace('/login.html');
        }
        throw new Error(body.message || 'Não foi possível concluir a operação.');
    }

    if (!body || body.success !== true || !('data' in body)) {
        throw new Error('O servidor retornou uma resposta inválida.');
    }

    return body.data;
}

async function requireUser() {
    if (profile) return profile;

    const client = await ready;
    const { data, error } = await client.auth.getSession();

    if (error || !data.session) {
        location.replace('/login.html');
        throw new Error('Entre na sua conta para continuar.');
    }

    const sessionUser = data.session.user;
    const name = String(
        sessionUser.user_metadata?.nome || sessionUser.email.split('@')[0]
    ).trim().slice(0, 150) || 'Usuário';

    const cacheKey = `helpdesk-user-profile:${sessionUser.id}`;

    try {
        profile = await request('/users/me', {
            method: 'POST',
            body: JSON.stringify({ nome: name })
        });

        localStorage.setItem(cacheKey, JSON.stringify(profile));
        return profile;
    } catch (error) {
        const falhaDeRede = !navigator.onLine || error instanceof TypeError;
        const perfilSalvo = localStorage.getItem(cacheKey);

        if (falhaDeRede && perfilSalvo) {
            profile = JSON.parse(perfilSalvo);
            return profile;
        }

        throw error;
    }
}

// Envia credenciais apenas às rotas públicas de cadastro e login.
async function authenticate(path, payload) {
    if (path !== '/login' && path !== '/usuarios') throw new Error('Operação de autenticação inválida.');
    const response = await fetch('/api' + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        cache: 'no-store'
    });
    const body = await readJson(response);
    if (!response.ok) throw new Error(body?.message || 'Não foi possível autenticar.');
    if (!body || body.success !== true || !('data' in body)) {
        throw new Error('O servidor retornou uma resposta inválida.');
    }
    return body.data;
}

async function signOut() {
    const { error } = await (await ready).auth.signOut({ scope: 'local' });
    if (error) throw error;
    location.replace('/login.html');
}

// O menu é único e fica em publico/js/layout.js; aqui só entregamos a conta e a ação de sair.
function navigation(user) {
    window.HelpDeskLayout?.definirUsuario(user, { sair: signOut });
}
window.HelpDeskAuth = { ready, request, authenticate, requireUser, navigation };

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js')
            .catch((error) => {
                console.error('Não foi possível ativar o modo offline:', error);
            });
    });
}
