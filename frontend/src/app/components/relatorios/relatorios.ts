import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

const CHAVE = 'pqn-powerbi-embed-v1';

// Aceita somente a incorporação autenticada do serviço Power BI.
// Não permite links públicos, HTML arbitrário ou outros domínios.
export function linkSeguroPowerBi(valor: string): string | null {
  try {
    const url = new URL(valor.trim());
    if (url.origin !== 'https://app.powerbi.com' || url.username || url.password ||
        url.pathname !== '/reportEmbed' || url.hash) return null;
    const id = url.searchParams.get('reportId') ?? '';
    const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!guid.test(id) || url.searchParams.getAll('reportId').length !== 1) return null;
    url.searchParams.set('autoAuth', 'true');
    return url.toString();
  } catch { return null; }
}

@Component({
  imports: [FormsModule],
  selector: 'app-relatorios',
  styleUrl: './relatorios.css',
  templateUrl: './relatorios.html',
})
export class Relatorios {
  private readonly sanitizer = inject(DomSanitizer);
  readonly arquivoPbix = 'https://github.com/J-Tabosa/AlmoxarifadoGrupo/blob/master/Power%20BI/pbi_almoxarifado.pbix';
  entrada = '';
  link = '';
  painel: SafeResourceUrl | null = null;
  configurando = true;
  erro = '';
  aviso = '';

  constructor() {
    try {
      const salvo = linkSeguroPowerBi(localStorage.getItem(CHAVE) ?? '');
      if (salvo) this.aplicar(salvo);
    } catch { /* armazenamento indisponível */ }
  }

  private aplicar(url: string) {
    this.link = url;
    this.entrada = url;
    this.painel = this.sanitizer.bypassSecurityTrustResourceUrl(url);
    this.configurando = false;
  }

  salvar() {
    this.erro = ''; this.aviso = '';
    const url = linkSeguroPowerBi(this.entrada);
    if (!url) {
      this.erro = 'Informe o link seguro de Site ou portal (https://app.powerbi.com/reportEmbed...). Não use Publicar na Web.';
      return;
    }
    this.aplicar(url);
    try { localStorage.setItem(CHAVE, url); }
    catch { this.aviso = 'Relatório configurado nesta sessão; não foi possível salvar no navegador.'; }
  }

  cancelar() {
    this.entrada = this.link; this.erro = ''; this.configurando = !this.link;
  }

  remover() {
    this.link = ''; this.entrada = ''; this.painel = null;
    this.erro = ''; this.aviso = ''; this.configurando = true;
    try { localStorage.removeItem(CHAVE); }
    catch { this.aviso = 'Não foi possível limpar a preferência armazenada no navegador.'; }
  }

  atualizar() {
    if (this.link) this.painel = this.sanitizer.bypassSecurityTrustResourceUrl(this.link);
  }
}
