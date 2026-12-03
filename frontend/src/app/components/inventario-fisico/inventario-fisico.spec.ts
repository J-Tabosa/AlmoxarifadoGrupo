import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { DialogoService } from '../../core/dialogo.service';
import { FuncionariosService } from '../../services/funcionarios.service';
import { PlantaService } from '../../services/planta';
import { InventarioFisico } from './inventario-fisico';

const g1 = { key: 'principal', numero: 1, name: 'Principal', cols: 3, rows: 1, slots: [
  { idlocalizacao: 7, r: 1, c: 1, descricao: 'Papelaria', blocked: false },
  { idlocalizacao: 8, r: 1, c: 2, descricao: 'Travada', blocked: false },
  { idlocalizacao: 9, r: 1, c: 3, descricao: 'Corredor', blocked: true },
] };
const g2 = { key: 'outro', numero: 2, name: 'Outro', cols: 1, rows: 1, slots: [
  { idlocalizacao: 7, r: 1, c: 1, descricao: 'Arquivo', blocked: false },
] };
const local = (idLocalizacao: number, sala: string, idEstante: number, andar: string, posicao = '1') =>
  ({ idLocalizacao, sala, idEstante, andar, posicao, endereco: sala + ' / ' + idEstante });
const locais = [local(11, '1', 7, '1'), local(12, '1', 7, '2', '3'), local(21, '2', 7, '1'), local(18, '1', 8, '1')];
const base = { idInventario: 3, idFuncionario: 4, dataInicio: '2026-12-03T08:00:00', status: 'A', divergencias: [] };
const contagem = { ...base, locais: locais.slice(0, 3), contagens: [
  { idLocalizacao: 11, idItem: 55, descricaoItem: 'Papel A4', saldoSistema: 2, saldoTotal: 30, saldoFisico: null, observacao: null },
  { idLocalizacao: 12, idItem: 55, descricaoItem: 'Papel A4', saldoSistema: 7, saldoTotal: 30, saldoFisico: 7, observacao: null },
  { idLocalizacao: 21, idItem: 99, descricaoItem: 'Pasta', saldoSistema: 1, saldoTotal: 19, saldoFisico: 1, observacao: null },
] };

describe('Inventário Físico', () => {
  let fixture: ComponentFixture<InventarioFisico>;
  let post: ReturnType<typeof vi.fn>;
  let navegar: ReturnType<typeof vi.spyOn>;

  async function abrir(id?: number) {
    post = vi.fn(() => of(contagem));
    await TestBed.configureTestingModule({
      imports: [InventarioFisico],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap(id ? { id } : {})) } },
        { provide: DialogoService, useValue: { confirmar: () => Promise.resolve(true) } },
        { provide: ApiService, useValue: {
          post, get: (path: string) => of(path === 'Inventario' ? [{ ...base, status: 'P', locais: [locais[3]] }] : contagem),
        } },
        { provide: FuncionariosService, useValue: { listar: () => of([{ idFuncionario: 4, idSetor: 1, nomeFu: 'Ana', statusFu: 'A' }]) } },
        { provide: PlantaService, useValue: {
          plantaGerada: true, groups: [g1, g2], locaisBanco: locais.map(l => ({...l, statusL: 'A'})),
          situacao: () => 'empty',
        } },
      ],
    }).compileComponents();
    navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(InventarioFisico);
    await atualizar();
  }

  async function atualizar() { fixture.detectChanges(); await fixture.whenStable(); }
  function buscar<T extends Element>(selector: string): T { return fixture.nativeElement.querySelector(selector) as T; }

  it('seleciona mais de uma estante, mesmo em grupos diferentes, e não seleciona estante já bloqueada', async () => {
    await abrir();
    const f = fixture.componentInstance;
    const dialog = buscar<HTMLDialogElement>('dialog');
    dialog.showModal = vi.fn(() => { dialog.setAttribute('open', ''); });
    dialog.close = vi.fn(() => { dialog.removeAttribute('open'); dialog.dispatchEvent(new Event('close')); });
    f.abrirMapa();
    await atualizar();
    expect(buscar<HTMLButtonElement>('[aria-label*="Travada"]').disabled).toBe(true);
    expect(buscar<HTMLButtonElement>('[aria-label*="Travada"]').classList.contains('review')).toBe(true);
    expect(buscar('[aria-label*="Corredor"]')).toBeNull();
    buscar<HTMLButtonElement>('[aria-label*="Papelaria"]').click();
    f.grupoKey = 'outro';
    await atualizar();
    buscar<HTMLButtonElement>('[aria-label*="Arquivo"]').click();
    f.fecharMapa(true);
    f.idFuncionario = 4;
    f.iniciar();
    expect(post).toHaveBeenCalledWith('Inventario', { idFuncionario: 4, estantes: [
      { sala: '1', idEstante: 7 }, { sala: '2', idEstante: 7 },
    ] });
    expect(navegar).toHaveBeenCalledWith(['/conferencia', 'contagem', 3]);
  });

  it('salva rascunho parcial e permite apagar um saldo físico digitado anteriormente', async () => {
    await abrir(3);
    const f = fixture.componentInstance;
    buscar<HTMLButtonElement>('#prateleira-aba-1').click();
    await atualizar();
    f.linhas[0].saldoFisico = null;
    f.linhas[0].observacao = 'Recontar';
    f.salvar(false);
    expect(post).toHaveBeenCalledWith('Inventario/3/ocorrencias', {
      concluir: false,
      contagens: expect.arrayContaining([{ idItem: 55, idLocalizacao: 12, saldoFisico: null, observacao: 'Recontar' }]),
    });
  });

  it('separa prateleiras e exibe saldo na posição e saldo total; conclusão registra divergência sem liberar', async () => {
    await abrir(3);
    const f = fixture.componentInstance;
    expect(buscar('tbody tr').textContent).toContain('Prateleira 1 / Posição 1');
    expect(Array.from(buscar('tbody tr').querySelectorAll('td')).slice(3,5).map(el => el.textContent?.trim())).toEqual(['2', '30']);
    buscar<HTMLButtonElement>('#prateleira-aba-1').click();
    await atualizar();
    expect(buscar('tbody tr').textContent).toContain('Prateleira 2 / Posição 3');
    f.salvar(true);
    expect(post).not.toHaveBeenCalled();
    expect(f.erro).toContain('todos os materiais');
    buscar<HTMLButtonElement>('#prateleira-aba-0').click();
    await atualizar();
    f.linhas[0].saldoFisico = 0;
    f.linhas[0].observacao = 'Conferido';
    post.mockReturnValueOnce(of({ ...contagem, status: 'P', divergencias: [{}] }));
    f.salvar(true);
    await atualizar();
    expect(post).toHaveBeenCalledWith('Inventario/3/ocorrencias', {
      concluir: true,
      contagens: [
        { idLocalizacao: 11, idItem: 55, saldoFisico: 0, observacao: 'Conferido' },
        { idLocalizacao: 12, idItem: 55, saldoFisico: 7, observacao: null },
        { idLocalizacao: 21, idItem: 99, saldoFisico: 1, observacao: null },
      ],
    });
    expect(f.editavel).toBe(false);
    expect(buscar('a[href="/divergencias"]').textContent).toContain('Alertas');
    expect(buscar('.inv-bloqueio').textContent).toContain('continuam bloqueadas');
  });
});
