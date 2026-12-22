// Conversa com o Supabase. A chave "publishable" é pública por natureza: quem
// protege os dados são as funções tp_* do banco (veja supabase/migrations).
const SUPABASE_URL = 'https://yhvvgyxfssoxlsgdeoik.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Mb1dMR3WkLxTytb3sIA_PA_Tv6NV5hF';

const guarda = {
  ler(k) { try { return localStorage.getItem(k); } catch { return null; } },
  gravar(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* navegação privada */ } },
};

const API = {
  sessao: null, // sessão do gestor, só na memória: recarregar a página pede a senha de novo

  async pedir(caminho, corpo, bearer) {
    let r;
    try {
      r = await fetch(SUPABASE_URL + caminho, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json', ...(bearer && { Authorization: `Bearer ${bearer}` }) },
        body: JSON.stringify(corpo),
      });
    } catch {
      throw new Error('Sem conexão com o servidor. Verifique a internet e tente de novo.');
    }
    const dados = await r.json().catch(() => null);
    if (!r.ok) {
      const e = new Error(dados?.message || dados?.msg || dados?.error_description || `O servidor respondeu com erro ${r.status}.`);
      e.codigo = dados?.code;
      e.status = r.status;
      throw e;
    }
    return dados;
  },

  // Funções do colaborador: a chave do cadastro vai junto em todas.
  rpc(nome, args = {}) { return this.pedir(`/rest/v1/rpc/${nome}`, args); },

  async rpcGestor(nome, args = {}) {
    if (!this.sessao) throw new Error('Entre no painel para continuar.');
    if (Date.now() > this.sessao.expira) {
      this.guardarSessao(await this.pedir('/auth/v1/token?grant_type=refresh_token', { refresh_token: this.sessao.renovar }));
    }
    return this.pedir(`/rest/v1/rpc/${nome}`, args, this.sessao.acesso);
  },

  async entrar(email, senha) {
    try {
      this.guardarSessao(await this.pedir('/auth/v1/token?grant_type=password', { email, password: senha }));
    } catch (e) {
      throw e.status === 400 ? new Error('E-mail ou senha incorretos.') : e;
    }
  },

  guardarSessao(s) {
    this.sessao = { acesso: s.access_token, renovar: s.refresh_token, expira: Date.now() + (s.expires_in - 60) * 1000 };
  },
};
