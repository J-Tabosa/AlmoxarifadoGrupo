import { inject } from '@angular/core';
import { MODO_API } from './core/modo-api';
import { DialogoService } from './core/dialogo.service';
import { Routes, Router } from '@angular/router';
import { Painel } from './components/painel/painel';
import { Item } from './components/item/item';
import { Fornecedor } from './components/fornecedor/fornecedor';
import { Entradas } from './components/entradas/entradas';
import { Saidas } from './components/saidas/saidas';
import { Historico } from './components/historico/historico';
import { Conferencia } from './components/conferencia/conferencia';
import { Divergencias } from './components/divergencias/divergencias';
import { Relatorios } from './components/relatorios/relatorios';
import { Configuracoes } from './components/configuracoes/configuracoes';

function apenasDemo() {
  if (!inject(MODO_API)) return true;
  inject(DialogoService).erro('Esta tela ainda não foi integrada ao banco real. Para usar o protótipo, abra a demonstração no rodapé.', 'Integração pendente');
  return inject(Router).createUrlTree(['/item']);
}
function inicio() { return inject(MODO_API) ? 'item' : 'painel'; }
// Cada rota renderiza uma página independente no router-outlet principal.
export const routes: Routes = [
  { path: '', redirectTo: inicio, pathMatch: 'full' },
  { path: 'painel', component: Painel, canActivate: [apenasDemo] },
  { path: 'item', component: Item },
  { path: 'fornecedor', component: Fornecedor, canActivate: [apenasDemo] },
  // Compatibilidade com links antigos: as páginas antigas apontam para suas novas telas.
  { path: 'consulta', redirectTo: 'item', pathMatch: 'full' },
  { path: 'fornecedores', redirectTo: 'fornecedor', pathMatch: 'full' },
  { path: 'entradas', component: Entradas, canActivate: [apenasDemo] },
  { path: 'saidas', component: Saidas, canActivate: [apenasDemo] },
  { path: 'historico', component: Historico, canActivate: [apenasDemo] },
  { path: 'conferencia', component: Conferencia, canActivate: [apenasDemo] },
  { path: 'divergencias', component: Divergencias, canActivate: [apenasDemo] },
  { path: 'relatorios', component: Relatorios, canActivate: [apenasDemo] },
  { path: 'configuracoes', component: Configuracoes, canActivate: [apenasDemo], canDeactivate: [(component: Configuracoes) => component.canLeave()] },
  { path: '**', redirectTo: inicio },
];
