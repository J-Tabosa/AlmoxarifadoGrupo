import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Relatorios } from './relatorios';

describe('Relatorios', () => {
  let component: Relatorios;
  let fixture: ComponentFixture<Relatorios>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Relatorios],
    }).compileComponents();

    fixture = TestBed.createComponent(Relatorios);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('mantém a página vazia', () => {
    expect(component).toBeTruthy();
    expect(fixture.nativeElement.textContent.trim()).toBe('');
  });
});
