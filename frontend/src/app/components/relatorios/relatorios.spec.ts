import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Relatorios, linkSeguroPowerBi } from './relatorios';

const chave = 'pqn-powerbi-embed-v1';
const valido = 'https://app.powerbi.com/reportEmbed?reportId=12345678-1234-1234-1234-123456789abc';

describe('Relatorios', () => {
  let component: Relatorios;
  let fixture: ComponentFixture<Relatorios>;
  let anterior: string | null;

  beforeEach(async () => {
    anterior = localStorage.getItem(chave);
    localStorage.removeItem(chave);
    await TestBed.configureTestingModule({ imports: [Relatorios] }).compileComponents();
    fixture = TestBed.createComponent(Relatorios);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    if (anterior === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, anterior);
  });

  it('mostra a configuração sem carregar iframe antes de vincular', () => {
    expect(component.configurando).toBe(true);
    expect(fixture.nativeElement.querySelector('iframe')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Nenhum relatório vinculado');
  });

  it('aceita apenas incorporação segura do Power BI', () => {
    expect(linkSeguroPowerBi(valido)).toContain('autoAuth=true');
    for (const url of ['https://app.powerbi.com/view?r=publico', 'https://evil.example/reportEmbed?reportId=12345678-1234-1234-1234-123456789abc', 'javascript:alert(1)', '<iframe></iframe>', 'https://app.powerbi.com/reportEmbed?reportId=x']) {
      expect(linkSeguroPowerBi(url)).toBeNull();
    }
  });

  it('persiste e restaura o relatório, e permite desvincular', () => {
    component.entrada = valido;
    component.salvar();
    expect(component.painel).toBeTruthy();
    expect(component.configurando).toBe(false);
    expect(localStorage.getItem(chave)).toContain('reportId=');
    const outra = TestBed.createComponent(Relatorios);
    expect(outra.componentInstance.link).toBe(component.link);
    outra.destroy();
    component.remover();
    expect(component.painel).toBeNull();
    expect(localStorage.getItem(chave)).toBeNull();
  });

  it('não salva link público ou inválido', () => {
    component.entrada = 'https://app.powerbi.com/view?r=publico';
    component.salvar();
    expect(component.erro).toBeTruthy();
    expect(component.painel).toBeNull();
    expect(localStorage.getItem(chave)).toBeNull();
  });
});
