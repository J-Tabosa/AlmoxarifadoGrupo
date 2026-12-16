import { Sessao, acessoNecessario } from './core/sessao';
import { PlantaService } from './services/planta';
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
import { InventarioFisico } from './components/inventario-fisico/inventario-fisico';
import { Conferencia } from './components/conferencia/conferencia';
import { Divergencias } from './components/divergencias/divergencias';
import { Configuracoes } from './components/configuracoes/configuracoes';
import { Cadastros } from './components/cadastros/cadastros';

function apenasDemo() {
  if (!inject(MODO_API)) return true;
  inject(DialogoService).erro('Esta tela ainda não foi integrada ao banco real. Para usar o protótipo, abra a demonstração no rodapé.', 'Integração pendente');
  return inject(Router).createUrlTree(['/item']);
}
function carregarPlanta() { return inject(MODO_API) ? inject(PlantaService).carregarBanco() : true; }
function carregarPlantaEntrada() {
  if (!inject(MODO_API)) return true;
  const planta = inject(PlantaService);
  return planta.prontoBanco && inject(Router).url.split('?')[0] === '/painel' ? true : planta.carregarBanco();
}
function bancoReal() { return inject(MODO_API); }
function inicio() { return 'painel'; }
// Cada rota renderiza uma página independente no router-outlet principal.
export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./components/login/login').then(m => m.Login),
    canActivate: [async () => {
      const modoApi = inject(MODO_API), sessao = inject(Sessao), router = inject(Router);
      return !modoApi || await sessao.verificar() ? router.createUrlTree(['/painel']) : true;
    }] },
  { path: '', canActivateChild: [acessoNecessario], children: [
  { path: '', redirectTo: inicio, pathMatch: 'full' },
  { path: 'painel', component: Painel, canActivate: [carregarPlanta], canDeactivate: [(component: Painel) => !component.planta.salvandoBanco] },
  { path: 'item', component: Item },
  { path: 'fornecedor', component: Fornecedor },
  // Compatibilidade com links antigos: as páginas antigas apontam para suas novas telas.
  { path: 'consulta', redirectTo: 'item', pathMatch: 'full' },
  { path: 'fornecedores', redirectTo: 'fornecedor', pathMatch: 'full' },
  { path: 'entradas', data: { acesso: 'operacao' }, component: Entradas, canActivate: [carregarPlantaEntrada] },
  { path: 'saidas', data: { acesso: 'operacao' }, component: Saidas },
  { path: 'historico', component: Historico },
  { path: 'conferencia/contagem/:id', component: InventarioFisico, canMatch: [bancoReal], canActivate: [carregarPlanta],
    canDeactivate: [(component: InventarioFisico) => component.podeSair()] },
  { path: 'conferencia', component: InventarioFisico, canMatch: [bancoReal], canActivate: [carregarPlanta] },
  { path: 'conferencia', component: Conferencia, canActivate: [apenasDemo] },
  { path: 'divergencias', component: Divergencias },
  { path: 'relatorios', loadComponent: () => import('./components/relatorios/relatorios').then(m => m.Relatorios) },
  { path: 'configuracoes', data: { acesso: 'admin' }, component: Configuracoes, canActivate: [carregarPlanta], canDeactivate: [(component: Configuracoes) => component.canLeave()] },
  { path: 'cadastros-banco', data: { acesso: 'admin' }, component: Cadastros, canMatch: [bancoReal] },
  { path: '**', redirectTo: inicio },
  ] },
];
